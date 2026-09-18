import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as Blockly from 'blockly';
import { 
  Play, Square, RotateCcw, Award, Sparkles, ArrowLeft, 
  Layers, Code2, Download, Upload, CheckCircle2, Flag, 
  HelpCircle, Trash2, Maximize2, Save, Copy, ChevronDown,
  Check, Loader2, FileDown, FolderOpen, FileCode2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import ScratchStage, { 
  SpriteState, STAGE_WIDTH, STAGE_HEIGHT, MapMode, checkTileCollision, MAP_PRESETS, ObstacleItem,
  PixelStageDefinition
} from './ScratchStage';
import { Mascot, PixelIcon, BackgroundName } from '@ngochoinct/ui-builder/react';
import { CharacterSprite } from '../game-engines/CharacterSprite';
import { 
  registerScratchBlocks, 
  SCRATCH_TOOLBOX_XML, 
  STARTER_FLAG_SCRIPT_XML 
} from './scratchBlocks';
import { playSynthSound, getAudioContext } from '../game-engines/soundUtils';
import { api } from '../../services/api';
import { ScratchProject } from '../../types';

export interface ScratchTelemetry {
  has_run: boolean;
  final_state: SpriteState;
  variables?: Record<string, number>;
  actions: {
    total_steps: number;
    total_turns: number;
    messages_said: string[];
    sounds_played: string[];
    messages_broadcasted?: string[];
  };
}

export interface ScratchStudioEngineProps {
  lesson?: {
    lesson_num: number;
    title: string;
    content: string;
    target_block_sequence?: string | string[];
    start_scene_json?: string | any;
    xp_reward?: number;
  };
  onLessonComplete?: (submittedPayload: any) => void;
  onBack?: () => void;
  isSandboxMode?: boolean;
  initialProjectId?: string | null;
  onProjectChange?: (project: ScratchProject) => void;
}

const INITIAL_SPRITE_STATE: SpriteState = {
  x: 0,
  y: 0,
  direction: 90, // Nhìn sang phải
  size: 100,
  visible: true,
  speechBubble: null,
};

export default function ScratchStudioEngine({
  lesson,
  onLessonComplete,
  onBack,
  isSandboxMode = false,
  initialProjectId = null,
  onProjectChange,
}: ScratchStudioEngineProps) {
  const blocklyDivRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);

  const [sprite, setSprite] = useState<SpriteState>(INITIAL_SPRITE_STATE);
  const [isRunning, setIsRunning] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [activeTab, setActiveTab] = useState<'code' | 'guide'>('code');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [mobileStudioTab, setMobileStudioTab] = useState<'workspace' | 'stage'>('workspace');

  // Stardew Map Mode, Preset, Stage Selection & Collision Toast State
  const [selectedStageId, setSelectedStageId] = useState<string>('stage-skyday');
  const [selectedBackground, setSelectedBackground] = useState<BackgroundName>('bg-01-skyday');
  const [presetIndex, setPresetIndex] = useState<number>(() => Math.floor(Math.random() * MAP_PRESETS.length));
  const [mapMode, setMapMode] = useState<MapMode>('backdrop');
  const [decorations, setDecorations] = useState<ObstacleItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [celebrateTrigger, setCelebrateTrigger] = useState<number>(0);

  const triggerCelebrate = useCallback(() => {
    setCelebrateTrigger(Date.now());
  }, []);

  const presetIndexRef = useRef<number>(presetIndex);
  const mapModeRef = useRef<MapMode>('backdrop');
  const decorationsRef = useRef<ObstacleItem[]>([]);

  useEffect(() => {
    presetIndexRef.current = presetIndex;
  }, [presetIndex]);

  useEffect(() => {
    mapModeRef.current = mapMode;
  }, [mapMode]);

  useEffect(() => {
    decorationsRef.current = decorations;
  }, [decorations]);

  const handleSelectStage = useCallback((stage: PixelStageDefinition) => {
    setSelectedStageId(stage.id);
    setSelectedBackground(stage.backgroundName);
    if (stage.type === 'tilemap') {
      setMapMode('natural');
      mapModeRef.current = 'natural';
      const idx = stage.presetIndex ?? 0;
      setPresetIndex(idx);
      presetIndexRef.current = idx;
      const selectedPreset = MAP_PRESETS[idx] || MAP_PRESETS[0];
      setDecorations(selectedPreset.decorations);
      decorationsRef.current = selectedPreset.decorations;
    } else {
      setMapMode('backdrop');
      mapModeRef.current = 'backdrop';
      setDecorations([]);
      decorationsRef.current = [];
    }
    setStatusMessage(`Đã đổi sân khấu: ${stage.name}!`);
  }, []);

  const handleSelectPreset = useCallback((idx: number) => {
    setPresetIndex(idx);
    presetIndexRef.current = idx;
    setMapMode('natural');
    mapModeRef.current = 'natural';
    const selectedPreset = MAP_PRESETS[idx] || MAP_PRESETS[0];
    setDecorations(selectedPreset.decorations);
    decorationsRef.current = selectedPreset.decorations;
    setSelectedBackground(selectedPreset.backgroundName);
    setSelectedStageId(`tilemap-${idx}`);
    setStatusMessage(`Đã chuyển sang ${selectedPreset.name}!`);
  }, []);

  // Tự động nạp chướng ngại vật và điểm xuất phát từ bài học (nếu có start_scene_json)
  useEffect(() => {
    if (!lesson?.start_scene_json) return;
    try {
      const parsed = typeof lesson.start_scene_json === 'string'
        ? JSON.parse(lesson.start_scene_json)
        : lesson.start_scene_json;

      const sz = parsed.grid_size || 4;
      const cellW = 380 / sz;
      const cellH = 280 / sz;

      // 1. Tọa độ khởi điểm của nhân vật
      if (parsed.cat_pos && Array.isArray(parsed.cat_pos) && parsed.cat_pos.length >= 2) {
        const sx = Math.round(-190 + parsed.cat_pos[0] * cellW + cellW / 2);
        const sy = Math.round(140 - parsed.cat_pos[1] * cellH - cellH / 2);
        const costume = parsed.character_sprite || parsed.sprite_theme || 'monkey';
        setSprite((prev) => ({
          ...prev,
          x: sx,
          y: sy,
          costume: costume,
          direction: parsed.cat_dir === 'down' ? 180 : parsed.cat_dir === 'left' ? 270 : parsed.cat_dir === 'up' ? 0 : 90,
        }));
      }

      // 2. Chướng ngại vật từ bài học
      const rawObs: any[] = Array.isArray(parsed.obstacles) ? parsed.obstacles : [];
      const rawDetails: any[] = Array.isArray(parsed.obstacle_details) ? parsed.obstacle_details : [];

      const allCoords: { x: number; y: number; type: string }[] = [];

      rawObs.forEach((o: any) => {
        const ox = Array.isArray(o) ? o[0] : (o.x ?? o.col);
        const oy = Array.isArray(o) ? o[1] : (o.y ?? o.row);
        if (ox !== undefined && oy !== undefined) {
          allCoords.push({ x: Number(ox), y: Number(oy), type: 'rock' });
        }
      });

      rawDetails.forEach((d: any) => {
        const p = d.pos || [d.x ?? d.col, d.y ?? d.row];
        if (p && p.length >= 2) {
          const [dx, dy] = [Number(p[0]), Number(p[1])];
          const existing = allCoords.find((c) => c.x === dx && c.y === dy);
          if (existing) {
            existing.type = d.type || 'rock';
          } else {
            allCoords.push({ x: dx, y: dy, type: d.type || 'rock' });
          }
        }
      });

      const lessonDecs: ObstacleItem[] = [];

      allCoords.forEach((item) => {
        const type = String(item.type).toLowerCase().trim();
        let assetName = 'obj-stone-001';
        if (type.includes('tree') || type.includes('cay')) assetName = 'obj-tree-002';
        else if (type.includes('river') || type.includes('water') || type.includes('song')) assetName = 'water/water_00';
        else if (type.includes('grass') || type.includes('co')) assetName = 'obj-grass-03';
        else if (type.includes('flower') || type.includes('hoa')) assetName = 'obj-flower-02';
        else if (type.startsWith('obj-')) assetName = type;

        const scratchX = Math.round(-190 + item.x * cellW + cellW / 2);
        const scratchY = Math.round(140 - item.y * cellH - cellH / 2);

        lessonDecs.push({
          row: item.y,
          col: item.x,
          name: assetName,
          size: Math.max(30, Math.min(52, Math.round(cellW * 0.65))),
          offsetX: scratchX,
          offsetY: scratchY,
        });
      });

      if (lessonDecs.length > 0) {
        setDecorations(lessonDecs);
        decorationsRef.current = lessonDecs;
      }
    } catch (e) {
      console.warn('Lỗi parse obstacles từ start_scene_json trong ScratchStudioEngine:', e);
    }
  }, [lesson]);

  const monkeySpeechTimerRef = useRef<NodeJS.Timeout | null>(null);

  const monkeySpeak = useCallback(
    (text: string, durationMs = 2800, type: 'say' | 'think' | 'error' | 'warning' = 'say') => {
      if (monkeySpeechTimerRef.current) {
        clearTimeout(monkeySpeechTimerRef.current);
        monkeySpeechTimerRef.current = null;
      }
      setSprite((prev) => ({
        ...prev,
        speechBubble: { text, type },
      }));
      monkeySpeechTimerRef.current = setTimeout(() => {
        setSprite((prev) => ({ ...prev, speechBubble: null }));
        monkeySpeechTimerRef.current = null;
      }, durationMs);
    },
    []
  );

  const triggerCollisionToast = (msg: string) => {
    // Chuyển toàn bộ thông báo lỗi thành đoạn chat nổi bật do chú Khỉ nói trực tiếp
    setToastMessage(msg);
    monkeySpeak(msg, 2800, 'error');
    setTimeout(() => {
      setToastMessage(null);
    }, 800);
  };

  const handleSwitchMobileTab = (tab: 'workspace' | 'stage') => {
    setMobileStudioTab(tab);
    if (tab === 'workspace') {
      setTimeout(() => {
        if (workspaceRef.current) {
          Blockly.svgResize(workspaceRef.current);
        }
      }, 100);
    }
  };

  // Trạng thái Quản lý Dự Án & Tự Động Lưu (Phase 6)
  const [projectId, setProjectId] = useState<string | null>(initialProjectId || null);
  const [projectTitle, setProjectTitle] = useState<string>('Dự Án Scratch Của Bé');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'unsaved'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentProjectIdRef = useRef<string | null>(initialProjectId || null);
  const projectTitleRef = useRef<string>(projectTitle);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Đồng bộ refs
  useEffect(() => {
    projectTitleRef.current = projectTitle;
  }, [projectTitle]);

  useEffect(() => {
    currentProjectIdRef.current = projectId;
  }, [projectId]);

  // Tham chiếu telemetry theo dõi vận hành thời gian thực cho Semantic Evaluator
  const variablesRef = useRef<Record<string, number>>({});
  const telemetryRef = useRef<ScratchTelemetry>({
    has_run: false,
    final_state: INITIAL_SPRITE_STATE,
    variables: {},
    actions: {
      total_steps: 0,
      total_turns: 0,
      messages_said: [],
      sounds_played: [],
      messages_broadcasted: [],
    },
  });

  // Tham chiếu để hủy vòng lặp ngay khi bấm nút Đỏ
  const isCancelledRef = useRef<boolean>(false);
  const isRunningRef = useRef<boolean>(false);
  const currentSpriteRef = useRef<SpriteState>(INITIAL_SPRITE_STATE);

  // Luôn đồng bộ currentSpriteRef với state
  useEffect(() => {
    currentSpriteRef.current = sprite;
  }, [sprite]);

  // Nạp kịch bản XML vào Blockly Workspace
  const loadWorkspaceXml = useCallback((xmlText: string) => {
    const ws = workspaceRef.current;
    if (!ws || !xmlText) return;
    try {
      ws.clear();
      const dom = Blockly.utils.xml.textToDom(xmlText);
      Blockly.Xml.domToWorkspace(dom, ws);
      Blockly.svgResize(ws);
    } catch (err) {
      console.warn('[ScratchStudio] Không thể nạp XML:', err);
    }
  }, []);

  // Tuần tự hóa toàn bộ cấu trúc dự án hiện tại
  const serializeCurrentProject = useCallback(() => {
    const ws = workspaceRef.current;
    if (!ws) return null;
    const dom = Blockly.Xml.workspaceToDom(ws);
    const blocklyXml = Blockly.Xml.domToText(dom);
    const allBlocks = ws.getAllBlocks();
    const blockDetails = allBlocks.map((b) => {
      const fieldValues: Record<string, any> = {};
      b.inputList.forEach((input) => {
        input.fieldRow.forEach((field) => {
          if (field.name) {
            fieldValues[field.name] = field.getValue();
          }
        });
      });
      return {
        id: b.id,
        type: b.type,
        fields: fieldValues,
        parentId: b.getParent()?.id || null,
      };
    });

    return {
      title: projectTitleRef.current,
      sprite: { ...currentSpriteRef.current },
      blocklyXml,
      blocks: blockDetails,
      telemetry: telemetryRef.current,
    };
  }, []);

  // Lưu dự án vào CSDL hoặc LocalStorage (thủ công hoặc tự động)
  const handleSaveProject = useCallback(async (isAuto = false) => {
    if (lesson) return; // Không lưu đè lên bài tập của khóa học
    const pData = serializeCurrentProject();
    if (!pData) return;

    setSaveStatus('saving');
    try {
      const token = localStorage.getItem('iqkids_auth_token');
      if (!token) {
        localStorage.setItem('iqkids_scratch_draft', JSON.stringify(pData));
        setSaveStatus('saved');
        setLastSavedTime(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
        return;
      }

      if (currentProjectIdRef.current) {
        const updated = await api.scratch.updateProject(currentProjectIdRef.current, {
          title: projectTitleRef.current,
          project_data: pData,
        });
        if (onProjectChange) onProjectChange(updated);
      } else {
        const created = await api.scratch.createProject({
          title: projectTitleRef.current,
          project_data: pData,
        });
        currentProjectIdRef.current = created.id;
        setProjectId(created.id);
        if (onProjectChange) onProjectChange(created);
      }

      setSaveStatus('saved');
      setLastSavedTime(new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }));
      if (!isAuto) {
        playSynthSound('victory');
        setStatusMessage('Đã lưu dự án Scratch thành công! 💾');
      }
    } catch (err: any) {
      console.error('[ScratchStudio] Lỗi lưu dự án:', err);
      setSaveStatus('unsaved');
      if (!isAuto) {
        setStatusMessage(`Lỗi lưu dự án: ${err.message || 'Vui lòng thử lại!'}`);
      }
    }
  }, [lesson, onProjectChange, serializeCurrentProject]);

  // Kích hoạt debounce autosave 3 giây
  const triggerAutosave = useCallback(() => {
    if (lesson) return;
    setSaveStatus('unsaved');
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      handleSaveProject(true);
    }, 3000);
  }, [handleSaveProject, lesson]);

  // Nạp dự án khi có initialProjectId
  useEffect(() => {
    if (!initialProjectId) return;
    api.scratch.getProject(initialProjectId).then((proj) => {
      setProjectId(proj.id);
      currentProjectIdRef.current = proj.id;
      setProjectTitle(proj.title);
      projectTitleRef.current = proj.title;
      let pData = proj.project_data;
      if (typeof pData === 'string') {
        try { pData = JSON.parse(pData); } catch (e) {}
      }
      if (pData?.sprite) {
        setSprite(pData.sprite);
      }
      if (pData?.blocklyXml) {
        loadWorkspaceXml(pData.blocklyXml);
      }
      setSaveStatus('saved');
    }).catch((err) => {
      console.error('[ScratchStudio] Lỗi tải dự án ban đầu:', err);
    });
  }, [initialProjectId, loadWorkspaceXml]);

  // Khởi tạo Blockly Workspace
  useEffect(() => {
    registerScratchBlocks();

    if (!blocklyDivRef.current) return;

    // Dispose workspace cũ nếu đã có
    if (workspaceRef.current) {
      workspaceRef.current.dispose();
      workspaceRef.current = null;
    }

    try {
      const ws = Blockly.inject(blocklyDivRef.current, {
        toolbox: SCRATCH_TOOLBOX_XML,
        trashcan: true,
        scrollbars: true,
        sounds: false,
        media: '',
        move: {
          scrollbars: {
            horizontal: true,
            vertical: true,
          },
          drag: true,
          wheel: true,
        },
        zoom: {
          controls: true,
          wheel: true,
          startScale: 0.9,
          maxScale: 2.0,
          minScale: 0.4,
          scaleSpeed: 1.2,
          pinch: true,
        },
        grid: {
          spacing: 24,
          length: 4,
          colour: '#CBD5E1',
          snap: true,
        },
        renderer: 'zelos',
      });

      workspaceRef.current = ws;

      // Nạp kịch bản mẫu ban đầu
      let starterXml = STARTER_FLAG_SCRIPT_XML;
      if (lesson?.start_scene_json) {
        try {
          const parsed = typeof lesson.start_scene_json === 'string' 
            ? JSON.parse(lesson.start_scene_json) 
            : lesson.start_scene_json;
          if (parsed.starter_xml) {
            starterXml = parsed.starter_xml;
          }
        } catch (e) {
          // fallback default starter
        }
      }

      try {
        const dom = Blockly.utils.xml.textToDom(starterXml);
        Blockly.Xml.domToWorkspace(dom, ws);
      } catch (err) {
        console.warn('[ScratchStudio] Không thể nạp starter xml:', err);
      }

      // Đăng ký bộ lắng nghe thay đổi để tự động lưu (debounced autosave)
      const changeListener = (e: any) => {
        // Bỏ qua UI events và viewport changes để không trigger save không cần thiết
        if (e.isUiEvent || e.type === Blockly.Events.VIEWPORT_CHANGE) return;
        // Cũng bỏ qua selected events
        if (e.type === Blockly.Events.SELECTED) return;
        triggerAutosave();
      };
      ws.addChangeListener(changeListener);

      // Keyboard Delete/Backspace để xóa block được chọn
      const handleKeyboardDelete = (e: KeyboardEvent) => {
        const activeEl = document.activeElement;
        if (activeEl && ['INPUT', 'TEXTAREA'].includes(activeEl.tagName)) return;
        if (e.key === 'Delete' || e.key === 'Backspace') {
          // Dùng Blockly.common.getSelected() để lấy block đang được chọn chuẩn Blockly API
          const selected = (Blockly as any).common?.getSelected?.() as Blockly.Block | null;
          if (selected && selected.workspace === ws) {
            e.preventDefault();
            selected.dispose(true);
          }
        }



      };
      window.addEventListener('keydown', handleKeyboardDelete);

      // Kích thước chuẩn ban đầu
      Blockly.svgResize(ws);

      // Xử lý ResizeObserver để Workspace luôn khít khung chứa
      const resizeObserver = new ResizeObserver(() => {
        if (ws) {
          Blockly.svgResize(ws);
        }
      });
      resizeObserver.observe(blocklyDivRef.current!);

      // Cleanup tất cả listeners và workspace
      return () => {
        ws.removeChangeListener(changeListener);
        window.removeEventListener('keydown', handleKeyboardDelete);
        resizeObserver.disconnect();
        if (workspaceRef.current) {
          workspaceRef.current.dispose();
          workspaceRef.current = null;
        }
      };
    } catch (e) {
      console.error('[ScratchStudio] Lỗi khởi tạo Blockly:', e);
    }
  }, [lesson, triggerAutosave]);

  // Dừng thực thi kịch bản
  const handleStop = () => {
    playSynthSound('click');
    setCelebrateTrigger(0);
    isCancelledRef.current = true;
    isRunningRef.current = false;
    setIsRunning(false);
    if (workspaceRef.current) {
      workspaceRef.current.highlightBlock(null);
    }
    if (monkeySpeechTimerRef.current) {
      clearTimeout(monkeySpeechTimerRef.current);
      monkeySpeechTimerRef.current = null;
    }
    setSprite((prev) => ({ ...prev, speechBubble: null }));
    setStatusMessage('Đã dừng kịch bản.');
  };

  // Đặt lại vị trí Chú Khỉ về ban đầu
  const handleResetStage = () => {
    handleStop();
    setSprite(INITIAL_SPRITE_STATE);
    telemetryRef.current = {
      has_run: false,
      final_state: INITIAL_SPRITE_STATE,
      actions: {
        total_steps: 0,
        total_turns: 0,
        messages_said: [],
        sounds_played: [],
      },
    };
    setStatusMessage('Đã đưa Chú Khỉ về tâm sân khấu (0, 0).');
  };

  // Kéo thả thay đổi vị trí xuất phát tùy ý của Chú Khỉ
  const handleSpritePositionChange = useCallback(
    (x: number, y: number, worldX?: number, worldY?: number) => {
      setSprite((prev) => ({
        ...prev,
        x,
        y,
        ...(worldX !== undefined ? { worldX } : {}),
        ...(worldY !== undefined ? { worldY } : {}),
      }));
      setStatusMessage(`📍 Điểm bắt đầu mới: X = ${x}, Y = ${y}`);
    },
    []
  );

  // Helper chờ theo mili giây có hỗ trợ hủy
  const waitMs = (ms: number): Promise<boolean> => {
    return new Promise((resolve) => {
      const start = Date.now();
      const interval = setInterval(() => {
        if (isCancelledRef.current) {
          clearInterval(interval);
          resolve(false);
        } else if (Date.now() - start >= ms) {
          clearInterval(interval);
          resolve(true);
        }
      }, 20);
    });
  };

  // Đánh giá điều kiện Boolean cho khối Nếu...Thì (Conditionals / Sensing)
  const evaluateCondition = (condBlock: Blockly.Block | null): boolean => {
    if (!condBlock) return false;
    const type = condBlock.type;
    if (type === 'scratch_touching_edge') {
      const s = currentSpriteRef.current;
      const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';
      const edgeX = isBackdrop ? 210 : 180;
      const edgeY = isBackdrop ? 150 : 130;
      return Math.abs(s.x) >= edgeX || Math.abs(s.y) >= edgeY;
    }
    if (type === 'scratch_touching_mouse') {
      return true;
    }
    return true;
  };

  // Bộ thực thi khối lệnh (Interpreter)
  const executeBlockChain = async (startBlock: Blockly.Block | null) => {
    let curr = startBlock;

    while (curr && !isCancelledRef.current) {
      const type = curr.type;
      const ws = workspaceRef.current;
      if (ws) {
        ws.highlightBlock(curr.id);
      }

      // 1. MOTION BLOCKS
      if (type === 'scratch_move_steps') {
        const steps = Number(curr.getFieldValue('STEPS')) || 10;
        telemetryRef.current.actions.total_steps += Math.abs(steps);

        const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';

        if (isBackdrop) {
          // ── CHẾ ĐỘ PHÔNG NỀN SCRATCH: 1 bước = 1 đơn vị Scratch pixel trên sân khấu 480x360 ──
          // Scratch: 0° = Lên, 90° = Phải, 180° = Xuống, 270° = Trái
          const rad = (currentSpriteRef.current.direction * Math.PI) / 180;
          const deltaX = steps * Math.sin(rad);
          const deltaY = steps * Math.cos(rad);

          const startX = currentSpriteRef.current.x;
          const startY = currentSpriteRef.current.y;
          const targetX = startX + deltaX;
          const targetY = startY + deltaY;

          // Lướt êm ái qua 8 sub-frames (~100ms) tạo cảm giác chuyển động mượt mà như Scratch thật
          const SUB_FRAMES = 8;
          const frameDelay = 12;

          for (let f = 1; f <= SUB_FRAMES; f++) {
            if (isCancelledRef.current) break;
            const progress = f / SUB_FRAMES;
            const curX = Number((startX + (targetX - startX) * progress).toFixed(1));
            const curY = Number((startY + (targetY - startY) * progress).toFixed(1));
            const clampedX = Math.max(-240, Math.min(240, curX));
            const clampedY = Math.max(-180, Math.min(180, curY));

            currentSpriteRef.current.x = clampedX;
            currentSpriteRef.current.y = clampedY;
            setSprite((prev) => ({
              ...prev,
              x: clampedX,
              y: clampedY,
            }));

            const cont = await waitMs(frameDelay);
            if (!cont) break;
          }
          playSynthSound('click');
        } else {
          // ── CHẾ ĐỘ BẢN ĐỒ 2D RPG (Địa hình ô gạch có kiểm tra va chạm) ──
          const absSteps = Math.abs(steps);
          const sign = Math.sign(steps) || 1;
          const rad = (currentSpriteRef.current.direction * Math.PI) / 180;
          const unitDx = sign * Math.sin(rad);
          const unitDy = sign * Math.cos(rad);
          const SUB_STEPS = 6;
          const subFrameDelay = 10;

          for (let s = 0; s < absSteps; s++) {
            if (isCancelledRef.current) break;

            const startX = currentSpriteRef.current.x;
            const startY = currentSpriteRef.current.y;
            const targetStepX = Math.round(startX + unitDx);
            const targetStepY = Math.round(startY + unitDy);

            const colCheck = checkTileCollision(
              targetStepX,
              targetStepY,
              mapModeRef.current,
              decorationsRef.current,
              MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
            );

            if (colCheck.blocked) {
              playSynthSound('incorrect');
              triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'vật cản'} rồi!`);
              break;
            }

            for (let sub = 1; sub <= SUB_STEPS; sub++) {
              if (isCancelledRef.current) break;
              const progress = sub / SUB_STEPS;
              const isLastSub = sub === SUB_STEPS;

              const nextX = isLastSub
                ? targetStepX
                : Number((startX + (targetStepX - startX) * progress).toFixed(2));
              const nextY = isLastSub
                ? targetStepY
                : Number((startY + (targetStepY - startY) * progress).toFixed(2));

              const clampedX = Math.max(-1000, Math.min(1000, nextX));
              const clampedY = Math.max(-1000, Math.min(1000, nextY));

              currentSpriteRef.current.x = clampedX;
              currentSpriteRef.current.y = clampedY;

              setSprite((prev) => ({
                ...prev,
                x: clampedX,
                y: clampedY,
              }));

              const cont = await waitMs(subFrameDelay);
              if (!cont) break;
            }

            if (s % 3 === 0 || s === absSteps - 1) {
              playSynthSound('click');
            }
          }
        }
      } else if (type === 'scratch_turn_right') {
        const deg = Number(curr.getFieldValue('DEGREES')) || 15;
        telemetryRef.current.actions.total_turns += deg;
        setSprite((prev) => ({
          ...prev,
          direction: (prev.direction + deg) % 360,
        }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_turn_left') {
        const deg = Number(curr.getFieldValue('DEGREES')) || 15;
        telemetryRef.current.actions.total_turns += deg;
        setSprite((prev) => ({
          ...prev,
          direction: (prev.direction - deg + 360) % 360,
        }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_goto_xy') {
        const targetX = Number(curr.getFieldValue('X')) || 0;
        const targetY = Number(curr.getFieldValue('Y')) || 0;
        const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';

        if (isBackdrop) {
          const clampedX = Math.max(-240, Math.min(240, targetX));
          const clampedY = Math.max(-180, Math.min(180, targetY));
          const startX = currentSpriteRef.current.x;
          const startY = currentSpriteRef.current.y;
          const dist = Math.hypot(clampedX - startX, clampedY - startY);

          if (dist < 2) {
            currentSpriteRef.current.x = clampedX;
            currentSpriteRef.current.y = clampedY;
            setSprite((prev) => ({ ...prev, x: clampedX, y: clampedY }));
            playSynthSound('click');
            await waitMs(100);
          } else {
            const stepsCount = Math.max(8, Math.min(24, Math.ceil(dist / 15)));
            const stepDelay = 12;
            for (let i = 1; i <= stepsCount; i++) {
              if (isCancelledRef.current) break;
              const t = i / stepsCount;
              const curX = Number((startX + (clampedX - startX) * t).toFixed(1));
              const curY = Number((startY + (clampedY - startY) * t).toFixed(1));
              currentSpriteRef.current.x = curX;
              currentSpriteRef.current.y = curY;
              setSprite((prev) => ({ ...prev, x: curX, y: curY }));
              if (i % 6 === 0 || i === stepsCount) playSynthSound('click');
              const cont = await waitMs(stepDelay);
              if (!cont) break;
            }
          }
        } else {
          const startX = currentSpriteRef.current.x;
          const startY = currentSpriteRef.current.y;
          const dist = Math.hypot(targetX - startX, targetY - startY);

          if (dist < 0.2) {
            currentSpriteRef.current.x = targetX;
            currentSpriteRef.current.y = targetY;
            setSprite((prev) => ({ ...prev, x: targetX, y: targetY }));
            playSynthSound('click');
            await waitMs(100);
          } else {
            const stepsCount = Math.max(12, Math.min(45, Math.ceil(dist * 6)));
            const stepDelay = 10;
            for (let i = 1; i <= stepsCount; i++) {
              if (isCancelledRef.current) break;
              const t = i / stepsCount;
              const isLast = i === stepsCount;
              const curX = isLast ? targetX : Number((startX + (targetX - startX) * t).toFixed(2));
              const curY = isLast ? targetY : Number((startY + (targetY - startY) * t).toFixed(2));

              const colCheck = checkTileCollision(
                curX,
                curY,
                mapModeRef.current,
                decorationsRef.current,
                MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
              );
              if (colCheck.blocked) {
                playSynthSound('incorrect');
                triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'vật cản'} rồi!`);
                break;
              }

              currentSpriteRef.current.x = curX;
              currentSpriteRef.current.y = curY;
              setSprite((prev) => ({ ...prev, x: curX, y: curY }));
              if (i % 10 === 0 || isLast) playSynthSound('click');
              const cont = await waitMs(stepDelay);
              if (!cont) break;
            }
          }
        }
      } else if (type === 'scratch_point_direction') {
        const dir = Number(curr.getFieldValue('DIRECTION')) || 90;
        setSprite((prev) => ({ ...prev, direction: dir }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_change_x_by') {
        const dx = Number(curr.getFieldValue('DX')) || 10;
        telemetryRef.current.actions.total_steps += Math.abs(dx);
        const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';

        if (isBackdrop) {
          const startX = currentSpriteRef.current.x;
          const targetX = Math.max(-240, Math.min(240, startX + dx));
          const SUB_FRAMES = 6;
          for (let f = 1; f <= SUB_FRAMES; f++) {
            if (isCancelledRef.current) break;
            const t = f / SUB_FRAMES;
            const curX = Number((startX + (targetX - startX) * t).toFixed(1));
            currentSpriteRef.current.x = curX;
            setSprite((prev) => ({ ...prev, x: curX }));
            const cont = await waitMs(12);
            if (!cont) break;
          }
          playSynthSound('click');
        } else {
          const absDx = Math.abs(dx);
          const sign = Math.sign(dx) || 1;
          const SUB_STEPS = 6;
          const subFrameDelay = 10;

          for (let s = 0; s < absDx; s++) {
            if (isCancelledRef.current) break;

            const startX = currentSpriteRef.current.x;
            const targetStepX = Math.round(startX + sign);
            const curY = currentSpriteRef.current.y;

            const colCheck = checkTileCollision(
              targetStepX,
              curY,
              mapModeRef.current,
              decorationsRef.current,
              MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
            );
            if (colCheck.blocked) {
              playSynthSound('incorrect');
              triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'vật cản'} rồi!`);
              break;
            }

            for (let sub = 1; sub <= SUB_STEPS; sub++) {
              if (isCancelledRef.current) break;
              const progress = sub / SUB_STEPS;
              const isLastSub = sub === SUB_STEPS;
              const nextX = isLastSub
                ? targetStepX
                : Number((startX + (targetStepX - startX) * progress).toFixed(2));
              const clampedX = Math.max(-1000, Math.min(1000, nextX));

              currentSpriteRef.current.x = clampedX;
              setSprite((prev) => ({
                ...prev,
                x: clampedX,
              }));
              const cont = await waitMs(subFrameDelay);
              if (!cont) break;
            }

            if (s % 3 === 0 || s === absDx - 1) {
              playSynthSound('click');
            }
          }
        }
      } else if (type === 'scratch_change_y_by') {
        const dy = Number(curr.getFieldValue('DY')) || 10;
        telemetryRef.current.actions.total_steps += Math.abs(dy);
        const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';

        if (isBackdrop) {
          const startY = currentSpriteRef.current.y;
          const targetY = Math.max(-180, Math.min(180, startY + dy));
          const SUB_FRAMES = 6;
          for (let f = 1; f <= SUB_FRAMES; f++) {
            if (isCancelledRef.current) break;
            const t = f / SUB_FRAMES;
            const curY = Number((startY + (targetY - startY) * t).toFixed(1));
            currentSpriteRef.current.y = curY;
            setSprite((prev) => ({ ...prev, y: curY }));
            const cont = await waitMs(12);
            if (!cont) break;
          }
          playSynthSound('click');
        } else {
          const absDy = Math.abs(dy);
          const sign = Math.sign(dy) || 1;
          const SUB_STEPS = 6;
          const subFrameDelay = 10;

          for (let s = 0; s < absDy; s++) {
            if (isCancelledRef.current) break;

            const curX = currentSpriteRef.current.x;
            const startY = currentSpriteRef.current.y;
            const targetStepY = Math.round(startY + sign);

            const colCheck = checkTileCollision(
              curX,
              targetStepY,
              mapModeRef.current,
              decorationsRef.current,
              MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
            );
            if (colCheck.blocked) {
              playSynthSound('incorrect');
              triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'vật cản'} rồi!`);
              break;
            }

            for (let sub = 1; sub <= SUB_STEPS; sub++) {
              if (isCancelledRef.current) break;
              const progress = sub / SUB_STEPS;
              const isLastSub = sub === SUB_STEPS;
              const nextY = isLastSub
                ? targetStepY
                : Number((startY + (targetStepY - startY) * progress).toFixed(2));
              const clampedY = Math.max(-1000, Math.min(1000, nextY));

              currentSpriteRef.current.y = clampedY;
              setSprite((prev) => ({
                ...prev,
                y: clampedY,
              }));
              const cont = await waitMs(subFrameDelay);
              if (!cont) break;
            }

            if (s % 3 === 0 || s === absDy - 1) {
              playSynthSound('click');
            }
          }
        }
      } else if (type === 'scratch_bounce_on_edge') {
        const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';
        const edgeX = isBackdrop ? 210 : 990;
        const edgeY = isBackdrop ? 150 : 990;

        setSprite((prev) => {
          let newDir = prev.direction;
          if (Math.abs(prev.x) >= edgeX) {
            newDir = (360 - newDir) % 360;
          }
          if (Math.abs(prev.y) >= edgeY) {
            newDir = (180 - newDir + 360) % 360;
          }
          return { ...prev, direction: newDir };
        });
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      }

      // 2. LOOKS BLOCKS
      else if (type === 'scratch_say_for_secs') {
        const msg = String(curr.getFieldValue('MESSAGE') || 'Xin chào!');
        telemetryRef.current.actions.messages_said.push(msg);
        const secs = Number(curr.getFieldValue('SECS')) || 2;
        setSprite((prev) => ({
          ...prev,
          speechBubble: { text: msg, type: 'say' },
        }));
        playSynthSound('powerup');
        const cont = await waitMs(secs * 1000);
        setSprite((prev) => ({ ...prev, speechBubble: null }));
        if (!cont) break;
      } else if (type === 'scratch_say') {
        const msg = String(curr.getFieldValue('MESSAGE') || 'Xin chào!');
        telemetryRef.current.actions.messages_said.push(msg);
        setSprite((prev) => ({
          ...prev,
          speechBubble: { text: msg, type: 'say' },
        }));
        playSynthSound('powerup');
        const cont = await waitMs(300);
        if (!cont) break;
      } else if (type === 'scratch_change_size_by') {
        const delta = Number(curr.getFieldValue('CHANGE')) || 10;
        setSprite((prev) => ({
          ...prev,
          size: Math.max(20, Math.min(300, prev.size + delta)),
        }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_set_size_to') {
        const sz = Number(curr.getFieldValue('SIZE')) || 100;
        setSprite((prev) => ({
          ...prev,
          size: Math.max(20, Math.min(300, sz)),
        }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_show') {
        setSprite((prev) => ({ ...prev, visible: true }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_hide') {
        setSprite((prev) => ({ ...prev, visible: false }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      }

      // 3. SOUND BLOCKS
      else if (type === 'scratch_play_sound_meow') {
        telemetryRef.current.actions.sounds_played.push('meow');
        playSynthSound('meow');
        const cont = await waitMs(500);
        if (!cont) break;
      } else if (type === 'scratch_play_drum') {
        const beats = Math.max(1, Math.min(20, Math.round(Number(curr.getFieldValue('DRUM')) || 1)));
        const secs = Math.max(0.05, Number(curr.getFieldValue('SECS')) || 0.25);
        for (let b = 0; b < beats && !isCancelledRef.current; b++) {
          telemetryRef.current.actions.sounds_played.push('drum');
          playSynthSound('drum');
          const cont = await waitMs(secs * 1000);
          if (!cont) break;
        }
      }

      // 4. CONTROL BLOCKS
      else if (type === 'scratch_wait_secs') {
        const secs = Number(curr.getFieldValue('SECS')) || 1;
        const cont = await waitMs(secs * 1000);
        if (!cont) break;
      } else if (type === 'scratch_repeat') {
        const times = Number(curr.getFieldValue('TIMES')) || 10;
        const subBlock = curr.getInputTargetBlock('SUBSTACK');
        for (let i = 0; i < times && !isCancelledRef.current; i++) {
          if (subBlock) {
            await executeBlockChain(subBlock);
          }
        }
      } else if (type === 'scratch_forever') {
        const subBlock = curr.getInputTargetBlock('SUBSTACK');
        while (!isCancelledRef.current) {
          if (subBlock) {
            await executeBlockChain(subBlock);
          } else {
            await waitMs(100);
          }
        }
      } else if (type === 'scratch_if') {
        const condBlock = curr.getInputTargetBlock('CONDITION');
        const isTrue = evaluateCondition(condBlock);
        if (isTrue) {
          const subBlock = curr.getInputTargetBlock('SUBSTACK');
          if (subBlock) {
            await executeBlockChain(subBlock);
          }
        }
      } else if (type === 'scratch_if_else') {
        const condBlock = curr.getInputTargetBlock('CONDITION');
        const isTrue = evaluateCondition(condBlock);
        if (isTrue) {
          const subBlock = curr.getInputTargetBlock('SUBSTACK');
          if (subBlock) {
            await executeBlockChain(subBlock);
          }
        } else {
          const elseSubBlock = curr.getInputTargetBlock('ELSE_SUBSTACK');
          if (elseSubBlock) {
            await executeBlockChain(elseSubBlock);
          }
        }
      }

      // 5. VARIABLES BLOCKS
      else if (type === 'scratch_set_variable_to') {
        const varName = String(curr.getFieldValue('VAR') || 'điểm');
        const val = Number(curr.getFieldValue('VALUE')) || 0;
        variablesRef.current[varName] = val;
        if (!telemetryRef.current.variables) telemetryRef.current.variables = {};
        telemetryRef.current.variables[varName] = val;
        setStatusMessage(`🔢 Biến [${varName}] = ${val}`);
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_change_variable_by') {
        const varName = String(curr.getFieldValue('VAR') || 'điểm');
        const delta = Number(curr.getFieldValue('CHANGE')) || 1;
        const cur = variablesRef.current[varName] || 0;
        const newVal = cur + delta;
        variablesRef.current[varName] = newVal;
        if (!telemetryRef.current.variables) telemetryRef.current.variables = {};
        telemetryRef.current.variables[varName] = newVal;
        setStatusMessage(`🔢 Biến [${varName}] = ${newVal}`);
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      }

      // 6. BROADCAST BLOCKS
      else if (type === 'scratch_broadcast_message') {
        const msg = String(curr.getFieldValue('MESSAGE') || 'thông_báo_1');
        if (!telemetryRef.current.actions.messages_broadcasted) {
          telemetryRef.current.actions.messages_broadcasted = [];
        }
        telemetryRef.current.actions.messages_broadcasted.push(msg);
        setStatusMessage(`📢 Đã phát tin: "${msg}"`);
        playSynthSound('powerup');
        // Kích hoạt các khối scratch_when_receive_message phù hợp
        const ws = workspaceRef.current;
        if (ws) {
          const receiveBlocks = ws.getAllBlocks().filter(
            (b) => b.type === 'scratch_when_receive_message' && b.getFieldValue('MESSAGE') === msg && !b.getParent()
          );
          for (const rb of receiveBlocks) {
            executeBlockChain(rb.getNextBlock());
          }
        }
        const cont = await waitMs(200);
        if (!cont) break;
      }

      // Tiến tới khối tiếp theo được gắn bên dưới
      curr = curr.getNextBlock();
    }

    if (workspaceRef.current) {
      workspaceRef.current.highlightBlock(null);
    }
  };

  // Khởi động chạy kịch bản khi bấm Cờ Xanh
  const handleRun = async () => {
    // Mở khóa AudioContext ngay trong gesture handler của user
    getAudioContext();

    if (isRunning) {
      handleStop();
      return;
    }

    const ws = workspaceRef.current;
    if (!ws) return;

    // Tìm tất cả các khối Mũ "Khi bấm cờ xanh"
    const allBlocks = ws.getAllBlocks();
    const flagBlocks = allBlocks.filter(
      (b) => b.type === 'scratch_when_flag_clicked' && !b.getParent()
    );

    if (flagBlocks.length === 0) {
      const hintMsg = 'Bé ơi, hãy kéo khối "khi bấm cờ xanh ⛳" vào vùng làm việc nhé!';
      setStatusMessage(`💡 ${hintMsg}`);
      playSynthSound('incorrect');
      monkeySpeak(hintMsg, 3500, 'warning');
      return;
    }

    isCancelledRef.current = false;
    isRunningRef.current = true;
    setIsRunning(true);
    setCelebrateTrigger(0);
    // Đánh dấu đã chạy kịch bản
    telemetryRef.current.has_run = true;
    setStatusMessage('Đang thực thi kịch bản Scratch...');
    playSynthSound('powerup');

    try {
      // Chạy song song tất cả các nhánh có gắn cờ xanh
      await Promise.all(
        flagBlocks.map((fb) => executeBlockChain(fb.getNextBlock()))
      );
      if (!isCancelledRef.current) {
        setStatusMessage('Hoàn thành kịch bản xuất sắc!');
        playSynthSound('victory');
        triggerCelebrate();
      }
    } catch (err) {
      console.error('[ScratchStudio] Lỗi khi chạy kịch bản:', err);
    } finally {
      setIsRunning(false);
      isRunningRef.current = false;
      telemetryRef.current.final_state = { ...currentSpriteRef.current };
      if (workspaceRef.current) {
        workspaceRef.current.highlightBlock(null);
      }
    }
  };

  // Xử lý khi bấm vào chú Khỉ trên Sân Khấu
  const handleSpriteClick = async () => {
    // Mở khóa AudioContext ngay trong click event
    getAudioContext();

    if (isRunning) return;
    const ws = workspaceRef.current;
    if (!ws) return;

    const spriteClickedBlocks = ws
      .getAllBlocks()
      .filter((b) => b.type === 'scratch_when_sprite_clicked' && !b.getParent());

    telemetryRef.current.has_run = true;

    if (spriteClickedBlocks.length > 0) {
      isCancelledRef.current = false;
      isRunningRef.current = true;
      setIsRunning(true);
      setCelebrateTrigger(0);
      playSynthSound('powerup');

      try {
        await Promise.all(
          spriteClickedBlocks.map((b) => executeBlockChain(b.getNextBlock()))
        );
        if (!isCancelledRef.current) {
          playSynthSound('victory');
          triggerCelebrate();
        }
      } finally {
        setIsRunning(false);
        isRunningRef.current = false;
        telemetryRef.current.final_state = { ...currentSpriteRef.current };
      }
    } else {
      // Mặc định chào vui nhộn và rung nhẹ nếu không có khối gắn
      telemetryRef.current.actions.sounds_played.push('meow');
      telemetryRef.current.actions.messages_said.push('Khỉ con chào bạn! 🐒 Cùng lập trình nào!');
      telemetryRef.current.final_state = { ...currentSpriteRef.current };
      playSynthSound('powerup');
      monkeySpeak('Khỉ con chào bạn! 🐒 Cùng lập trình nào!', 2500, 'say');
    }
  };

  // Lắng nghe sự kiện bàn phím cho các khối "khi bấm phím"
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) return;
      const ws = workspaceRef.current;
      if (!ws) return;

      const keyBlocks = ws.getAllBlocks().filter(
        (b) => b.type === 'scratch_when_key_pressed' && !b.getParent()
      );

      for (const kb of keyBlocks) {
        const opt = kb.getFieldValue('KEY_OPTION');
        let match = false;
        if (opt === 'any') match = true;
        else if (opt === 'space' && e.code === 'Space') match = true;
        else if (opt === e.key || opt === e.code) match = true;

        if (match) {
          getAudioContext();
          telemetryRef.current.has_run = true;
          executeBlockChain(kb.getNextBlock());
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Trích xuất cấu trúc mã khối và telemetry để nộp bài
  const handleExtractAndSubmit = () => {
    const ws = workspaceRef.current;
    if (!ws) return;

    const allBlocks = ws.getAllBlocks();
    // 1. Lấy danh sách các khối theo thứ tự thực thi từ khối Mũ (Flag, Sprite click, Key press, Message)
    const hatBlock = allBlocks.find(
      (b) => b.type.startsWith('scratch_when_') && !b.getParent()
    );

    const sequence: string[] = [];
    let curr: Blockly.Block | null = hatBlock || null;

    while (curr) {
      sequence.push(curr.type);
      curr = curr.getNextBlock();
    }

    if (sequence.length === 0) {
      // Lấy toàn bộ các khối nếu không có khối Mũ
      allBlocks.forEach((b) => sequence.push(b.type));
    }

    // 2. Thu thập chi tiết AST và tham số cấu hình của từng khối
    const blockDetails = allBlocks.map((b) => {
      const fieldValues: Record<string, any> = {};
      b.inputList.forEach((input) => {
        input.fieldRow.forEach((field) => {
          if (field.name) {
            fieldValues[field.name] = field.getValue();
          }
        });
      });
      return {
        id: b.id,
        type: b.type,
        fields: fieldValues,
        parentId: b.getParent()?.id || null,
      };
    });

    // Cập nhật trạng thái cuối cùng và biến số
    telemetryRef.current.final_state = { ...currentSpriteRef.current };
    telemetryRef.current.variables = { ...variablesRef.current };

    // 3. Payload giàu ngữ nghĩa cho Semantic Evaluator
    const richPayload = {
      engine: 'scratch_studio',
      sequence,
      blocks: blockDetails,
      telemetry: telemetryRef.current,
    };

    playSynthSound('victory');
    triggerCelebrate();
    if (onLessonComplete) {
      onLessonComplete(richPayload);
    }
  };

  // Xuất file MIT Scratch 3.0 (.sb3 package)
  const handleExportSb3 = async () => {
    try {
      const pData = serializeCurrentProject();
      if (!pData) return;
      const blob = await api.scratch.exportSb3(
        {
          title: projectTitle,
          project_data: pData,
        },
        projectId || undefined,
      );

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle = projectTitle.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF]/g, '_') || 'du_an_scratch';
      a.download = `${safeTitle}.sb3`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      playSynthSound('victory');
      setStatusMessage('Đã tải xuống gói MIT Scratch 3.0 (.sb3) thành công! 📦');
    } catch (err: any) {
      setStatusMessage(`Lỗi xuất .sb3: ${err.message || 'Thử lại sau'}`);
    }
  };

  // Xuất file JSON cấu trúc Scratch Studio
  const handleExportJson = () => {
    try {
      const pData = serializeCurrentProject();
      if (!pData) return;
      const blob = new Blob([JSON.stringify(pData, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeTitle = projectTitle.replace(/[^a-zA-Z0-9_\-\u00C0-\u024F\u1E00-\u1EFF]/g, '_') || 'du_an_scratch';
      a.download = `${safeTitle}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      playSynthSound('victory');
      setStatusMessage('Đã xuất file cấu trúc Scratch Studio (.json)!');
    } catch (err: any) {
      setStatusMessage(`Lỗi xuất JSON: ${err.message || 'Thử lại sau'}`);
    }
  };

  // Nhập file từ máy tính (.sb3 hoặc .json)
  const handleFileImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      if (file.name.endsWith('.sb3')) {
        const res = await api.scratch.importSb3(file, true);
        if (res.project) {
          if (res.project.title) {
            setProjectTitle(res.project.title);
            projectTitleRef.current = res.project.title;
          }
          if (res.project.sprite) {
            setSprite((prev) => ({ ...prev, ...res.project.sprite }));
          }
          if (res.project.blocklyXml) {
            loadWorkspaceXml(res.project.blocklyXml);
          }
          if (res.saved_project_id) {
            setProjectId(res.saved_project_id);
            currentProjectIdRef.current = res.saved_project_id;
          }
        }
        playSynthSound('victory');
        setStatusMessage('Đã nhập và mở file Scratch 3.0 (.sb3) thành công!');
      } else if (file.name.endsWith('.json')) {
        const text = await file.text();
        const parsed = JSON.parse(text);
        if (parsed.title) {
          setProjectTitle(parsed.title);
          projectTitleRef.current = parsed.title;
        }
        if (parsed.sprite) {
          setSprite((prev) => ({ ...prev, ...parsed.sprite }));
        }
        if (parsed.blocklyXml) {
          loadWorkspaceXml(parsed.blocklyXml);
        }
        playSynthSound('victory');
        setStatusMessage('Đã nhập cấu trúc dự án JSON thành công!');
      }
    } catch (err: any) {
      setStatusMessage(`Lỗi nhập file: ${err.message || 'Định dạng không hợp lệ'}`);
    } finally {
      if (e.target) e.target.value = '';
    }
  };

  // Nhân bản dự án hiện tại
  const handleDuplicate = async () => {
    if (!projectId) {
      // Nếu chưa lưu, lưu trước rồi nhân bản
      await handleSaveProject(false);
    }
    if (!currentProjectIdRef.current) return;
    try {
      const dup = await api.scratch.duplicateProject(currentProjectIdRef.current);
      setProjectId(dup.id);
      currentProjectIdRef.current = dup.id;
      setProjectTitle(dup.title);
      projectTitleRef.current = dup.title;
      if (onProjectChange) onProjectChange(dup);
      playSynthSound('victory');
      setStatusMessage(`Đã nhân bản thành công: "${dup.title}"!`);
    } catch (err: any) {
      setStatusMessage(`Lỗi nhân bản: ${err.message || 'Thử lại sau'}`);
    }
  };

  return (
    <div className="flex flex-col gap-3.5 text-left w-full font-sans">
      {/* 1. Thanh Tiêu Đề Điều Khiển & Quản Lý Dự Án Chuẩn Ảnh Mẫu */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 md:p-4 rounded-3xl border border-slate-200/90 shadow-sm">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 transition-all cursor-pointer border border-slate-200 shadow-xs"
              title="Quay lại danh sách"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-indigo-50 border border-indigo-200/80 flex items-center justify-center shadow-xs select-none shrink-0 overflow-hidden" title="Nhân vật bài học">
              {sprite.costume && sprite.costume !== 'monkey' ? (
                <CharacterSprite theme={sprite.costume} size={30} />
              ) : (
                <Mascot pose="cheer" size={40} style={{ imageRendering: 'pixelated' }} />
              )}
            </div>
            <div>
              {lesson ? (
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-black text-slate-800">{lesson.title}</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-200 uppercase tracking-wide">
                      Bài Học Scratch
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 line-clamp-1">{lesson.content}</p>
                </div>
              ) : (
                <div className="flex flex-col">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={projectTitle}
                      onChange={(e) => {
                        setProjectTitle(e.target.value);
                        projectTitleRef.current = e.target.value;
                        triggerAutosave();
                      }}
                      placeholder="Đặt tên dự án Scratch..."
                      className="font-black text-base md:text-lg text-slate-800 bg-transparent hover:bg-slate-50 focus:bg-slate-50 px-2 py-0.5 rounded-lg outline-none transition-all w-48 sm:w-64"
                    />

                    {saveStatus === 'saving' && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-1 rounded-full border border-amber-200 animate-pulse">
                        <Loader2 className="w-3 h-3 animate-spin text-amber-600" />
                        <span>Đang lưu...</span>
                      </span>
                    )}
                    {saveStatus === 'saved' && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 shadow-2xs">
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Đã lưu {lastSavedTime ? `(${lastSavedTime})` : ''}</span>
                      </span>
                    )}
                    {saveStatus === 'unsaved' && (
                      <span className="flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                        Chưa lưu
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-medium text-slate-400 px-2">
                    Tự động lưu sau 3s • Chuẩn MIT Scratch 3.0 (.sb3)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Cụm Nút Hành Động Bên Phải Chuẩn Mẫu */}
        <div className="flex flex-wrap items-center gap-2 md:gap-2.5">
          {/* Nút lưu thủ công */}
          {!lesson && (
            <button
              onClick={() => handleSaveProject(false)}
              disabled={saveStatus === 'saving'}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-extrabold text-xs transition-all cursor-pointer shadow-xs"
              title="Lưu dự án ngay lập tức"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu Dự Án</span>
            </button>
          )}

          {/* Nút nhân bản */}
          {!lesson && projectId && (
            <button
              onClick={handleDuplicate}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
              title="Tạo bản sao từ dự án này"
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Nhân Bản</span>
            </button>
          )}

          {/* Nút xuất .sb3 */}
          <button
            onClick={handleExportSb3}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
            title="Tải về file dự án .sb3 chuẩn Scratch 3.0"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Xuất .sb3</span>
          </button>

          {/* Nút xuất JSON */}
          <button
            onClick={handleExportJson}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
            title="Lưu cấu trúc dạng tệp .json"
          >
            <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Lưu JSON</span>
          </button>

          {/* Nút nhập file */}
          <label
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
            title="Tải lên tệp .sb3 hoặc .json từ máy tính"
          >
            <Upload className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Mở File</span>
            <input
              type="file"
              accept=".sb3,.json"
              onChange={handleFileImport}
              className="hidden"
            />
          </label>

          {/* Nút chạy kịch bản chính */}
          <button
            onClick={handleRun}
            disabled={isRunning}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-white font-extrabold text-xs shadow-md transition-all cursor-pointer ${
              isRunning
                ? 'bg-emerald-600 opacity-80 animate-pulse'
                : 'bg-gradient-to-r from-emerald-500 to-green-600 hover:from-emerald-600 hover:to-green-700 active:scale-95'
            }`}
            title="Kích hoạt khối 'Khi bấm cờ xanh'"
          >
            <Play className="w-4 h-4 fill-white" />
            <span>Chạy Cờ Xanh</span>
          </button>

          {/* Nút dừng */}
          <button
            onClick={handleStop}
            className="p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200 transition-all cursor-pointer shadow-2xs active:scale-95"
            title="Dừng toàn bộ chuyển động ngay lập tức"
          >
            <Square className="w-4 h-4 fill-rose-600" />
          </button>

          {/* Nút Nộp Bài nếu là Lesson */}
          {lesson && onLessonComplete && (
            <button
              onClick={handleExtractAndSubmit}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-extrabold text-xs transition-all shadow-sm cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Nộp Bài (+{lesson.xp_reward || 100} XP)</span>
            </button>
          )}

          {/* Nút Làm lại sân khấu */}
          {!lesson && (
            <button
              onClick={handleResetStage}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-extrabold text-xs transition-colors cursor-pointer border border-slate-300 shadow-2xs"
              title="Đặt lại Chú Khỉ về tâm sân khấu"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Làm Lại</span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Dải Thông Báo Toast Banner Tím Nhạt Chuẩn Mẫu */}
      {statusMessage && (
        <div className="px-4 py-2.5 bg-indigo-50/90 border border-indigo-100 rounded-2xl text-xs font-bold text-indigo-950 flex items-center justify-between shadow-2xs">
          <div className="flex items-center gap-2">
            <Mascot pose="idea" size={24} />
            <span>{statusMessage}</span>
          </div>
          <button
            onClick={() => setStatusMessage(null)}
            className="text-indigo-400 hover:text-indigo-700 cursor-pointer font-bold text-sm"
          >
            ×
          </button>
        </div>
      )}

      {/* Mobile Segmented Switcher for Workspace vs Stage */}
      <div className="lg:hidden flex items-center bg-white p-1 rounded-2xl border border-slate-200 shadow-2xs">
        <button
          type="button"
          onClick={() => handleSwitchMobileTab('workspace')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileStudioTab === 'workspace'
              ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Code2 className="w-4 h-4" />
          <span>Khối Lệnh (Code)</span>
        </button>
        <button
          type="button"
          onClick={() => handleSwitchMobileTab('stage')}
          className={`flex-1 py-2.5 rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileStudioTab === 'stage'
              ? 'bg-gradient-to-r from-indigo-600 to-purple-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Play className="w-4 h-4" />
          <span>Sân Khấu (Stage)</span>
        </button>
      </div>

      {/* 3. Khung Làm Việc Chính: Chia Cột Workspace (Trái) & Sân Khấu (Phải) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Cột Trái / Giữa: Blockly Workspace (7 hoặc 8 cột trên màn lớn) */}
        <div className={`lg:col-span-7 xl:col-span-8 rounded-3xl border border-indigo-900/60 shadow-md overflow-hidden flex flex-col h-[540px] ${
          mobileStudioTab === 'workspace' ? 'flex' : 'hidden lg:flex'
        }`}
          style={{
            background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)',
          }}
        >
          {/* Header Khu Vực Lập Trình Chuẩn Mẫu */}
          <div
            className="flex items-center justify-between px-4 py-2.5 border-b text-xs font-bold"
            style={{
              background: 'rgba(99,102,241,0.2)',
              borderColor: 'rgba(99,102,241,0.3)',
            }}
          >
            <div className="flex items-center gap-2 text-indigo-200">
              <Code2 className="w-4 h-4 text-indigo-400" />
              <span className="font-extrabold tracking-wide">KHU VỰC LẬP TRÌNH</span>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-[10px] text-indigo-300/80 font-mono hidden sm:block">
                Del = xóa • Snap = bật • Zoom = Ctrl+Scroll
              </span>
            </div>
          </div>

          {/* Container chứa Blockly SVG */}
          <div className="relative w-full flex-1 min-h-[480px] overflow-hidden bg-white">
            <div
              ref={blocklyDivRef}
              className="absolute inset-0 w-full h-full"
            />
          </div>
        </div>

        {/* Cột Phải: Sân Khấu 480x360 (5 hoặc 4 cột) */}
        <div className={`lg:col-span-5 xl:col-span-4 flex flex-col gap-4 ${
          mobileStudioTab === 'stage' ? 'flex' : 'hidden lg:flex'
        }`}>
          <ScratchStage
            sprite={sprite}
            isRunning={isRunning}
            onRun={handleRun}
            onStop={handleStop}
            onReset={handleResetStage}
            onSpriteClick={handleSpriteClick}
            onSpritePositionChange={handleSpritePositionChange}
            showGrid={showGrid}
            onToggleGrid={() => setShowGrid(!showGrid)}
            mapMode={mapMode}
            onMapModeChange={setMapMode}
            presetIndex={presetIndex}
            onSelectPreset={handleSelectPreset}
            selectedStageId={selectedStageId}
            selectedBackground={selectedBackground}
            onSelectStage={handleSelectStage}
            decorations={decorations}
            toastMessage={toastMessage}
            triggerCelebrate={celebrateTrigger}
          />

          {/* Hướng dẫn nhanh cho bé */}
          <div className="bg-white rounded-2xl p-4 border border-slate-200/80 text-xs text-slate-600 shadow-2xs">
            <div className="flex items-center gap-2 font-bold text-slate-800 mb-2">
              <PixelIcon name="trophy-gold" size={18} />
              <span>Bí kíp lập trình Scratch</span>
            </div>
            <ul className="list-disc list-inside space-y-1.5 text-slate-500 text-[11px] leading-relaxed">
              <li>Mỗi kịch bản bắt đầu bằng khối <strong className="text-amber-600">khi bấm cờ xanh</strong></li>
              <li>Thử nối khối <strong className="text-blue-600">di chuyển 10 bước</strong> và <strong className="text-purple-600">nói Xin chào</strong></li>
              <li>Bấm vào hình Chú Khỉ trên Sân Khấu để tương tác trực tiếp!</li>
              <li>Bật <strong className="text-indigo-600">Lưới X-Y</strong> để xem vị trí tọa độ của Chú Khỉ con.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* 4. Dải Banner Chân Trang Chuẩn Mẫu */}
      <div className="mt-1 bg-amber-50/80 border border-amber-200/70 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs text-amber-900 font-bold shadow-2xs">
        <div className="flex items-center gap-2">
          <PixelIcon name="trophy-gold" size={18} />
          <span>Mỗi dòng lệnh là một ý tưởng, mỗi ý tưởng tạo nên thế giới mới!</span>
        </div>
        <div className="flex items-center gap-1.5 px-2.5 py-0.5 bg-amber-400 text-slate-950 font-black rounded-lg text-[10px] shadow-xs">
          <Mascot pose="cool" size={18} />
          <span>IQ KIDS</span>
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as Blockly from 'blockly';
import { 
  Play, Square, RotateCcw, Award, Sparkles, ArrowLeft, 
  Layers, Code2, Download, Upload, CheckCircle2, Flag, 
  HelpCircle, Trash2, Maximize2, Save, Copy, ChevronDown,
  Check, Loader2, FileDown, FolderOpen, FileCode2, MoreVertical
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
import { PlayFullscreenButton } from '../play/PlayModeShell';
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
  initialProjectData?: any;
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
  initialProjectData = null,
  onProjectChange,
}: ScratchStudioEngineProps) {
  const blocklyDivRef = useRef<HTMLDivElement | null>(null);
  const workspaceRef = useRef<Blockly.WorkspaceSvg | null>(null);

  const [sprite, setSprite] = useState<SpriteState>(() => {
    if (initialProjectData?.sprite) {
      return { ...INITIAL_SPRITE_STATE, ...initialProjectData.sprite };
    }
    return INITIAL_SPRITE_STATE;
  });
  const [isRunning, setIsRunning] = useState(false);
  const [showGrid, setShowGrid] = useState(false);
  const [activeTab, setActiveTab] = useState<'code' | 'guide'>('code');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [mobileViewMode, setMobileViewMode] = useState<'split' | 'code' | 'stage'>('split');
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const workspaceContainerRef = useRef<HTMLDivElement | null>(null);

  // Stardew Map Mode, Preset, Stage Selection & Collision Toast State
  const [selectedStageId, setSelectedStageId] = useState<string>('stage-skyday');
  const [selectedBackground, setSelectedBackground] = useState<BackgroundName>('bg-01-skyday');
  const [presetIndex, setPresetIndex] = useState<number>(() => Math.floor(Math.random() * MAP_PRESETS.length));
  const [mapMode, setMapMode] = useState<MapMode>('backdrop');
  const [decorations, setDecorations] = useState<ObstacleItem[]>([]);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [celebrateTrigger, setCelebrateTrigger] = useState<number>(0);
  const [collisionTrigger, setCollisionTrigger] = useState<number>(0);
  const hasCollisionRef = useRef<boolean>(false);

  const triggerCelebrate = useCallback(() => {
    setCelebrateTrigger(Date.now());
  }, []);

  const triggerCollision = useCallback(() => {
    hasCollisionRef.current = true;
    setCollisionTrigger(Date.now());
    setCelebrateTrigger(0);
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
      setSprite((prev) => {
        const next = { ...prev, x: 0, y: 0 };
        delete next.worldX;
        delete next.worldY;
        return next;
      });
    } else {
      setMapMode('backdrop');
      mapModeRef.current = 'backdrop';
      setDecorations([]);
      decorationsRef.current = [];
      setSprite((prev) => {
        const next = { ...prev, x: 0, y: 0 };
        delete next.worldX;
        delete next.worldY;
        return next;
      });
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
    setSprite((prev) => {
      const next = { ...prev, x: 0, y: 0 };
      delete next.worldX;
      delete next.worldY;
      return next;
    });
    setStatusMessage(`Đã chuyển sang ${selectedPreset.name}!`);
  }, []);

  const handleMapModeChange = useCallback((mode: MapMode) => {
    setMapMode(mode);
    mapModeRef.current = mode;

    if (mode === 'backdrop' || mode === 'empty') {
      // Khi chuyển sang Phông Nền: dọn dẹp sạch decorations của map 2D và đưa nhân vật về chuẩn (0, 0)
      setDecorations([]);
      decorationsRef.current = [];
      setSprite((prev) => {
        const next = { ...prev, x: 0, y: 0 };
        delete next.worldX;
        delete next.worldY;
        return next;
      });
      setStatusMessage(mode === 'backdrop' ? 'Đã chuyển sang chế độ Phông Nền Pixel.' : 'Đã chuyển sang sân khấu trống.');
    } else {
      // Khi chuyển sang Bản Đồ 2D RPG: nạp lại decorations từ preset hiện tại
      const idx = presetIndexRef.current ?? 0;
      const selectedPreset = MAP_PRESETS[idx] || MAP_PRESETS[0];
      setDecorations(selectedPreset.decorations);
      decorationsRef.current = selectedPreset.decorations;
      setSprite((prev) => {
        const next = { ...prev, x: 0, y: 0 };
        delete next.worldX;
        delete next.worldY;
        return next;
      });
      setStatusMessage(`Đã chuyển sang Bản Đồ 2D: ${selectedPreset.name}!`);
    }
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

      // 1. Tọa độ khởi điểm của nhân vật: Chuẩn Scratch bắt đầu tại tâm (0, 0)
      let sx = 0;
      let sy = 0;

      if (parsed.scratch_x !== undefined && parsed.scratch_y !== undefined) {
        sx = Number(parsed.scratch_x);
        sy = Number(parsed.scratch_y);
      } else if (parsed.start_x !== undefined && parsed.start_y !== undefined) {
        sx = Number(parsed.start_x);
        sy = Number(parsed.start_y);
      } else if (parsed.is_grid_maze && parsed.cat_pos && Array.isArray(parsed.cat_pos) && parsed.cat_pos.length >= 2) {
        const sz = parsed.grid_size || 4;
        const cellW = 380 / sz;
        const cellH = 280 / sz;
        sx = Math.round(-190 + parsed.cat_pos[0] * cellW + cellW / 2);
        sy = Math.round(140 - parsed.cat_pos[1] * cellH - cellH / 2);
      } else if (parsed.cat_pos && Array.isArray(parsed.cat_pos) && parsed.cat_pos.length >= 2) {
        if (parsed.cat_pos[0] === 0 && parsed.cat_pos[1] === 0) {
          sx = 0;
          sy = 0;
        } else if (Math.abs(parsed.cat_pos[0]) > 10 || Math.abs(parsed.cat_pos[1]) > 10) {
          sx = Number(parsed.cat_pos[0]);
          sy = Number(parsed.cat_pos[1]);
        } else {
          sx = Number(parsed.cat_pos[0]);
          sy = Number(parsed.cat_pos[1]);
        }
      }

      const costume = parsed.character_sprite || parsed.sprite_theme || 'monkey';
      setSprite((prev) => ({
        ...prev,
        x: sx,
        y: sy,
        costume: costume,
        direction: parsed.cat_dir === 'down' ? 180 : parsed.cat_dir === 'left' ? 270 : parsed.cat_dir === 'up' ? 0 : 90,
      }));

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

  const handleSwitchMobileViewMode = (mode: 'split' | 'code' | 'stage') => {
    setMobileViewMode(mode);
    setTimeout(() => {
      if (workspaceRef.current) {
        Blockly.svgResize(workspaceRef.current);
      }
      if (mode === 'code') {
        workspaceContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else if (mode === 'stage') {
        stageContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
    }, 120);
  };

  // Trạng thái Quản lý Dự Án & Tự Động Lưu (Phase 6)
  const [projectId, setProjectId] = useState<string | null>(initialProjectId || null);
  const [projectTitle, setProjectTitle] = useState<string>(
    initialProjectData?.title || 'Dự Án Scratch Của Bé'
  );
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'unsaved'>('idle');
  const [lastSavedTime, setLastSavedTime] = useState<string | null>(null);
  const [isExportMenuOpen, setIsExportMenuOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isLandscapeCompact, setIsLandscapeCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.matchMedia('(orientation: landscape) and (max-height: 520px) and (max-width: 1023px)').matches;
    } catch {
      return false;
    }
  });
  const statusMessageTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia('(orientation: landscape) and (max-height: 520px) and (max-width: 1023px)');
    } catch {
      return;
    }
    const handler = (e: MediaQueryListEvent) => setIsLandscapeCompact(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    (mq as any).addListener?.(handler);
    return () => {
      (mq as any).removeListener?.(handler);
    };
  }, []);

  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);
  const currentProjectIdRef = useRef<string | null>(initialProjectId || null);
  const projectTitleRef = useRef<string>(projectTitle);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingXmlRef = useRef<string | null>(null);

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

  // Đồng bộ initialProjectData khi được truyền vào
  useEffect(() => {
    if (!initialProjectData) return;
    if (initialProjectData.title) {
      setProjectTitle(initialProjectData.title);
      projectTitleRef.current = initialProjectData.title;
    }
    if (initialProjectData.sprite) {
      setSprite((prev) => ({ ...prev, ...initialProjectData.sprite }));
    }
    if (initialProjectData.blocklyXml) {
      if (workspaceRef.current) {
        loadWorkspaceXml(initialProjectData.blocklyXml);
      } else {
        pendingXmlRef.current = initialProjectData.blocklyXml;
      }
    }
  }, [initialProjectData, loadWorkspaceXml]);

  // Nạp dự án khi có initialProjectId (chỉ khi chưa có initialProjectData)
  useEffect(() => {
    if (!initialProjectId || initialProjectData) return;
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
        if (workspaceRef.current) {
          loadWorkspaceXml(pData.blocklyXml);
        } else {
          pendingXmlRef.current = pData.blocklyXml;
        }
      }
      setSaveStatus('saved');
    }).catch((err) => {
      console.error('[ScratchStudio] Lỗi tải dự án ban đầu:', err);
    });
  }, [initialProjectId, initialProjectData, loadWorkspaceXml]);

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

      // Nạp kịch bản mẫu ban đầu hoặc pending XML từ initialProjectData/initialProjectId
      let starterXml = STARTER_FLAG_SCRIPT_XML;
      if (pendingXmlRef.current !== null) {
        starterXml = pendingXmlRef.current;
        pendingXmlRef.current = null;
      } else if (initialProjectData?.blocklyXml) {
        starterXml = initialProjectData.blocklyXml;
      } else if (lesson?.start_scene_json) {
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
      } else if (initialProjectId) {
        // Dự án đang được nạp từ API getProject, không nạp starterXml đè lên
        starterXml = '';
      }

      if (starterXml) {
        try {
          const dom = Blockly.utils.xml.textToDom(starterXml);
          Blockly.Xml.domToWorkspace(dom, ws);
        } catch (err) {
          console.warn('[ScratchStudio] Không thể nạp starter xml:', err);
        }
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

  // Đặt lại vị trí Chú Khỉ về ban đầu và reset toàn bộ trạng thái
  const handleResetStage = () => {
    handleStop();
    setSprite(INITIAL_SPRITE_STATE);
    currentSpriteRef.current = { ...INITIAL_SPRITE_STATE };
    setCelebrateTrigger(0);
    setCollisionTrigger(0);
    hasCollisionRef.current = false;
    setToastMessage(null);
    variablesRef.current = {};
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
    if (workspaceRef.current) {
      workspaceRef.current.highlightBlock(null);
    }
    playSynthSound('click');
    setStatusMessage('Đã đặt lại tất cả và đưa Chú Khỉ về vị trí ban đầu (0, 0).');
  };

  // Kéo thả thay đổi vị trí xuất phát tùy ý của Chú Khỉ
  const handleSpritePositionChange = useCallback(
    (x: number, y: number, worldX?: number, worldY?: number) => {
      setSprite((prev) => {
        const next = {
          ...prev,
          x,
          y,
        };
        if (worldX !== undefined) {
          next.worldX = worldX;
        } else {
          delete next.worldX;
        }
        if (worldY !== undefined) {
          next.worldY = worldY;
        } else {
          delete next.worldY;
        }
        return next;
      });
      setStatusMessage(`📍 Điểm bắt đầu mới: X = ${x}, Y = ${y}`);
      if (statusMessageTimerRef.current) clearTimeout(statusMessageTimerRef.current);
      statusMessageTimerRef.current = setTimeout(() => {
        setStatusMessage(null);
      }, 2000);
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

        const rad = (currentSpriteRef.current.direction * Math.PI) / 180;
        // Scratch chuẩn: 0° là Lên (Y+), 90° là Phải (X+), 180° là Xuống (Y-), 270° là Trái (X-)
        // Cho phép di chuyển chéo mượt mà theo mọi góc độ (30°, 45°, 60°, 135°, v.v.)
        const dxTotal = steps * Math.sin(rad);
        const dyTotal = steps * Math.cos(rad);

        const startX = currentSpriteRef.current.x;
        const startY = currentSpriteRef.current.y;
        const targetX = Number((startX + dxTotal).toFixed(2));
        const targetY = Number((startY + dyTotal).toFixed(2));

        const dist = Math.hypot(dxTotal, dyTotal);
        // Khống chế từ 6 đến tối đa 15 frames để animation luôn gói gọn trong khoảng 100-180ms
        const subSteps = Math.max(6, Math.min(15, Math.round(dist)));
        const frameDelay = Math.max(10, Math.floor(150 / subSteps));

        for (let i = 1; i <= subSteps; i++) {
          if (isCancelledRef.current) break;
          const progress = i / subSteps;
          const isLast = i === subSteps;

          const nextX = isLast ? targetX : Number((startX + dxTotal * progress).toFixed(2));
          const nextY = isLast ? targetY : Number((startY + dyTotal * progress).toFixed(2));

          // Kiểm tra va chạm (chướng ngại vật & ranh giới)
          const colCheck = checkTileCollision(
            nextX,
            nextY,
            mapModeRef.current,
            decorationsRef.current,
            MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
          );

          if (colCheck.blocked) {
            triggerCollision();
            playSynthSound('incorrect');
            triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'vật cản'} rồi!`);
            break;
          }

          currentSpriteRef.current.x = nextX;
          currentSpriteRef.current.y = nextY;
          setSprite((prev) => ({
            ...prev,
            x: nextX,
            y: nextY,
          }));

          if (i % 3 === 0 || isLast) {
            playSynthSound('click');
          }

          const cont = await waitMs(frameDelay);
          if (!cont) break;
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

        const startX = currentSpriteRef.current.x;
        const startY = currentSpriteRef.current.y;
        const dist = Math.hypot(targetX - startX, targetY - startY);

        if (dist < 0.2) {
          const colCheck = checkTileCollision(
            targetX,
            targetY,
            mapModeRef.current,
            decorationsRef.current,
            MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
          );
          if (colCheck.blocked) {
            triggerCollision();
            playSynthSound('incorrect');
            triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'ranh giới'} rồi!`);
            break;
          }
          currentSpriteRef.current.x = targetX;
          currentSpriteRef.current.y = targetY;
          setSprite((prev) => ({ ...prev, x: targetX, y: targetY }));
          playSynthSound('click');
          await waitMs(100);
        } else {
          const stepsCount = Math.max(6, Math.min(15, Math.round(dist)));
          const stepDelay = Math.max(10, Math.floor(150 / stepsCount));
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
              triggerCollision();
              playSynthSound('incorrect');
              triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'ranh giới'} rồi!`);
              break;
            }

            currentSpriteRef.current.x = curX;
            currentSpriteRef.current.y = curY;
            setSprite((prev) => ({ ...prev, x: curX, y: curY }));
            if (i % 3 === 0 || isLast) playSynthSound('click');
            const cont = await waitMs(stepDelay);
            if (!cont) break;
          }
        }
      } else if (type === 'scratch_point_direction') {
        const dir = Number(curr.getFieldValue('DIRECTION')) || 90;
        setSprite((prev) => ({ ...prev, direction: dir }));
        playSynthSound('click');
        const cont = await waitMs(100);
        if (!cont) break;
      } else if (type === 'scratch_change_x_by') {
        const dx = Number(curr.getFieldValue('DX')) || 1;
        telemetryRef.current.actions.total_steps += Math.abs(dx);

        const startX = currentSpriteRef.current.x;
        const curY = currentSpriteRef.current.y;
        const targetStepX = Number((startX + dx).toFixed(2));
        const frames = Math.max(6, Math.min(15, Math.round(Math.abs(dx))));
        const delay = Math.max(10, Math.floor(150 / frames));

        for (let i = 1; i <= frames; i++) {
          if (isCancelledRef.current) break;
          const isLast = i === frames;
          const nextX = isLast ? targetStepX : Number((startX + (targetStepX - startX) * (i / frames)).toFixed(2));

          const colCheck = checkTileCollision(
            nextX,
            curY,
            mapModeRef.current,
            decorationsRef.current,
            MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
          );
          if (colCheck.blocked) {
            triggerCollision();
            playSynthSound('incorrect');
            triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'vật cản'} rồi!`);
            break;
          }

          currentSpriteRef.current.x = nextX;
          setSprite((prev) => ({
            ...prev,
            x: nextX,
          }));

          if (i % 3 === 0 || isLast) {
            playSynthSound('click');
          }

          const cont = await waitMs(delay);
          if (!cont) break;
        }
      } else if (type === 'scratch_change_y_by') {
        const dy = Number(curr.getFieldValue('DY')) || 1;
        telemetryRef.current.actions.total_steps += Math.abs(dy);

        const startY = currentSpriteRef.current.y;
        const curX = currentSpriteRef.current.x;
        const targetStepY = Number((startY + dy).toFixed(2));
        const frames = Math.max(6, Math.min(15, Math.round(Math.abs(dy))));
        const delay = Math.max(10, Math.floor(150 / frames));

        for (let i = 1; i <= frames; i++) {
          if (isCancelledRef.current) break;
          const isLast = i === frames;
          const nextY = isLast ? targetStepY : Number((startY + (targetStepY - startY) * (i / frames)).toFixed(2));

          const colCheck = checkTileCollision(
            curX,
            nextY,
            mapModeRef.current,
            decorationsRef.current,
            MAP_PRESETS[presetIndexRef.current]?.layout || MAP_PRESETS[0].layout
          );
          if (colCheck.blocked) {
            triggerCollision();
            playSynthSound('incorrect');
            triggerCollisionToast(`Oái! Đập trúng ${colCheck.obstacleName || 'ranh giới'} rồi!`);
            break;
          }

          currentSpriteRef.current.y = nextY;
          setSprite((prev) => ({
            ...prev,
            y: nextY,
          }));

          if (i % 3 === 0 || isLast) {
            playSynthSound('click');
          }

          const cont = await waitMs(delay);
          if (!cont) break;
        }
      } else if (type === 'scratch_bounce_on_edge') {
        const isBackdrop = mapModeRef.current === 'backdrop' || mapModeRef.current === 'empty';
        const edgeX = isBackdrop ? 210 : 22;
        const edgeY = isBackdrop ? 150 : 17;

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
    hasCollisionRef.current = false;
    setCelebrateTrigger(0);
    setCollisionTrigger(0);

    // Xóa sạch worldX, worldY để không khóa chết vị trí nhân vật khi chạy kịch bản
    setSprite((prev) => {
      const next = { ...prev };
      delete next.worldX;
      delete next.worldY;
      return next;
    });
    delete currentSpriteRef.current.worldX;
    delete currentSpriteRef.current.worldY;

    // Đánh dấu đã chạy kịch bản
    telemetryRef.current.has_run = true;
    setStatusMessage('Đang thực thi kịch bản Scratch...');
    playSynthSound('powerup');

    // Tự động chuyển sang chế độ hiển thị Sân Khấu (Split hoặc Stage) trên màn hình nhỏ khi bấm Chạy
    const isSmallScreen = window.innerWidth < 1024;
    if (isSmallScreen && mobileViewMode === 'code') {
      handleSwitchMobileViewMode('split');
    }

    try {
      // Chạy song song tất cả các nhánh có gắn cờ xanh
      await Promise.all(
        flagBlocks.map((fb) => executeBlockChain(fb.getNextBlock()))
      );
      if (!isCancelledRef.current) {
        if (hasCollisionRef.current) {
          // Va chạm: chuyển sang khóc, KHÔNG ăn mừng
          setStatusMessage('Oái! Chú Khỉ đã va chạm vật cản!');
          monkeySpeak('Oái! Mình bị đụng vật cản rồi, bạn giúp mình sửa lại lệnh nhé! 🥺', 3500, 'error');
        } else {
          // Thành công: Ăn mừng và nói chúc mừng
          setStatusMessage('Hoàn thành kịch bản xuất sắc!');
          playSynthSound('victory');
          triggerCelebrate();
          monkeySpeak('Chúc mừng bạn đã hoàn thành kịch bản xuất sắc! 🎉', 3500, 'say');
        }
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
      hasCollisionRef.current = false;
      setCelebrateTrigger(0);
      setCollisionTrigger(0);

      // Xóa sạch worldX, worldY trước khi chạy kịch bản click sprite
      setSprite((prev) => {
        const next = { ...prev };
        delete next.worldX;
        delete next.worldY;
        return next;
      });
      delete currentSpriteRef.current.worldX;
      delete currentSpriteRef.current.worldY;

      playSynthSound('powerup');

      try {
        await Promise.all(
          spriteClickedBlocks.map((b) => executeBlockChain(b.getNextBlock()))
        );
        if (!isCancelledRef.current) {
          if (hasCollisionRef.current) {
            monkeySpeak('Oái! Mình bị đụng vật cản rồi! 🥺', 3000, 'error');
          } else {
            playSynthSound('victory');
            triggerCelebrate();
            monkeySpeak('Chúc mừng bạn đã hoàn thành xuất sắc! 🎉', 3000, 'say');
          }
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
    monkeySpeak('Chúc mừng bạn đã hoàn thành xuất sắc! 🎉', 3500, 'say');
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
      const fileNameLower = file.name.toLowerCase();
      if (fileNameLower.endsWith('.sb3')) {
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
      } else if (fileNameLower.endsWith('.json')) {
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
    <div className="flex flex-col text-left w-full font-sans max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:bg-slate-950 max-lg:h-[100dvh] max-lg:w-screen max-lg:overflow-hidden max-lg:gap-1.5 max-lg:pt-[max(0.375rem,env(safe-area-inset-top))] max-lg:pb-[max(0.375rem,env(safe-area-inset-bottom))] max-lg:pl-[max(0.375rem,env(safe-area-inset-left))] max-lg:pr-[max(0.375rem,env(safe-area-inset-right))] lg:relative lg:h-auto lg:gap-3.5">
      
      {/* 1A. THANH HEADER MINI DÀNH CHO MOBILE & IPAD (Cố định, không cuộn) */}
      <div className="max-lg:flex lg:hidden items-center gap-1 bg-slate-900/95 border border-slate-800 px-1.5 py-1 rounded-xl text-white shrink-0 shadow-md">
        {onBack && (
          <button
            onClick={onBack}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer shrink-0"
            aria-label="Quay lại"
            title="Quay lại"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
        )}
        <div className="flex items-center gap-1.5 min-w-0 flex-1 px-1">
          <span className="font-black text-xs text-slate-100 truncate">
            {lesson ? lesson.title : projectTitle}
          </span>
          {saveStatus === 'saving' && (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400 shrink-0" />
          )}
          {saveStatus === 'saved' && (
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
        </div>

        {/* Cụm nút thao tác trực tiếp trên Mobile Header */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Nút Chạy Cờ Xanh */}
          <button
            onClick={handleRun}
            disabled={isRunning}
            className={`flex items-center justify-center gap-1 min-w-[44px] min-h-[44px] px-2.5 rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer ${
              isRunning
                ? 'bg-emerald-400 opacity-85 animate-pulse text-black ring-2 ring-emerald-300'
                : 'bg-emerald-400 hover:bg-emerald-300 active:scale-95 text-black'
            }`}
            aria-label="Chạy kịch bản"
            title="Chạy kịch bản"
          >
            <Play className="w-4 h-4 fill-black text-black shrink-0" />
            <span className="hidden min-[360px]:inline">{isRunning ? 'Chạy' : 'Chạy'}</span>
          </button>

          {/* Nút Dừng */}
          <button
            onClick={handleStop}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-rose-600 hover:bg-rose-700 text-white transition-all cursor-pointer active:scale-95 shadow-sm"
            aria-label="Dừng"
            title="Dừng"
          >
            <Square className="w-4 h-4 fill-white" />
          </button>

          {/* Nút Nộp Bài cho Lesson */}
          {lesson && onLessonComplete && (
            <button
              onClick={handleExtractAndSubmit}
              className="flex items-center justify-center gap-1 min-h-[44px] px-2.5 rounded-xl bg-teal-300 hover:bg-teal-200 text-black font-black text-[11px] transition-all cursor-pointer shadow-sm"
            >
              <CheckCircle2 className="w-4 h-4 text-black shrink-0" />
              <span>Nộp</span>
            </button>
          )}

          {/* Nút Menu Dropdown di động */}
          <div className="relative">
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition-colors cursor-pointer"
              aria-label="Thêm thao tác"
              title="Thêm thao tác"
            >
              <MoreVertical className="w-5 h-5" />
            </button>

            {isMobileMenuOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-60 max-w-[calc(100vw-1.5rem)] bg-slate-900 border border-slate-700 rounded-xl shadow-2xl p-1.5 z-50 flex flex-col gap-0.5 text-xs">
                <div onClick={() => setIsMobileMenuOpen(false)}>
                  <PlayFullscreenButton variant="menu" />
                </div>
                {!lesson && (
                  <button
                    onClick={() => {
                      handleSaveProject(false);
                      setIsMobileMenuOpen(false);
                    }}
                    disabled={saveStatus === 'saving'}
                    className="flex items-center gap-2 px-2.5 py-2 min-h-[44px] rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-4 h-4 text-indigo-400 shrink-0" />
                    <span>Lưu dự án ngay</span>
                  </button>
                )}
                {!lesson && (
                  <button
                    onClick={() => {
                      handleResetStage();
                      setIsMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 min-h-[44px] rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>Đặt lại vị trí nhân vật</span>
                  </button>
                )}
                <button
                  onClick={() => {
                    handleExportSb3();
                    setIsMobileMenuOpen(false);
                  }}
                  className="flex items-center gap-2 px-2.5 py-2 min-h-[44px] rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4 text-indigo-400 shrink-0" />
                  <span>Xuất file .sb3</span>
                </button>
                <button
                  onClick={() => {
                    handleExportJson();
                    setIsMobileMenuOpen(false);
                  }}
                  className="flex items-center gap-2 px-2.5 py-2 min-h-[44px] rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer"
                >
                  <FileCode2 className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span>Lưu file JSON</span>
                </button>
                <label className="flex items-center gap-2 px-2.5 py-2 min-h-[44px] rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer">
                  <Upload className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>Mở file .sb3 / .json</span>
                  <input
                    type="file"
                    accept=".sb3,.json"
                    onChange={(e) => {
                      handleFileImport(e);
                      setIsMobileMenuOpen(false);
                    }}
                    className="hidden"
                  />
                </label>
                {!lesson && projectId && (
                  <button
                    onClick={() => {
                      handleDuplicate();
                      setIsMobileMenuOpen(false);
                    }}
                    className="flex items-center gap-2 px-2.5 py-2 min-h-[44px] rounded-lg text-slate-200 hover:bg-slate-800 text-left font-bold cursor-pointer"
                  >
                    <Copy className="w-4 h-4 text-purple-400 shrink-0" />
                    <span>Nhân bản dự án</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 1B. THANH TIÊU ĐỀ ĐIỀU KHIỂN ĐẦY ĐỦ TRÊN DESKTOP (>= 1024px) */}
      <div className="hidden lg:flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 md:p-4 rounded-3xl border border-slate-200/90 shadow-sm shrink-0">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2.5 rounded-2xl bg-slate-50 hover:bg-slate-100 text-slate-700 transition-all cursor-pointer border border-slate-200 shadow-xs"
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
                    <h2 className="text-base font-black text-slate-900">{lesson.title}</h2>
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-black border border-amber-500 uppercase tracking-wide">
                      Bài Học Scratch
                    </span>
                  </div>
                  <p className="text-xs text-slate-700 font-medium line-clamp-1">{lesson.content}</p>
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
                      className="font-black text-base md:text-lg text-slate-900 bg-transparent hover:bg-slate-50 focus:bg-slate-50 px-2 py-0.5 rounded-lg outline-none transition-all w-48 sm:w-64"
                    />

                    {saveStatus === 'saving' && (
                      <span className="flex items-center gap-1 text-[11px] font-black text-black bg-amber-300 px-2.5 py-1 rounded-full border border-amber-400 animate-pulse">
                        <Loader2 className="w-3 h-3 animate-spin text-black" />
                        <span>Đang lưu...</span>
                      </span>
                    )}
                    {saveStatus === 'saved' && (
                      <span className="flex items-center gap-1 text-[11px] font-black text-black bg-emerald-300 px-3 py-1 rounded-full border border-emerald-400 shadow-2xs">
                        <Check className="w-3.5 h-3.5 text-black stroke-[3]" />
                        <span>Đã lưu {lastSavedTime ? `(${lastSavedTime})` : ''}</span>
                      </span>
                    )}
                    {saveStatus === 'unsaved' && (
                      <span className="flex items-center gap-1 text-[11px] font-bold text-slate-600">
                        Chưa lưu
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-bold text-slate-600 px-2">
                    Tự động lưu sau 3s • Chuẩn MIT Scratch 3.0 (.sb3)
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Cụm Nút Hành Động Bên Phải Chuẩn Mẫu (Desktop) */}
        <div className="flex flex-wrap items-center gap-2 md:gap-2.5">
          {!lesson && (
            <button
              onClick={() => handleSaveProject(false)}
              disabled={saveStatus === 'saving'}
              className="flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-700 hover:to-purple-700 text-white font-extrabold text-xs transition-all cursor-pointer shadow-xs"
              title="Lưu dự án ngay lập tức"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Lưu Dự Án</span>
            </button>
          )}

          {!lesson && projectId && (
            <button
              onClick={handleDuplicate}
              className="flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
              title="Tạo bản sao từ dự án này"
            >
              <Copy className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden sm:inline">Nhân Bản</span>
            </button>
          )}

          <button
            onClick={handleExportSb3}
            className="flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
            title="Tải về file dự án .sb3 chuẩn Scratch 3.0"
          >
            <Download className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Xuất .sb3</span>
          </button>

          <button
            onClick={handleExportJson}
            className="flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
            title="Lưu cấu trúc dạng tệp .json"
          >
            <FileCode2 className="w-3.5 h-3.5 text-slate-500" />
            <span className="hidden sm:inline">Lưu JSON</span>
          </button>

          <label
            className="flex items-center gap-1.5 min-h-[44px] px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-all cursor-pointer shadow-2xs"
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

          <button
            onClick={handleRun}
            disabled={isRunning}
            className={`flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl text-black font-black text-xs shadow-md transition-all cursor-pointer ${
              isRunning
                ? 'bg-emerald-400 opacity-85 animate-pulse ring-2 ring-emerald-300'
                : 'bg-gradient-to-r from-emerald-400 to-green-400 hover:from-emerald-300 hover:to-green-300 active:scale-95'
            }`}
            title="Kích hoạt khối 'Khi bấm cờ xanh'"
          >
            <Play className="w-4 h-4 fill-black text-black" />
            <span>Chạy Cờ Xanh</span>
          </button>

          <button
            onClick={handleStop}
            className="min-w-[44px] min-h-[44px] flex items-center justify-center p-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-600 hover:text-rose-700 border border-rose-200 transition-all cursor-pointer shadow-2xs active:scale-95"
            title="Dừng toàn bộ chuyển động ngay lập tức"
          >
            <Square className="w-4 h-4 fill-rose-600" />
          </button>

          {lesson && onLessonComplete && (
            <button
              onClick={handleExtractAndSubmit}
              className="flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-gradient-to-r from-teal-300 to-emerald-300 hover:from-teal-200 hover:to-emerald-200 text-black font-black text-xs transition-all shadow-sm cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4 text-black" />
              <span>Nộp Bài (+{lesson.xp_reward || 100} XP)</span>
            </button>
          )}

          {!lesson && (
            <button
              onClick={handleResetStage}
              className="flex items-center gap-1.5 min-h-[44px] px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-extrabold text-xs transition-colors cursor-pointer border border-slate-300 shadow-2xs"
              title="Đặt lại Chú Khỉ về tâm sân khấu"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Làm Lại</span>
            </button>
          )}

          <PlayFullscreenButton />
        </div>
      </div>

      {/* 2. Dải Thông Báo Toast Nổi (Floating Toast) - Không đẩy layout */}
      {statusMessage && (
        <div className="fixed top-[max(3rem,calc(env(safe-area-inset-top)+2.25rem))] left-1/2 -translate-x-1/2 z-50 px-3 py-1.5 bg-amber-400 border-2 border-amber-500 rounded-xl text-xs font-black text-black flex items-center gap-2 shadow-xl max-w-[90vw]">
          <Mascot pose="idea" size={18} />
          <span className="truncate text-black font-black">{statusMessage}</span>
          <button
            onClick={() => setStatusMessage(null)}
            className="min-w-[44px] min-h-[44px] -my-2 -mr-2 flex items-center justify-center text-black hover:text-slate-800 cursor-pointer font-black text-lg shrink-0"
            aria-label="Đóng thông báo"
          >
            ×
          </button>
        </div>
      )}

      {/* 3. KHUNG LÀM VIỆC CHÍNH: CỐ ĐỊNH 2 PHẦN TRÊN-DƯỚI TRÊN MOBILE/IPAD (KHÔNG SCROLL TRANG) */}
      <div
        className={
          isLandscapeCompact
            ? 'flex-1 min-h-0 w-full grid grid-cols-12 gap-2 overflow-hidden items-stretch'
            : 'flex-1 min-h-0 w-full flex flex-col max-lg:overflow-hidden max-lg:gap-1.5 lg:grid lg:grid-cols-12 lg:gap-4 lg:items-start'
        }
      >
        
        {/* === PHẦN 1: SÂN KHẤU (Cố định tỷ lệ 4:3 chuẩn, không bị bóp méo trên Mobile/iPad) === */}
        <div
          ref={stageContainerRef}
          className={
            isLandscapeCompact
              ? 'col-span-5 w-full flex flex-col min-w-0 min-h-0 h-full overflow-y-auto no-scrollbar'
              : 'order-1 lg:order-2 lg:col-span-5 xl:col-span-4 w-full flex flex-col shrink-0 max-lg:max-w-[330px] max-lg:sm:max-w-[400px] max-lg:mx-auto'
          }
        >
          <div className="w-full">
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
              onMapModeChange={handleMapModeChange}
              presetIndex={presetIndex}
              onSelectPreset={handleSelectPreset}
              selectedStageId={selectedStageId}
              selectedBackground={selectedBackground}
              onSelectStage={handleSelectStage}
              decorations={decorations}
              toastMessage={toastMessage}
              triggerCelebrate={celebrateTrigger}
              triggerCollision={collisionTrigger}
              compact={true}
              onCelebrate={() => {
                triggerCelebrate();
                monkeySpeak('Chúc mừng bạn đã hoàn thành xuất sắc! 🎉', 3500, 'say');
              }}
            />
          </div>

          {/* Hướng dẫn nhanh cho bé: chỉ hiển thị trên Desktop để không chiếm chỗ trên mobile */}
          <div className="hidden lg:block bg-white rounded-2xl p-4 border border-slate-200/80 text-xs text-slate-700 shadow-2xs">
            <div className="flex items-center gap-2 font-black text-slate-900 mb-2">
              <PixelIcon name="trophy-gold" size={18} />
              <span>Bí kíp lập trình Scratch</span>
            </div>
            <ul className="list-disc list-inside space-y-1.5 text-slate-700 text-[11px] font-medium leading-relaxed">
              <li>Mỗi kịch bản bắt đầu bằng khối <strong className="text-amber-600 font-black">khi bấm cờ xanh</strong></li>
              <li>Thử nối khối <strong className="text-blue-600 font-black">di chuyển 10 bước</strong> và <strong className="text-purple-600 font-black">nói Xin chào</strong></li>
              <li>Bấm vào hình Chú Khỉ trên Sân Khấu để tương tác trực tiếp!</li>
              <li>Bật <strong className="text-indigo-600 font-black">Lưới X-Y</strong> để xem vị trí tọa độ của Chú Khỉ con.</li>
            </ul>
          </div>
        </div>

        {/* === PHẦN 2: VÙNG KHỐI LỆNH BLOCKLY (Nằm cố định ở DƯỚI trên Mobile/iPad, CỘT TRÁI trên Desktop) === */}
        <div
          ref={workspaceContainerRef}
          className={
            isLandscapeCompact
              ? 'col-span-7 w-full rounded-2xl border border-indigo-900/60 shadow-md overflow-hidden flex flex-col min-h-0 h-full'
              : 'order-2 lg:order-1 lg:col-span-7 xl:col-span-8 flex-1 min-h-0 w-full rounded-2xl lg:rounded-3xl border border-indigo-900/60 shadow-md overflow-hidden flex flex-col max-lg:h-full lg:h-[540px]'
          }
          style={{
            background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)',
          }}
        >
          {/* Header Khu Vực Lập Trình */}
          <div
            className="flex items-center justify-between gap-1 px-2 py-1 lg:px-4 lg:py-2 border-b text-xs font-bold shrink-0"
            style={{
              background: 'rgba(99,102,241,0.2)',
              borderColor: 'rgba(99,102,241,0.3)',
            }}
          >
            <div className="flex items-center gap-1.5 text-white min-w-0">
              <Code2 className="w-4 h-4 text-indigo-300 shrink-0" />
              <span className="font-black tracking-wide text-[11px] lg:text-xs text-white truncate">KHU VỰC LẬP TRÌNH</span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] text-indigo-200 font-mono font-bold hidden md:block">
                Del = xóa • Snap = bật
              </span>

              {/* Nút Phóng to / Thu nhỏ khối lệnh trực tiếp cảm ứng */}
              <div className="flex items-center bg-indigo-950/90 rounded-lg border border-indigo-500/40 shadow-xs gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceRef.current) {
                      workspaceRef.current.zoomCenter(1);
                    }
                  }}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-base font-black bg-amber-400 hover:bg-amber-300 text-black active:scale-90 transition-all cursor-pointer rounded-lg"
                  aria-label="Phóng to khối lệnh"
                  title="Phóng to khối lệnh (+)"
                >
                  +
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceRef.current) {
                      workspaceRef.current.zoomCenter(-1);
                    }
                  }}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center text-base font-black bg-amber-400 hover:bg-amber-300 text-black active:scale-90 transition-all cursor-pointer rounded-lg"
                  aria-label="Thu nhỏ khối lệnh"
                  title="Thu nhỏ khối lệnh (-)"
                >
                  -
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (workspaceRef.current) {
                      workspaceRef.current.zoomReset();
                    }
                  }}
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center px-1.5 text-[11px] font-black bg-amber-400 hover:bg-amber-300 text-black active:scale-90 transition-all cursor-pointer rounded-lg"
                  aria-label="Căn vừa màn hình 100%"
                  title="Căn vừa màn hình 100%"
                >
                  100%
                </button>
              </div>
            </div>
          </div>

          {/* Container chứa Blockly SVG: chiếm 100% diện tích còn lại */}
          <div className="relative w-full flex-1 min-h-0 overflow-hidden bg-white">
            <div
              ref={blocklyDivRef}
              className="absolute inset-0 w-full h-full"
            />
          </div>
        </div>

      </div>

      {/* 4. Dải Banner Chân Trang (Chỉ hiện trên Desktop để không chiếm chỗ trên mobile) */}
      <div className="hidden lg:flex mt-1 bg-amber-50/80 border border-amber-200/70 rounded-2xl px-4 py-2.5 items-center justify-between text-xs text-amber-900 font-bold shadow-2xs shrink-0">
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

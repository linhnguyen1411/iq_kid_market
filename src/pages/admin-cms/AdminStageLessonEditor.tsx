import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Download, Eye, FileJson, Info, Plus,
  RotateCcw, Save, Trash2, Upload, XCircle,
} from 'lucide-react';
import { ScratchLesson } from '../../types';
import { api } from '../../services/api';
import { playSynthSound } from '../../components/game-engines/soundUtils';
import StageStoryEngine from '../../components/scratch-stage/StageStoryEngine';
import {
  STAGE_BACKDROPS,
  STAGE_BLOCK_DEFS,
  STAGE_CHARACTERS,
  STAGE_CHECKLIST_TYPES,
  STAGE_EVENT_OPS,
  STAGE_GROUP_LABELS,
  STAGE_KEYS,
  STAGE_VARIABLE_KIND_LABELS,
  formatCompactNumber,
  roundNumber,
  type StageConfig,
} from '../../components/scratch-stage/stageRegistry';

type LessonStatus = 'draft' | 'published';
type ChecklistScope = 'main' | 'project';

interface FieldIssue {
  field: string;
  message: string;
}

export interface AdminStageLessonEditorProps {
  courseId: string;
  courseTitle?: string;
  lesson?: ScratchLesson | null;
  nextLessonNum: number;
  onSaved?: (lesson: any, message: string) => void | Promise<void>;
  onCancel?: () => void;
}

const CHECKLIST_TYPE_LABELS: Record<string, string> = {
  sprites_with_event: 'Nhân vật có sự kiện',
  sprites_with_block: 'Nhân vật có khối lệnh',
  has_block: 'Có khối lệnh (ít nhất N lần)',
  has_any_block: 'Có một trong các khối',
  matched_receiver: 'Có phát tin khớp người nhận',
  receiver_responds: 'Người nhận phản hồi (hành động + nói)',
  alternating_dialogue: 'Hội thoại luân phiên',
  broadcast_paired: 'Phát tin có cặp nhận tin',
  backdrop_changes: 'Đổi phông nền (ít nhất N lần)',
  say_in_distinct_backdrops: 'Nói ở nhiều phông nền khác nhau',
  key_backdrop_changes: 'Bấm phím đổi phông nền',
  sprite_click_dialogue: 'Bấm nhân vật để nói',
  distinct_backdrops: 'Số phông nền khác nhau',
  backdrop_sequence: 'Chuỗi phông nền theo thứ tự',
  sprites_count: 'Số lượng nhân vật',
  project_backdrops: 'Dự án có số phông nền',
  dialogue_lines: 'Số câu thoại tự viết khác nhau (không tính câu mặc định)',
  has_condition: 'Có khối điều kiện đúng loại',
  variable_initialized: 'Biến được đặt giá trị lúc bắt đầu',
  var_once_per_touch: 'Biến đổi đúng 1 lần mỗi lần chạm',
  score_matches_touches: 'Điểm khớp chính xác số lần chạm',
  returns_to_start_after_touch: 'Quay về vị trí xuất phát sau khi chạm',
  game_end: 'Kết thúc game đúng kết quả',
  game_end_rules: 'Điều kiện thắng/thua đúng biến & mốc',
  clock_time_up: 'Đồng hồ đếm ngược hết giờ thì kết thúc',
  speed_increases: 'Tốc độ tăng dần theo thời gian',
  key_continuous_move: 'Giữ phím di chuyển liên tục, nhả thì dừng',
  sprite_inside_stage: 'Nhân vật luôn nằm trong sân khấu',
  random_safe_spawn: 'Xuất hiện ngẫu nhiên an toàn trong sân khấu',
  project_game_rules: 'Dự án có tên game & đủ quy tắc tự chọn',
  project_has_game_logic: 'Dự án có biến, điều kiện và kết thúc game chạy thật',
};

const FIELD_LABELS: Record<string, string> = {
  title: 'Tiêu đề',
  goal: 'Mục tiêu',
  hints: 'Gợi ý',
  status: 'Trạng thái',
  lesson_num: 'Thứ tự bài',
  lesson_code: 'Mã bài',
  grade_level: 'Khối lớp',
  xp_reward: 'XP thưởng',
  content: 'Mô tả',
  stage_config: 'Cấu hình sân khấu',
  variables: 'Biến',
  game: 'Cấu hình trò chơi',
};

function fieldLabel(field: string): string {
  if (FIELD_LABELS[field]) return FIELD_LABELS[field];
  if (field.startsWith('stage_config.palette')) return 'Bảng khối lệnh';
  if (field.startsWith('stage_config.variables')) return 'Biến';
  if (field.startsWith('stage_config.game')) return 'Cấu hình trò chơi';
  if (field.startsWith('stage_config.stage.colorZones')) return 'Vùng màu cảm biến';
  if (field.startsWith('stage_config.stage')) return 'Sân khấu & phông nền';
  if (field.startsWith('stage_config.sprites')) return 'Nhân vật / kịch bản mẫu';
  if (field.startsWith('stage_config.checklist')) return 'Checklist hoàn thành';
  if (field.startsWith('stage_config.project.rules')) return 'Quy tắc game của dự án';
  if (field.startsWith('stage_config.project.templates')) return 'Mẫu game của dự án';
  if (field.startsWith('stage_config.project')) return 'Cấu hình dự án';
  if (field.startsWith('stage_config.messages')) return 'Danh sách tin nhắn';
  return FIELD_LABELS[field] || field;
}

const STAGE_GROUPS_ORDER = ['events', 'motion', 'looks', 'sound', 'control', 'variables', 'sensing', 'operators'];

const PROJECT_RULE_KEYS = ['speed', 'winScore', 'lives', 'time'] as const;

const DEFAULT_RULE_DEFS: Record<string, { label: string; default: number; min: number; max: number; step: number; unit: string }> = {
  speed: { label: 'Thời gian rơi mỗi ngôi sao', default: 1.5, min: 0.5, max: 4, step: 0.1, unit: 'giây' },
  winScore: { label: 'Số sao để thắng', default: 5, min: 1, max: 20, step: 1, unit: 'sao' },
  lives: { label: 'Số mạng', default: 3, min: 1, max: 10, step: 1, unit: 'mạng' },
  time: { label: 'Thời gian chơi', default: 30, min: 10, max: 120, step: 5, unit: 'giây' },
};

function initTemplateDrafts(config: StageConfig): string[] {
  const templates = Array.isArray(config.project?.templates) ? config.project!.templates! : [];
  return templates.map((t: any) => (t?.initialProgram ? JSON.stringify(t.initialProgram, null, 2) : ''));
}

const IMPLEMENTED_OPS = Object.values(STAGE_BLOCK_DEFS).filter((d) => d.implemented);

const DEFAULT_PALETTE = [
  'event_when_flag_clicked',
  'event_when_sprite_clicked',
  'event_when_key_pressed',
  'event_when_receive',
  'event_broadcast',
  'motion_move_steps',
  'motion_turn_right',
  'motion_turn_left',
  'looks_say_for',
  'looks_think_for',
  'looks_switch_costume',
  'looks_switch_backdrop',
  'looks_next_backdrop',
  'looks_show',
  'looks_hide',
  'sound_play',
  'control_wait',
  'control_repeat',
];

function defaultConfig(): StageConfig {
  return {
    palette: [...DEFAULT_PALETTE],
    stage: { backdrop: 'forest' },
    sprites: [
      {
        id: 'sp_monkey',
        name: 'Khỉ Con',
        character: 'monkey',
        costume: 'cheer',
        x: 0,
        y: 0,
        direction: 90,
        size: 100,
        visible: true,
        scripts: [],
      },
    ],
    checklist: [],
  };
}

function normalizeConfig(raw: any): StageConfig {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const stage = obj.stage && typeof obj.stage === 'object' ? obj.stage : {};
  const backdrop = typeof stage.backdrop === 'string' ? stage.backdrop : 'forest';
  const backdrops = Array.isArray(stage.backdrops)
    ? stage.backdrops.filter((b: any) => typeof b === 'string')
    : undefined;
  const normalized: any = {
    ...obj,
    palette: Array.isArray(obj.palette) ? obj.palette.filter((x: any) => typeof x === 'string') : [],
    stage: backdrops ? { ...stage, backdrop, backdrops } : { ...stage, backdrop },
    sprites: Array.isArray(obj.sprites) ? obj.sprites.filter((s: any) => s && typeof s === 'object') : [],
    checklist: Array.isArray(obj.checklist) ? obj.checklist.filter((c: any) => c && typeof c === 'object') : [],
  };
  if (Array.isArray(stage.colorZones)) {
    normalized.stage.colorZones = stage.colorZones.filter((z: any) => z && typeof z === 'object');
  } else {
    delete normalized.stage.colorZones;
  }
  if (Array.isArray(obj.variables)) {
    normalized.variables = obj.variables.filter((v: any) => v && typeof v === 'object');
  }
  if (Array.isArray(obj.messages)) {
    normalized.messages = obj.messages.filter((m: any) => typeof m === 'string');
  }
  if (obj.project && typeof obj.project === 'object' && !Array.isArray(obj.project)) {
    normalized.project = { ...obj.project };
    if (Array.isArray(obj.project.checklist)) {
      normalized.project.checklist = obj.project.checklist.filter((c: any) => c && typeof c === 'object');
    }
    if (Array.isArray(obj.project.templates)) {
      normalized.project.templates = obj.project.templates.filter((t: any) => t && typeof t === 'object');
    }
  }
  return normalized as StageConfig;
}

function parseInitialConfig(lesson?: ScratchLesson | null): StageConfig {
  if (!lesson || !lesson.stage_config) return defaultConfig();
  let raw: any = lesson.stage_config;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return defaultConfig();
    }
  }
  if (!raw || typeof raw !== 'object') return defaultConfig();
  const normalized = normalizeConfig(raw);
  if (normalized.palette.length === 0 && normalized.sprites.length === 0) return defaultConfig();
  return normalized;
}

function initScriptDrafts(config: StageConfig): Record<string, string> {
  const result: Record<string, string> = {};
  for (const sprite of config.sprites || []) {
    const id = typeof sprite?.id === 'string' ? sprite.id : '';
    if (!id) continue;
    result[id] = JSON.stringify(Array.isArray(sprite.scripts) ? sprite.scripts : [], null, 2);
  }
  return result;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 7)}`;
}

const inputClass =
  'w-full min-h-[44px] bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-semibold text-slate-800 focus:border-indigo-400 focus:outline-none';
const labelClass = 'text-[11px] font-bold text-slate-600 block mb-1';

const CompactNumberInput: React.FC<{
  value: any;
  onChange: (next: any) => void;
  min?: number;
  max?: number;
  step?: number | 'any';
  className?: string;
  placeholder?: string;
  allowEmpty?: boolean;
}> = ({ value, onChange, min, max, step, className, placeholder, allowEmpty }) => {
  const isEmpty = value === '' || value === null || value === undefined;
  const numeric = Number.isFinite(Number(value)) ? roundNumber(Number(value), 2) : 0;
  const [text, setText] = useState(isEmpty && allowEmpty ? '' : formatCompactNumber(numeric, 2));
  const focusedRef = useRef(false);
  useEffect(() => {
    if (!focusedRef.current) {
      setText(isEmpty && allowEmpty ? '' : formatCompactNumber(numeric, 2));
    }
  }, [numeric, isEmpty, allowEmpty]);

  const parse = (raw: string): number | null => {
    const trimmed = String(raw ?? '').trim().replace(',', '.');
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? roundNumber(n, 2) : null;
  };

  const handle = (raw: string) => {
    setText(raw);
    if (raw.trim() === '') {
      if (allowEmpty) onChange(undefined);
      return;
    }
    const parsed = parse(raw);
    if (parsed === null) return;
    if (parsed !== numeric) onChange(parsed);
  };

  const commit = (raw: string) => {
    focusedRef.current = false;
    if (raw.trim() === '' && allowEmpty) {
      onChange(undefined);
      setText('');
      return;
    }
    const parsed = parse(raw);
    const next = parsed === null ? numeric : parsed;
    if (next !== numeric) onChange(next);
    setText(formatCompactNumber(next, 2));
  };

  return (
    <input
      type="number"
      step={step ?? 'any'}
      min={min}
      max={max}
      placeholder={placeholder}
      value={text}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => handle(e.target.value)}
      onBlur={(e) => commit(e.target.value)}
      className={className ?? inputClass}
    />
  );
};

const FieldErrors: React.FC<{ messages: string[] }> = ({ messages }) => {
  if (!messages.length) return null;
  return (
    <div className="mt-1 space-y-0.5">
      {messages.map((m, i) => (
        <p key={i} className="text-[11px] font-bold text-rose-600 flex items-start gap-1">
          <XCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span>{m}</span>
        </p>
      ))}
    </div>
  );
};

export const AdminStageLessonEditor: React.FC<AdminStageLessonEditorProps> = ({
  courseId,
  courseTitle,
  lesson,
  nextLessonNum,
  onSaved,
  onCancel,
}) => {
  const initialConfig = useMemo(() => parseInitialConfig(lesson), [lesson]);

  const [savedLessonId, setSavedLessonId] = useState<number | null>(
    lesson?.id != null ? Number(lesson.id) : null
  );
  const initialStatus: LessonStatus = lesson?.status === 'published' ? 'published' : 'draft';
  const initialHints = [0, 1, 2].map((i) => {
    const h = lesson?.hints;
    return Array.isArray(h) && typeof h[i] === 'string' ? (h[i] as string) : '';
  });

  const [mode, setMode] = useState<'form' | 'json'>('form');
  const [lessonNum, setLessonNum] = useState<number>(lesson?.lesson_num ?? nextLessonNum);
  const [title, setTitle] = useState(lesson?.title || '');
  const [content, setContent] = useState(lesson?.content || '');
  const [goal, setGoal] = useState(lesson?.goal || '');
  const [xpReward, setXpReward] = useState<number>(lesson?.xp_reward ?? 100);
  const [lessonCode, setLessonCode] = useState(lesson?.lesson_code || '');
  const [gradeLevel, setGradeLevel] = useState<string>(
    lesson?.grade_level != null ? String(lesson.grade_level) : ''
  );
  const [status, setStatus] = useState<LessonStatus>(initialStatus);
  const [hints, setHints] = useState<string[]>(initialHints);

  const [config, setConfig] = useState<StageConfig>(initialConfig);
  const [scriptDrafts, setScriptDrafts] = useState<Record<string, string>>(() =>
    initScriptDrafts(initialConfig)
  );
  const [initialProgramText, setInitialProgramText] = useState<string>(
    initialConfig.project?.initialProgram
      ? JSON.stringify(initialConfig.project.initialProgram, null, 2)
      : ''
  );
  const [messagesText, setMessagesText] = useState<string>(
    (initialConfig.messages || []).join(', ')
  );
  const [templateDrafts, setTemplateDrafts] = useState<string[]>(() =>
    initTemplateDrafts(initialConfig)
  );
  const [jsonText, setJsonText] = useState<string>(() => JSON.stringify(initialConfig, null, 2));
  const [jsonError, setJsonError] = useState<string | null>(null);

  const [fieldErrors, setFieldErrors] = useState<FieldIssue[]>([]);
  const [warnings, setWarnings] = useState<FieldIssue[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [validating, setValidating] = useState(false);
  const [lastSavedStatus, setLastSavedStatus] = useState<LessonStatus | null>(
    lesson?.status === 'published' ? 'published' : lesson?.id != null ? 'draft' : null
  );

  const [previewLesson, setPreviewLesson] = useState<any | null>(null);
  const [previewNonce, setPreviewNonce] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setErrorMessage(null);
    setNotice(null);
  }, [mode]);

  const clearFeedback = () => {
    setFieldErrors([]);
    setWarnings([]);
    setErrorMessage(null);
  };

  const spriteList = config.sprites || [];
  const paletteList = config.palette || [];
  const backdropKeys = Object.keys(STAGE_BACKDROPS);
  const stageBackdrops = Array.isArray(config.stage?.backdrops) ? config.stage.backdrops : [];
  const colorZones: any[] = Array.isArray(config.stage?.colorZones) ? config.stage!.colorZones! : [];
  const variablesList: any[] = Array.isArray(config.variables) ? config.variables! : [];
  const project = config.project || {};
  const projectTemplates: any[] = Array.isArray(project.templates) ? project.templates : [];
  const projectRules: Record<string, any> =
    project.rules && typeof project.rules === 'object' && !Array.isArray(project.rules)
      ? (project.rules as Record<string, any>)
      : {};
  const allowExpressions = config.game?.allowExpressions !== false;

  // ----- Per-field error helpers -----
  const errorsFor = (prefix: string): string[] =>
    fieldErrors
      .filter((e) => e.field === prefix || e.field.startsWith(`${prefix}.`) || e.field.startsWith(`${prefix}[`))
      .map((e) => e.message);

  const sectionHasError = (prefix: string): boolean =>
    fieldErrors.some(
      (e) => e.field === prefix || e.field.startsWith(`${prefix}.`) || e.field.startsWith(`${prefix}[`)
    );

  // ----- Config updates (form mode) -----
  const updateConfig = (updater: (prev: StageConfig) => StageConfig) => {
    clearFeedback();
    setNotice(null);
    setConfig((prev) => normalizeConfig(updater(clone(prev))));
  };

  const togglePaletteOp = (op: string) => {
    updateConfig((prev) => {
      const cur = prev.palette || [];
      const next = cur.includes(op) ? cur.filter((x) => x !== op) : [...cur, op];
      return { ...prev, palette: next };
    });
  };

  const setInitialBackdrop = (key: string) => {
    updateConfig((prev) => {
      const cur = Array.isArray(prev.stage?.backdrops) ? prev.stage.backdrops : [];
      const next = cur.length ? (cur.includes(key) ? cur : [...cur, key]) : [key];
      return { ...prev, stage: { ...prev.stage, backdrop: key, backdrops: next } };
    });
  };

  const toggleBackdrop = (key: string) => {
    updateConfig((prev) => {
      const initial = prev.stage?.backdrop || 'forest';
      const cur = Array.isArray(prev.stage?.backdrops) ? prev.stage.backdrops : [initial];
      if (key === initial && cur.includes(key) && cur.length === 1) return prev;
      let next: string[];
      if (cur.includes(key)) {
        if (cur.length <= 1) return prev;
        next = cur.filter((b) => b !== key);
      } else {
        next = [...cur, key];
      }
      let backdrop = prev.stage?.backdrop || initial;
      if (!next.includes(backdrop)) backdrop = next[0];
      return { ...prev, stage: { ...prev.stage, backdrop, backdrops: next } };
    });
  };

  const updateSprite = (idx: number, patch: Record<string, any>) => {
    updateConfig((prev) => ({
      ...prev,
      sprites: (prev.sprites || []).map((s: any, i: number) =>
        i === idx ? { ...s, ...patch } : s
      ),
    }));
  };

  const updateSpriteId = (idx: number, oldId: string, newIdValue: string) => {
    if (oldId === newIdValue) return;
    setScriptDrafts((prev) => {
      const next = { ...prev };
      if (oldId in next) {
        next[newIdValue] = next[oldId];
        delete next[oldId];
      }
      return next;
    });
    updateSprite(idx, { id: newIdValue });
  };

  const addSprite = () => {
    clearFeedback();
    setNotice(null);
    const cur = spriteList;
    const charKey = 'monkey';
    let suffix = cur.length;
    let id = `sp_${charKey}_${suffix + 1}`;
    while (cur.some((s: any) => s.id === id)) {
      suffix += 1;
      id = `sp_${charKey}_${suffix + 1}`;
    }
    const meta = STAGE_CHARACTERS[charKey];
    let name = meta.label;
    let n = 2;
    while (cur.some((s: any) => s.name === name)) {
      name = `${meta.label} ${n}`;
      n += 1;
    }
    const newSprite = {
      id,
      name,
      character: charKey,
      costume: meta.costumes[0],
      x: cur.length % 2 === 0 ? 80 : -80,
      y: 0,
      direction: 90,
      size: 100,
      visible: true,
      scripts: [],
    };
    setConfig((prev) =>
      normalizeConfig({ ...prev, sprites: [...(prev.sprites || []), newSprite] })
    );
    setScriptDrafts((prev) => ({ ...prev, [id]: '[]' }));
  };

  const removeSprite = (idx: number) => {
    if (spriteList.length <= 1) {
      setErrorMessage('Bài học cần có ít nhất một nhân vật.');
      return;
    }
    const removedId = spriteList[idx]?.id;
    updateConfig((prev) => ({
      ...prev,
      sprites: (prev.sprites || []).filter((_: any, i: number) => i !== idx),
    }));
    if (removedId) {
      setScriptDrafts((prev) => {
        const next = { ...prev };
        delete next[removedId];
        return next;
      });
    }
  };

  const updateChecklistItems = (scope: ChecklistScope, items: any[]) => {
    updateConfig((prev) => {
      if (scope === 'main') return { ...prev, checklist: items };
      return {
        ...prev,
        project: { ...(prev.project || {}), enabled: true, checklist: items },
      };
    });
  };

  const toggleProjectEnabled = (enabled: boolean) => {
    updateConfig((prev) => {
      const base = prev.project || {};
      return {
        ...prev,
        project: {
          title: base.title || 'Truyện 3 cảnh của bé',
          spritesMin: base.spritesMin ?? 2,
          spritesMax: base.spritesMax ?? 3,
          backdropsMin: base.backdropsMin ?? 3,
          checklist: base.checklist || [],
          ...base,
          enabled,
        },
      };
    });
  };

  const updateProjectField = (patch: Record<string, any>) => {
    updateConfig((prev) => ({
      ...prev,
      project: { ...(prev.project || { enabled: true }), ...patch },
    }));
  };

  // ----- Color zones, variables, game config -----
  const updateColorZones = (zones: any[]) => {
    updateConfig((prev) => ({
      ...prev,
      stage: { ...prev.stage, colorZones: zones },
    }));
  };

  const addColorZone = () => {
    let n = colorZones.length + 1;
    let id = `zone_${n}`;
    while (colorZones.some((z: any) => z?.id === id)) {
      n += 1;
      id = `zone_${n}`;
    }
    updateColorZones([
      ...colorZones,
      { id, label: 'Vùng màu', color: '#fde68a', x: 0, y: 0, width: 140, height: 100 },
    ]);
  };

  const updateColorZone = (idx: number, patch: Record<string, any>) => {
    updateColorZones(colorZones.map((z: any, i: number) => (i === idx ? { ...z, ...patch } : z)));
  };

  const removeColorZone = (idx: number) => {
    updateColorZones(colorZones.filter((_: any, i: number) => i !== idx));
  };

  const updateVariables = (next: any[]) => {
    updateConfig((prev) => ({ ...prev, variables: next }));
  };

  const addVariable = () => {
    let n = variablesList.length + 1;
    let name = `bien_${n}`;
    while (variablesList.some((v: any) => v?.name === name)) {
      n += 1;
      name = `bien_${n}`;
    }
    updateVariables([
      ...variablesList,
      { name, label: 'Biến mới', initial: 0, kind: 'number', showOnStage: false, unit: '' },
    ]);
  };

  const updateVariable = (idx: number, patch: Record<string, any>) => {
    updateVariables(variablesList.map((v: any, i: number) => (i === idx ? { ...v, ...patch } : v)));
  };

  const removeVariable = (idx: number) => {
    updateVariables(variablesList.filter((_: any, i: number) => i !== idx));
  };

  const toggleAllowExpressions = (checked: boolean) => {
    updateConfig((prev) => ({
      ...prev,
      game: { ...(prev.game || {}), allowExpressions: checked },
    }));
  };

  // ----- Project game rules & templates -----
  const updateProjectRules = (next: Record<string, any>) => {
    updateProjectField({ rules: Object.keys(next).length ? next : undefined });
  };

  const updateProjectRule = (key: string, patch: Record<string, any>) => {
    const base = projectRules[key] || DEFAULT_RULE_DEFS[key] || { label: key, default: 1, min: 0, max: 10 };
    updateProjectRules({ ...projectRules, [key]: { ...base, ...patch } });
  };

  const toggleProjectRule = (key: string, enabled: boolean) => {
    const next = { ...projectRules };
    if (enabled) next[key] = { ...(DEFAULT_RULE_DEFS[key] || { label: key, default: 1, min: 0, max: 10 }) };
    else delete next[key];
    updateProjectRules(next);
  };

  const updateTemplate = (idx: number, patch: Record<string, any>) => {
    updateProjectField({
      templates: projectTemplates.map((t: any, i: number) => (i === idx ? { ...t, ...patch } : t)),
    });
  };

  const addTemplate = () => {
    let n = projectTemplates.length + 1;
    let id = `mau_${n}`;
    while (projectTemplates.some((t: any) => t?.id === id)) {
      n += 1;
      id = `mau_${n}`;
    }
    const starter = project.initialProgram || {
      sprites: (config.sprites || []).map((s: any) => ({
        ...clone(s),
        scripts: Array.isArray(s?.scripts) ? clone(s.scripts) : [],
      })),
      backdrop: config.stage?.backdrop || 'forest',
      backdrops: Array.isArray(config.stage?.backdrops) && config.stage!.backdrops!.length
        ? [...config.stage!.backdrops!]
        : [config.stage?.backdrop || 'forest'],
      meta: { name: '', templateId: id, rules: {} },
    };
    updateProjectField({
      templates: [
        ...projectTemplates,
        { id, label: 'Mẫu game mới', description: '', initialProgram: starter },
      ],
    });
    setTemplateDrafts((prev) => [...prev.slice(0, projectTemplates.length), JSON.stringify(starter, null, 2)]);
  };

  const removeTemplate = (idx: number) => {
    updateProjectField({ templates: projectTemplates.filter((_: any, i: number) => i !== idx) });
    setTemplateDrafts((prev) => prev.filter((_: string, i: number) => i !== idx));
  };

  // ----- Assemble config from current mode (form or JSON), collecting parse errors -----
  const resolveConfigForAction = (): { cfg: StageConfig | null; issues: FieldIssue[] } => {
    if (mode === 'json') {
      try {
        const parsed = JSON.parse(jsonText);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          return {
            cfg: null,
            issues: [{ field: 'stage_config', message: 'Cấu hình JSON phải là một đối tượng.' }],
          };
        }
        return { cfg: parsed as StageConfig, issues: [] };
      } catch (err: any) {
        return {
          cfg: null,
          issues: [{ field: 'stage_config', message: `JSON cấu hình không hợp lệ: ${err.message}` }],
        };
      }
    }

    const issues: FieldIssue[] = [];
    const built: any = clone(config);
    built.sprites = (built.sprites || []).map((sprite: any, idx: number) => {
      const sid = typeof sprite?.id === 'string' ? sprite.id : '';
      const raw = sid && sid in scriptDrafts ? scriptDrafts[sid] : JSON.stringify(sprite.scripts || []);
      try {
        const parsed = raw.trim() ? JSON.parse(raw) : [];
        if (!Array.isArray(parsed)) throw new Error('phải là một mảng kịch bản');
        return { ...sprite, scripts: parsed };
      } catch (err: any) {
        issues.push({
          field: `stage_config.sprites[${idx}].scripts`,
          message: `Kịch bản mẫu của nhân vật "${sprite?.name || sprite?.id || idx + 1}" không phải JSON hợp lệ: ${err.message}`,
        });
        return { ...sprite, scripts: Array.isArray(sprite.scripts) ? sprite.scripts : [] };
      }
    });

    const parsedMessages = messagesText
      .split(',')
      .map((m) => m.trim())
      .filter(Boolean);
    if (parsedMessages.length > 0) built.messages = parsedMessages;
    else delete built.messages;

    if (built.project && built.project.enabled) {
      if (initialProgramText.trim()) {
        try {
          const parsed = JSON.parse(initialProgramText);
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('phải là một đối tượng chương trình');
          }
          built.project = { ...built.project, initialProgram: parsed };
        } catch (err: any) {
          issues.push({
            field: 'stage_config.project.initialProgram',
            message: `Chương trình mẫu của dự án không phải JSON hợp lệ: ${err.message}`,
          });
        }
      } else if ('initialProgram' in built.project) {
        const { initialProgram: _drop, ...rest } = built.project;
        built.project = rest;
      }

      if (Array.isArray(built.project.templates)) {
        built.project.templates = built.project.templates.map((tmpl: any, idx: number) => {
          const raw = typeof templateDrafts[idx] === 'string' ? templateDrafts[idx] : '';
          if (!raw.trim()) {
            if (tmpl && 'initialProgram' in tmpl) {
              const { initialProgram: _dropTmpl, ...rest } = tmpl;
              return rest;
            }
            return tmpl;
          }
          try {
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
              throw new Error('phải là một đối tượng chương trình');
            }
            return { ...tmpl, initialProgram: parsed };
          } catch (err: any) {
            issues.push({
              field: `stage_config.project.templates[${idx}].initialProgram`,
              message: `Chương trình mẫu "${tmpl?.label || tmpl?.id || idx + 1}" không phải JSON hợp lệ: ${err.message}`,
            });
            return tmpl;
          }
        });
      }
    }

    return { cfg: built as StageConfig, issues };
  };

  // ----- JSON mode switching -----
  const switchFormToJson = () => {
    clearFeedback();
    setNotice(null);
    const { cfg, issues } = resolveConfigForAction();
    if (issues.length || !cfg) {
      setFieldErrors(issues);
      return;
    }
    setJsonText(JSON.stringify(cfg, null, 2));
    setJsonError(null);
    setMode('json');
  };

  const switchJsonToForm = () => {
    clearFeedback();
    setNotice(null);
    let parsed: any;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err: any) {
      setJsonError(`JSON cấu hình không hợp lệ: ${err.message}`);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setJsonError('Cấu hình JSON phải là một đối tượng.');
      return;
    }
    if (
      !Array.isArray(parsed.palette) ||
      !Array.isArray(parsed.sprites) ||
      !Array.isArray(parsed.checklist) ||
      !parsed.stage ||
      typeof parsed.stage !== 'object'
    ) {
      setJsonError(
        'Để hiển thị dạng biểu mẫu, cấu hình cần có palette (mảng), sprites (mảng), checklist (mảng) và stage (đối tượng). Hãy sửa trong JSON hoặc dùng nút "Kiểm tra JSON".'
      );
      return;
    }
    const normalized = normalizeConfig(parsed);
    setConfig(normalized);
    setScriptDrafts(initScriptDrafts(normalized));
    setInitialProgramText(
      normalized.project?.initialProgram
        ? JSON.stringify(normalized.project.initialProgram, null, 2)
        : ''
    );
    setTemplateDrafts(initTemplateDrafts(normalized));
    setMessagesText((normalized.messages || []).join(', '));
    setJsonError(null);
    setMode('form');
  };

  // ----- Validation against backend single source of truth -----
  const runValidation = async (
    targetStatus: LessonStatus
  ): Promise<{ ok: boolean; cfg: StageConfig | null; warnings: FieldIssue[] }> => {
    clearFeedback();
    setNotice(null);

    const { cfg, issues } = resolveConfigForAction();
    if (issues.length || !cfg) {
      setFieldErrors(issues);
      return { ok: false, cfg: null, warnings: [] };
    }

    setValidating(true);
    try {
      const res = await api.scratch.validateStageLesson({
        course_id: courseId,
        lesson_id: savedLessonId ?? undefined,
        lesson_num: lessonNum,
        title: title.trim(),
        goal: goal.trim(),
        hints: hints.map((h) => h.trim()).filter(Boolean),
        status: targetStatus,
        stage_config: cfg,
      });
      setFieldErrors(res.errors || []);
      setWarnings(res.warnings || []);
      return { ok: Boolean(res.valid), cfg, warnings: res.warnings || [] };
    } catch (err: any) {
      const issuesList: FieldIssue[] = Array.isArray(err?.errors) && err.errors.length
        ? err.errors
        : [{ field: 'general', message: err?.message || 'Không kiểm tra được cấu hình bài học.' }];
      setFieldErrors(issuesList);
      setWarnings(Array.isArray(err?.warnings) ? err.warnings : []);
      return { ok: false, cfg: null, warnings: [] };
    } finally {
      setValidating(false);
    }
  };

  const handleValidateClick = async () => {
    const target: LessonStatus = status;
    const res = await runValidation(target);
    if (res.ok) {
      playSynthSound('powerup');
      setNotice(
        target === 'published'
          ? 'Cấu hình hợp lệ để xuất bản. Bạn có thể xem trước hoặc bấm Lưu bài học.'
          : 'Cấu hình hợp lệ cho bản nháp. Bạn có thể xem trước hoặc bấm Lưu bài học.'
      );
    } else {
      playSynthSound('incorrect');
    }
  };

  // ----- Save (validates first; never submits invalid data) -----
  const handleSave = async () => {
    if (saving || validating) return;
    const targetStatus = status;
    const check = await runValidation(targetStatus);
    if (!check.ok || !check.cfg) {
      playSynthSound('incorrect');
      return;
    }
    setSaving(true);
    setErrorMessage(null);
    setNotice(null);
    try {
      const cleanHints = hints.map((h) => h.trim()).filter(Boolean);
      const gradeValue = gradeLevel.trim() !== '' ? Number(gradeLevel) : null;
      if (gradeValue !== null && !Number.isFinite(gradeValue)) {
        setFieldErrors([{ field: 'grade_level', message: 'Khối lớp phải là một số.' }]);
        setSaving(false);
        return;
      }
      const basePayload = {
        lesson_num: lessonNum,
        title: title.trim(),
        content: content.trim(),
        xp_reward: xpReward,
        engine_type: 'stage_story',
        lesson_code: lessonCode.trim() || null,
        status: targetStatus,
        grade_level: gradeValue,
        goal: goal.trim(),
        hints: cleanHints,
        stage_config: check.cfg,
      };
      let res: any;
      if (savedLessonId != null) {
        res = await api.scratch.updateLesson(savedLessonId, basePayload);
      } else {
        res = await api.scratch.createLesson({ ...basePayload, course_id: courseId });
        if (res?.lesson?.id != null) setSavedLessonId(Number(res.lesson.id));
      }
      const finalStatus: LessonStatus = res?.lesson?.status === 'published' ? 'published' : targetStatus;
      setLastSavedStatus(finalStatus);
      setWarnings(Array.isArray(res?.warnings) ? res.warnings : check.warnings);
      const statusLabel = finalStatus === 'published' ? 'đã xuất bản' : 'bản nháp';
      const msg = `Đã lưu bài "${title.trim()}" (${statusLabel}).`;
      setNotice(
        finalStatus === 'draft'
          ? `${msg} Bản nháp chưa hiển thị với học sinh cho tới khi xuất bản.`
          : `${msg} Học sinh có thể thấy bài này.`
      );
      playSynthSound('victory');
      await Promise.resolve(onSaved?.(res?.lesson, msg));
    } catch (err: any) {
      playSynthSound('incorrect');
      const issues: FieldIssue[] = Array.isArray(err?.errors) ? err.errors : [];
      if (issues.length) setFieldErrors(issues);
      else setErrorMessage(err?.message || 'Không thể lưu bài học Scratch.');
      if (Array.isArray(err?.warnings)) setWarnings(err.warnings);
    } finally {
      setSaving(false);
    }
  };

  // ----- Preview exactly like child (draft config allowed) -----
  const handlePreview = async () => {
    if (validating) return;
    const check = await runValidation('draft');
    if (!check.ok || !check.cfg) {
      setErrorMessage('Chưa thể xem trước vì cấu hình còn lỗi. Hãy sửa các mục được đánh dấu rồi thử lại.');
      playSynthSound('incorrect');
      return;
    }
    setErrorMessage(null);
    setPreviewLesson({
      id: savedLessonId ?? undefined,
      course_id: courseId,
      lesson_num: lessonNum,
      title: title.trim() || 'Bài học sân khấu',
      content: content.trim(),
      goal: goal.trim() || title.trim() || 'Bài học sân khấu',
      hints: hints.map((h) => h.trim()).filter(Boolean),
      stage_config: check.cfg,
      engine_type: 'stage_story',
      xp_reward: xpReward,
      lesson_code: lessonCode.trim() || null,
      status,
      grade_level: gradeLevel.trim() !== '' ? Number(gradeLevel) : null,
    });
    setPreviewNonce((n) => n + 1);
  };

  // ----- Export / Import full lesson JSON -----
  const handleExportJson = () => {
    clearFeedback();
    const { cfg, issues } = resolveConfigForAction();
    if (issues.length || !cfg) {
      setFieldErrors(issues);
      return;
    }
    const payload = {
      engine_type: 'stage_story',
      lesson_num: lessonNum,
      lesson_code: lessonCode.trim() || null,
      title: title.trim(),
      grade_level: gradeLevel.trim() !== '' ? Number(gradeLevel) : null,
      xp_reward: xpReward,
      content: content.trim(),
      goal: goal.trim(),
      hints: hints.map((h) => h.trim()).filter(Boolean),
      status,
      stage_config: cfg,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `stage-lesson-${lessonNum}-${(lessonCode.trim() || 'bai-hoc').replace(/[^a-zA-Z0-9_-]+/g, '-')}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setNotice('Đã xuất tệp JSON bài học.');
  };

  const applyImportedJson = (text: string, sourceLabel: string) => {
    clearFeedback();
    setNotice(null);
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch (err: any) {
      setErrorMessage(`Không nhập được JSON: ${err.message}`);
      return;
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      setErrorMessage('Nội dung JSON phải là một đối tượng.');
      return;
    }
    const rawCfg =
      parsed.stage_config && typeof parsed.stage_config === 'object' && !Array.isArray(parsed.stage_config)
        ? parsed.stage_config
        : Array.isArray(parsed.sprites) || Array.isArray(parsed.palette)
          ? parsed
          : null;
    if (!rawCfg) {
      setErrorMessage(
        'JSON thiếu trường "stage_config" (hoặc không đúng định dạng cấu hình sân khấu).'
      );
      return;
    }
    if (typeof parsed.title === 'string') setTitle(parsed.title);
    if (typeof parsed.lesson_num === 'number') setLessonNum(parsed.lesson_num);
    if (typeof parsed.lesson_code === 'string' || parsed.lesson_code === null) {
      setLessonCode(parsed.lesson_code || '');
    }
    if (typeof parsed.xp_reward === 'number') setXpReward(parsed.xp_reward);
    if (typeof parsed.content === 'string') setContent(parsed.content);
    if (typeof parsed.goal === 'string') setGoal(parsed.goal);
    if (typeof parsed.grade_level === 'number') setGradeLevel(String(parsed.grade_level));
    if (Array.isArray(parsed.hints)) {
      setHints([0, 1, 2].map((i) => (typeof parsed.hints[i] === 'string' ? parsed.hints[i] : '')));
    }
    if (parsed.status === 'draft' || parsed.status === 'published') setStatus(parsed.status);

    const normalized = normalizeConfig(rawCfg);
    setConfig(normalized);
    setScriptDrafts(initScriptDrafts(normalized));
    setInitialProgramText(
      normalized.project?.initialProgram
        ? JSON.stringify(normalized.project.initialProgram, null, 2)
        : ''
    );
    setTemplateDrafts(initTemplateDrafts(normalized));
    setMessagesText((normalized.messages || []).join(', '));
    setJsonText(JSON.stringify(normalized, null, 2));
    setJsonError(null);
    setMode('form');
    setNotice(`Đã nhập JSON từ ${sourceLabel}. Hãy bấm Kiểm tra hoặc Xem trước trước khi lưu.`);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      applyImportedJson(text, `tệp ${file.name}`);
    } catch (err: any) {
      setErrorMessage(`Không đọc được tệp JSON: ${err.message || err}`);
    }
  };

  const resetToNewDefaults = () => {
    const cfg = defaultConfig();
    setSavedLessonId(null);
    setLessonNum(nextLessonNum);
    setTitle('');
    setContent('');
    setGoal('');
    setXpReward(100);
    setLessonCode('');
    setGradeLevel('');
    setStatus('draft');
    setLastSavedStatus(null);
    setHints(['', '', '']);
    setConfig(cfg);
    setScriptDrafts(initScriptDrafts(cfg));
    setInitialProgramText('');
    setTemplateDrafts([]);
    setMessagesText('');
    setJsonText(JSON.stringify(cfg, null, 2));
    setJsonError(null);
    setMode('form');
    clearFeedback();
    setNotice('Đã làm mới biểu mẫu soạn bài sân khấu.');
  };

  // ----- Checklist param renderer -----
  const renderMultiChipList = (
    options: { value: string; label: string }[],
    selected: string[],
    onToggle: (value: string) => void
  ) => (
    <div className="flex flex-wrap gap-1.5">
      {options.map((opt) => {
        const active = selected.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onToggle(opt.value)}
            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
              active
                ? 'bg-indigo-600 border-indigo-700 text-white'
                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {active ? '✓ ' : ''}
            {opt.label}
          </button>
        );
      })}
    </div>
  );

  const renderChecklistParams = (item: any, onParams: (next: any) => void) => {
    const params = item.params && typeof item.params === 'object' ? item.params : {};
    const setParam = (key: string, value: any) => {
      const next = { ...params };
      if (value === undefined || value === null || value === '') delete next[key];
      else next[key] = value;
      onParams(next);
    };
    const numField = (key: string, labelText: string, allowEmpty = false) => (
      <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
        <span>{labelText}</span>
        <CompactNumberInput
          step="any"
          value={params[key] ?? ''}
          allowEmpty={allowEmpty}
          onChange={(next) => setParam(key, next)}
          className="min-h-[36px] w-28 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
        />
      </label>
    );
    const varOptions = variablesList
      .filter((v: any) => typeof v?.name === 'string' && v.name)
      .map((v: any) => ({ value: v.name, label: `${v.label || v.name} (${v.name})` }));
    const spriteOptions = spriteList
      .filter((s: any) => typeof s?.id === 'string' && s.id)
      .map((s: any) => ({ value: s.id, label: `${s.name || s.id} (${s.id})` }));
    const zoneOptions = colorZones
      .filter((z: any) => typeof z?.id === 'string' && z.id)
      .map((z: any) => ({ value: z.id, label: `${z.label || z.id} (${z.id})` }));
    const keyOptions = Object.entries(STAGE_KEYS).map(([k, label]) => ({ value: k, label }));
    const selectField = (
      key: string,
      labelText: string,
      options: { value: string; label: string }[],
      opts: { allowEmpty?: boolean; emptyLabel?: string; valueDefault?: string } = {}
    ) => (
      <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
        <span>{labelText}</span>
        <select
          value={params[key] ?? opts.valueDefault ?? ''}
          onChange={(e) => setParam(key, e.target.value)}
          className="min-h-[36px] max-w-[240px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
        >
          {opts.allowEmpty !== false && (
            <option value="">{opts.emptyLabel ?? '— Không chỉ định —'}</option>
          )}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
    const textField = (key: string, labelText: string, placeholder?: string) => (
      <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
        <span>{labelText}</span>
        <input
          type="text"
          value={params[key] ?? ''}
          onChange={(e) => setParam(key, e.target.value)}
          placeholder={placeholder}
          className="min-h-[36px] w-56 rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
        />
      </label>
    );
    const opOptions = IMPLEMENTED_OPS.map((d) => ({
      value: d.op,
      label: `${STAGE_GROUP_LABELS[d.group] || d.group} · ${d.label}`,
    }));

    switch (item.type) {
      case 'sprites_with_event':
        return (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
              <span>Sự kiện</span>
              <select
                value={params.event || ''}
                onChange={(e) => setParam('event', e.target.value)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
              >
                <option value="">— Chọn sự kiện —</option>
                {STAGE_EVENT_OPS.map((op) => (
                  <option key={op} value={op}>
                    {STAGE_BLOCK_DEFS[op]?.label || op}
                  </option>
                ))}
              </select>
            </label>
            {numField('min_sprites', 'Số nhân vật tối thiểu', true)}
          </div>
        );
      case 'sprites_with_block':
      case 'has_block':
        return (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
              <span>Khối lệnh</span>
              <select
                value={params.op || ''}
                onChange={(e) => setParam('op', e.target.value)}
                className="min-h-[36px] max-w-[230px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
              >
                <option value="">— Chọn khối —</option>
                {opOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </label>
            {item.type === 'has_block'
              ? numField('min', 'Số lần tối thiểu', true)
              : numField('min_sprites', 'Số nhân vật tối thiểu', true)}
          </div>
        );
      case 'has_any_block':
        return (
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-slate-600 block">
              Chọn một hoặc nhiều khối (thường dùng các khối trong bảng khối của bài):
            </span>
            {renderMultiChipList(opOptions, Array.isArray(params.ops) ? params.ops : [], (value) => {
              const cur: string[] = Array.isArray(params.ops) ? params.ops : [];
              setParam('ops', cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value]);
            })}
            {numField('min', 'Số lần tối thiểu', true)}
          </div>
        );
      case 'receiver_responds': {
        const actionOps: string[] = Array.isArray(params.action_ops) ? params.action_ops : [];
        const actionOptions = opOptions.filter((o) => !STAGE_EVENT_OPS.includes(o.value));
        return (
          <div className="space-y-2">
            <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
              <span>Khối nói của người nhận</span>
              <select
                value={params.say_op || 'looks_say_for'}
                onChange={(e) => setParam('say_op', e.target.value)}
                className="min-h-[36px] max-w-[260px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
              >
                <option value="looks_say_for">Nói trong giây (looks_say_for)</option>
                <option value="looks_think_for">Nghĩ trong giây (looks_think_for)</option>
              </select>
            </label>
            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1">
                Khối hành động của người nhận:
              </span>
              {renderMultiChipList(actionOptions, actionOps, (value) => {
                setParam(
                  'action_ops',
                  actionOps.includes(value)
                    ? actionOps.filter((x) => x !== value)
                    : [...actionOps, value]
                );
              })}
            </div>
            {numField('min', 'Số người nhận tối thiểu', true)}
          </div>
        );
      }
      case 'alternating_dialogue':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {numField('turns', 'Số lượt thoại', true)}
            {numField('min_sprites', 'Số nhân vật tối thiểu', true)}
          </div>
        );
      case 'key_backdrop_changes':
        return (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[11px] font-bold text-slate-600 flex flex-col gap-1">
              <span>Phím bấm</span>
              <select
                value={params.key || ''}
                onChange={(e) => setParam('key', e.target.value)}
                className="min-h-[36px] rounded-lg border border-slate-200 bg-white px-2 text-xs font-bold"
              >
                <option value="">— Chọn phím —</option>
                {Object.entries(STAGE_KEYS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            {numField('min', 'Số lần tối thiểu', true)}
          </div>
        );
      case 'backdrop_sequence': {
        const sequence: string[] = Array.isArray(params.sequence) ? params.sequence : [];
        return (
          <div className="space-y-2">
            <span className="text-[11px] font-bold text-slate-600 block">
              Bấm theo thứ tự phông nền cần xuất hiện:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {backdropKeys.map((key) => {
                const idx = sequence.indexOf(key);
                const active = idx >= 0;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() =>
                      setParam(
                        'sequence',
                        active ? sequence.filter((b) => b !== key) : [...sequence, key]
                      )
                    }
                    className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                      active
                        ? 'bg-violet-600 border-violet-700 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {active ? `${idx + 1}. ` : '+ '}
                    {STAGE_BACKDROPS[key]?.label || key}
                  </button>
                );
              })}
            </div>
          </div>
        );
      }
      case 'sprites_count':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {numField('min', 'Tối thiểu', true)}
            {numField('max', 'Tối đa (có thể bỏ trống)', true)}
          </div>
        );
      case 'matched_receiver':
      case 'broadcast_paired':
      case 'sprite_click_dialogue':
      case 'backdrop_changes':
      case 'say_in_distinct_backdrops':
      case 'distinct_backdrops':
      case 'project_backdrops':
      case 'dialogue_lines':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {numField('min', 'Số lượng tối thiểu', true)}
          </div>
        );
      case 'has_condition': {
        const condOps = ['control_if', 'control_if_else', 'control_repeat_until'];
        const selectedOps: string[] =
          Array.isArray(params.block_ops) && params.block_ops.length ? params.block_ops : [];
        const kind = params.kind || '';
        return (
          <div className="space-y-2.5">
            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1">
                Khối điều kiện được tính (bỏ trống = cả 3 loại):
              </span>
              {renderMultiChipList(
                condOps.map((op) => ({ value: op, label: STAGE_BLOCK_DEFS[op]?.label || op })),
                selectedOps,
                (value) => {
                  const next = selectedOps.includes(value)
                    ? selectedOps.filter((x) => x !== value)
                    : [...selectedOps, value];
                  setParam('block_ops', next.length ? next : undefined);
                }
              )}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {selectField('kind', 'Loại điều kiện', [
                { value: 'key_pressed', label: 'Bấm phím' },
                { value: 'touching_sprite', label: 'Chạm nhân vật' },
                { value: 'touching_color', label: 'Chạm vùng màu' },
                { value: 'touching_edge', label: 'Chạm mép sân khấu' },
                { value: 'compare', label: 'So sánh hai giá trị' },
              ])}
              {kind === 'key_pressed' && selectField('key', 'Phím', keyOptions)}
              {kind === 'touching_sprite' && selectField('target', 'Nhân vật cần chạm', spriteOptions)}
              {kind === 'touching_color' && selectField('color', 'Vùng màu', zoneOptions)}
              {kind === 'compare' && (
                <>
                  {selectField('variable', 'Biến trong phép so sánh', varOptions)}
                  {selectField('op', 'Phép so sánh', [
                    { value: 'gt', label: '> (lớn hơn)' },
                    { value: 'lt', label: '< (nhỏ hơn)' },
                    { value: 'eq', label: '= (bằng)' },
                  ])}
                  {numField('value', 'Giá trị so sánh', true)}
                </>
              )}
              {selectField('sprite', 'Chỉ tính cho nhân vật', spriteOptions)}
              {numField('min', 'Số khối điều kiện tối thiểu', true)}
            </div>
          </div>
        );
      }
      case 'variable_initialized':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('variable', 'Biến', varOptions, { valueDefault: varOptions[0]?.value || '' })}
            {numField('value', 'Giá trị đặt lúc bắt đầu', true)}
          </div>
        );
      case 'var_once_per_touch':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('variable', 'Biến đếm', varOptions, { valueDefault: varOptions[0]?.value || '' })}
            {selectField('sprite', 'Nhân vật chạm', spriteOptions)}
            {selectField('target', 'Chạm vào (nhân vật)', spriteOptions)}
            {numField('max_per_touch', 'Tối đa lần đổi mỗi lần chạm', true)}
            {numField('min_touches', 'Số lần chạm tối thiểu', true)}
            {numField('expected_delta', 'Giá trị đổi mỗi lần chạm', true)}
          </div>
        );
      case 'score_matches_touches': {
        const scoreDefault = varOptions.find((v) => v.value === 'score')?.value || varOptions[0]?.value || '';
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('variable', 'Biến điểm', varOptions, { valueDefault: scoreDefault })}
            {selectField('sprite', 'Nhân vật chạm', spriteOptions)}
            {selectField('target', 'Chạm vào (nhân vật)', spriteOptions)}
            {numField('expected_delta', 'Điểm cộng mỗi lần chạm', true)}
            {numField('min_touches', 'Số lần chạm tối thiểu', true)}
            {numField('max_per_touch', 'Tối đa lần đổi mỗi lần chạm', true)}
          </div>
        );
      }
      case 'returns_to_start_after_touch':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('sprite', 'Nhân vật quay về', spriteOptions)}
            {selectField('target', 'Chạm vào (nhân vật)', spriteOptions)}
            {numField('start_x', 'Tọa độ x xuất phát (bỏ trống = vị trí ban đầu)', true)}
            {numField('start_y', 'Tọa độ y xuất phát (bỏ trống = vị trí ban đầu)', true)}
            {numField('tolerance', 'Sai số cho phép', true)}
            {numField('min', 'Số lần tối thiểu', true)}
          </div>
        );
      case 'game_end':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('result', 'Kết quả mong đợi', [
              { value: 'win', label: 'Thắng (win)' },
              { value: 'lose', label: 'Thua (lose)' },
            ])}
            {textField('text', 'Câu kết thúc chứa chữ', 'vd: Chúc mừng')}
            {numField('min', 'Số khối kết thúc tối thiểu', true)}
          </div>
        );
      case 'game_end_rules': {
        const winDefault =
          params.win_variable ?? (varOptions.some((v) => v.value === 'score') ? 'score' : '');
        const loseDefault =
          params.lose_variable ?? (varOptions.some((v) => v.value === 'lives') ? 'lives' : '');
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('win_variable', 'Biến thắng', varOptions, { valueDefault: winDefault })}
            {numField('win_value', 'Mốc thắng (>=)', true)}
            {selectField('lose_variable', 'Biến thua', varOptions, { valueDefault: loseDefault })}
            {numField('lose_value', 'Mốc thua (<=)', true)}
          </div>
        );
      }
      case 'clock_time_up': {
        const countdownDefault =
          params.variable ??
          ((variablesList.find((v: any) => v?.kind === 'countdown')?.name as string) || '');
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('variable', 'Biến đồng hồ (kiểu countdown)', varOptions, {
              valueDefault: countdownDefault,
            })}
            {numField('tolerance', 'Sai số thời gian (giây)', true)}
          </div>
        );
      }
      case 'speed_increases':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('sprite', 'Nhân vật rơi/lướt', spriteOptions)}
            {selectField('kind', 'Loại chuyển động', [
              { value: 'fall', label: 'Rơi ngẫu nhiên (fall)' },
              { value: 'glide', label: 'Lướt tới vị trí (glide)' },
              { value: 'variable', label: 'Biến (variable)' },
              { value: 'any', label: 'Bất kỳ (any)' },
            ])}
            {numField('min_falls', 'Số lần rơi tối thiểu', true)}
            {numField('ratio', 'Tỉ lệ nửa sau/nửa đầu tối đa (0–1)', true)}
          </div>
        );
      case 'key_continuous_move': {
        const selectedKeys: string[] = Array.isArray(params.keys)
          ? params.keys
          : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
        return (
          <div className="space-y-2">
            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1">
                Các phím phải di chuyển liên tục khi giữ (mặc định 4 mũi tên):
              </span>
              {renderMultiChipList(keyOptions, selectedKeys, (value) => {
                const cur: string[] = Array.isArray(params.keys)
                  ? params.keys
                  : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
                const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
                setParam('keys', next.length ? next : undefined);
              })}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {selectField('sprite', 'Nhân vật được điều khiển', spriteOptions)}
              {numField('min_distance', 'Quãng đường tối thiểu', true)}
              {numField('stop_tolerance', 'Sai số cho phép khi dừng', true)}
            </div>
          </div>
        );
      }
      case 'sprite_inside_stage':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField(
              'sprite',
              'Nhân vật cần luôn nằm trong sân khấu',
              [{ value: '*', label: 'Tất cả nhân vật (*)' }, ...spriteOptions],
              { valueDefault: '*' }
            )}
          </div>
        );
      case 'random_safe_spawn':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {selectField('sprite', 'Nhân vật xuất hiện ngẫu nhiên', spriteOptions)}
            {selectField('avoid', 'Không được đè lên nhân vật', spriteOptions)}
            {numField('min', 'Số lần xuất hiện tối thiểu', true)}
            {numField('distinct_min', 'Số vị trí khác nhau tối thiểu', true)}
          </div>
        );
      case 'project_game_rules':
        return (
          <div className="flex flex-wrap items-end gap-2">
            {numField('min_custom_rules', 'Số quy tắc tự chọn tối thiểu', true)}
          </div>
        );
      case 'project_has_game_logic': {
        const selectedVars: string[] = Array.isArray(params.variables) ? params.variables : [];
        return (
          <div className="space-y-2">
            <div>
              <span className="text-[11px] font-bold text-slate-600 block mb-1">
                Biến game cần dùng (bỏ trống = score/lives hoặc mọi biến của bài):
              </span>
              {varOptions.length > 0 ? (
                renderMultiChipList(varOptions, selectedVars, (value) => {
                  const next = selectedVars.includes(value)
                    ? selectedVars.filter((x) => x !== value)
                    : [...selectedVars, value];
                  setParam('variables', next.length ? next : undefined);
                })
              ) : (
                <p className="text-[11px] font-semibold text-amber-700">
                  Bài chưa cấu hình biến nào ở mục 3.
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              {numField('min_conditions', 'Số khối điều kiện tối thiểu', true)}
            </div>
          </div>
        );
      }
      default:
        return (
          <p className="text-[11px] text-slate-500 font-semibold">
            Loại checklist này không có tham số bổ sung.
          </p>
        );
    }
  };

  const renderChecklistSection = (scope: ChecklistScope, items: any[]) => {
    const prefix = scope === 'main' ? 'stage_config.checklist' : 'stage_config.project.checklist';
    const varNames = variablesList
      .map((v: any) => v?.name)
      .filter((n: any) => typeof n === 'string' && n) as string[];
    const pickVar = (...preferred: string[]) => preferred.find((n) => varNames.includes(n)) || varNames[0] || '';
    const countdownVar =
      (variablesList.find((v: any) => v?.kind === 'countdown')?.name as string) || '';
    return (
      <div className="space-y-3">
        {items.length === 0 && (
          <p className="text-xs font-semibold text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-3">
            {scope === 'main'
              ? 'Chưa có mục checklist nào. Bản nháp có thể để trống nhưng khi xuất bản cần ít nhất một mục checklist.'
              : 'Chưa có mục checklist nào cho dự án. Khi bật dự án và xuất bản cần ít nhất một mục checklist.'}
          </p>
        )}
        {items.map((item, idx) => (
          <div
            key={idx}
            className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
          >
            <div className="flex flex-wrap items-start gap-2">
              <div className="w-full sm:w-40">
                <label className={labelClass}>Mã mục (id):</label>
                <input
                  type="text"
                  value={item.id || ''}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, id: e.target.value };
                    updateChecklistItems(scope, next);
                  }}
                  className={inputClass}
                  placeholder="vd: say_hello"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className={labelClass}>Nhãn hiển thị cho bé:</label>
                <input
                  type="text"
                  value={item.label || ''}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, label: e.target.value };
                    updateChecklistItems(scope, next);
                  }}
                  className={inputClass}
                  placeholder="Ví dụ: Khỉ Con nói lời chào"
                />
              </div>
              <button
                type="button"
                onClick={() => updateChecklistItems(scope, items.filter((_: any, i: number) => i !== idx))}
                className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                title="Xóa mục checklist"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div>
                <label className={labelClass}>Loại kiểm tra:</label>
                <select
                  value={item.type || ''}
                  onChange={(e) => {
                    const newType = e.target.value;
                    let params: any = {};
                    if (newType === 'sprites_with_event') params = { event: 'event_when_sprite_clicked', min_sprites: 1 };
                    else if (newType === 'sprites_with_block') params = { op: 'looks_say_for', min_sprites: 1 };
                    else if (newType === 'has_block') params = { op: 'looks_say_for', min: 1 };
                    else if (newType === 'has_any_block') params = { ops: ['looks_say_for'], min: 1 };
                    else if (newType === 'receiver_responds') params = { say_op: 'looks_say_for', action_ops: ['looks_switch_costume'], min: 1 };
                    else if (newType === 'alternating_dialogue') params = { turns: 2, min_sprites: 2 };
                    else if (newType === 'key_backdrop_changes') params = { key: 'space', min: 1 };
                    else if (newType === 'backdrop_sequence') params = { sequence: ['forest', 'space'] };
                    else if (newType === 'sprites_count') params = { min: 2, max: 3 };
                    else if (newType === 'has_condition') params = { min: 1 };
                    else if (newType === 'variable_initialized') {
                      const v = pickVar('score');
                      params = { ...(v ? { variable: v } : {}), value: 0 };
                    } else if (newType === 'var_once_per_touch') {
                      const v = pickVar('score');
                      params = {
                        ...(v ? { variable: v } : {}),
                        min_touches: 2,
                        max_per_touch: 1,
                        expected_delta: 1,
                      };
                    } else if (newType === 'score_matches_touches') {
                      const v = pickVar('score');
                      params = {
                        ...(v ? { variable: v } : {}),
                        expected_delta: 1,
                        min_touches: 2,
                        max_per_touch: 1,
                      };
                    } else if (newType === 'returns_to_start_after_touch') {
                      params = { min: 1, tolerance: 25 };
                    } else if (newType === 'game_end') {
                      params = { result: 'win', min: 1 };
                    } else if (newType === 'game_end_rules') {
                      const winVar = pickVar('score');
                      const loseVar = pickVar('lives');
                      params = {
                        ...(winVar ? { win_variable: winVar } : {}),
                        win_value: 5,
                        ...(loseVar ? { lose_variable: loseVar } : {}),
                        lose_value: 0,
                      };
                    } else if (newType === 'clock_time_up') {
                      params = { ...(countdownVar ? { variable: countdownVar } : {}), tolerance: 1.5 };
                    } else if (newType === 'speed_increases') {
                      params = { kind: 'fall', min_falls: 4, ratio: 0.85 };
                    } else if (newType === 'key_continuous_move') {
                      params = { min_distance: 8, stop_tolerance: 25 };
                    } else if (newType === 'sprite_inside_stage') {
                      params = { sprite: '*' };
                    } else if (newType === 'random_safe_spawn') {
                      params = { min: 2, distinct_min: 2 };
                    } else if (newType === 'project_game_rules') {
                      params = { min_custom_rules: 2 };
                    } else if (newType === 'project_has_game_logic') {
                      params = { min_conditions: 1 };
                    } else params = { min: 1 };
                    const next = [...items];
                    next[idx] = { ...item, type: newType, params };
                    updateChecklistItems(scope, next);
                  }}
                  className={inputClass}
                >
                  <option value="">— Chọn loại kiểm tra —</option>
                  {STAGE_CHECKLIST_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {CHECKLIST_TYPE_LABELS[type] || type} ({type})
                    </option>
                  ))}
                </select>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-2.5">
                <span className="text-[11px] font-bold text-slate-500 block mb-1.5">Tham số kiểm tra:</span>
                {renderChecklistParams(item, (nextParams) => {
                  const next = [...items];
                  next[idx] = { ...item, params: nextParams };
                  updateChecklistItems(scope, next);
                })}
              </div>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() => {
            const newItem = {
              id: newId(scope === 'main' ? 'item' : 'proj_item'),
              label: 'Mục hoàn thành mới',
              type: 'has_block',
              params: { op: 'looks_say_for', min: 1 },
            };
            updateChecklistItems(scope, [...items, newItem]);
          }}
          className="min-h-[44px] px-3.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" /> Thêm mục checklist
        </button>
      </div>
    );
  };

  const selectedPaletteSet = new Set(paletteList);
  const hasEventInPalette = paletteList.some((op) => STAGE_EVENT_OPS.includes(op));

  return (
    <div className="space-y-5" data-testid="admin-stage-editor">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <span className="text-[10px] font-bold text-fuchsia-600 uppercase tracking-widest block">
            🎭 Sân khấu kể chuyện · {courseTitle || courseId}
          </span>
          <h3 className="text-base font-black text-slate-800 flex flex-wrap items-center gap-2">
            <span>{savedLessonId ? `Chỉnh sửa bài sân khấu #${lessonNum}` : 'Soạn bài sân khấu mới'}</span>
            <span
              className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                status === 'published'
                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                  : 'bg-amber-100 text-amber-800 border-amber-300'
              }`}
            >
              {status === 'published' ? 'ĐÃ XUẤT BẢN' : 'BẢN NHÁP'}
            </span>
            {lastSavedStatus === 'draft' && status === 'published' && (
              <span className="text-[10px] font-bold text-amber-700">(bản lưu gần nhất vẫn là nháp)</span>
            )}
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePreview}
            disabled={validating || saving}
            className="min-h-[44px] px-3.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Xem trước đúng giao diện học sinh thấy, không lưu XP hay tiến độ"
          >
            <Eye className="w-4 h-4" /> Xem trước như bé
          </button>
          <button
            type="button"
            onClick={handleValidateClick}
            disabled={validating || saving}
            className="min-h-[44px] px-3.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            {validating ? 'Đang kiểm tra...' : 'Kiểm tra'}
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-3.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer"
            >
              Hủy / Đóng
            </button>
          )}
        </div>
      </div>

      {/* Action toolbar: import/export + edit mode */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-2xl p-2.5">
        <div className="flex items-center gap-1.5 bg-white rounded-xl p-1 border border-slate-200">
          <button
            type="button"
            onClick={() => (mode === 'json' ? switchJsonToForm() : undefined)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-black cursor-pointer ${
              mode === 'form' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            Biểu mẫu
          </button>
          <button
            type="button"
            onClick={() => (mode === 'form' ? switchFormToJson() : undefined)}
            className={`min-h-[38px] px-3 rounded-lg text-xs font-black cursor-pointer ${
              mode === 'json' ? 'bg-indigo-600 text-white' : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            JSON nâng cao
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Nhập JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportFile}
            className="hidden"
            data-testid="stage-json-file-input"
          />
          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Xuất JSON
          </button>
          {!savedLessonId && (
            <button
              type="button"
              onClick={resetToNewDefaults}
              className="min-h-[40px] px-3 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Làm mới
            </button>
          )}
        </div>
      </div>

      {/* Feedback banners */}
      {errorMessage && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-rose-800 text-xs font-bold flex items-start gap-2">
          <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{errorMessage}</span>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="rounded-2xl border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 text-xs font-bold flex items-start gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}
      {fieldErrors.length > 0 && (
        <div
          role="alert"
          data-testid="stage-editor-errors"
          className="rounded-2xl border border-rose-300 bg-rose-50 p-3.5 text-rose-900"
        >
          <p className="text-xs font-black flex items-center gap-1.5 mb-2">
            <XCircle className="w-4 h-4" />
            Còn {fieldErrors.length} lỗi cần sửa trước khi lưu / xem trước:
          </p>
          <ul className="space-y-1.5">
            {fieldErrors.map((issue, idx) => (
              <li key={idx} className="text-[11px] sm:text-xs font-semibold flex flex-wrap gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-rose-200/70 font-black text-rose-900 shrink-0">
                  {fieldLabel(issue.field)}
                </span>
                <span className="text-rose-800">{issue.message}</span>
                <code className="text-[10px] text-rose-500 font-mono">{issue.field}</code>
              </li>
            ))}
          </ul>
        </div>
      )}
      {warnings.length > 0 && (
        <div
          role="status"
          data-testid="stage-editor-warnings"
          className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-900"
        >
          <p className="text-xs font-black flex items-center gap-1.5 mb-2">
            <AlertTriangle className="w-4 h-4" />
            Cảnh báo ({warnings.length}) — không chặn lưu nhưng nên kiểm tra:
          </p>
          <ul className="space-y-1">
            {warnings.map((w, idx) => (
              <li key={idx} className="text-[11px] sm:text-xs font-semibold flex flex-wrap gap-1.5">
                <span className="px-1.5 py-0.5 rounded bg-amber-200/70 font-black shrink-0">
                  {fieldLabel(w.field)}
                </span>
                <span>{w.message}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {mode === 'json' ? (
        <div className="space-y-3">
          <div className="rounded-2xl border border-indigo-200 bg-indigo-50 p-3 text-[11px] sm:text-xs font-semibold text-indigo-900 leading-relaxed">
            <FileJson className="w-4 h-4 inline mr-1" />
            Nhập toàn bộ <code className="font-mono">stage_config</code> dạng JSON (palette, stage, sprites, scripts mẫu,
            checklist, project.initialProgram...). Bấm <b>Kiểm tra JSON</b> để đối chiếu với máy chủ trước khi áp dụng hoặc
            lưu. Khi lưu, hệ thống luôn kiểm tra lại và không lưu cấu hình lỗi.
          </div>
          <textarea
            value={jsonText}
            onChange={(e) => {
              setJsonText(e.target.value);
              setJsonError(null);
            }}
            spellCheck={false}
            rows={24}
            data-testid="stage-json-editor"
            className="w-full rounded-2xl border-2 border-slate-200 bg-slate-950 text-emerald-200 p-3 font-mono text-[11px] leading-relaxed focus:border-indigo-400 focus:outline-none"
          />
          {jsonError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-rose-800 text-xs font-bold flex items-start gap-2">
              <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{jsonError}</span>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleValidateClick}
              disabled={validating}
              className="min-h-[44px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" /> {validating ? 'Đang kiểm tra...' : 'Kiểm tra JSON'}
            </button>
            <button
              type="button"
              onClick={switchJsonToForm}
              className="min-h-[44px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-black flex items-center gap-1.5 cursor-pointer"
            >
              <FileJson className="w-4 h-4" /> Áp dụng vào biểu mẫu
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {/* A. Lesson meta */}
          <section className="rounded-2xl border border-slate-200 p-4 space-y-3">
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">1. Thông tin bài học</h4>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-2">
                <label className={labelClass}>Bài số:</label>
                <CompactNumberInput
                  min={1}
                  value={lessonNum}
                  onChange={(next) => setLessonNum(next)}
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('lesson_num')} />
              </div>
              <div className="sm:col-span-7">
                <label className={labelClass}>Tiêu đề bài học:</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ví dụ: Bấm vào Khỉ Con"
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('title')} />
              </div>
              <div className="sm:col-span-3">
                <label className={labelClass}>Thưởng XP:</label>
                <CompactNumberInput
                  value={xpReward}
                  onChange={(next) => setXpReward(next)}
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('xp_reward')} />
              </div>
              <div className="sm:col-span-4">
                <label className={labelClass}>Mã bài (lesson_code):</label>
                <input
                  type="text"
                  value={lessonCode}
                  onChange={(e) => setLessonCode(e.target.value)}
                  placeholder="vd: sc4_u3_l1"
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('lesson_code')} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Khối lớp:</label>
                <input
                  type="number"
                  value={gradeLevel}
                  onChange={(e) => setGradeLevel(e.target.value)}
                  placeholder="2-3"
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('grade_level')} />
              </div>
              <div className="sm:col-span-6">
                <label className={labelClass}>Trạng thái:</label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStatus('draft');
                      clearFeedback();
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-black cursor-pointer ${
                      status === 'draft'
                        ? 'bg-amber-500 border-amber-600 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    📝 Bản nháp (ẩn với học sinh)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStatus('published');
                      clearFeedback();
                    }}
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-black cursor-pointer ${
                      status === 'published'
                        ? 'bg-emerald-600 border-emerald-700 text-white'
                        : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    🚀 Xuất bản
                  </button>
                </div>
                {status === 'published' && (
                  <p className="text-[11px] font-semibold text-emerald-700 mt-1">
                    Xuất bản yêu cầu: có mục tiêu, ít nhất 1 nhân vật, checklist hoàn thành không rỗng và mọi khối đều hợp lệ.
                  </p>
                )}
                {lesson?.status === 'published' && status === 'draft' && (
                  <p className="text-[11px] font-semibold text-amber-700 mt-1">
                    Lưu ở trạng thái nháp sẽ ẩn bài này khỏi danh sách của học sinh.
                  </p>
                )}
                <FieldErrors messages={errorsFor('status')} />
              </div>

              <div className="sm:col-span-12">
                <label className={labelClass}>Mục tiêu hiển thị cho bé (bắt buộc khi xuất bản):</label>
                <textarea
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  rows={2}
                  placeholder="Ví dụ: Bấm vào Khỉ Con để nghe bạn ấy chào bé nhé!"
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('goal')} />
              </div>

              <div className="sm:col-span-12">
                <label className={labelClass}>Mô tả ngắn (content):</label>
                <textarea
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  rows={2}
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('content')} />
              </div>

              <div className="sm:col-span-12">
                <label className={labelClass}>Gợi ý theo bậc (tối đa 3 gợi ý, mỗi lần bé bấm sẽ mở 1 gợi ý):</label>
                <div className="space-y-2">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className="mt-2.5 w-16 shrink-0 text-[11px] font-black text-indigo-600">
                        Gợi ý {idx + 1}
                      </span>
                      <textarea
                        value={hints[idx] || ''}
                        onChange={(e) => {
                          const next = [...hints];
                          next[idx] = e.target.value;
                          setHints(next);
                        }}
                        rows={1}
                        placeholder={idx === 0 ? 'Gợi ý nhẹ nhàng đầu tiên...' : 'Có thể để trống'}
                        className={inputClass}
                      />
                    </div>
                  ))}
                </div>
                <FieldErrors messages={errorsFor('hints')} />
              </div>
            </div>
          </section>

          {/* B. Palette */}
          <section
            className={`rounded-2xl border p-4 space-y-3 ${
              sectionHasError('stage_config.palette') ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                2. Bảng khối lệnh mở khóa ({paletteList.length} khối)
              </h4>
              {!hasEventInPalette && (
                <span className="text-[11px] font-bold text-rose-600">
                  Cần chọn ít nhất một khối sự kiện (màu vàng)
                </span>
              )}
            </div>
            <div className="space-y-2.5">
              {STAGE_GROUPS_ORDER.map((group) => {
                const defs = STAGE_BLOCK_DEFS
                  ? Object.values(STAGE_BLOCK_DEFS).filter((d) => d.implemented && d.group === group)
                  : [];
                if (!defs.length) return null;
                return (
                  <div key={group}>
                    <span className="text-[11px] font-black text-slate-500 uppercase block mb-1">
                      {STAGE_GROUP_LABELS[group] || group}
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {defs.map((d) => {
                        const active = selectedPaletteSet.has(d.op);
                        return (
                          <button
                            key={d.op}
                            type="button"
                            onClick={() => togglePaletteOp(d.op)}
                            title={d.op}
                            className={`min-h-[36px] px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer transition ${
                              active
                                ? `${d.colorClass} shadow-xs`
                                : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {active ? '✓ ' : '+ '}
                            {d.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] font-semibold text-slate-500">
              Đã hỗ trợ đủ các nhóm khối cho Unit 3–4 (sự kiện, chuyển động, ngoại hình, âm thanh, điều khiển, biến, điều kiện
              lồng nhau). Khối cảm biến/clone/bút vẽ/khối tự tạo (Unit 5–6) chưa có; dữ liệu vẫn lưu dạng JSON mở để mở rộng sau này.
            </p>
            <FieldErrors messages={errorsFor('stage_config.palette')} />
          </section>

          {/* C. Stage & backdrops, messages */}
          <section
            className={`rounded-2xl border p-4 space-y-3 ${
              sectionHasError('stage_config.stage') ||
              sectionHasError('stage_config.messages') ||
              sectionHasError('stage_config.variables') ||
              sectionHasError('stage_config.game')
                ? 'border-rose-300 bg-rose-50/40'
                : 'border-slate-200'
            }`}
          >
            <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
              3. Sân khấu, vùng màu, biến & trò chơi
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Phông nền mở đầu:</label>
                <select
                  value={config.stage?.backdrop || 'forest'}
                  onChange={(e) => setInitialBackdrop(e.target.value)}
                  className={inputClass}
                >
                  {backdropKeys.map((key) => (
                    <option key={key} value={key}>
                      {STAGE_BACKDROPS[key]?.label || key}
                    </option>
                  ))}
                </select>
                <FieldErrors messages={errorsFor('stage_config.stage.backdrop')} />
              </div>
              <div>
                <label className={labelClass}>Tên tin nhắn (cách nhau dấu phẩy, có thể để trống):</label>
                <input
                  type="text"
                  value={messagesText}
                  onChange={(e) => setMessagesText(e.target.value)}
                  placeholder="vd: Chào bạn, Mở màn"
                  className={inputClass}
                />
                <FieldErrors messages={errorsFor('stage_config.messages')} />
              </div>
            </div>
            <div>
              <span className={labelClass}>Các phông nền được dùng trong bài (phông mở đầu luôn được chọn):</span>
              <div className="flex flex-wrap gap-1.5">
                {backdropKeys.map((key) => {
                  const currentBackdrop = config.stage?.backdrop || 'forest';
                  const active =
                    key === currentBackdrop ||
                    (stageBackdrops.length > 0 ? stageBackdrops.includes(key) : key === currentBackdrop);
                  const locked = key === currentBackdrop;
                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={locked}
                      onClick={() => toggleBackdrop(key)}
                      className={`min-h-[40px] px-3 rounded-xl border text-[11px] font-bold ${
                        active
                          ? 'bg-violet-600 border-violet-700 text-white'
                          : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                      } ${locked ? 'opacity-90 cursor-default' : 'cursor-pointer'}`}
                    >
                      {active ? '✓ ' : '+ '}
                      {STAGE_BACKDROPS[key]?.label || key}
                    </button>
                  );
                })}
              </div>
              <FieldErrors messages={errorsFor('stage_config.stage.backdrops')} />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-bold text-slate-600">
                  Vùng màu cảm biến (colorZones) — dùng cho điều kiện "chạm vùng màu":
                </span>
                <button
                  type="button"
                  onClick={addColorZone}
                  className="min-h-[40px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm vùng màu
                </button>
              </div>
              {colorZones.length === 0 ? (
                <p className="text-[11px] font-semibold text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-2.5">
                  Chưa có vùng màu. Chỉ cần thêm khi bài dùng cảm biến chạm màu.
                </p>
              ) : (
                <div className="space-y-2">
                  {colorZones.map((zone: any, idx: number) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 grid grid-cols-2 sm:grid-cols-12 gap-2 items-end"
                      data-testid={`stage-zone-${idx}`}
                    >
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Mã (id):</label>
                        <input
                          type="text"
                          value={zone.id || ''}
                          onChange={(e) => updateColorZone(idx, { id: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Nhãn:</label>
                        <input
                          type="text"
                          value={zone.label || ''}
                          onChange={(e) => updateColorZone(idx, { label: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Màu (#RRGGBB):</label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="color"
                            value={/^#[0-9a-fA-F]{6}$/.test(zone.color || '') ? zone.color : '#fde68a'}
                            onChange={(e) => updateColorZone(idx, { color: e.target.value })}
                            className="h-[44px] w-10 shrink-0 rounded-lg border border-slate-200 bg-white p-1 cursor-pointer"
                          />
                          <input
                            type="text"
                            value={zone.color || ''}
                            onChange={(e) => updateColorZone(idx, { color: e.target.value })}
                            placeholder="#fde68a"
                            className={inputClass}
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-1">
                        <label className={labelClass}>x:</label>
                        <CompactNumberInput
                          value={zone.x ?? 0}
                          onChange={(next) => updateColorZone(idx, { x: next })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className={labelClass}>y:</label>
                        <CompactNumberInput
                          value={zone.y ?? 0}
                          onChange={(next) => updateColorZone(idx, { y: next })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className={labelClass}>Rộng:</label>
                        <CompactNumberInput
                          value={zone.width ?? 100}
                          onChange={(next) => updateColorZone(idx, { width: next })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className={labelClass}>Cao:</label>
                        <CompactNumberInput
                          value={zone.height ?? 100}
                          onChange={(next) => updateColorZone(idx, { height: next })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeColorZone(idx)}
                          className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Xóa vùng màu"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <FieldErrors messages={errorsFor('stage_config.stage.colorZones')} />
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-bold text-slate-600">
                  Biến của bài (variables) — điểm, mạng, đồng hồ...:
                </span>
                <button
                  type="button"
                  onClick={addVariable}
                  className="min-h-[40px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Thêm biến
                </button>
              </div>
              {variablesList.length === 0 ? (
                <p className="text-[11px] font-semibold text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-2.5">
                  Chưa có biến. Thêm biến khi bài dùng điểm số, mạng, đồng hồ hoặc bộ đếm.
                </p>
              ) : (
                <div className="space-y-2">
                  {variablesList.map((v: any, idx: number) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 grid grid-cols-2 sm:grid-cols-12 gap-2 items-end"
                      data-testid={`stage-variable-${idx}`}
                    >
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Tên (không dấu):</label>
                        <input
                          type="text"
                          value={v.name || ''}
                          onChange={(e) => updateVariable(idx, { name: e.target.value })}
                          placeholder="score"
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-3">
                        <label className={labelClass}>Nhãn hiển thị:</label>
                        <input
                          type="text"
                          value={v.label || ''}
                          onChange={(e) => updateVariable(idx, { label: e.target.value })}
                          placeholder="Điểm"
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1">
                        <label className={labelClass}>Ban đầu:</label>
                        <CompactNumberInput
                          value={v.initial ?? 0}
                          onChange={(next) => updateVariable(idx, { initial: next })}
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className={labelClass}>Kiểu:</label>
                        <select
                          value={v.kind || 'number'}
                          onChange={(e) => updateVariable(idx, { kind: e.target.value })}
                          className={inputClass}
                        >
                          {Object.entries(STAGE_VARIABLE_KIND_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-1">
                        <label className={labelClass}>Đơn vị:</label>
                        <input
                          type="text"
                          value={v.unit || ''}
                          onChange={(e) => updateVariable(idx, { unit: e.target.value })}
                          placeholder="sao"
                          className={inputClass}
                        />
                      </div>
                      <div className="sm:col-span-1 flex items-end">
                        <label className="min-h-[44px] flex items-center gap-1.5 text-[11px] font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={v.showOnStage !== false}
                            onChange={(e) => updateVariable(idx, { showOnStage: e.target.checked })}
                            className="w-4 h-4 accent-indigo-600"
                          />
                          Hiện
                        </label>
                      </div>
                      <div className="sm:col-span-2 flex justify-end">
                        <button
                          type="button"
                          onClick={() => removeVariable(idx)}
                          className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                          title="Xóa biến"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <FieldErrors messages={errorsFor('stage_config.variables')} />
            </div>

            <div className="pt-1">
              <label className="min-h-[44px] inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowExpressions}
                  onChange={(e) => toggleAllowExpressions(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                Cho phép bé nhập biểu thức / biến / số ngẫu nhiên trong ô giá trị (game.allowExpressions)
              </label>
              <FieldErrors messages={errorsFor('stage_config.game')} />
            </div>
          </section>

          {/* D. Sprites */}
          <section
            className={`rounded-2xl border p-4 space-y-3 ${
              sectionHasError('stage_config.sprites') ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                4. Nhân vật ({spriteList.length})
              </h4>
              <button
                type="button"
                onClick={addSprite}
                className="min-h-[40px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Thêm nhân vật
              </button>
            </div>
            <FieldErrors messages={errorsFor('stage_config.sprites')} />
            <div className="space-y-3">
              {spriteList.map((sprite: any, idx: number) => {
                const chars = Object.keys(STAGE_CHARACTERS);
                const charKey = STAGE_CHARACTERS[sprite.character] ? sprite.character : 'monkey';
                const costumes = STAGE_CHARACTERS[charKey]?.costumes || [];
                const sid = typeof sprite.id === 'string' ? sprite.id : '';
                const scriptsText = sid in scriptDrafts ? scriptDrafts[sid] : JSON.stringify(sprite.scripts || [], null, 2);
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3 space-y-3"
                    data-testid={`stage-sprite-${idx}`}
                  >
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="w-full sm:w-32">
                        <label className={labelClass}>Mã (id):</label>
                        <input
                          type="text"
                          value={sprite.id || ''}
                          onChange={(e) => updateSpriteId(idx, sid, e.target.value)}
                          className={inputClass}
                        />
                      </div>
                      <div className="flex-1 min-w-[140px]">
                        <label className={labelClass}>Tên hiển thị:</label>
                        <input
                          type="text"
                          value={sprite.name || ''}
                          onChange={(e) => updateSprite(idx, { name: e.target.value })}
                          className={inputClass}
                        />
                      </div>
                      <div className="w-32">
                        <label className={labelClass}>Nhân vật:</label>
                        <select
                          value={charKey}
                          onChange={(e) => {
                            const nextChar = e.target.value;
                            const meta = STAGE_CHARACTERS[nextChar] || STAGE_CHARACTERS.monkey;
                            updateSprite(idx, {
                              character: nextChar,
                              costume: meta.costumes[0],
                              costumes: undefined,
                            });
                          }}
                          className={inputClass}
                        >
                          {chars.map((key) => (
                            <option key={key} value={key}>
                              {STAGE_CHARACTERS[key].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="w-28">
                        <label className={labelClass}>Trang phục:</label>
                        <select
                          value={costumes.includes(sprite.costume) ? sprite.costume : costumes[0]}
                          onChange={(e) => updateSprite(idx, { costume: e.target.value })}
                          className={inputClass}
                        >
                          {costumes.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeSprite(idx)}
                        className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                        title="Xóa nhân vật"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      <div>
                        <label className={labelClass}>x (-240..240):</label>
                        <CompactNumberInput
                          value={sprite.x ?? 0}
                          onChange={(next) => updateSprite(idx, { x: next })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>y (-180..180):</label>
                        <CompactNumberInput
                          value={sprite.y ?? 0}
                          onChange={(next) => updateSprite(idx, { y: next })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Hướng (độ):</label>
                        <CompactNumberInput
                          value={sprite.direction ?? 90}
                          onChange={(next) => updateSprite(idx, { direction: next })}
                          className={inputClass}
                        />
                      </div>
                      <div>
                        <label className={labelClass}>Kích thước (%):</label>
                        <CompactNumberInput
                          value={sprite.size ?? 100}
                          onChange={(next) => updateSprite(idx, { size: next })}
                          className={inputClass}
                        />
                      </div>
                      <div className="flex items-end">
                        <label className="min-h-[44px] flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={sprite.visible !== false}
                            onChange={(e) => updateSprite(idx, { visible: e.target.checked })}
                            className="w-4 h-4 accent-indigo-600"
                          />
                          Hiện ban đầu
                        </label>
                      </div>
                    </div>
                    <div>
                      <label className={labelClass}>
                        Kịch bản mẫu của nhân vật (JSON — dùng cho bài gỡ lỗi hoặc mẫu có sẵn):
                      </label>
                      <textarea
                        value={scriptsText}
                        onChange={(e) =>
                          setScriptDrafts((prev) => ({ ...prev, [sid]: e.target.value }))
                        }
                        rows={4}
                        spellCheck={false}
                        className="w-full rounded-xl border border-slate-200 bg-slate-950 text-emerald-200 p-2 font-mono text-[11px]"
                        placeholder="[]"
                      />
                      <FieldErrors messages={errorsFor(`stage_config.sprites[${idx}]`)} />
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[11px] font-semibold text-slate-500">
              Các khối trong kịch bản mẫu phải nằm trong bảng khối mở khóa ở mục 2; máy chủ sẽ kiểm tra khi lưu.
            </p>
          </section>

          {/* E. Checklist */}
          <section
            className={`rounded-2xl border p-4 space-y-3 ${
              sectionHasError('stage_config.checklist') ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
            }`}
          >
            <div>
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                5. Checklist hoàn thành phần chính / gỡ lỗi
              </h4>
              <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                Chấm theo tiêu chí khái niệm (không chấm đúng/sai câu thoại trẻ tự viết). Bắt buộc có ít nhất 1 mục khi xuất bản.
              </p>
            </div>
            {renderChecklistSection('main', config.checklist || [])}
            <FieldErrors messages={errorsFor('stage_config.checklist')} />
          </section>

          {/* F. Project config */}
          <section
            className={`rounded-2xl border p-4 space-y-3 ${
              sectionHasError('stage_config.project') ? 'border-rose-300 bg-rose-50/40' : 'border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                  6. Dự án sáng tạo 2 giai đoạn (Sửa lỗi → Dự án)
                </h4>
                <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                  Bật khi bài có 2 giai đoạn: sửa lỗi chương trình mẫu (câu chuyện hoặc game) rồi bé tự sáng tạo dự án của mình.
                </p>
              </div>
              <label className="min-h-[44px] flex items-center gap-2 text-xs font-black text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(project.enabled)}
                  onChange={(e) => toggleProjectEnabled(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
                Bật giai đoạn dự án
              </label>
            </div>

            {project.enabled ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6">
                    <label className={labelClass}>Tên dự án:</label>
                    <input
                      type="text"
                      value={project.title || ''}
                      onChange={(e) => updateProjectField({ title: e.target.value })}
                      placeholder="Truyện 3 cảnh của bé"
                      className={inputClass}
                    />
                    <FieldErrors messages={errorsFor('stage_config.project.title')} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Số nhân vật tối thiểu:</label>
                    <CompactNumberInput
                      min={1}
                      value={project.spritesMin ?? 2}
                      onChange={(next) => updateProjectField({ spritesMin: next })}
                      className={inputClass}
                    />
                    <FieldErrors messages={errorsFor('stage_config.project.spritesMin')} />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Số nhân vật tối đa:</label>
                    <CompactNumberInput
                      min={1}
                      value={project.spritesMax ?? 3}
                      onChange={(next) => updateProjectField({ spritesMax: next })}
                      className={inputClass}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className={labelClass}>Số phông nền tối thiểu:</label>
                    <CompactNumberInput
                      min={1}
                      value={project.backdropsMin ?? 3}
                      onChange={(next) => updateProjectField({ backdropsMin: next })}
                      className={inputClass}
                    />
                    <FieldErrors messages={errorsFor('stage_config.project.backdropsMin')} />
                  </div>
                </div>

                <div>
                  <span className={labelClass}>Bảng khối cho giai đoạn dự án (để trống = dùng bảng khối ở mục 2):</span>
                  <div className="flex flex-wrap gap-1.5">
                    {IMPLEMENTED_OPS.map((d) => {
                      const projPalette: string[] = Array.isArray(project.palette) ? project.palette : [];
                      const active = projPalette.includes(d.op);
                      return (
                        <button
                          key={d.op}
                          type="button"
                          title={d.op}
                          onClick={() =>
                            updateProjectField({
                              palette: active
                                ? projPalette.filter((x) => x !== d.op)
                                : [...projPalette, d.op],
                            })
                          }
                          className={`min-h-[34px] px-2 rounded-lg border text-[10px] font-bold cursor-pointer ${
                            active
                              ? `${d.colorClass}`
                              : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {d.label}
                        </button>
                      );
                    })}
                  </div>
                  {Array.isArray(project.palette) && project.palette.length > 0 && (
                    <button
                      type="button"
                      onClick={() => updateProjectField({ palette: undefined })}
                      className="mt-1.5 text-[11px] font-bold text-slate-500 underline cursor-pointer"
                    >
                      Xóa bảng khối riêng (dùng chung bảng khối chính)
                    </button>
                  )}
                </div>

                <div>
                  <span className={labelClass}>
                    Quy tắc game cho dự án (project.rules) — bé được tự chọn trong khoảng cho phép:
                  </span>
                  <div className="space-y-2">
                    {PROJECT_RULE_KEYS.map((key) => {
                      const enabled = Boolean(projectRules[key]);
                      const def = projectRules[key] || DEFAULT_RULE_DEFS[key];
                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5"
                          data-testid={`stage-project-rule-${key}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="min-h-[40px] inline-flex items-center gap-2 text-xs font-black text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={enabled}
                                onChange={(e) => toggleProjectRule(key, e.target.checked)}
                                className="w-4 h-4 accent-indigo-600"
                              />
                              {DEFAULT_RULE_DEFS[key].label}{' '}
                              <code className="text-[10px] font-mono text-slate-400">{key}</code>
                            </label>
                            {enabled && (
                              <span className="text-[11px] font-bold text-slate-500">
                                Mặc định: {def.default} {def.unit || ''} ({def.min}–{def.max})
                              </span>
                            )}
                          </div>
                          {enabled && (
                            <div className="mt-2 grid grid-cols-2 sm:grid-cols-12 gap-2 items-end">
                              <div className="sm:col-span-4">
                                <label className={labelClass}>Nhãn cho bé thấy:</label>
                                <input
                                  type="text"
                                  value={def.label || ''}
                                  onChange={(e) => updateProjectRule(key, { label: e.target.value })}
                                  className={inputClass}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className={labelClass}>Mặc định:</label>
                                <CompactNumberInput
                                  step="any"
                                  value={def.default ?? 0}
                                  onChange={(next) => updateProjectRule(key, { default: next })}
                                  className={inputClass}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className={labelClass}>Nhỏ nhất:</label>
                                <CompactNumberInput
                                  step="any"
                                  value={def.min ?? 0}
                                  onChange={(next) => updateProjectRule(key, { min: next })}
                                  className={inputClass}
                                />
                              </div>
                              <div className="sm:col-span-2">
                                <label className={labelClass}>Lớn nhất:</label>
                                <CompactNumberInput
                                  step="any"
                                  value={def.max ?? 0}
                                  onChange={(next) => updateProjectRule(key, { max: next })}
                                  className={inputClass}
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className={labelClass}>Bước:</label>
                                <CompactNumberInput
                                  step="any"
                                  value={def.step ?? 1}
                                  onChange={(next) => updateProjectRule(key, { step: next })}
                                  className={inputClass}
                                />
                              </div>
                              <div className="sm:col-span-1">
                                <label className={labelClass}>Đơn vị:</label>
                                <input
                                  type="text"
                                  value={def.unit || ''}
                                  onChange={(e) => updateProjectRule(key, { unit: e.target.value })}
                                  className={inputClass}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  <FieldErrors messages={errorsFor('stage_config.project.rules')} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label className="min-h-[44px] flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={project.requireName !== false}
                        onChange={(e) => updateProjectField({ requireName: e.target.checked })}
                        className="w-4 h-4 accent-indigo-600"
                      />
                      Bắt buộc bé đặt tên game (requireName)
                    </label>
                  </div>
                  <div className="sm:col-span-3">
                    <label className={labelClass}>Quy tắc tự chọn tối thiểu (minCustomRules):</label>
                    <CompactNumberInput
                      min={0}
                      max={4}
                      value={project.minCustomRules ?? 2}
                      onChange={(next) => updateProjectField({ minCustomRules: next })}
                      className={inputClass}
                    />
                    <FieldErrors messages={errorsFor('stage_config.project.minCustomRules')} />
                  </div>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <span className="text-[11px] font-bold text-slate-600">
                      Mẫu game cho bé chọn (project.templates — tối đa 6 mẫu, mỗi mẫu có chương trình mẫu riêng):
                    </span>
                    <button
                      type="button"
                      onClick={addTemplate}
                      disabled={projectTemplates.length >= 6}
                      className="min-h-[40px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" /> Thêm mẫu game
                    </button>
                  </div>
                  {projectTemplates.length === 0 ? (
                    <p className="text-[11px] font-semibold text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-2.5">
                      Chưa có mẫu game. Thêm mẫu để bé chọn lối chơi (đuổi bắt, săn sao, bóng bàn...) rồi tự chỉnh quy tắc.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {projectTemplates.map((tmpl: any, idx: number) => (
                        <div
                          key={idx}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                          data-testid={`stage-template-${idx}`}
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                            <div className="sm:col-span-2">
                              <label className={labelClass}>Mã mẫu (id):</label>
                              <input
                                type="text"
                                value={tmpl.id || ''}
                                onChange={(e) => updateTemplate(idx, { id: e.target.value })}
                                placeholder="chase"
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-3">
                              <label className={labelClass}>Tên mẫu:</label>
                              <input
                                type="text"
                                value={tmpl.label || ''}
                                onChange={(e) => updateTemplate(idx, { label: e.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-5">
                              <label className={labelClass}>Mô tả ngắn:</label>
                              <input
                                type="text"
                                value={tmpl.description || ''}
                                onChange={(e) => updateTemplate(idx, { description: e.target.value })}
                                className={inputClass}
                              />
                            </div>
                            <div className="sm:col-span-2 flex justify-end">
                              <button
                                type="button"
                                onClick={() => removeTemplate(idx)}
                                className="min-h-[44px] px-3 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-600 text-xs font-bold flex items-center gap-1 cursor-pointer"
                                title="Xóa mẫu game"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          <div>
                            <label className={labelClass}>Chương trình mẫu của game (initialProgram, JSON):</label>
                            <textarea
                              value={templateDrafts[idx] ?? ''}
                              onChange={(e) =>
                                setTemplateDrafts((prev) => {
                                  const next = [...prev];
                                  while (next.length <= idx) next.push('');
                                  next[idx] = e.target.value;
                                  return next;
                                })
                              }
                              rows={6}
                              spellCheck={false}
                              placeholder='{"sprites": [...], "backdrops": [...], "backdrop": "...", "meta": {"rules": {...}}}'
                              className="w-full rounded-xl border border-slate-200 bg-slate-950 text-emerald-200 p-2 font-mono text-[11px]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                  <FieldErrors messages={errorsFor('stage_config.project.templates')} />
                </div>

                <div>
                  <h5 className="text-[11px] font-black text-slate-700 uppercase mb-1.5">
                    Checklist hoàn thành dự án
                  </h5>
                  {renderChecklistSection('project', Array.isArray(project.checklist) ? project.checklist : [])}
                  <FieldErrors messages={errorsFor('stage_config.project.checklist')} />
                </div>

                <div>
                  <label className={labelClass}>
                    Chương trình mẫu ban đầu cho dự án (project.initialProgram, JSON — có thể để trống):
                  </label>
                  <textarea
                    value={initialProgramText}
                    onChange={(e) => setInitialProgramText(e.target.value)}
                    rows={6}
                    spellCheck={false}
                    placeholder='{"sprites": [...], "backdrops": [...], "backdrop": "..."}'
                    className="w-full rounded-xl border border-slate-200 bg-slate-950 text-emerald-200 p-2 font-mono text-[11px]"
                  />
                  <FieldErrors messages={errorsFor('stage_config.project.initialProgram')} />
                </div>
              </div>
            ) : (
              <p className="text-xs font-semibold text-slate-500 bg-slate-50 border border-dashed border-slate-300 rounded-xl p-3">
                Bài một giai đoạn: bé lắp khối và nộp theo checklist ở mục 5.
              </p>
            )}
            <FieldErrors messages={errorsFor('stage_config.project')} />
          </section>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3 text-[11px] font-semibold text-slate-600 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 text-indigo-500 mt-0.5" />
            <span>
              Giới hạn biểu mẫu trực quan: kịch bản mẫu của từng nhân vật, chương trình mẫu của dự án và chương trình của từng
              mẫu game được soạn bằng ô JSON riêng; toàn bộ cấu hình nâng cao khác có thể sửa trực tiếp ở tab{' '}
              <b>JSON nâng cao</b>. Mọi lần lưu/xem trước đều được máy chủ kiểm tra hợp lệ trước, nên bài lỗi không bao giờ được
              lưu.
            </span>
          </div>
        </div>
      )}

      {/* Save bar */}
      <div className="sticky bottom-0 z-20 -mx-1 px-1 py-2 bg-white/95 backdrop-blur border-t border-slate-200">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || validating}
            data-testid="stage-save-btn"
            className={`min-h-[48px] flex-1 min-w-[220px] rounded-2xl text-white text-sm font-black shadow-md disabled:opacity-50 transition cursor-pointer flex items-center justify-center gap-2 ${
              status === 'published'
                ? 'bg-gradient-to-r from-emerald-600 to-green-600 hover:opacity-95'
                : 'bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 hover:opacity-95'
            }`}
          >
            <Save className="w-4 h-4" />
            <span>
              {saving
                ? 'Đang lưu vào CSDL...'
                : status === 'published'
                  ? savedLessonId
                    ? 'Lưu & Xuất bản bài học'
                    : 'Tạo & Xuất bản bài học'
                  : savedLessonId
                    ? 'Lưu thay đổi bản nháp'
                    : 'Tạo bài học (bản nháp)'}
            </span>
          </button>
          {savedLessonId && (
            <span className="text-[11px] font-bold text-slate-500 px-2">
              Đang sửa bài #{savedLessonId}
            </span>
          )}
        </div>
        <p className="text-[11px] font-semibold text-slate-500 mt-1.5">
          Bản nháp được ẩn khỏi học sinh. Xuất bản cần mục tiêu, ≥ 1 nhân vật, checklist không rỗng và mọi khối nằm trong bảng
          khối mở khóa. Phát tin không có người nhận chỉ là cảnh báo (dùng cho bài gỡ lỗi có chủ đích).
        </p>
      </div>

      {/* Child-like preview overlay */}
      {previewLesson && (
        <div
          className="fixed inset-0 z-[100] overflow-y-auto bg-slate-100 p-3 sm:p-4"
          data-testid="stage-admin-preview"
        >
          <div className="mx-auto mb-2 flex max-w-6xl flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-black text-amber-900">
            <span>
              👁 Xem trước như học sinh ({status === 'published' ? 'bài xuất bản' : 'bản nháp'}) — không lưu XP hay tiến độ
            </span>
            <button
              type="button"
              onClick={() => setPreviewLesson(null)}
              className="min-h-[44px] px-3.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 cursor-pointer"
            >
              Đóng xem trước
            </button>
          </div>
          <StageStoryEngine
            key={previewNonce}
            lesson={previewLesson}
            previewMode
            onLessonComplete={() => {}}
            onBack={() => setPreviewLesson(null)}
          />
        </div>
      )}
    </div>
  );
};

export default AdminStageLessonEditor;

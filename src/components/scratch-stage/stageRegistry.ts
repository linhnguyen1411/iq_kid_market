import type { CharacterTheme } from '../game-engines/CharacterSprite';

export type StageBlockGroup = 'events' | 'motion' | 'looks' | 'sound' | 'control' | 'variables' | 'sensing' | 'operators';

export type StageVariableKind = 'number' | 'countdown' | 'countup';

export interface StageVariableDef {
  name: string;
  label: string;
  initial: number;
  kind?: StageVariableKind;
  showOnStage?: boolean;
  unit?: string;
  min?: number;
  max?: number;
}

export interface StageColorZone {
  id: string;
  label?: string;
  color: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export type StageOperand =
  | { kind: 'number'; value: number }
  | { kind: 'variable'; name: string }
  | { kind: 'random'; min: number; max: number }
  | { kind: 'add'; left: StageOperand; right: StageOperand }
  | { kind: 'sub'; left: StageOperand; right: StageOperand };

export type StageCondition =
  | { kind: 'key_pressed'; key: string }
  | { kind: 'touching_sprite'; target: string }
  | { kind: 'touching_color'; color: string }
  | { kind: 'touching_edge' }
  | { kind: 'compare'; left: StageOperand; op: 'gt' | 'lt' | 'eq'; right: StageOperand };

export type StageValueExpression = number | StageOperand;

export interface StageGameRuleDef {
  label: string;
  default: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}

export interface StageGameRulesConfig {
  speed?: StageGameRuleDef;
  winScore?: StageGameRuleDef;
  lives?: StageGameRuleDef;
  time?: StageGameRuleDef;
}

export interface StageProjectTemplate {
  id: string;
  label: string;
  description?: string;
  initialProgram?: StageProgram;
}

export interface StageProjectMeta {
  name?: string;
  templateId?: string;
  rules?: {
    speed?: number;
    winScore?: number;
    lives?: number;
    time?: number;
  };
}

export interface StageBlock {
  id: string;
  op: string;
  params?: Record<string, any>;
  children?: StageBlock[];
  elseChildren?: StageBlock[];
}

export interface StageScript {
  id: string;
  blocks: StageBlock[];
}

export interface StageSpriteInit {
  id: string;
  character: string;
  name: string;
  costume?: string;
  costumes?: string[];
  x?: number;
  y?: number;
  direction?: number;
  size?: number;
  visible?: boolean;
  scripts?: StageScript[];
}

export interface StageChecklistItem {
  id: string;
  label: string;
  type: string;
  params?: Record<string, any>;
}

export interface StageProjectConfig {
  enabled?: boolean;
  initialProgram?: StageProgram;
  title?: string;
  spritesMin?: number;
  spritesMax?: number;
  backdropsMin?: number;
  palette?: string[];
  checklist?: StageChecklistItem[];
  templates?: StageProjectTemplate[];
  rules?: StageGameRulesConfig;
  requireName?: boolean;
  requireRuleChange?: boolean;
  minCustomRules?: number;
}

export interface StageConfig {
  palette: string[];
  stage: {
    backdrop: string;
    backdrops?: string[];
    colorZones?: StageColorZone[];
    showStartMarker?: boolean;
  };
  sprites: StageSpriteInit[];
  messages?: string[];
  checklist?: StageChecklistItem[];
  project?: StageProjectConfig;
  variables?: StageVariableDef[];
  game?: {
    allowExpressions?: boolean;
    [key: string]: any;
  };
}

export interface StageProgramSprite {
  id: string;
  character?: string;
  name?: string;
  costume?: string;
  costumes?: string[];
  x?: number;
  y?: number;
  direction?: number;
  size?: number;
  visible?: boolean;
  scripts: StageScript[];
}

export interface StageProgram {
  sprites: StageProgramSprite[];
  backdrops?: string[];
  backdrop?: string;
  meta?: StageProjectMeta;
}

export interface StageParamOption {
  value: string | number;
  label: string;
}

export interface StageParamDef {
  name: string;
  type: 'number' | 'text' | 'select' | 'value' | 'condition';
  label: string;
  default: any;
  min?: number;
  max?: number;
  step?: number;
  maxLength?: number;
  list?: 'sprites' | 'backdrops' | 'costumes' | 'keys' | 'sounds' | 'messages' | 'effects' | 'variables' | 'colors';
  allowEmpty?: boolean;
  allowExpression?: boolean;
  options?: StageParamOption[];
}

export interface StageBlockDef {
  op: string;
  group: StageBlockGroup;
  label: string;
  implemented: boolean;
  children?: boolean;
  colorClass: string;
  params: StageParamDef[];
}

export const STAGE_CHARACTERS: Record<string, { label: string; costumes: string[]; emoji?: string }> = {
  monkey: { label: 'Khỉ Con', costumes: ['cheer', 'run', 'celebrate', 'think', 'surprise'] },
  cat: { label: 'Mèo', costumes: ['normal', 'happy', 'dizzy', 'active'] },
  robot: { label: 'Robot', costumes: ['normal', 'happy', 'dizzy', 'active'] },
  astronaut: { label: 'Phi Hành Gia', costumes: ['normal', 'happy', 'dizzy', 'active'] },
  star: { label: 'Ngôi sao', costumes: ['normal'], emoji: '⭐' },
  rock: { label: 'Hòn đá', costumes: ['normal'], emoji: '🪨' },
  bug: { label: 'Con bọ', costumes: ['normal'], emoji: '🐞' },
};

export const STAGE_COSTUME_LABELS: Record<string, string> = {
  cheer: 'Vui vẻ',
  run: 'Chạy',
  celebrate: 'Ăn mừng',
  think: 'Suy nghĩ',
  surprise: 'Ngạc nhiên',
  normal: 'Thường',
  happy: 'Vui',
  dizzy: 'Choáng',
  active: 'Hoạt bát',
};

export const STAGE_BACKDROPS: Record<string, { label: string; image: string }> = {
  forest: { label: 'Khu rừng', image: '/assets/backgrounds/bg-04-forest.webp' },
  space: { label: 'Không gian', image: '/assets/backgrounds/bg-11.webp' },
  beach: { label: 'Bãi biển', image: '/assets/backgrounds/bg-08.webp' },
  city: { label: 'Thành phố', image: '/assets/stage-backdrops/city.svg' },
  sky: { label: 'Bầu trời', image: '/assets/backgrounds/bg-01-skyday.webp' },
  night: { label: 'Đêm ngàn sao', image: '/assets/backgrounds/bg-03-night.webp' },
  classroom: { label: 'Lớp học', image: '/assets/backgrounds/bg-09.webp' },
  mountain: { label: 'Hồ núi tuyết', image: '/assets/backgrounds/bg-05.webp' },
};

export const STAGE_SOUNDS: Record<string, string> = {
  meow: 'Mèo kêu',
  chime: 'Chuông vui',
  pop: 'Bíp bíp',
  drum: 'Trống',
  fanfare: 'Kèn chúc mừng',
};

export const STAGE_KEYS: Record<string, string> = {
  space: 'Phím cách',
  ArrowLeft: 'Mũi tên trái',
  ArrowRight: 'Mũi tên phải',
  ArrowUp: 'Mũi tên lên',
  ArrowDown: 'Mũi tên xuống',
  Enter: 'Phím Enter',
};

export const STAGE_EVENT_OPS = [
  'event_when_flag_clicked',
  'event_when_sprite_clicked',
  'event_when_key_pressed',
  'event_when_receive',
];

export const STAGE_CONTROL_OPS = [
  'control_repeat',
  'control_forever',
  'control_if',
  'control_if_else',
  'control_repeat_until',
];

export const STAGE_CONDITION_OPERATORS: { value: 'gt' | 'lt' | 'eq'; label: string }[] = [
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
  { value: 'eq', label: '=' },
];

export const STAGE_VARIABLE_KIND_LABELS: Record<StageVariableKind, string> = {
  number: 'Số thường',
  countdown: 'Đếm ngược',
  countup: 'Đếm lên',
};

const GROUP_COLORS: Record<string, string> = {
  events: 'bg-amber-400 border-amber-600 text-amber-950',
  motion: 'bg-sky-500 border-sky-700 text-white',
  looks: 'bg-violet-500 border-violet-700 text-white',
  sound: 'bg-pink-500 border-pink-700 text-white',
  control: 'bg-orange-500 border-orange-700 text-white',
  variables: 'bg-teal-500 border-teal-700 text-white',
  sensing: 'bg-cyan-500 border-cyan-700 text-white',
  operators: 'bg-lime-500 border-lime-700 text-white',
};

export const STAGE_GROUP_LABELS: Record<string, string> = {
  events: 'Sự kiện',
  motion: 'Chuyển động',
  looks: 'Ngoại hình',
  sound: 'Âm thanh',
  control: 'Điều khiển',
  variables: 'Biến',
  sensing: 'Cảm biến',
  operators: 'Phép toán',
};

function def(
  op: string,
  group: StageBlockGroup,
  label: string,
  params: StageParamDef[] = [],
  extra: Partial<StageBlockDef> = {}
): StageBlockDef {
  return {
    op,
    group,
    label,
    implemented: true,
    colorClass: GROUP_COLORS[group],
    params,
    ...extra,
  };
}

export const STAGE_BLOCK_DEFS: Record<string, StageBlockDef> = {
  event_when_flag_clicked: def('event_when_flag_clicked', 'events', 'Khi bấm cờ xanh'),
  event_when_sprite_clicked: def('event_when_sprite_clicked', 'events', 'Khi bấm vào nhân vật'),
  event_when_key_pressed: def('event_when_key_pressed', 'events', 'Khi bấm phím', [
    { name: 'key', type: 'select', label: 'Phím', default: 'space', list: 'keys' },
  ]),
  event_when_receive: def('event_when_receive', 'events', 'Khi nhận tin', [
    { name: 'message', type: 'text', label: 'Tên tin', default: 'Tin nhắn 1', maxLength: 30 },
  ]),
  event_broadcast: def('event_broadcast', 'events', 'Phát tin', [
    { name: 'message', type: 'text', label: 'Tên tin', default: 'Tin nhắn 1', maxLength: 30 },
  ]),
  motion_move_steps: def('motion_move_steps', 'motion', 'Di chuyển', [
    { name: 'steps', type: 'number', label: 'Số bước', default: 10, min: -1000, max: 1000, step: 5, allowExpression: true },
  ]),
  motion_turn_right: def('motion_turn_right', 'motion', 'Quay phải', [
    { name: 'degrees', type: 'number', label: 'Số độ', default: 15, min: -720, max: 720, step: 5 },
  ]),
  motion_turn_left: def('motion_turn_left', 'motion', 'Quay trái', [
    { name: 'degrees', type: 'number', label: 'Số độ', default: 15, min: -720, max: 720, step: 5 },
  ]),
  motion_goto_xy: def('motion_goto_xy', 'motion', 'Đi tới vị trí', [
    { name: 'x', type: 'number', label: 'x', default: 0, min: -240, max: 240, step: 10 },
    { name: 'y', type: 'number', label: 'y', default: 0, min: -180, max: 180, step: 10 },
  ]),
  motion_glide_to_xy: def('motion_glide_to_xy', 'motion', 'Lướt tới vị trí', [
    { name: 'x', type: 'number', label: 'x', default: 0, min: -240, max: 240, step: 10, allowExpression: true },
    { name: 'y', type: 'number', label: 'y', default: 0, min: -180, max: 180, step: 10, allowExpression: true },
    { name: 'seconds', type: 'number', label: 'trong giây', default: 1, min: 0.1, max: 30, step: 0.1, allowExpression: true },
  ]),
  motion_change_x: def('motion_change_x', 'motion', 'Đổi x', [
    { name: 'delta', type: 'number', label: 'một lượng', default: 10, min: -480, max: 480, step: 5, allowExpression: true },
  ]),
  motion_change_y: def('motion_change_y', 'motion', 'Đổi y', [
    { name: 'delta', type: 'number', label: 'một lượng', default: 10, min: -480, max: 480, step: 5, allowExpression: true },
  ]),
  looks_say_for: def('looks_say_for', 'looks', 'Nói trong giây', [
    { name: 'text', type: 'text', label: 'Câu nói', default: 'Xin chào!', maxLength: 60 },
    { name: 'seconds', type: 'number', label: 'trong giây', default: 2, min: 0.1, max: 30, step: 0.1 },
  ]),
  looks_think_for: def('looks_think_for', 'looks', 'Nghĩ trong giây', [
    { name: 'text', type: 'text', label: 'Điều nghĩ', default: 'Hmm...', maxLength: 60 },
    { name: 'seconds', type: 'number', label: 'trong giây', default: 2, min: 0.1, max: 30, step: 0.1 },
  ]),
  looks_switch_costume: def('looks_switch_costume', 'looks', 'Đổi trang phục', [
    { name: 'costume', type: 'select', label: 'Trang phục', default: 'cheer', list: 'costumes' },
  ]),
  looks_switch_backdrop: def('looks_switch_backdrop', 'looks', 'Đổi phông nền', [
    { name: 'backdrop', type: 'select', label: 'Phông nền', default: 'forest', list: 'backdrops' },
  ]),
  looks_next_backdrop: def('looks_next_backdrop', 'looks', 'Nền tiếp theo'),
  looks_show: def('looks_show', 'looks', 'Hiện'),
  looks_hide: def('looks_hide', 'looks', 'Ẩn'),
  looks_change_size: def('looks_change_size', 'looks', 'Đổi kích thước', [
    { name: 'delta', type: 'number', label: 'phần trăm', default: 10, min: -95, max: 500, step: 5 },
  ]),
  looks_change_effect: def('looks_change_effect', 'looks', 'Đổi hiệu ứng', [
    {
      name: 'effect',
      type: 'select',
      label: 'Hiệu ứng',
      default: 'color',
      list: 'effects',
      options: [
        { value: 'color', label: 'Màu sắc' },
        { value: 'ghost', label: 'Mờ dần' },
        { value: 'brightness', label: 'Độ sáng' },
      ],
    },
    { name: 'value', type: 'number', label: 'giá trị', default: 25, min: -100, max: 100, step: 5 },
  ]),
  sound_play: def('sound_play', 'sound', 'Phát tiếng', [
    { name: 'sound', type: 'select', label: 'Âm thanh', default: 'chime', list: 'sounds' },
  ]),
  control_wait: def('control_wait', 'control', 'Chờ', [
    { name: 'seconds', type: 'number', label: 'giây', default: 1, min: 0, max: 60, step: 0.5, allowExpression: true },
  ]),
  control_repeat: def(
    'control_repeat',
    'control',
    'Lặp lại',
    [{ name: 'times', type: 'number', label: 'lần', default: 2, min: 1, max: 1000, step: 1, allowExpression: true }],
    { children: true }
  ),
  control_forever: def('control_forever', 'control', 'Lặp mãi', [], { children: true }),
  control_if: def('control_if', 'control', 'Nếu ... thì', [
    { name: 'condition', type: 'condition', label: 'Điều kiện', default: null },
  ], { children: true }),
  control_if_else: def('control_if_else', 'control', 'Nếu ... thì / không thì', [
    { name: 'condition', type: 'condition', label: 'Điều kiện', default: null },
  ], { children: true }),
  control_repeat_until: def('control_repeat_until', 'control', 'Lặp đến khi', [
    { name: 'condition', type: 'condition', label: 'Điều kiện dừng', default: null },
  ], { children: true }),
  control_end_game: def('control_end_game', 'control', 'Kết thúc game', [
    {
      name: 'result',
      type: 'select',
      label: 'Kết quả',
      default: 'win',
      options: [
        { value: 'win', label: 'Thắng' },
        { value: 'lose', label: 'Thua' },
      ],
    },
    { name: 'text', type: 'text', label: 'Câu kết thúc', default: 'Bé giỏi lắm!', maxLength: 60 },
  ]),
  control_stop_all: def('control_stop_all', 'control', 'Dừng tất cả'),
  data_set_var: def('data_set_var', 'variables', 'Đặt biến', [
    { name: 'variable', type: 'select', label: 'Biến', default: '', list: 'variables' },
    { name: 'value', type: 'value', label: 'thành', default: 0 },
  ]),
  data_change_var: def('data_change_var', 'variables', 'Đổi biến', [
    { name: 'variable', type: 'select', label: 'Biến', default: '', list: 'variables' },
    { name: 'delta', type: 'value', label: 'thêm', default: 1 },
  ]),
  data_show_var: def('data_show_var', 'variables', 'Hiện biến', [
    { name: 'variable', type: 'select', label: 'Biến', default: '', list: 'variables' },
  ]),
  data_hide_var: def('data_hide_var', 'variables', 'Ẩn biến', [
    { name: 'variable', type: 'select', label: 'Biến', default: '', list: 'variables' },
  ]),
  motion_move_xy: def('motion_move_xy', 'motion', 'Di chuyển theo x, y', [
    { name: 'dx', type: 'value', label: 'x thêm', default: 0, allowExpression: true },
    { name: 'dy', type: 'value', label: 'y thêm', default: 0, allowExpression: true },
  ]),
  motion_goto_random: def('motion_goto_random', 'motion', 'Tới vị trí ngẫu nhiên', [
    { name: 'avoid', type: 'select', label: 'Không chạm', default: '', list: 'sprites', allowEmpty: true },
  ]),
  motion_fall_random: def('motion_fall_random', 'motion', 'Rơi ngẫu nhiên từ trên', [
    { name: 'seconds', type: 'value', label: 'trong giây', default: 1.5, allowExpression: true },
    { name: 'avoid', type: 'select', label: 'Không chạm lúc xuất hiện', default: '', list: 'sprites', allowEmpty: true },
  ]),
  operator_equals: def('operator_equals', 'operators', 'Bằng nhau', [], { implemented: false }),
};

export const STAGE_CHECKLIST_TYPES = [
  'sprites_with_event',
  'sprites_with_block',
  'has_block',
  'has_any_block',
  'matched_receiver',
  'receiver_responds',
  'alternating_dialogue',
  'broadcast_paired',
  'backdrop_changes',
  'say_in_distinct_backdrops',
  'key_backdrop_changes',
  'sprite_click_dialogue',
  'distinct_backdrops',
  'backdrop_sequence',
  'sprites_count',
  'project_backdrops',
  'dialogue_lines',
  'has_condition',
  'variable_initialized',
  'var_once_per_touch',
  'score_matches_touches',
  'returns_to_start_after_touch',
  'game_end',
  'game_end_rules',
  'clock_time_up',
  'speed_increases',
  'key_continuous_move',
  'sprite_inside_stage',
  'random_safe_spawn',
  'project_game_rules',
  'project_has_game_logic',
];

export function isStageEventOp(op: string | undefined): boolean {
  return !!op && STAGE_EVENT_OPS.includes(op);
}

export function getSpriteCostumes(sprite: Pick<StageSpriteInit, 'character' | 'costumes'> | undefined): string[] {
  if (!sprite) return STAGE_CHARACTERS.monkey.costumes;
  if (sprite.costumes && sprite.costumes.length > 0) return sprite.costumes;
  return STAGE_CHARACTERS[sprite.character]?.costumes || STAGE_CHARACTERS.monkey.costumes;
}

export function getSpriteCharacter(sprite: Pick<StageSpriteInit, 'character'> | undefined): string {
  return sprite?.character && STAGE_CHARACTERS[sprite.character] ? sprite.character : 'monkey';
}

export function getCharacterTheme(character: string): CharacterTheme {
  if (character === 'cat') return 'cat';
  if (character === 'robot') return 'robot';
  if (character === 'astronaut') return 'spaceship';
  return 'monkey';
}

export function getBackdropsForConfig(config: StageConfig | undefined | null): string[] {
  const initial = config?.stage?.backdrop || 'forest';
  const list = config?.stage?.backdrops;
  if (Array.isArray(list) && list.length > 0) {
    return list.includes(initial) ? list : [initial, ...list];
  }
  return [initial];
}

export function getColorZonesForConfig(config: StageConfig | undefined | null): StageColorZone[] {
  const zones = config?.stage?.colorZones;
  if (!Array.isArray(zones)) return [];
  return zones.filter((z) => z && typeof z.id === 'string' && z.id);
}

export function roundNumber(value: number, decimals = 2): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  const factor = 10 ** decimals;
  const rounded = Math.round((n + Math.sign(n) * Number.EPSILON) * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export function formatCompactNumber(value: number, decimals = 2): string {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return String(roundNumber(n, decimals));
}

export function getVariablesForConfig(config: StageConfig | undefined | null): StageVariableDef[] {
  const vars = config?.variables;
  if (!Array.isArray(vars)) return [];
  return vars
    .filter((v) => v && typeof v.name === 'string' && v.name.trim())
    .map((v) => ({
      name: v.name,
      label: v.label || v.name,
      initial: Number.isFinite(Number(v.initial)) ? Number(v.initial) : 0,
      kind: v.kind === 'countdown' || v.kind === 'countup' ? v.kind : 'number',
      showOnStage: v.showOnStage !== false,
      unit: v.unit,
      min: Number.isFinite(Number(v.min)) ? Number(v.min) : undefined,
      max: Number.isFinite(Number(v.max)) ? Number(v.max) : undefined,
    }));
}

export function getMessagesForConfig(config: StageConfig | undefined | null): string[] {
  const list = (config?.messages || []).filter((m) => typeof m === 'string' && m.trim());
  return list.length > 0 ? list : ['Tin nhắn 1'];
}

export function getParamOptions(
  p: StageParamDef,
  config: StageConfig | undefined | null,
  sprite?: StageSpriteInit
): StageParamOption[] {
  if (p.options) return p.options;
  switch (p.list) {
    case 'keys':
      return Object.entries(STAGE_KEYS).map(([value, label]) => ({ value, label }));
    case 'sounds':
      return Object.entries(STAGE_SOUNDS).map(([value, label]) => ({ value, label }));
    case 'backdrops': {
      const list = getBackdropsForConfig(config);
      const keys = Array.from(new Set([...list, ...Object.keys(STAGE_BACKDROPS)]));
      return keys.map((value) => ({ value, label: STAGE_BACKDROPS[value]?.label || value }));
    }
    case 'costumes': {
      const costumes = getSpriteCostumes(sprite);
      return costumes.map((value) => ({ value, label: STAGE_COSTUME_LABELS[value] || value }));
    }
    case 'messages':
      return getMessagesForConfig(config).map((m) => ({ value: m, label: m }));
    case 'sprites': {
      const sprites = config?.sprites || [];
      const options = sprites.map((s) => ({ value: s.id, label: s.name || s.id }));
      return p.allowEmpty ? [{ value: '', label: 'Không tránh ai' }, ...options] : options;
    }
    case 'variables': {
      const vars = Array.isArray(config?.variables) ? config?.variables || [] : [];
      return vars.map((v) => ({ value: v.name, label: v.label || v.name }));
    }
    case 'colors': {
      const zones = Array.isArray(config?.stage?.colorZones) ? config?.stage?.colorZones || [] : [];
      return zones.map((z) => ({ value: z.id, label: z.label || z.id }));
    }
    default:
      return [];
  }
}

function firstVariable(config: StageConfig | undefined | null): string {
  const vars = Array.isArray(config?.variables) ? config?.variables || [] : [];
  return vars[0]?.name || 'score';
}

export function defaultStageOperand(config?: StageConfig | null): StageOperand {
  const vars = Array.isArray(config?.variables) ? config?.variables || [] : [];
  if (vars.length > 0) return { kind: 'variable', name: vars[0].name };
  return { kind: 'number', value: 0 };
}

export function defaultStageCondition(config?: StageConfig | null): StageCondition {
  const vars = Array.isArray(config?.variables) ? config?.variables || [] : [];
  if (vars.length > 0) {
    return {
      kind: 'compare',
      left: { kind: 'variable', name: vars[0].name },
      op: 'gt',
      right: { kind: 'number', value: 0 },
    };
  }
  const sprites = config?.sprites || [];
  if (sprites.length > 1) return { kind: 'touching_sprite', target: sprites[0].id };
  return { kind: 'key_pressed', key: 'ArrowUp' };
}

export function isStageCondition(value: any): value is StageCondition {
  return !!value && typeof value === 'object' && typeof value.kind === 'string' &&
    ['key_pressed', 'touching_sprite', 'touching_color', 'touching_edge', 'compare'].includes(value.kind);
}

export function isStageValueExpression(value: any): value is StageOperand {
  return !!value && typeof value === 'object' && typeof value.kind === 'string' &&
    ['number', 'variable', 'random', 'add', 'sub'].includes(value.kind);
}

export function getVariableLabel(config: StageConfig | undefined | null, name: string): string {
  const found = (config?.variables || []).find((v) => v.name === name);
  return found?.label || name || '?';
}

function operatorSymbol(op: string): string {
  if (op === 'gt') return '>';
  if (op === 'lt') return '<';
  if (op === 'eq') return '=';
  return op;
}

export function formatStageOperand(
  operand: any,
  config?: StageConfig | null,
  depth = 0
): string {
  if (operand == null) return '0';
  if (typeof operand === 'number') return formatCompactNumber(operand);
  if (typeof operand === 'string') {
    const n = Number(operand);
    return Number.isFinite(n) && operand.trim() !== '' ? formatCompactNumber(n) : operand;
  }
  if (typeof operand !== 'object' || depth > 4) return '0';
  switch (operand.kind) {
    case 'number':
      return formatCompactNumber(Number(operand.value));
    case 'variable':
      return getVariableLabel(config, String(operand.name || ''));
    case 'random':
      return `ngẫu nhiên ${formatCompactNumber(Number(operand.min ?? 0))}–${formatCompactNumber(Number(operand.max ?? 0))}`;
    case 'add':
      return `(${formatStageOperand(operand.left, config, depth + 1)} + ${formatStageOperand(operand.right, config, depth + 1)})`;
    case 'sub':
      return `(${formatStageOperand(operand.left, config, depth + 1)} − ${formatStageOperand(operand.right, config, depth + 1)})`;
    default:
      return '0';
  }
}

export function formatStageCondition(
  condition: any,
  config?: StageConfig | null,
  depth = 0
): string {
  if (!condition || typeof condition !== 'object') return '…';
  switch (condition.kind) {
    case 'key_pressed':
      return `đang giữ ${STAGE_KEYS[condition.key] || condition.key || 'phím'}`;
    case 'touching_sprite': {
      const target = (config?.sprites || []).find((s) => s.id === condition.target);
      return `chạm ${target?.name || condition.target || 'nhân vật'}`;
    }
    case 'touching_color': {
      const zone = (config?.stage?.colorZones || []).find((z) => z.id === condition.color);
      return `chạm màu ${zone?.label || condition.color || '?'}`;
    }
    case 'touching_edge':
      return 'chạm mép sân khấu';
    case 'compare':
      return `${formatStageOperand(condition.left, config, depth + 1)} ${operatorSymbol(condition.op)} ${formatStageOperand(condition.right, config, depth + 1)}`;
    default:
      return '…';
  }
}

export function createStageBlock(
  op: string,
  config: StageConfig | undefined | null,
  sprite?: StageSpriteInit,
  explicitId?: string
): StageBlock {
  const defn = STAGE_BLOCK_DEFS[op];
  const params: Record<string, any> = {};
  if (defn) {
    for (const p of defn.params) {
      let initial = p.default;
      if (p.list === 'backdrops') initial = config?.stage?.backdrop || 'forest';
      else if (p.list === 'costumes') initial = getSpriteCostumes(sprite)[0] || 'cheer';
      else if (p.list === 'messages') initial = getMessagesForConfig(config)[0];
      else if (p.list === 'keys') initial = 'space';
      else if (p.list === 'sounds') initial = 'chime';
      else if (p.list === 'variables') initial = firstVariable(config);
      else if (p.type === 'condition') initial = defaultStageCondition(config);
      else if (p.type === 'value') {
        initial = p.default;
        if (p.name === 'variable') initial = firstVariable(config);
      }
      params[p.name] = initial;
    }
  }
  const id = explicitId || `blk_${op}_${Math.random().toString(36).slice(2, 9)}`;
  const block: StageBlock = { id, op, params };
  if (defn?.children) block.children = [];
  if (op === 'control_if_else') block.elseChildren = [];
  return block;
}

export function describeStageBlock(
  block: StageBlock,
  config?: StageConfig | null,
  sprite?: StageSpriteInit
): string {
  const p = block.params || {};
  switch (block.op) {
    case 'event_when_flag_clicked':
      return 'Khi bấm cờ xanh';
    case 'event_when_sprite_clicked':
      return 'Khi bấm vào nhân vật';
    case 'event_when_key_pressed':
      return `Khi bấm ${STAGE_KEYS[p.key] || p.key || 'phím'}`;
    case 'event_when_receive':
      return `Khi nhận tin "${p.message ?? ''}"`;
    case 'event_broadcast':
      return `Phát tin "${p.message ?? ''}"`;
    case 'motion_move_steps':
      return `Di chuyển ${formatStageOperand(p.steps, config)} bước`;
    case 'motion_turn_right':
      return `Quay phải ${formatCompactNumber(Number(p.degrees ?? 0))} độ`;
    case 'motion_turn_left':
      return `Quay trái ${formatCompactNumber(Number(p.degrees ?? 0))} độ`;
    case 'motion_goto_xy':
      return `Đi tới x: ${formatCompactNumber(Number(p.x ?? 0))}, y: ${formatCompactNumber(Number(p.y ?? 0))}`;
    case 'motion_glide_to_xy':
      return `Lướt tới x: ${formatStageOperand(p.x, config)}, y: ${formatStageOperand(p.y, config)} trong ${formatStageOperand(p.seconds, config)} giây`;
    case 'motion_change_x':
      return `Đổi x một lượng ${formatStageOperand(p.delta, config)}`;
    case 'motion_change_y':
      return `Đổi y một lượng ${formatStageOperand(p.delta, config)}`;
    case 'looks_say_for':
      return `Nói "${p.text ?? ''}" trong ${formatCompactNumber(Number(p.seconds ?? 0))} giây`;
    case 'looks_think_for':
      return `Nghĩ "${p.text ?? ''}" trong ${formatCompactNumber(Number(p.seconds ?? 0))} giây`;
    case 'looks_switch_costume':
      return `Đổi trang phục thành ${STAGE_COSTUME_LABELS[p.costume] || p.costume || ''}`;
    case 'looks_switch_backdrop':
      return `Đổi phông nền thành ${STAGE_BACKDROPS[p.backdrop]?.label || p.backdrop || ''}`;
    case 'looks_next_backdrop':
      return 'Sang phông nền tiếp theo';
    case 'looks_show':
      return 'Hiện';
    case 'looks_hide':
      return 'Ẩn';
    case 'looks_change_size':
      return `Đổi kích thước ${formatCompactNumber(Number(p.delta ?? 0))} phần trăm`;
    case 'looks_change_effect':
      return `Đổi hiệu ứng ${p.effect ?? 'color'} ${formatCompactNumber(Number(p.value ?? 0))}`;
    case 'sound_play':
      return `Phát tiếng ${STAGE_SOUNDS[p.sound] || p.sound || ''}`;
    case 'control_wait':
      return `Chờ ${formatStageOperand(p.seconds, config)} giây`;
    case 'control_repeat':
      return `Lặp lại ${formatStageOperand(p.times, config)} lần`;
    case 'control_forever':
      return 'Lặp mãi';
    case 'control_if':
      return `Nếu ${formatStageCondition(p.condition, config)} thì`;
    case 'control_if_else':
      return `Nếu ${formatStageCondition(p.condition, config)} thì / không thì`;
    case 'control_repeat_until':
      return `Lặp đến khi ${formatStageCondition(p.condition, config)}`;
    case 'control_end_game':
      return `Kết thúc game: ${p.result === 'lose' ? 'Thua' : 'Thắng'} — "${p.text ?? ''}"`;
    case 'control_stop_all':
      return 'Dừng tất cả';
    case 'data_set_var':
      return `Đặt ${getVariableLabel(config, p.variable)} = ${formatStageOperand(p.value, config)}`;
    case 'data_change_var': {
      const deltaText = formatStageOperand(p.delta, config);
      const isPlainNumber = typeof p.delta === 'number' || (p.delta && p.delta.kind === 'number');
      return isPlainNumber && Number(p.delta?.value ?? p.delta) < 0
        ? `Đổi ${getVariableLabel(config, p.variable)} bớt ${formatCompactNumber(Math.abs(Number(p.delta?.value ?? p.delta)))}`
        : `Đổi ${getVariableLabel(config, p.variable)} thêm ${deltaText}`;
    }
    case 'data_show_var':
      return `Hiện biến ${getVariableLabel(config, p.variable)}`;
    case 'data_hide_var':
      return `Ẩn biến ${getVariableLabel(config, p.variable)}`;
    case 'motion_move_xy':
      return `Di chuyển x ${formatStageOperand(p.dx, config)}, y ${formatStageOperand(p.dy, config)}`;
    case 'motion_goto_random': {
      const avoid = (config?.sprites || []).find((s) => s.id === p.avoid);
      return avoid
        ? `Tới vị trí ngẫu nhiên (không chạm ${avoid.name || avoid.id})`
        : 'Tới vị trí ngẫu nhiên';
    }
    case 'motion_fall_random': {
      const avoid = (config?.sprites || []).find((s) => s.id === p.avoid);
      return `Rơi ngẫu nhiên từ trên trong ${formatStageOperand(p.seconds, config)} giây${
        avoid ? ` (không chạm ${avoid.name || avoid.id} lúc xuất hiện)` : ''
      }`;
    }
    default:
      return STAGE_BLOCK_DEFS[block.op]?.label || block.op;
  }
}

const LINK_RE = /(https?:\/\/|www\.|\.(?:com|net|org|vn|io|info|xyz|me)\b|t\.me|zalo|facebook|youtube)/i;
const BANNED_WORDS = [
  'địt', 'đụ', 'đéo', 'cặc', 'lồn', 'buồi', 'đĩ', 'mẹ kiếp', 'đm', 'vcl',
  'fuck', 'shit', 'bitch', 'porn', 'sex', 'vl',
];
const BANNED_RE = new RegExp(
  `(?<!\\w)(${BANNED_WORDS.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?!\\w)`,
  'i'
);

export function validateStageSpeech(text: any): string | null {
  if (typeof text !== 'string' || !text.trim()) return 'Câu thoại không được để trống';
  if (text.length > 60) return 'Câu thoại tối đa 60 ký tự';
  if (LINK_RE.test(text)) return 'Câu thoại không được chứa liên kết';
  if (BANNED_RE.test(text)) return 'Câu thoại có từ ngữ không phù hợp';
  return null;
}

export function normalizeStageProgram(program: StageProgram | undefined | null): StageProgram {
  if (!program || !Array.isArray(program.sprites)) return { sprites: [] };
  return {
    ...program,
    sprites: program.sprites
      .filter((s) => s && typeof s === 'object')
      .map((s) => ({
        ...s,
        scripts: Array.isArray(s.scripts) ? s.scripts : [],
      })),
  };
}

export function cloneStageProgram<T extends StageProgram | StageScript | StageBlock>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, Copy, CornerDownRight, CornerUpLeft, Plus, Trash2, X } from 'lucide-react';
import {
  STAGE_BLOCK_DEFS,
  STAGE_CONDITION_OPERATORS,
  STAGE_KEYS,
  createStageBlock,
  defaultStageCondition,
  defaultStageOperand,
  describeStageBlock,
  formatCompactNumber,
  getColorZonesForConfig,
  getMessagesForConfig,
  getParamOptions,
  getVariablesForConfig,
  isStageCondition,
  isStageEventOp,
  roundNumber,
  type StageBlock,
  type StageCondition,
  type StageConfig,
  type StageOperand,
  type StageParamDef,
  type StageProgram,
  type StageScript,
  type StageSpriteInit,
} from './stageRegistry';
import { validateStageBlockParams } from './stageValidation';
import StageBlockPalette from './StageBlockPalette';

export interface StageScriptEditorProps {
  config: StageConfig;
  sprite: StageProgramSpriteLike | null;
  selectedSpriteId: string;
  runningBlockIds: string[];
  palette?: string[];
  disabled?: boolean;
  onProgramChange: (updater: (prev: StageProgram) => StageProgram) => void;
  onToast?: (message: string) => void;
}

interface StageProgramSpriteLike {
  id: string;
  character?: string;
  name?: string;
  costume?: string;
  costumes?: string[];
  scripts: StageScript[];
}

type BranchKey = 'children' | 'elseChildren';

function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

interface LocatedBlock {
  blocks: StageBlock[];
  index: number;
  parentId: string | null;
  branch: BranchKey | null;
}

function findLocated(
  blocks: StageBlock[] | undefined,
  blockId: string,
  parentId: string | null = null,
  branch: BranchKey | null = null
): LocatedBlock | null {
  if (!Array.isArray(blocks)) return null;
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i];
    if (!block || typeof block !== 'object') continue;
    if (block.id === blockId) return { blocks, index: i, parentId, branch };
    const inChildren = findLocated(block.children, blockId, block.id, 'children');
    if (inChildren) return inChildren;
    const inElse = findLocated(block.elseChildren, blockId, block.id, 'elseChildren');
    if (inElse) return inElse;
  }
  return null;
}

function containsBlock(block: StageBlock, blockId: string): boolean {
  if (!block) return false;
  if (block.id === blockId) return true;
  return [...(block.children || []), ...(block.elseChildren || [])].some((child) =>
    containsBlock(child, blockId)
  );
}

function cloneBlockWithNewIds(block: StageBlock): StageBlock {
  const copy = clone(block);
  const reid = (node: StageBlock) => {
    node.id = uid('blk');
    (node.children || []).forEach(reid);
    (node.elseChildren || []).forEach(reid);
  };
  reid(copy);
  return copy;
}

const NumberField: React.FC<{
  value: any;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  disabled?: boolean;
  onChange: (next: number) => void;
}> = ({ value, min, max, step, label, disabled, onChange }) => {
  const numeric = Number.isFinite(Number(value)) ? roundNumber(Number(value), 2) : 0;
  const [text, setText] = useState<string>(formatCompactNumber(numeric, 2));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) setText(formatCompactNumber(numeric, 2));
  }, [numeric]);

  const clampValue = (n: number): number => {
    let out = n;
    if (min !== undefined) out = Math.max(min, out);
    if (max !== undefined) out = Math.min(max, out);
    return roundNumber(out, 2);
  };

  const parseRaw = (raw: string): number | null => {
    const trimmed = String(raw ?? '').trim().replace(',', '.');
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const handleTextChange = (raw: string) => {
    setText(raw);
    const parsed = parseRaw(raw);
    if (parsed === null) return;
    const next = clampValue(parsed);
    if (next !== numeric) onChange(next);
  };

  const commit = (raw: string) => {
    focusedRef.current = false;
    const parsed = parseRaw(raw);
    const next = parsed === null ? numeric : clampValue(parsed);
    if (next !== numeric) onChange(next);
    setText(formatCompactNumber(next, 2));
  };

  const bump = (dir: 1 | -1) => {
    const delta = step || 1;
    const parsed = parseRaw(text);
    const base = parsed === null ? numeric : clampValue(parsed);
    const next = clampValue(roundNumber(base + dir * delta, 2));
    if (next !== numeric) onChange(next);
    setText(formatCompactNumber(next, 2));
  };

  return (
    <label className="flex flex-col gap-1 min-w-0">
      <span className="text-[11px] sm:text-xs font-bold text-slate-600">{label}</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          disabled={disabled}
          aria-label={`Giảm ${label}`}
          onClick={() => bump(-1)}
          className="min-w-[44px] min-h-[44px] rounded-xl bg-white border-2 border-slate-300 text-slate-700 font-black text-lg hover:bg-slate-100 active:scale-95 disabled:opacity-50 cursor-pointer"
        >
          −
        </button>
        <input
          type="number"
          inputMode="decimal"
          value={text}
          disabled={disabled}
          min={min}
          max={max}
          step={step}
          onFocus={() => {
            focusedRef.current = true;
          }}
          onChange={(e) => handleTextChange(e.target.value)}
          onBlur={(e) => commit(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit((e.target as HTMLInputElement).value);
              (e.target as HTMLInputElement).blur();
            }
          }}
          className="min-h-[44px] w-20 sm:w-24 min-w-0 rounded-xl border-2 border-slate-300 bg-white px-2 text-center text-base font-extrabold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
        />
        <button
          type="button"
          disabled={disabled}
          aria-label={`Tăng ${label}`}
          onClick={() => bump(1)}
          className="min-w-[44px] min-h-[44px] rounded-xl bg-white border-2 border-slate-300 text-slate-700 font-black text-lg hover:bg-slate-100 active:scale-95 disabled:opacity-50 cursor-pointer"
        >
          +
        </button>
      </div>
    </label>
  );
};

const MessageField: React.FC<{
  value: any;
  config: StageConfig;
  label: string;
  disabled?: boolean;
  onChange: (next: string) => void;
}> = ({ value, config, label, disabled, onChange }) => {
  const presets = getMessagesForConfig(config);
  const current = typeof value === 'string' ? value : '';
  const isPreset = presets.includes(current);
  const [customMode, setCustomMode] = useState<boolean>(!isPreset);

  return (
    <label className="flex flex-col gap-1 min-w-0 w-full">
      <span className="text-[11px] sm:text-xs font-bold text-slate-600">{label}</span>
      <select
        value={customMode || !isPreset ? '__custom__' : current}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value;
          if (next === '__custom__') {
            setCustomMode(true);
            onChange('');
          } else {
            setCustomMode(false);
            onChange(next);
          }
        }}
        className="min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white px-2 text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
      >
        {presets.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
        <option value="__custom__">✏️ Tin khác...</option>
      </select>
      {(customMode || !isPreset) && (
        <input
          type="text"
          value={current}
          disabled={disabled}
          maxLength={30}
          placeholder="Nhập tên tin ngắn (tối đa 30 ký tự)"
          onChange={(e) => onChange(e.target.value)}
          className="min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
        />
      )}
    </label>
  );
};

function normalizeOperand(value: any, config: StageConfig): StageOperand {
  if (value && typeof value === 'object' && typeof value.kind === 'string') {
    if (value.kind === 'number') {
      return { kind: 'number', value: Number.isFinite(Number(value.value)) ? roundNumber(Number(value.value), 2) : 0 };
    }
    if (value.kind === 'variable') {
      const fallback = getVariablesForConfig(config)[0]?.name || '';
      return {
        kind: 'variable',
        name: typeof value.name === 'string' && value.name ? value.name : fallback,
      };
    }
    if (value.kind === 'random') {
      return {
        kind: 'random',
        min: Number.isFinite(Number(value.min)) ? Number(value.min) : 0,
        max: Number.isFinite(Number(value.max)) ? Number(value.max) : 10,
      };
    }
    if (value.kind === 'add' || value.kind === 'sub') {
      return {
        kind: value.kind,
        left: normalizeOperand(value.left, config),
        right: normalizeOperand(value.right, config),
      };
    }
  }
  if (value === null || value === undefined || value === '') return { kind: 'number', value: 0 };
  const n = Number(value);
  return { kind: 'number', value: Number.isFinite(n) ? roundNumber(n, 2) : 0 };
}

const OperandEditor: React.FC<{
  value: any;
  config: StageConfig;
  label: string;
  disabled?: boolean;
  depth?: number;
  onChange: (next: StageOperand) => void;
}> = ({ value, config, label, disabled, depth = 0, onChange }) => {
  const variables = getVariablesForConfig(config);
  const operand = normalizeOperand(value, config);
  const kindOptions: { value: StageOperand['kind']; label: string }[] = [
    { value: 'number', label: 'Số' },
    ...(variables.length > 0 ? [{ value: 'variable' as const, label: 'Biến' }] : []),
    { value: 'random', label: 'Ngẫu nhiên' },
    ...(depth < 1
      ? [
          { value: 'add' as const, label: '+ Cộng' },
          { value: 'sub' as const, label: '− Trừ' },
        ]
      : []),
  ];

  const selectKind = (nextKind: StageOperand['kind']) => {
    if (nextKind === 'number') {
      onChange({ kind: 'number', value: operand.kind === 'number' ? operand.value : 0 });
    } else if (nextKind === 'variable') {
      onChange({ kind: 'variable', name: variables[0]?.name || '' });
    } else if (nextKind === 'random') {
      onChange({ kind: 'random', min: 0, max: 10 });
    } else if (nextKind === 'add' || nextKind === 'sub') {
      const left: StageOperand =
        operand.kind === 'add' || operand.kind === 'sub' ? operand.left : operand;
      onChange({ kind: nextKind, left, right: { kind: 'number', value: 1 } });
    }
  };

  const selectClass =
    'min-h-[44px] w-full min-w-0 rounded-xl border-2 border-slate-300 bg-white px-2 text-sm sm:text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50';

  return (
    <div
      className="flex flex-col gap-1 min-w-0 w-full rounded-xl border border-slate-200 bg-white/80 p-1.5"
      data-operand-kind={operand.kind}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">{label}</span>
        <select
          aria-label={`${label}: kiểu giá trị`}
          value={operand.kind}
          disabled={disabled}
          onChange={(e) => selectKind(e.target.value as StageOperand['kind'])}
          className={`${selectClass} max-w-[58%]`}
        >
          {kindOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {operand.kind === 'number' && (
        <NumberField
          label="Giá trị"
          value={operand.value}
          min={-100000}
          max={100000}
          step={1}
          disabled={disabled}
          onChange={(n) => onChange({ kind: 'number', value: n })}
        />
      )}

      {operand.kind === 'variable' && (
        <select
          aria-label={`${label}: biến`}
          value={operand.name}
          disabled={disabled}
          onChange={(e) => onChange({ kind: 'variable', name: e.target.value })}
          className={selectClass}
        >
          {variables.length === 0 && <option value="">Bài chưa có biến</option>}
          {variables.map((v) => (
            <option key={v.name} value={v.name}>
              {v.label || v.name}
            </option>
          ))}
        </select>
      )}

      {operand.kind === 'random' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 min-w-0">
          <NumberField
            label="Từ"
            value={operand.min}
            min={-1000}
            max={1000}
            step={1}
            disabled={disabled}
            onChange={(n) => onChange({ kind: 'random', min: n, max: operand.max })}
          />
          <NumberField
            label="Đến"
            value={operand.max}
            min={-1000}
            max={1000}
            step={1}
            disabled={disabled}
            onChange={(n) => onChange({ kind: 'random', min: operand.min, max: n })}
          />
        </div>
      )}

      {(operand.kind === 'add' || operand.kind === 'sub') && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 min-w-0">
          <OperandEditor
            label="Vế trái"
            value={operand.left}
            config={config}
            disabled={disabled}
            depth={depth + 1}
            onChange={(left) =>
              onChange(
                operand.kind === 'add'
                  ? { kind: 'add', left, right: operand.right }
                  : { kind: 'sub', left, right: operand.right }
              )
            }
          />
          <OperandEditor
            label="Vế phải"
            value={operand.right}
            config={config}
            disabled={disabled}
            depth={depth + 1}
            onChange={(right) =>
              onChange(
                operand.kind === 'add'
                  ? { kind: 'add', left: operand.left, right }
                  : { kind: 'sub', left: operand.left, right }
              )
            }
          />
        </div>
      )}
    </div>
  );
};

const ConditionEditor: React.FC<{
  value: any;
  config: StageConfig;
  label: string;
  disabled?: boolean;
  onChange: (next: StageCondition) => void;
}> = ({ value, config, label, disabled, onChange }) => {
  const sprites = config.sprites || [];
  const zones = getColorZonesForConfig(config);
  const condition: StageCondition = isStageCondition(value) ? value : defaultStageCondition(config);
  const kindOptions: { value: StageCondition['kind']; label: string }[] = [
    { value: 'touching_sprite', label: 'Chạm nhân vật' },
    ...(zones.length > 0 ? [{ value: 'touching_color' as const, label: 'Chạm màu' }] : []),
    { value: 'touching_edge', label: 'Chạm mép sân khấu' },
    { value: 'key_pressed', label: 'Đang giữ phím' },
    { value: 'compare', label: 'So sánh (> < =)' },
  ];

  const selectKind = (kind: StageCondition['kind']) => {
    if (kind === 'touching_sprite') onChange({ kind: 'touching_sprite', target: sprites[0]?.id || '' });
    else if (kind === 'touching_color') onChange({ kind: 'touching_color', color: zones[0]?.id || '' });
    else if (kind === 'touching_edge') onChange({ kind: 'touching_edge' });
    else if (kind === 'key_pressed') onChange({ kind: 'key_pressed', key: 'ArrowUp' });
    else if (kind === 'compare') {
      onChange({
        kind: 'compare',
        left: defaultStageOperand(config),
        op: 'gt',
        right: { kind: 'number', value: 0 },
      });
    }
  };

  const selectClass =
    'min-h-[44px] w-full min-w-0 rounded-xl border-2 border-slate-300 bg-white px-2 text-sm sm:text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50';

  return (
    <div
      className="flex flex-col gap-1.5 min-w-0 w-full rounded-xl border border-slate-200 bg-slate-50/80 p-1.5"
      data-condition-kind={condition.kind}
    >
      <div className="flex items-center justify-between gap-1.5 min-w-0">
        <span className="text-[11px] sm:text-xs font-bold text-slate-600 truncate">{label}</span>
        <select
          aria-label={`${label}: loại điều kiện`}
          value={condition.kind}
          disabled={disabled}
          onChange={(e) => selectKind(e.target.value as StageCondition['kind'])}
          className={`${selectClass} max-w-[62%]`}
        >
          {kindOptions.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {condition.kind === 'key_pressed' && (
        <select
          aria-label={`${label}: phím`}
          value={condition.key}
          disabled={disabled}
          onChange={(e) => onChange({ kind: 'key_pressed', key: e.target.value })}
          className={selectClass}
        >
          {Object.entries(STAGE_KEYS).map(([key, keyLabel]) => (
            <option key={key} value={key}>
              {keyLabel}
            </option>
          ))}
        </select>
      )}

      {condition.kind === 'touching_sprite' && (
        <select
          aria-label={`${label}: nhân vật`}
          value={condition.target}
          disabled={disabled}
          onChange={(e) => onChange({ kind: 'touching_sprite', target: e.target.value })}
          className={selectClass}
        >
          {sprites.length === 0 && <option value="">Bài chưa có nhân vật</option>}
          {sprites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name || s.id}
            </option>
          ))}
        </select>
      )}

      {condition.kind === 'touching_color' && (
        <select
          aria-label={`${label}: màu`}
          value={condition.color}
          disabled={disabled}
          onChange={(e) => onChange({ kind: 'touching_color', color: e.target.value })}
          className={selectClass}
        >
          {zones.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label || z.id}
            </option>
          ))}
        </select>
      )}

      {condition.kind === 'compare' && (
        <div className="flex flex-col gap-1.5 min-w-0">
          <OperandEditor
            label="Vế trái"
            value={condition.left}
            config={config}
            disabled={disabled}
            onChange={(left) => onChange({ ...condition, left })}
          />
          <label className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] sm:text-xs font-bold text-slate-600 shrink-0">Phép so sánh</span>
            <select
              aria-label={`${label}: phép so sánh`}
              value={condition.op}
              disabled={disabled}
              onChange={(e) =>
                onChange({ ...condition, op: e.target.value as 'gt' | 'lt' | 'eq' })
              }
              className={`${selectClass} flex-1`}
            >
              {STAGE_CONDITION_OPERATORS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label} {o.value === 'gt' ? '(lớn hơn)' : o.value === 'lt' ? '(nhỏ hơn)' : '(bằng)'}
                </option>
              ))}
            </select>
          </label>
          <OperandEditor
            label="Vế phải"
            value={condition.right}
            config={config}
            disabled={disabled}
            onChange={(right) => onChange({ ...condition, right })}
          />
        </div>
      )}
    </div>
  );
};

const ParamField: React.FC<{
  def: StageParamDef;
  block: StageBlock;
  config: StageConfig;
  sprite?: StageSpriteInit;
  disabled?: boolean;
  onChange: (name: string, value: any) => void;
}> = ({ def, block, config, sprite, disabled, onChange }) => {
  const value = block.params?.[def.name];
  if (def.type === 'number' && def.allowExpression && config.game?.allowExpressions !== false) {
    const isExpression = value !== null && typeof value === 'object';
    return (
      <div className="flex flex-col gap-1 min-w-0">
        <div className="flex items-center justify-between gap-2 min-w-0">
          <span className="text-[11px] sm:text-xs font-bold text-slate-600">{def.label}</span>
          <button
            type="button"
            disabled={disabled}
            onClick={() => {
              if (isExpression) {
                const plain =
                  value && value.kind === 'number' && Number.isFinite(Number(value.value))
                    ? Number(value.value)
                    : Number.isFinite(Number(def.default))
                      ? Number(def.default)
                      : 0;
                onChange(def.name, plain);
              } else {
                onChange(def.name, {
                  kind: 'number',
                  value: Number.isFinite(Number(value)) ? Number(value) : Number(def.default ?? 0),
                });
              }
            }}
            className={`min-h-[44px] px-2.5 rounded-xl border-2 text-xs font-black cursor-pointer active:scale-95 disabled:opacity-50 ${
              isExpression
                ? 'bg-indigo-600 border-indigo-700 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {isExpression ? 'Dùng số' : 'Dùng biểu thức'}
          </button>
        </div>
        {isExpression ? (
          <OperandEditor
            label="Biểu thức"
            value={value}
            config={config}
            disabled={disabled}
            depth={0}
            onChange={(next) => onChange(def.name, next)}
          />
        ) : (
          <NumberField
            label={def.label}
            value={value}
            min={def.min}
            max={def.max}
            step={def.step}
            disabled={disabled}
            onChange={(next) => onChange(def.name, next)}
          />
        )}
      </div>
    );
  }
  if (def.type === 'number') {
    return (
      <NumberField
        label={def.label}
        value={value}
        min={def.min}
        max={def.max}
        step={def.step}
        disabled={disabled}
        onChange={(next) => onChange(def.name, next)}
      />
    );
  }
  if (def.type === 'value') {
    return (
      <OperandEditor
        label={def.label}
        value={value === undefined && def.default !== undefined ? def.default : value}
        config={config}
        disabled={disabled}
        depth={0}
        onChange={(next) => onChange(def.name, next)}
      />
    );
  }
  if (def.type === 'condition') {
    return (
      <ConditionEditor
        label={def.label}
        value={value}
        config={config}
        disabled={disabled}
        onChange={(next) => onChange(def.name, next)}
      />
    );
  }
  if (def.type === 'select') {
    const options = getParamOptions(def, config, sprite);
    return (
      <label className="flex flex-col gap-1 min-w-0">
        <span className="text-[11px] sm:text-xs font-bold text-slate-600">{def.label}</span>
        <select
          value={typeof value === 'string' || typeof value === 'number' ? String(value) : ''}
          disabled={disabled}
          onChange={(e) => {
            const raw = e.target.value;
            const matched = options.find((o) => String(o.value) === raw);
            onChange(def.name, matched ? matched.value : raw);
          }}
          className="min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white px-2 text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
        >
          {options.map((o) => (
            <option key={String(o.value)} value={String(o.value)}>
              {o.label}
            </option>
          ))}
        </select>
      </label>
    );
  }
  if (def.name === 'message') {
    return (
      <MessageField
        label={def.label}
        value={value}
        config={config}
        disabled={disabled}
        onChange={(next) => onChange(def.name, next)}
      />
    );
  }
  return (
    <label className="flex flex-col gap-1 min-w-0 w-full">
      <span className="text-[11px] sm:text-xs font-bold text-slate-600">{def.label}</span>
      <input
        type="text"
        value={typeof value === 'string' ? value : ''}
        disabled={disabled}
        maxLength={def.maxLength || 60}
        placeholder={def.name === 'text' ? 'Nhập câu nói (tối đa 60 ký tự)' : def.label}
        onChange={(e) => onChange(def.name, e.target.value)}
        className="min-h-[44px] w-full rounded-xl border-2 border-slate-300 bg-white px-3 text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
      />
    </label>
  );
};

export const StageScriptEditor: React.FC<StageScriptEditorProps> = ({
  config,
  sprite,
  selectedSpriteId,
  runningBlockIds,
  palette,
  disabled = false,
  onProgramChange,
  onToast,
}) => {
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [targetSlot, setTargetSlot] = useState<{ blockId: string; branch: BranchKey } | null>(null);
  const [confirmScriptId, setConfirmScriptId] = useState<string | null>(null);

  const scripts = sprite?.scripts || [];
  const resolvedActiveScriptId =
    activeScriptId && scripts.some((s) => s.id === activeScriptId)
      ? activeScriptId
      : scripts[0]?.id || null;
  const activeScript = scripts.find((s) => s.id === resolvedActiveScriptId) || null;
  const runningSet = new Set(runningBlockIds);

  useEffect(() => {
    setActiveScriptId(null);
    setTargetSlot(null);
    setConfirmScriptId(null);
  }, [selectedSpriteId]);

  useEffect(() => {
    if (activeScriptId && !scripts.some((s) => s.id === activeScriptId)) {
      setActiveScriptId(null);
      setTargetSlot(null);
    }
  }, [activeScriptId, scripts]);

  const configSprite = config.sprites.find((s) => s.id === selectedSpriteId);
  const paramSprite: StageSpriteInit | undefined = sprite
    ? {
        id: sprite.id,
        character: sprite.character || configSprite?.character || 'monkey',
        name: sprite.name || configSprite?.name || sprite.id,
        costume: sprite.costume || configSprite?.costume,
        costumes: sprite.costumes && sprite.costumes.length ? sprite.costumes : configSprite?.costumes,
      }
    : configSprite;

  const updateScripts = (updater: (scriptsClone: StageScript[]) => StageScript[]) => {
    onProgramChange((prev) => ({
      ...prev,
      sprites: prev.sprites.map((sp) => {
        if (sp.id !== selectedSpriteId) return sp;
        const current = clone(sp.scripts || []);
        const next = updater(current);
        return { ...sp, scripts: next };
      }),
    }));
  };

  const effectiveTargetSlot = (() => {
    if (!targetSlot || !activeScript) return null;
    const loc = findLocated(activeScript.blocks, targetSlot.blockId);
    if (!loc) return null;
    const block = loc.blocks[loc.index];
    if (!STAGE_BLOCK_DEFS[block.op]?.children) return null;
    if (targetSlot.branch === 'elseChildren' && block.op !== 'control_if_else') return null;
    return targetSlot;
  })();

  const handleAddBlock = (op: string) => {
    if (disabled) return;
    const def = STAGE_BLOCK_DEFS[op];
    if (!def) {
      onToast?.('Khối này không có trong bài nhé!');
      return;
    }
    if (!def.implemented) {
      onToast?.('Khối này chưa được hỗ trợ trong bài này nhé!');
      return;
    }

    if (isStageEventOp(op)) {
      const newScript: StageScript = {
        id: uid('script'),
        blocks: [createStageBlock(op, config, paramSprite)],
      };
      updateScripts((list) => {
        list.push(newScript);
        return list;
      });
      setActiveScriptId(newScript.id);
      setTargetSlot(null);
      setConfirmScriptId(null);
      onToast?.(`Đã mở kịch bản mới "${def.label}" cho ${sprite?.name || 'nhân vật'}.`);
      return;
    }

    const targetScriptId = resolvedActiveScriptId;
    const targetScript = scripts.find((s) => s.id === targetScriptId);
    if (!targetScriptId || !targetScript) {
      onToast?.('Nhân vật này chưa có kịch bản. Bé hãy chạm một khối sự kiện màu vàng trong bảng khối để mở kịch bản trước nhé!');
      return;
    }

    const slot = effectiveTargetSlot;
    const targetParent = slot?.blockId || null;
    const targetBranch: BranchKey = slot?.branch || 'children';

    const newBlock = createStageBlock(op, config, paramSprite);
    updateScripts((list) => {
      let script = list.find((s) => s.id === targetScriptId);
      if (!script) script = list[0];
      if (!script) return list;
      if (targetParent) {
        const loc = findLocated(script.blocks, targetParent);
        if (loc) {
          const parentBlock = loc.blocks[loc.index];
          const defn = STAGE_BLOCK_DEFS[parentBlock.op];
          if (defn?.children && (targetBranch !== 'elseChildren' || parentBlock.op === 'control_if_else')) {
            const arr = Array.isArray(parentBlock[targetBranch]) ? parentBlock[targetBranch]! : [];
            if (!Array.isArray(parentBlock[targetBranch])) parentBlock[targetBranch] = arr;
            arr.push(newBlock);
            return list;
          }
        }
      }
      script.blocks.push(newBlock);
      return list;
    });
    setActiveScriptId(targetScriptId);
    if (!slot && targetSlot) setTargetSlot(null);
    onToast?.(`Đã thêm khối "${def.label}" vào kịch bản.`);
  };

  const handleMove = (scriptId: string, blockId: string, dir: -1 | 1) => {
    updateScripts((list) => {
      const script = list.find((s) => s.id === scriptId);
      if (!script) return list;
      const loc = findLocated(script.blocks, blockId);
      if (!loc) return list;
      const block = loc.blocks[loc.index];
      if (isStageEventOp(block.op)) return list;
      const minIndex = loc.parentId === null ? 1 : 0;
      const nextIndex = loc.index + dir;
      if (nextIndex >= minIndex && nextIndex < loc.blocks.length) {
        const tmp = loc.blocks[loc.index];
        loc.blocks[loc.index] = loc.blocks[nextIndex];
        loc.blocks[nextIndex] = tmp;
        return list;
      }
      // At a branch boundary: move the block out of the container body.
      if (loc.parentId && loc.branch) {
        const atBoundary =
          (dir === -1 && loc.index === 0) || (dir === 1 && loc.index === loc.blocks.length - 1);
        if (!atBoundary) return list;
        const containerId = loc.parentId;
        const containerLoc = findLocated(script.blocks, containerId);
        if (!containerLoc) return list;
        const containerBlock = containerLoc.blocks[containerLoc.index];
        if (isStageEventOp(containerBlock.op)) return list;
        loc.blocks.splice(loc.index, 1);
        const freshLoc = findLocated(script.blocks, containerId);
        if (!freshLoc) return list;
        const insertAt = dir === -1 ? freshLoc.index : freshLoc.index + 1;
        freshLoc.blocks.splice(insertAt, 0, block);
      }
      return list;
    });
  };

  const handleMoveOut = (scriptId: string, blockId: string) => {
    updateScripts((list) => {
      const script = list.find((s) => s.id === scriptId);
      if (!script) return list;
      const loc = findLocated(script.blocks, blockId);
      if (!loc || !loc.parentId) return list;
      const block = loc.blocks[loc.index];
      if (isStageEventOp(block.op)) return list;
      const containerId = loc.parentId;
      loc.blocks.splice(loc.index, 1);
      const containerLoc = findLocated(script.blocks, containerId);
      if (!containerLoc) return list;
      containerLoc.blocks.splice(containerLoc.index + 1, 0, block);
      return list;
    });
  };

  const handleMoveInto = (scriptId: string, blockId: string, containerId: string, branch: BranchKey) => {
    updateScripts((list) => {
      const script = list.find((s) => s.id === scriptId);
      if (!script) return list;
      const loc = findLocated(script.blocks, blockId);
      if (!loc) return list;
      const block = loc.blocks[loc.index];
      if (isStageEventOp(block.op)) return list;
      if (blockId === containerId || containsBlock(block, containerId)) return list;
      const containerLoc = findLocated(script.blocks, containerId);
      if (!containerLoc) return list;
      const container = containerLoc.blocks[containerLoc.index];
      const defn = STAGE_BLOCK_DEFS[container.op];
      if (!defn?.children) return list;
      if (branch === 'elseChildren' && container.op !== 'control_if_else') return list;
      loc.blocks.splice(loc.index, 1);
      const freshLoc = findLocated(script.blocks, containerId);
      if (!freshLoc) return list;
      const target = freshLoc.blocks[freshLoc.index];
      const arr = Array.isArray(target[branch]) ? target[branch]! : [];
      if (!Array.isArray(target[branch])) target[branch] = arr;
      arr.push(block);
      return list;
    });
  };

  const handleDuplicate = (scriptId: string, blockId: string) => {
    updateScripts((list) => {
      const script = list.find((s) => s.id === scriptId);
      if (!script) return list;
      const loc = findLocated(script.blocks, blockId);
      if (!loc) return list;
      const block = loc.blocks[loc.index];
      if (isStageEventOp(block.op)) return list;
      loc.blocks.splice(loc.index + 1, 0, cloneBlockWithNewIds(block));
      return list;
    });
  };

  const handleDeleteBlock = (scriptId: string, blockId: string) => {
    const currentScript = scripts.find((s) => s.id === scriptId);
    const deletedLoc = currentScript ? findLocated(currentScript.blocks, blockId) : null;
    const deletedBlock = deletedLoc ? deletedLoc.blocks[deletedLoc.index] : null;
    const clearsTarget =
      targetSlot &&
      (targetSlot.blockId === blockId ||
        (deletedBlock ? containsBlock(deletedBlock, targetSlot.blockId) : false));
    updateScripts((list) => {
      const script = list.find((s) => s.id === scriptId);
      if (!script) return list;
      const loc = findLocated(script.blocks, blockId);
      if (!loc) return list;
      const block = loc.blocks[loc.index];
      if (isStageEventOp(block.op)) return list;
      loc.blocks.splice(loc.index, 1);
      return list;
    });
    if (clearsTarget) setTargetSlot(null);
  };

  const handleDeleteScript = (scriptId: string) => {
    const remaining = scripts.filter((s) => s.id !== scriptId);
    updateScripts((list) => list.filter((s) => s.id !== scriptId));
    setConfirmScriptId(null);
    if (resolvedActiveScriptId === scriptId) {
      setActiveScriptId(remaining[0]?.id || null);
      setTargetSlot(null);
    }
  };

  const handleParams = (scriptId: string, blockId: string, name: string, value: any) => {
    updateScripts((list) => {
      const script = list.find((s) => s.id === scriptId);
      if (!script) return list;
      const loc = findLocated(script.blocks, blockId);
      if (!loc) return list;
      const block = loc.blocks[loc.index];
      block.params = { ...(block.params || {}), [name]: value };
      return list;
    });
  };

  if (!sprite) {
    return (
      <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 p-5 text-center text-sm font-bold text-slate-500">
        Bé hãy chọn một nhân vật để xem kịch bản nhé!
      </div>
    );
  }

  const renderBlockList = (
    blocks: StageBlock[],
    scriptId: string,
    depth: number,
    parentId: string | null,
    branch: BranchKey | null
  ): React.ReactNode => {
    return blocks.map((block, index) => {
      const def = STAGE_BLOCK_DEFS[block.op];
      if (!def) return null;
      const isEvent = isStageEventOp(block.op);
      const isContainer = !!def.children;
      const isRunning = runningSet.has(block.id);
      const isTargetHere = (b: BranchKey) =>
        isContainer && effectiveTargetSlot?.blockId === block.id && effectiveTargetSlot?.branch === b;
      const issues = validateStageBlockParams(block, config, paramSprite);
      const colorToken = def.colorClass.split(' ')[0] || 'bg-slate-400';
      const canMoveUp = !isEvent && (parentId === null ? index > 0 : true);
      const canMoveDown = !isEvent && index < blocks.length - 1;
      const insideBranch = parentId !== null && branch !== null;

      const intoTargets: { containerId: string; branch: BranchKey; label: string }[] = [];
      if (!isEvent) {
        const addTarget = (sibling: StageBlock, when: 'prev' | 'next') => {
          if (!sibling || isStageEventOp(sibling.op)) return;
          if (!STAGE_BLOCK_DEFS[sibling.op]?.children) return;
          if (block.id === sibling.id) return;
          const name = describeStageBlock(sibling, config, paramSprite);
          const short = name.length > 28 ? `${name.slice(0, 28)}…` : name;
          const suffix = when === 'prev' ? 'phía trên' : 'phía dưới';
          intoTargets.push({
            containerId: sibling.id,
            branch: 'children',
            label: `Vào trong "${short}" (${suffix})`,
          });
          if (sibling.op === 'control_if_else') {
            intoTargets.push({
              containerId: sibling.id,
              branch: 'elseChildren',
              label: `Vào nhánh "Không thì" (${suffix})`,
            });
          }
        };
        addTarget(blocks[index - 1], 'prev');
        addTarget(blocks[index + 1], 'next');
      }

      const renderBranch = (branchKey: BranchKey, title: string, toggleLabel: string) => {
        const branchBlocks = Array.isArray(block[branchKey]) ? block[branchKey]! : [];
        const active = isTargetHere(branchKey);
        const boxClass =
          branchKey === 'elseChildren'
            ? 'border-rose-200 bg-rose-50/60'
            : 'border-slate-200 bg-slate-50/70';
        const btnClass =
          branchKey === 'elseChildren'
            ? active
              ? 'bg-rose-600 border-rose-700 text-white'
              : 'bg-rose-50 border-rose-200 text-rose-800 hover:bg-rose-100'
            : active
              ? 'bg-indigo-600 border-indigo-700 text-white'
              : 'bg-indigo-50 border-indigo-200 text-indigo-800 hover:bg-indigo-100';
        return (
          <div className={`rounded-2xl border-2 border-dashed ${boxClass} p-2 pl-3 min-w-0`}>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              {title && (
                <span
                  className={`text-[11px] sm:text-xs font-black ${
                    branchKey === 'elseChildren' ? 'text-rose-700' : 'text-slate-600'
                  }`}
                >
                  {title}
                </span>
              )}
              <button
                type="button"
                disabled={disabled}
                aria-pressed={active}
                onClick={() => {
                  setActiveScriptId(scriptId);
                  if (active) setTargetSlot(null);
                  else setTargetSlot({ blockId: block.id, branch: branchKey });
                }}
                className={`min-h-[44px] inline-flex items-center gap-1.5 px-3 rounded-xl border-2 text-xs sm:text-sm font-black transition-colors cursor-pointer active:scale-95 disabled:opacity-50 ${btnClass}`}
              >
                {active ? <Check className="w-4 h-4" /> : <CornerDownRight className="w-4 h-4" />}
                <span>{active ? 'Đang thêm khối vào đây' : toggleLabel}</span>
              </button>
            </div>
            {branchBlocks.length === 0 ? (
              <p className="text-xs font-bold text-slate-400 py-1">
                Chưa có khối nào bên trong. Chạm khối trong bảng khối để thêm vào.
              </p>
            ) : (
              <div className="flex flex-col gap-2 min-w-0">
                {renderBlockList(branchBlocks, scriptId, depth + 1, block.id, branchKey)}
              </div>
            )}
          </div>
        );
      };

      return (
        <div
          key={block.id}
          data-block-id={block.id}
          data-block-op={block.op}
          className={`flex flex-col rounded-2xl border-2 bg-white shadow-sm overflow-hidden transition-all min-w-0 ${
            isRunning
              ? 'border-amber-400 ring-4 ring-amber-300/70'
              : isContainer && (isTargetHere('children') || isTargetHere('elseChildren'))
                ? 'border-indigo-400 ring-2 ring-indigo-200'
                : isEvent
                  ? 'border-amber-300'
                  : 'border-slate-200'
          }`}
        >
          <div className="flex items-stretch gap-0 min-w-0">
            <div className={`w-2.5 shrink-0 ${colorToken}`} />
            <div className="flex-1 min-w-0 p-2 sm:p-2.5 flex flex-col gap-2">
              <div className="flex items-start justify-between gap-2 min-w-0">
                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-black text-slate-900 leading-snug break-words">
                    {describeStageBlock(block, config, paramSprite)}
                  </div>
                  {isRunning && (
                    <span className="inline-flex items-center gap-1 mt-1 text-[11px] font-black text-amber-800 bg-amber-100 border border-amber-300 rounded-full px-2 py-0.5">
                      ▶ Đang chạy
                    </span>
                  )}
                </div>
                {!isEvent && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      disabled={disabled || !canMoveUp}
                      aria-label="Đưa khối lên"
                      title="Đưa lên"
                      onClick={() => handleMove(scriptId, block.id, -1)}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowUp className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || !canMoveDown}
                      aria-label="Đưa khối xuống"
                      title="Đưa xuống"
                      onClick={() => handleMove(scriptId, block.id, 1)}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <ArrowDown className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label="Nhân bản khối"
                      title="Nhân bản"
                      onClick={() => handleDuplicate(scriptId, block.id)}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 active:scale-95 disabled:opacity-30 cursor-pointer"
                    >
                      <Copy className="w-5 h-5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-label="Xóa khối"
                      title="Xóa khối"
                      onClick={() => handleDeleteBlock(scriptId, block.id)}
                      className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 active:scale-95 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                )}
              </div>

              {!isEvent && (insideBranch || intoTargets.length > 0) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {insideBranch && (
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => handleMoveOut(scriptId, block.id)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-700 text-xs sm:text-sm font-black hover:bg-slate-50 active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      <CornerUpLeft className="w-4 h-4" />
                      <span>Chuyển ra ngoài</span>
                    </button>
                  )}
                  {intoTargets.map((target) => (
                    <button
                      key={`${target.containerId}-${target.branch}`}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleMoveInto(scriptId, block.id, target.containerId, target.branch)}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-2.5 rounded-xl border-2 border-indigo-200 bg-indigo-50 text-indigo-800 text-xs sm:text-sm font-black hover:bg-indigo-100 active:scale-95 disabled:opacity-50 cursor-pointer min-w-0 max-w-full"
                    >
                      <CornerDownRight className="w-4 h-4 shrink-0" />
                      <span className="truncate">{target.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {def.params.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 min-w-0">
                  {def.params.map((p) => (
                    <div
                      key={p.name}
                      className={`min-w-0 ${p.type === 'text' ? 'sm:col-span-2' : ''}`}
                    >
                      <ParamField
                        def={p}
                        block={block}
                        config={config}
                        sprite={paramSprite}
                        disabled={disabled}
                        onChange={(name, value) => handleParams(scriptId, block.id, name, value)}
                      />
                    </div>
                  ))}
                </div>
              )}

              {issues.length > 0 && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700">
                  {issues.map((msg) => (
                    <div key={msg}>⚠ {msg}</div>
                  ))}
                </div>
              )}

              {isContainer && (
                <div className="flex flex-col gap-2 min-w-0">
                  {renderBranch('children', '', 'Thêm khối vào bên trong')}
                  {block.op === 'control_if_else' &&
                    renderBranch('elseChildren', 'Không thì:', 'Thêm khối vào nhánh Không thì')}
                </div>
              )}
            </div>
          </div>
        </div>
      );
    });
  };

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {palette && palette.length > 0 && (
        <StageBlockPalette
          palette={palette}
          config={config}
          sprite={paramSprite}
          onAdd={handleAddBlock}
          disabled={disabled}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-black text-slate-800">
          📜 Kịch bản của {sprite.name || sprite.id}
        </h3>
        <span className="text-[11px] sm:text-xs font-bold text-slate-500">
          {scripts.length} kịch bản
        </span>
      </div>

      {scripts.length === 0 && (
        <div className="rounded-2xl border-2 border-dashed border-amber-300 bg-amber-50 p-4 text-center text-sm font-bold text-amber-900">
          Nhân vật này chưa có kịch bản. Bé hãy chạm một khối sự kiện màu vàng trong bảng khối để bắt đầu nhé!
        </div>
      )}

      {scripts.map((script) => {
        const isActive = resolvedActiveScriptId === script.id;
        const isTargetRoot = isActive && !effectiveTargetSlot;
        const eventBlock = script.blocks[0];
        return (
          <div
            key={script.id}
            data-script-id={script.id}
            data-active={isActive ? 'true' : 'false'}
            className={`rounded-2xl border-2 p-2 sm:p-3 flex flex-col gap-2 min-w-0 ${
              isActive ? 'border-indigo-300 bg-indigo-50/40' : 'border-slate-200 bg-slate-50/60'
            }`}
            onClickCapture={() => {
              if (!isActive) {
                setActiveScriptId(script.id);
                setTargetSlot(null);
              }
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setActiveScriptId(script.id);
                  setTargetSlot(null);
                }}
                className={`min-h-[44px] inline-flex items-center gap-2 px-3 rounded-xl border-2 text-xs sm:text-sm font-black cursor-pointer min-w-0 max-w-full ${
                  isTargetRoot
                    ? 'bg-indigo-600 border-indigo-700 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {isTargetRoot ? <Check className="w-4 h-4 shrink-0" /> : <Plus className="w-4 h-4 shrink-0" />}
                <span className="truncate">
                  {isTargetRoot
                    ? 'Đang thêm khối vào kịch bản này'
                    : eventBlock
                      ? describeStageBlock(eventBlock, config, paramSprite)
                      : 'Kịch bản'}
                </span>
              </button>
              {confirmScriptId === script.id ? (
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-black text-rose-700">Xóa kịch bản?</span>
                  <button
                    type="button"
                    onClick={() => setConfirmScriptId(null)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl bg-white border border-slate-300 text-slate-700 cursor-pointer"
                    aria-label="Hủy xóa kịch bản"
                  >
                    <X className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteScript(script.id)}
                    className="min-h-[44px] px-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black cursor-pointer"
                  >
                    Xóa
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={disabled}
                  onClick={() => setConfirmScriptId(script.id)}
                  aria-label="Xóa kịch bản"
                  title="Xóa kịch bản"
                  className="min-w-[44px] min-h-[44px] inline-flex items-center justify-center rounded-xl text-rose-600 hover:bg-rose-50 cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="w-5 h-5" />
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2 min-w-0">
              {eventBlock && isStageEventOp(eventBlock.op) && (() => {
                const eventIssues = validateStageBlockParams(eventBlock, config, paramSprite);
                return (
                  <div
                    data-block-id={eventBlock.id}
                    data-block-op={eventBlock.op}
                    className={`flex items-stretch rounded-2xl border-2 overflow-hidden bg-white shadow-sm ${
                      runningSet.has(eventBlock.id)
                        ? 'border-amber-400 ring-4 ring-amber-300/70'
                        : 'border-amber-300'
                    }`}
                  >
                    <div className="w-2.5 shrink-0 bg-amber-400" />
                    <div className="flex-1 min-w-0 p-2 sm:p-2.5 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="text-sm sm:text-base font-black text-slate-900 break-words">
                          {describeStageBlock(eventBlock, config, paramSprite)}
                        </div>
                        {STAGE_BLOCK_DEFS[eventBlock.op].params.length > 0 && (
                          <div className="flex flex-wrap gap-2 justify-end">
                            {STAGE_BLOCK_DEFS[eventBlock.op].params.map((p) => (
                              <div key={p.name} className="w-40 max-w-full">
                                <ParamField
                                  def={p}
                                  block={eventBlock}
                                  config={config}
                                  sprite={paramSprite}
                                  disabled={disabled}
                                  onChange={(name, value) => handleParams(script.id, eventBlock.id, name, value)}
                                />
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                      {eventIssues.length > 0 && (
                        <div className="rounded-xl bg-rose-50 border border-rose-200 px-2.5 py-1.5 text-xs font-bold text-rose-700">
                          {eventIssues.map((msg) => (
                            <div key={msg}>⚠ {msg}</div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
              {renderBlockList(script.blocks.slice(1), script.id, 0, null, null)}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default StageScriptEditor;

import React from 'react';
import {
  STAGE_BLOCK_DEFS,
  STAGE_GROUP_LABELS,
  type StageBlockGroup,
  type StageConfig,
  type StageSpriteInit,
} from './stageRegistry';

export interface StageBlockPaletteProps {
  palette: string[];
  config: StageConfig;
  sprite?: StageSpriteInit | null;
  onAdd: (op: string) => void;
  disabled?: boolean;
}

const GROUP_ORDER: StageBlockGroup[] = ['events', 'motion', 'looks', 'sound', 'control', 'variables', 'sensing', 'operators'];

const GROUP_HEADER: Record<string, string> = {
  events: 'bg-amber-100 text-amber-900 border-amber-300',
  motion: 'bg-sky-100 text-sky-900 border-sky-300',
  looks: 'bg-violet-100 text-violet-900 border-violet-300',
  sound: 'bg-pink-100 text-pink-900 border-pink-300',
  control: 'bg-orange-100 text-orange-900 border-orange-300',
  variables: 'bg-teal-100 text-teal-900 border-teal-300',
  sensing: 'bg-cyan-100 text-cyan-900 border-cyan-300',
  operators: 'bg-lime-100 text-lime-900 border-lime-300',
};

export const StageBlockPalette: React.FC<StageBlockPaletteProps> = ({
  palette,
  onAdd,
  disabled = false,
}) => {
  const ops = palette.filter((op) => {
    const def = STAGE_BLOCK_DEFS[op];
    return def && def.implemented;
  });
  const groups = GROUP_ORDER.map((group) => ({
    group,
    ops: ops.filter((op) => STAGE_BLOCK_DEFS[op].group === group),
  })).filter((g) => g.ops.length > 0);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm sm:text-base font-black text-slate-800">🧱 Bảng khối lệnh</h3>
        <span className="text-[11px] sm:text-xs font-bold text-slate-500">Chạm để thêm khối</span>
      </div>
      <div className="flex flex-col gap-2">
        {groups.map(({ group, ops: groupOps }) => (
          <div key={group} className="rounded-2xl border border-slate-200 bg-slate-50/80 p-2">
            <div
              className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] sm:text-xs font-black border mb-1.5 ${
                GROUP_HEADER[group] || 'bg-slate-100 text-slate-800 border-slate-300'
              }`}
            >
              {STAGE_GROUP_LABELS[group] || group}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
              {groupOps.map((op) => {
                const def = STAGE_BLOCK_DEFS[op];
                const isEvent = def.group === 'events' && op.startsWith('event_when_');
                return (
                  <button
                    key={op}
                    type="button"
                    disabled={disabled}
                    onClick={() => onAdd(op)}
                    title={isEvent ? `${def.label} (mở kịch bản mới)` : def.label}
                    className={`min-h-[48px] px-2 py-1.5 rounded-xl border-2 font-extrabold text-xs sm:text-sm text-left leading-tight shadow-sm transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed hover:brightness-105 ${def.colorClass}`}
                  >
                    <span className="mr-1">＋</span>
                    {def.label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] sm:text-xs text-slate-500 font-semibold">
        Khối sự kiện (màu vàng) luôn mở một kịch bản mới. Mỗi kịch bản chỉ có một khối sự kiện ở đầu.
      </p>
    </div>
  );
};

export default StageBlockPalette;

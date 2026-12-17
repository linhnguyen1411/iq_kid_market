import React from 'react';
import { SpriteState } from '../types';

interface StageFooterProps {
  sprite: SpriteState;
  gridXUnit: number;
  gridYUnit: number;
}

export default function StageFooter({ sprite, gridXUnit, gridYUnit }: StageFooterProps) {
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 mt-2 sm:mt-3 pt-2 sm:pt-3 border-t border-slate-800 text-center text-xs">
      <div className="bg-[#1b253b] rounded-2xl p-2.5 border border-slate-800 shadow-sm flex flex-col justify-center">
        <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider mb-1">
          TỌA ĐỘ X
        </span>
        <span className="font-pixel font-black text-blue-400 text-lg md:text-xl tracking-wider">
          {Math.round(gridXUnit)}
        </span>
      </div>
      <div className="bg-[#1b253b] rounded-2xl p-2.5 border border-slate-800 shadow-sm flex flex-col justify-center">
        <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider mb-1">
          TỌA ĐỘ Y
        </span>
        <span className="font-pixel font-black text-blue-400 text-lg md:text-xl tracking-wider">
          {Math.round(gridYUnit)}
        </span>
      </div>
      <div className="bg-[#1b253b] rounded-2xl p-2.5 border border-slate-800 shadow-sm flex flex-col justify-center">
        <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider mb-1">
          HƯỚNG
        </span>
        <span className="font-pixel font-black text-amber-400 text-lg md:text-xl tracking-wider">
          {Math.round(sprite.direction)}°
        </span>
      </div>
      <div className="bg-[#1b253b] rounded-2xl p-2.5 border border-slate-800 shadow-sm flex flex-col justify-center">
        <span className="text-slate-400 font-bold block text-[10px] uppercase tracking-wider mb-1">
          KÍCH THƯỚC
        </span>
        <span className="font-pixel font-black text-emerald-400 text-lg md:text-xl tracking-wider">
          {Math.round(sprite.size)}%
        </span>
      </div>
    </div>
  );
}

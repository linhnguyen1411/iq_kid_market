import React, { useState } from 'react';
import { X, Check, Image as ImageIcon, Sparkles, Map as MapIcon, Layers } from 'lucide-react';
import { PixelBackground, PixelIcon } from '@ngochoinct/ui-builder/react';
import { PIXEL_STAGES, PixelStageDefinition, StageCategory } from '../presets/pixelStages';
import { playSynthSound } from '../../../game-engines/soundUtils';

interface StageBackdropModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentStageId?: string;
  onSelectStage: (stage: PixelStageDefinition) => void;
}

export default function StageBackdropModal({
  isOpen,
  onClose,
  currentStageId,
  onSelectStage,
}: StageBackdropModalProps) {
  const [selectedCategory, setSelectedCategory] = useState<StageCategory>('all');

  if (!isOpen) return null;

  const categories: { id: StageCategory; label: string; count: number }[] = [
    { id: 'all', label: 'Tất Cả', count: PIXEL_STAGES.length },
    { id: 'nature', label: 'Thiên Nhiên', count: PIXEL_STAGES.filter((s) => s.category === 'nature').length },
    { id: 'space', label: 'Vũ Trụ', count: PIXEL_STAGES.filter((s) => s.category === 'space').length },
    { id: 'fantasy', label: 'Kỳ Ảo', count: PIXEL_STAGES.filter((s) => s.category === 'fantasy').length },
    { id: 'school', label: 'Trường Học', count: PIXEL_STAGES.filter((s) => s.category === 'school').length },
    { id: 'tilemap', label: 'Bản Đồ 2D', count: PIXEL_STAGES.filter((s) => s.category === 'tilemap').length },
  ];

  const filteredStages =
    selectedCategory === 'all'
      ? PIXEL_STAGES
      : PIXEL_STAGES.filter((s) => s.category === selectedCategory);

  const handlePickStage = (stage: PixelStageDefinition) => {
    playSynthSound('click');
    onSelectStage(stage);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-fade-in text-left">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-slate-900 border-2 border-slate-700 rounded-3xl shadow-2xl flex flex-col overflow-hidden text-white">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/70 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-indigo-600/30 border border-indigo-500/50 flex items-center justify-center">
              <ImageIcon className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black tracking-wide font-pixel">
                CHỌN SÂN KHẤU & PHÔNG NỀN (PIXEL STAGES)
              </h3>
              <p className="text-xs text-slate-400">
                Lựa chọn từ bộ sưu tập 15 phông nền Pixel Art 16-bit và 4 bản đồ tương tác 2D
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-colors cursor-pointer"
            title="Đóng modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 px-6 py-3 border-b border-slate-800/80 bg-slate-950/40 overflow-x-auto shrink-0 scrollbar-none">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'bg-slate-800/60 text-slate-400 hover:bg-slate-800 hover:text-slate-200'
                }`}
              >
                <span>{cat.label}</span>
                <span className={`text-[10px] px-1.5 py-0.2 rounded-md ${
                  isActive ? 'bg-indigo-700/80 text-white' : 'bg-slate-900 text-slate-500'
                }`}>
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Stages Grid Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredStages.map((stage) => {
            const isSelected = currentStageId === stage.id;
            const isTilemap = stage.type === 'tilemap';

            return (
              <div
                key={stage.id}
                onClick={() => handlePickStage(stage)}
                className={`group relative rounded-2xl overflow-hidden border-2 transition-all cursor-pointer flex flex-col justify-between bg-slate-950/80 hover:scale-102 hover:shadow-xl ${
                  isSelected
                    ? 'border-indigo-500 ring-4 ring-indigo-500/30 shadow-indigo-900/40 shadow-lg'
                    : 'border-slate-800 hover:border-slate-600'
                }`}
              >
                {/* Thumbnail Preview */}
                <div className="relative w-full h-32 overflow-hidden bg-slate-950">
                  <PixelBackground
                    name={stage.backgroundName}
                    fit="cover"
                    style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }}
                    className="transition-transform duration-300 group-hover:scale-105"
                  />

                  {/* Dark gradient bottom */}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-black/30 pointer-events-none" />

                  {/* Badge Category */}
                  <div className="absolute top-2 left-2 flex items-center gap-1">
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider backdrop-blur-md shadow-xs ${
                      isTilemap
                        ? 'bg-emerald-600/90 text-white border border-emerald-400/40'
                        : 'bg-indigo-600/90 text-white border border-indigo-400/40'
                    }`}>
                      {isTilemap ? 'Bản Đồ 2D' : 'Phông Nền Pixel'}
                    </span>
                  </div>

                  {/* Selected check indicator */}
                  {isSelected && (
                    <div className="absolute top-2 right-2 w-6 h-6 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-md border border-white/50">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                  )}
                </div>

                {/* Stage Info */}
                <div className="p-3.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h4 className="text-sm font-black text-white group-hover:text-indigo-300 transition-colors flex items-center gap-1.5 mb-1">
                      <span>{stage.name}</span>
                    </h4>
                    <p className="text-[11px] text-slate-400 line-clamp-2 leading-relaxed">
                      {stage.description}
                    </p>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-800/80 flex items-center justify-between text-[10px] text-slate-400 font-mono">
                    <span className="text-slate-500">
                      {isTilemap ? 'Stardew 50x40' : '480x360 HD'}
                    </span>
                    <span className={`font-bold ${isSelected ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'}`}>
                      {isSelected ? 'Đang kích hoạt' : 'Bấm để áp dụng'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer info */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs text-slate-400 shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            <span>Mẹo: Bạn có thể đổi sân khấu bất kỳ lúc nào khi đang sáng tạo kịch bản!</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
}

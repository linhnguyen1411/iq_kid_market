import React, { useState } from 'react';
import { Flag, Square, RotateCcw, Grid, Maximize2, Shuffle, Image as ImageIcon } from 'lucide-react';
import { PixelIcon } from '@ngochoinct/ui-builder/react';
import { MapMode } from '../types';
import { MAP_PRESETS } from '../presets';
import { PIXEL_STAGES, PixelStageDefinition } from '../presets/pixelStages';
import StageBackdropModal from './StageBackdropModal';

interface StageToolbarProps {
  isRunning: boolean;
  onRun: () => void;
  onStop: () => void;
  onCelebrate?: () => void;
  isCelebrating?: boolean;
  mapMode?: MapMode;
  onMapModeChange?: (mode: MapMode) => void;
  presetIndex?: number;
  onSelectPreset?: (index: number) => void;
  currentStageId?: string;
  currentStageName?: string;
  onSelectStage?: (stage: PixelStageDefinition) => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  onReset: () => void;
  onResetCamera?: () => void;
}

export default function StageToolbar({
  isRunning,
  onRun,
  onStop,
  onCelebrate,
  isCelebrating = false,
  mapMode = 'natural',
  onMapModeChange,
  presetIndex = 0,
  onSelectPreset,
  currentStageId,
  currentStageName,
  onSelectStage,
  showGrid = false,
  onToggleGrid,
  onReset,
  onResetCamera,
}: StageToolbarProps) {
  const activePreset = MAP_PRESETS[presetIndex] || MAP_PRESETS[0];
  const [isBackdropModalOpen, setIsBackdropModalOpen] = useState(false);

  const handleRandomMap = () => {
    if (!onSelectPreset) return;
    const totalPresets = MAP_PRESETS.length;
    if (totalPresets <= 1) {
      onSelectPreset(0);
      return;
    }
    // Chọn 1 map ngẫu nhiên khác với map hiện tại
    const nextIdx = (presetIndex + Math.floor(Math.random() * (totalPresets - 1)) + 1) % totalPresets;
    onSelectPreset(nextIdx);
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1 w-full">
        {/* Khối Trái: Tiêu đề sân khấu, Chạy, Dừng */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Nút Chọn Sân Khấu (Phông Nền & Bản Đồ) */}
          <button
            onClick={() => setIsBackdropModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs shadow-md transition-all active:scale-95 cursor-pointer border border-indigo-400/30"
            title="Đổi sân khấu & phông nền pixel (15 phông nền + 4 bản đồ 2D)"
          >
            <ImageIcon className="w-3.5 h-3.5 text-amber-300" />
            <span>Sân Khấu:</span>
            <span className="font-extrabold text-amber-300 max-w-[130px] truncate">
              {currentStageName || activePreset.name}
            </span>
          </button>

          <button
            onClick={onRun}
            title="Bắt đầu chạy kịch bản (Cờ Xanh)"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-sm ${
              isRunning
                ? 'bg-emerald-500 text-white ring-2 ring-emerald-300 ring-offset-1 ring-offset-slate-900 animate-pulse'
                : 'bg-emerald-500 hover:bg-emerald-600 text-white'
            }`}
          >
            <Flag className="w-3.5 h-3.5 fill-white" />
            <span>Chạy</span>
          </button>

          <button
            onClick={onStop}
            title="Dừng kịch bản ngay lập tức"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm"
          >
            <Square className="w-3.5 h-3.5 fill-white" />
            <span>Dừng</span>
          </button>

          {isRunning && (
            <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-2.5 py-1 rounded-full animate-pulse">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
              Đang bước...
            </span>
          )}
        </div>

        {/* Khối Phải: Map Mode, Nút Đổi Map Random, Grid, Reset */}
        {/* Khối Phải: Chế độ Sân Khấu (Phông Nền Pixel / Bản Đồ 2D), Nút Bật/Tắt Lưới Tọa Độ, Reset */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* ── Chế độ Sân Khấu: Phông Nền Pixel / Bản Đồ 2D RPG ── */}
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-xl p-0.5">
            {onMapModeChange && (
              <>
                {/* 1. Kiểu xem trên Phông Nền Pixel */}
                <button
                  onClick={() => onMapModeChange('backdrop')}
                  title="Kiểu xem Phông Nền Pixel (Hiển thị hình nền sắc nét)"
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    mapMode === 'backdrop' || mapMode === 'empty'
                      ? 'bg-indigo-600 text-white shadow ring-1 ring-indigo-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Phông Nền</span>
                </button>

                {/* 2. Kiểu xem Bản Đồ 2D RPG */}
                <button
                  onClick={() => onMapModeChange('natural')}
                  title="Kiểu xem Bản Đồ 2D RPG (Địa hình ô gạch & chướng ngại vật)"
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 ${
                    mapMode === 'natural'
                      ? 'bg-amber-600 text-white shadow ring-1 ring-amber-400'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <PixelIcon name="obj-flower-02" category="obstacles" size={14} />
                  <span>Bản Đồ 2D</span>
                </button>
              </>
            )}

            {/* Nút Đổi Map Ngẫu Nhiên (Random Map) - Chỉ hiển thị ở chế độ Bản Đồ 2D RPG */}
            {mapMode === 'natural' && onSelectPreset && (
              <div className="flex items-center border-l border-slate-700 ml-1 pl-1">
                <button
                  onClick={handleRandomMap}
                  title={`Đổi bản đồ ngẫu nhiên (Hiện tại: ${activePreset.name})`}
                  className="px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 bg-amber-700 hover:bg-amber-600 text-white shadow active:scale-95"
                >
                  <Shuffle className="w-3.5 h-3.5 text-amber-200" />
                  <span>Đổi Map</span>
                </button>
              </div>
            )}
          </div>

          {/* ── Nút Bật/Tắt Lưới Tọa Độ (Độc lập, bấm trực tiếp để bật/tắt) ── */}
          {onToggleGrid && (
            <button
              onClick={onToggleGrid}
              title={
                showGrid
                  ? 'Đang BẬT Lưới Tọa Độ - Bấm để TẮT'
                  : 'Đang TẮT Lưới Tọa Độ - Bấm để BẬT (Trục X: -240..240, Y: -180..180)'
              }
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1.5 border shadow-xs ${
                showGrid
                  ? 'bg-blue-600 border-blue-400 text-white shadow-md ring-1 ring-blue-400'
                  : 'bg-slate-900 border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
              <span>Lưới Tọa Độ</span>
              <span
                className={`text-[9px] px-1 py-0.5 rounded font-extrabold leading-none ${
                  showGrid
                    ? 'bg-blue-800 text-white'
                    : 'bg-slate-800 text-slate-400'
                }`}
              >
                {showGrid ? 'BẬT' : 'TẮT'}
              </span>
            </button>
          )}

          {/* Nhóm nút điều khiển: Reset Camera (chỉ cho RPG map) & Reset Vị Trí */}
          <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-xl p-1">
            {mapMode === 'natural' && onResetCamera && (
              <button
                onClick={onResetCamera}
                title="Đặt lại camera về tâm Chú Khỉ"
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={onReset}
              title="Đặt lại vị trí nhân vật về tâm (0, 0)"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-bold"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Về (0,0)</span>
            </button>
          </div>
        </div>
    </div>

    <StageBackdropModal
      isOpen={isBackdropModalOpen}
      onClose={() => setIsBackdropModalOpen(false)}
      currentStageId={currentStageId}
      onSelectStage={(stage) => {
        onSelectStage?.(stage);
      }}
    />
  </>
);
}

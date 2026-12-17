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
  compact?: boolean;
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
  compact = false,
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

  if (compact) {
    return (
      <>
        <div className="flex items-center justify-between gap-1 mb-1.5 px-0.5 w-full shrink-0">
          {/* Nút Chọn Sân Khấu Mini */}
          <button
            onClick={() => setIsBackdropModalOpen(true)}
            className="flex items-center gap-1 min-h-[44px] min-w-0 flex-1 px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-black text-[11px] shadow-sm transition-all border border-amber-500/40 cursor-pointer active:scale-95"
            title="Đổi sân khấu & phông nền"
          >
            <ImageIcon className="w-4 h-4 text-black stroke-[2.5] shrink-0" />
            <span className="hidden min-[360px]:inline shrink-0">Sân Khấu:</span>
            <span className="font-black text-black truncate min-w-0">
              {currentStageName || activePreset.name}
            </span>
          </button>

          {/* Cụm công cụ Sân khấu Mini */}
          <div className="flex items-center gap-1 shrink-0">
            {onMapModeChange && (
              <button
                onClick={() => onMapModeChange(mapMode === 'natural' ? 'backdrop' : 'natural')}
                className={`min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0 ${
                  mapMode === 'natural'
                    ? 'bg-amber-400 hover:bg-amber-300 text-black'
                    : 'bg-sky-300 hover:bg-sky-200 text-black'
                }`}
                aria-label={mapMode === 'natural' ? 'Chuyển sang Phông nền' : 'Chuyển sang Bản đồ 2D'}
                title="Chuyển Bản đồ 2D / Phông nền"
              >
                {mapMode === 'natural' ? (
                  <>
                    <PixelIcon name="obj-flower-02" category="obstacles" size={14} />
                    <span className="hidden min-[380px]:inline">Bản Đồ</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="w-4 h-4 text-black" />
                    <span className="hidden min-[380px]:inline">Phông Nền</span>
                  </>
                )}
              </button>
            )}

            {mapMode === 'natural' && onSelectPreset && (
              <button
                onClick={handleRandomMap}
                title="Đổi bản đồ"
                aria-label="Đổi bản đồ ngẫu nhiên"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center p-1 rounded-lg text-[10px] font-black bg-amber-400 hover:bg-amber-300 text-black cursor-pointer active:scale-95 shrink-0"
              >
                <Shuffle className="w-4 h-4 text-black stroke-[2.5]" />
              </button>
            )}

            {onToggleGrid && (
              <button
                onClick={onToggleGrid}
                title="Bật/tắt lưới tọa độ"
                aria-label="Bật hoặc tắt lưới tọa độ"
                className={`min-h-[44px] min-w-[44px] px-2 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 shrink-0 ${
                  showGrid ? 'bg-sky-300 text-black' : 'bg-slate-800 text-slate-200 hover:text-white'
                }`}
              >
                <Grid className="w-4 h-4 text-current" />
                <span className="hidden min-[380px]:inline">Lưới</span>
              </button>
            )}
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

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1 w-full">
        {/* Khối Trái: Tiêu đề sân khấu, Chạy, Dừng */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Nút Chọn Sân Khấu (Phông Nền & Bản Đồ) */}
          <button
            onClick={() => setIsBackdropModalOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-black font-black text-xs shadow-md transition-all active:scale-95 cursor-pointer border border-amber-500/40"
            title="Đổi sân khấu & phông nền pixel (15 phông nền + 4 bản đồ 2D)"
          >
            <ImageIcon className="w-3.5 h-3.5 text-black stroke-[2.5]" />
            <span>Sân Khấu:</span>
            <span className="font-black text-black max-w-[130px] truncate">
              {currentStageName || activePreset.name}
            </span>
          </button>

          <button
            onClick={onRun}
            title="Bắt đầu chạy kịch bản (Cờ Xanh)"
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-black text-xs transition-all cursor-pointer shadow-sm ${
              isRunning
                ? 'bg-emerald-400 text-black ring-2 ring-emerald-300 ring-offset-1 ring-offset-slate-900 animate-pulse'
                : 'bg-emerald-400 hover:bg-emerald-300 text-black'
            }`}
          >
            <Flag className="w-3.5 h-3.5 fill-black text-black" />
            <span>Chạy</span>
          </button>

          <button
            onClick={onStop}
            title="Dừng kịch bản ngay lập tức"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-black text-xs transition-all cursor-pointer shadow-sm"
          >
            <Square className="w-3.5 h-3.5 fill-white" />
            <span>Dừng</span>
          </button>

          {isRunning && (
            <span className="flex items-center gap-1.5 text-[11px] font-black text-black bg-emerald-400 border border-emerald-500 px-2.5 py-1 rounded-full animate-pulse">
              <span className="w-2 h-2 rounded-full bg-black animate-ping" />
              Đang bước...
            </span>
          )}
        </div>

        {/* Khối Phải: Map Mode, Nút Đổi Map Random, Grid, Reset */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* ── Chế độ Sân Khấu: Phông Nền Pixel / Bản Đồ 2D RPG ── */}
          <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-xl p-0.5">
            {onMapModeChange && (
              <>
                {/* 1. Kiểu xem trên Phông Nền Pixel */}
                <button
                  onClick={() => onMapModeChange('backdrop')}
                  title="Kiểu xem Phông Nền Pixel (Hiển thị hình nền sắc nét)"
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center gap-1 ${
                    mapMode === 'backdrop' || mapMode === 'empty'
                      ? 'bg-sky-300 text-black shadow ring-1 ring-sky-400'
                      : 'text-slate-200 hover:text-white font-bold'
                  }`}
                >
                  <ImageIcon className="w-3.5 h-3.5 text-current" />
                  <span>Phông Nền</span>
                </button>

                {/* 2. Kiểu xem Bản Đồ 2D RPG */}
                <button
                  onClick={() => onMapModeChange('natural')}
                  title="Kiểu xem Bản Đồ 2D RPG (Địa hình ô gạch & chướng ngại vật)"
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center gap-1 ${
                    mapMode === 'natural'
                      ? 'bg-amber-400 text-black shadow ring-1 ring-amber-500'
                      : 'text-slate-200 hover:text-white font-bold'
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
                  className="px-2 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center gap-1 bg-amber-400 hover:bg-amber-300 text-black shadow active:scale-95"
                >
                  <Shuffle className="w-3.5 h-3.5 text-black stroke-[2.5]" />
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
              className={`px-2.5 py-1.5 rounded-xl text-[10px] font-black transition-all cursor-pointer flex items-center gap-1.5 border shadow-xs ${
                showGrid
                  ? 'bg-sky-300 border-sky-400 text-black shadow-md ring-1 ring-sky-300'
                  : 'bg-slate-900 border-slate-700 text-slate-200 hover:text-white hover:border-slate-600'
              }`}
            >
              <Grid className="w-3.5 h-3.5 text-current" />
              <span>Lưới Tọa Độ</span>
              <span
                className={`text-[9px] px-1 py-0.5 rounded font-black leading-none ${
                  showGrid
                    ? 'bg-sky-200 text-black'
                    : 'bg-slate-800 text-slate-200 font-bold'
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
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-200 hover:text-white transition-colors cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              onClick={onReset}
              title="Đặt lại vị trí nhân vật về tâm (0, 0)"
              className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-200 hover:text-white transition-colors cursor-pointer flex items-center gap-1 text-[11px] font-black"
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

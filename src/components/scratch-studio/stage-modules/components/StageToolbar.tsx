import React from 'react';
import { Flag, Square, RotateCcw, Grid, Maximize2, Shuffle } from 'lucide-react';
import { MapMode } from '../types';
import { MAP_PRESETS } from '../presets';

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
  showGrid = false,
  onToggleGrid,
  onReset,
  onResetCamera,
}: StageToolbarProps) {
  const activePreset = MAP_PRESETS[presetIndex] || MAP_PRESETS[0];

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
    <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1 w-full">
      {/* Khối Trái: Tiêu đề sân khấu, Chạy, Dừng */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 font-black text-xs sm:text-sm text-slate-100 tracking-wide">
          <span className="text-base">🌲</span>
          <span className="whitespace-nowrap">STARDEW STAGE</span>
        </div>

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

        {onCelebrate && (
          <button
            onClick={onCelebrate}
            disabled={isCelebrating}
            title="Kích hoạt hoạt cảnh ăn mừng 6 frame (khóa điều khiển khi phát)"
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all cursor-pointer shadow-sm ${
              isCelebrating
                ? 'bg-amber-500 text-white ring-2 ring-amber-300 ring-offset-1 ring-offset-slate-900 animate-pulse'
                : 'bg-amber-600 hover:bg-amber-500 text-white'
            }`}
          >
            <span>🎉</span>
            <span>Ăn mừng</span>
          </button>
        )}

        {isRunning && (
          <span className="flex items-center gap-1.5 text-[11px] font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-800 px-2.5 py-1 rounded-full animate-pulse">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            Đang bước...
          </span>
        )}
      </div>

      {/* Khối Phải: Map Mode, Nút Đổi Map Random, Grid, Reset */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {/* ── Chế độ Map & Nút Đổi Map Ngẫu Nhiên ── */}
        <div className="flex items-center gap-1 bg-slate-900 border border-slate-700 rounded-xl p-0.5">
          {onMapModeChange && (
            <>
              <button
                onClick={() => onMapModeChange('empty')}
                title="Tạo Map Trống (Chỉ có địa hình)"
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  mapMode === 'empty'
                    ? 'bg-emerald-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                🟩 Empty
              </button>
              <button
                onClick={() => onMapModeChange('natural')}
                title="Tạo Map Tự Nhiên Rậm Cây & Đá"
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  mapMode === 'natural'
                    ? 'bg-amber-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                🌿 Natural
              </button>
            </>
          )}

          {/* Nút Đổi Map Ngẫu Nhiên (Random Map) */}
          {onSelectPreset && (
            <div className="flex items-center border-l border-slate-700 ml-1 pl-1">
              <button
                onClick={handleRandomMap}
                title={`Đổi bản đồ ngẫu nhiên (Hiện tại: ${activePreset.name})`}
                className="px-2 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-500 text-white shadow active:scale-95"
              >
                <Shuffle className="w-3.5 h-3.5 text-indigo-200" />
                <span className="text-xs">{activePreset.icon}</span>
                <span>Đổi Map</span>
                <span className="hidden sm:inline-block text-[9px] font-normal text-indigo-200 bg-indigo-800/70 px-1 py-0.5 rounded">
                  {activePreset.name}
                </span>
              </button>
            </div>
          )}
        </div>

        {/* Nhóm nút điều khiển: Reset Camera, Lưới X-Y, Reset vị trí (Đã loại bỏ hoàn toàn nút Zoom) */}
        <div className="flex items-center gap-1 bg-slate-900/90 border border-slate-800 rounded-xl p-1">
          {onResetCamera && (
            <button
              onClick={onResetCamera}
              title="Đặt lại camera về tâm Chú Khỉ"
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          )}

          {onToggleGrid && (
            <button
              onClick={onToggleGrid}
              title="Bật/Tắt lưới tọa độ Ô Tile 1x1"
              className={`p-1 rounded-lg text-xs transition-colors cursor-pointer ${
                showGrid
                  ? 'bg-indigo-600 text-white'
                  : 'hover:bg-slate-800 text-slate-300'
              }`}
            >
              <Grid className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            onClick={onReset}
            title="Đặt lại vị trí nhân vật về tâm (0, 0)"
            className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}

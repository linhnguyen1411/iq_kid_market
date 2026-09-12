import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ScratchStageProps } from './stage-modules/types';
import { STAGE_WIDTH, STAGE_HEIGHT, TILE_SIZE, EMPTY_LAYOUT } from './stage-modules/constants';
import { MAP_PRESETS } from './stage-modules/presets';
import StageToolbar from './stage-modules/components/StageToolbar';
import StageCanvasGrid from './stage-modules/components/StageCanvasGrid';
import StageLayers from './stage-modules/components/StageLayers';
import StageFooter from './stage-modules/components/StageFooter';

// Re-export toàn bộ types, constants, map utilities và presets để đảm bảo 100% tương thích ngược
export * from './stage-modules/types';
export * from './stage-modules/constants';
export * from './stage-modules/mapUtils';
export * from './stage-modules/presets';

export default function ScratchStage({
  sprite,
  isRunning,
  onRun,
  onStop,
  onReset,
  onSpriteClick,
  showGrid = false,
  onToggleGrid,
  mapMode = 'natural',
  onMapModeChange,
  presetIndex = 0,
  onSelectPreset,
  decorations,
  toastMessage,
}: ScratchStageProps) {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // Preset, layout & decorations hiện tại
  const activePreset = MAP_PRESETS[presetIndex] || MAP_PRESETS[0];
  const activeLayout = mapMode === 'empty' ? EMPTY_LAYOUT : activePreset.layout;
  const activeDecorations = mapMode === 'empty' ? [] : (decorations || activePreset.decorations);

  // Kéo thả chuột trực tiếp trên sân khấu để quan sát xung quanh (Không còn zoom)
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ mx: 0, my: 0, px: 0, py: 0 });

  const gridXUnit = Math.round(sprite.x);
  const gridYUnit = Math.round(sprite.y);

  // ── 1. Stardew Camera System: Smooth Follow (lerp = 0.12, pixelPerfect) ──
  const targetCamX = -gridXUnit * TILE_SIZE;
  const targetCamY = gridYUnit * TILE_SIZE;
  const [camPos, setCamPos] = useState({ x: targetCamX, y: targetCamY });

  useEffect(() => {
    let animId: number;
    const updateCam = () => {
      setCamPos(prev => {
        const dx = targetCamX - prev.x;
        const dy = targetCamY - prev.y;
        if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) {
          return { x: targetCamX, y: targetCamY };
        }
        return {
          x: prev.x + dx * 0.12,
          y: prev.y + dy * 0.12,
        };
      });
      animId = requestAnimationFrame(updateCam);
    };
    animId = requestAnimationFrame(updateCam);
    return () => cancelAnimationFrame(animId);
  }, [targetCamX, targetCamY]);

  const renderCamX = Math.round(camPos.x);
  const renderCamY = Math.round(camPos.y);

  // Kéo thả chuột để di chuyển góc nhìn
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.preventDefault();
    setIsPanning(true);
    panStartRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!isPanning) return;
    const dx = e.clientX - panStartRef.current.mx;
    const dy = e.clientY - panStartRef.current.my;
    setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
  }, [isPanning]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  const handleResetCamera = useCallback(() => {
    setPan({ x: 0, y: 0 });
  }, []);

  return (
    <div className="flex flex-col bg-[#111827] rounded-3xl p-3 md:p-4 border border-slate-800 shadow-2xl text-white">
      {/* 1. Header Toolbar (Nút Chạy/Dừng, Chế độ Map, Nút Đổi Map Random, Grid, Reset vị trí - Đã bỏ Zoom) */}
      <StageToolbar
        isRunning={isRunning}
        onRun={onRun}
        onStop={onStop}
        mapMode={mapMode}
        onMapModeChange={onMapModeChange}
        presetIndex={presetIndex}
        onSelectPreset={onSelectPreset}
        showGrid={showGrid}
        onToggleGrid={onToggleGrid}
        onReset={onReset}
        onResetCamera={handleResetCamera}
      />

      {/* 2. Sân Khấu Render Chuẩn 4:3 (Tỉ lệ chuẩn 1:1, không bị biến dạng Zoom) */}
      <div
        ref={stageContainerRef}
        className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden border-2 border-slate-700/80 shadow-inner select-none bg-slate-950"
        style={{ cursor: isPanning ? 'grabbing' : 'default' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div
            style={{
              width: '100%',
              height: '100%',
              transform: `translate(${pan.x}px, ${pan.y}px)`,
              transition: isPanning ? 'none' : 'transform 0.12s ease-out',
              position: 'relative',
            }}
          >
            {/* ── Stardew World Render Container (Interpolated Smooth Follow Camera) ── */}
            <div
              style={{
                position: 'absolute',
                inset: 0,
                width: STAGE_WIDTH,
                height: STAGE_HEIGHT,
                transform: `translate(${renderCamX}px, ${renderCamY}px)`,
                pointerEvents: 'none',
                userSelect: 'none',
              }}
            >
              {/* Render các lớp đất, chướng ngại vật, nhân vật & bóng */}
              <StageLayers
                sprite={sprite}
                isRunning={isRunning}
                gridXUnit={gridXUnit}
                gridYUnit={gridYUnit}
                activeLayout={activeLayout}
                activeDecorations={activeDecorations}
                mapMode={mapMode}
                onSpriteClick={onSpriteClick}
              />
            </div>

            {/* Lưới Canvas Overlay 1x1 (Virtual Infinite Tiling Viewport) */}
            <StageCanvasGrid
              showGrid={showGrid}
              renderCamX={renderCamX}
              renderCamY={renderCamY}
            />
          </div>
        </div>

        {/* Collision Toast Notification */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: 15, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.9 }}
              transition={{ duration: 0.15 }}
              className="absolute bottom-5 left-1/2 -translate-x-1/2 z-[99999] pointer-events-none"
            >
              <div className="bg-slate-900/95 text-amber-300 font-black text-xs md:text-sm px-4 py-2 rounded-2xl border-2 border-amber-500 shadow-2xl flex items-center gap-2 tracking-wide backdrop-blur-md">
                <span className="text-base">💥</span>
                <span>{toastMessage}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* 3. Footer Status Bar (Tọa độ X, Y, Hướng, Kích thước) */}
      <StageFooter
        sprite={sprite}
        gridXUnit={gridXUnit}
        gridYUnit={gridYUnit}
      />
    </div>
  );
}

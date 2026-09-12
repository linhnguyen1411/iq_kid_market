import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PixelTile, PixelIcon, Mascot, getBlobAutotileIndex } from '@ngochoinct/ui-builder/react';
import { SpriteState, TileCode, ObstacleItem, MapMode } from '../types';
import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  WORLD_ROWS,
  WORLD_COLS,
  SPAWN_WORLD_ROW,
  SPAWN_WORLD_COL,
  TILE_SIZE,
} from '../constants';
import { getNeighbors } from '../mapUtils';

interface StageLayersProps {
  sprite: SpriteState;
  isRunning: boolean;
  gridXUnit: number;
  gridYUnit: number;
  activeLayout: TileCode[][];
  activeDecorations: ObstacleItem[];
  mapMode?: MapMode;
  onSpriteClick?: () => void;
}

export default function StageLayers({
  sprite,
  isRunning,
  gridXUnit,
  gridYUnit,
  activeLayout,
  activeDecorations,
  mapMode = 'natural',
  onSpriteClick,
}: StageLayersProps) {
  const mascotPose = isRunning ? 'run' : 'cheer';
  const normDir = ((sprite.direction % 360) + 360) % 360;
  const mascotFlip = normDir > 180 && normDir < 360;
  const scale = (sprite.size || 100) / 100;

  const curCol = Math.round(gridXUnit);
  const curRow = Math.round(-gridYUnit);
  const isModeEmpty = mapMode === 'empty';

  return (
    <>
      {/* ── LAYER 1: GROUND LAYER (z-index: 200) ── */}
      {(() => {
        const tiles = [];
        for (let r = curRow - 9; r <= curRow + 9; r++) {
          for (let c = curCol - 11; c <= curCol + 11; c++) {
            let tileName = 'grass/grass_00';

            // Ở chế độ Empty: Mọi ô đều là cỏ phẳng vô hạn, không tải mảng hay nước biên
            if (!isModeEmpty) {
              const mapRow = SPAWN_WORLD_ROW + r;
              const mapCol = SPAWN_WORLD_COL + c;

              // Render ground tile if inside 50x40 world, else render ocean/boundary
              const isInside = mapRow >= 0 && mapRow < WORLD_ROWS && mapCol >= 0 && mapCol < WORLD_COLS;
              const cell = isInside ? activeLayout[mapRow][mapCol] : 'W';
              const terrain =
                cell === 'B' ? 'bridge' : cell === 'D' ? 'dirt' : cell === 'W' ? 'water' : 'grass';
              const neighbors = isInside ? getNeighbors(mapRow, mapCol, cell, activeLayout) : Array(8).fill(true);
              const blobIdx = getBlobAutotileIndex(neighbors);
              const padIdx = String(blobIdx).padStart(2, '0');
              tileName = `${terrain}/${terrain}_${padIdx}`;
            }

            tiles.push(
              <PixelTile
                key={`ground_${r}_${c}`}
                name={tileName}
                size={TILE_SIZE}
                style={{
                  position: 'absolute',
                  left: c * TILE_SIZE + (STAGE_WIDTH / 2 - TILE_SIZE / 2),
                  top: r * TILE_SIZE + (STAGE_HEIGHT / 2 - TILE_SIZE / 2),
                  imageRendering: 'pixelated',
                  display: 'block',
                  zIndex: 200,
                }}
              />
            );
          }
        }
        return tiles;
      })()}

      {/* ── LAYER 2: GROUND DETAIL LAYER (z-index: 300 - Cờ Bắt Đầu + Cỏ/Hoa nhỏ) ── */}
      {(() => {
        // Chỉ render cờ xuất phát khi cờ còn nằm trong tầm nhìn màn hình quanh (0,0)
        const isFlagVisible = Math.abs(curCol) <= 12 && Math.abs(curRow) <= 10;
        if (!isFlagVisible) return null;

        const flagLeft = STAGE_WIDTH / 2 - TILE_SIZE / 2;
        const flagTop = STAGE_HEIGHT / 2 - TILE_SIZE / 2;
        return (
          <div
            key="start_flag_ground_detail"
            style={{
              position: 'absolute',
              left: `${flagLeft}px`,
              top: `${flagTop}px`,
              width: `${TILE_SIZE}px`,
              height: `${TILE_SIZE}px`,
              pointerEvents: 'none',
              zIndex: 300,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            title="Vị trí xuất phát (0, 0)"
          >
            <div className="flex flex-col items-center">
              <div className="px-1.5 py-0.5 bg-emerald-600/90 text-[8px] font-black text-white rounded shadow border border-emerald-400 uppercase tracking-tighter whitespace-nowrap mb-0.5">
                🚩 BẮT ĐẦU (0,0)
              </div>
              <div className="w-6 h-1 bg-amber-400/90 rounded-full shadow-inner" />
            </div>
          </div>
        );
      })()}

      {/* ── LAYER 3 & 5: OBJECT BASE & OBJECT TOP (Split-Sprite Trees & Obstacles) ── */}
      {(() => {
        const decElements = [];
        const minGridCol = curCol - 11;
        const maxGridCol = curCol + 11;
        const minGridRow = curRow - 9;
        const maxGridRow = curRow + 9;

        for (const dec of activeDecorations) {
          const relR = dec.row - SPAWN_WORLD_ROW;
          const relC = dec.col - SPAWN_WORLD_COL;

          if (relR >= minGridRow && relR <= maxGridRow && relC >= minGridCol && relC <= maxGridCol) {
            const decLeft = relC * TILE_SIZE + (STAGE_WIDTH / 2 - TILE_SIZE / 2) + (dec.offsetX ?? 0);
            const decTop = relR * TILE_SIZE + (STAGE_HEIGHT / 2 - TILE_SIZE / 2) + (dec.offsetY ?? 0);
            const isTree = dec.name.includes('tree');

            // Chân gốc cây (trunkBaseY) dùng để Dynamic Y-Sort
            const trunkBaseY = decTop + dec.size;

            if (isTree) {
              // ── Stardew Split Sprite Rule ──
              // 1. OBJ_TREE_BASE (Thân & Gốc cây) -> Layer objectBase (z-index: 4000 + trunkBaseY)
              // 2. OBJ_TREE_TOP (Tán cây / Canopy) -> Layer objectTop (z-index: 6000 + trunkBaseY)
              const baseZIndex = 4000 + Math.floor(trunkBaseY);
              const topZIndex = 6000 + Math.floor(trunkBaseY);

              decElements.push(
                // Split Tree Base (Thân cây)
                <div
                  key={`tree_base_${dec.row}_${dec.col}_${dec.name}`}
                  style={{
                    position: 'absolute',
                    left: decLeft,
                    top: decTop,
                    width: dec.size,
                    height: dec.size,
                    clipPath: 'inset(66% 0 0 0)',
                    imageRendering: 'pixelated',
                    pointerEvents: 'none',
                    zIndex: baseZIndex,
                  }}
                >
                  <PixelIcon
                    name={dec.name}
                    category="obstacles"
                    size={dec.size}
                    style={{ imageRendering: 'pixelated', display: 'block' }}
                  />
                </div>,
                // Split Tree Top (Tán cây arching trên đầu)
                <div
                  key={`tree_top_${dec.row}_${dec.col}_${dec.name}`}
                  style={{
                    position: 'absolute',
                    left: decLeft,
                    top: decTop,
                    width: dec.size,
                    height: dec.size,
                    clipPath: 'inset(0 0 34% 0)',
                    imageRendering: 'pixelated',
                    pointerEvents: 'none',
                    zIndex: topZIndex,
                  }}
                >
                  <PixelIcon
                    name={dec.name}
                    category="obstacles"
                    size={dec.size}
                    style={{ imageRendering: 'pixelated', display: 'block' }}
                  />
                </div>
              );
            } else {
              // Chướng ngại vật khác (Hoa, Nấm, Đá, Gốc cây cụt)
              const itemZIndex = 4000 + Math.floor(decTop + dec.size * 0.85);
              decElements.push(
                <PixelIcon
                  key={`dec_${dec.row}_${dec.col}_${dec.name}`}
                  name={dec.name}
                  category="obstacles"
                  size={dec.size}
                  style={{
                    position: 'absolute',
                    left: decLeft,
                    top: decTop,
                    imageRendering: 'pixelated',
                    display: 'block',
                    pointerEvents: 'none',
                    zIndex: itemZIndex,
                  }}
                />
              );
            }
          }
        }
        return decElements;
      })()}

      {/* ── LAYER 4: ENTITY LAYER (Player / Mascot + Shadow + Dynamic Y Sorting) ── */}
      {sprite.visible && (() => {
        const monkeyLeft = gridXUnit * TILE_SIZE + STAGE_WIDTH / 2;
        const monkeyTop = -gridYUnit * TILE_SIZE + STAGE_HEIGHT / 2;
        const feetY = monkeyTop + 16;
        // Entity Layer z-index: 5000 + Dynamic Y position
        const entityZIndex = 5000 + Math.floor(feetY);

        return (
          <div
            onClick={onSpriteClick}
            style={{
              position: 'absolute',
              left: `${monkeyLeft}px`,
              top: `${monkeyTop}px`,
              width: '64px',
              height: '32px',
              minWidth: '64px',
              minHeight: '32px',
              maxWidth: '64px',
              maxHeight: '32px',
              flexShrink: 0,
              transform: `translate(-50%, -50%) scale(${scale}) scaleX(${mascotFlip ? -1 : 1})`,
              transformOrigin: 'center center',
              transition: 'transform 0.15s ease-out',
              cursor: 'pointer',
              zIndex: entityZIndex,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            className="group shrink-0"
            title="Chú Khỉ Thông Thái — Bấm để tương tác!"
          >
            {/* Stardew Player Shadow */}
            <div className="absolute w-10 h-3 bg-black/40 rounded-full blur-[0.6px] translate-y-3 pointer-events-none z-[-1]" />

            {/* Mascot Khỉ 2x1 Stardew Walking Rhythm */}
            <motion.div
              animate={isRunning ? { y: [0, -1.5, 0, -1.5, 0] } : { y: 0 }}
              transition={isRunning ? { repeat: Infinity, duration: 0.3, ease: 'easeInOut' } : {}}
              className="w-full h-full flex items-center justify-center pointer-events-auto group-hover:scale-110 transition-transform"
            >
              <Mascot
                pose={mascotPose}
                size={64}
                className="drop-shadow-xl"
                style={{
                  imageRendering: 'pixelated',
                  width: '64px',
                  height: '32px',
                  objectFit: 'contain',
                  maxWidth: 'none',
                  maxHeight: 'none',
                }}
              />
            </motion.div>

            {/* Bong bóng thoại Pixel Art (Foreground Layer) */}
            <AnimatePresence>
              {sprite.speechBubble && (
                <motion.div
                  initial={{ opacity: 0, y: 5, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 pointer-events-none z-[99999]"
                >
                  <div className="relative bg-white text-slate-900 text-[11px] font-bold px-3 py-1.5 rounded-xl shadow-2xl border-2 border-indigo-600 whitespace-nowrap min-w-[70px] text-center">
                    {sprite.speechBubble.text}
                    <div className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px] border-t-indigo-600" />
                    <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-[2px] w-0 h-0 border-l-[5px] border-l-transparent border-r-[5px] border-r-transparent border-t-[7px] border-t-white" />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })()}
    </>
  );
}

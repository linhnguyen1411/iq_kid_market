import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PixelTile, PixelIcon, getBlobAutotileIndex } from '@ngochoinct/ui-builder/react';
import { SpriteState, TileCode, ObstacleItem, MapMode } from '../types';
import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  WORLD_ROWS,
  WORLD_COLS,
  SPAWN_WORLD_ROW,
  SPAWN_WORLD_COL,
  TILE_SIZE,
  BOUNDING_BOX_WIDTH,
  BOUNDING_BOX_HEIGHT,
} from '../constants';
import { getNeighbors } from '../mapUtils';
import {
  CharacterAction,
  CharacterDirection,
  CharacterState,
  getCharacterFrame,
  directionToWalkAction,
  CHARACTER_BASE_SCALE,
} from '../../../../lib/assets';

interface StageLayersProps {
  stageWidth?: number;
  stageHeight?: number;
  sprite: SpriteState;
  isRunning: boolean;
  gridXUnit: number;
  gridYUnit: number;
  camX: number; // World Camera X (unrounded float)
  camY: number; // World Camera Y (unrounded float)
  playerWorldX: number; // World Player X (unrounded float)
  playerWorldY: number; // World Player Y (unrounded float)
  animState: CharacterState; // 'IDLE' | 'WALK' | 'CELEBRATE'
  facing: CharacterDirection; // 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'
  frameIndex: number;
  activeLayout: TileCode[][];
  activeDecorations: ObstacleItem[];
  mapMode?: MapMode;
  onSpriteClick?: () => void;
}

export default function StageLayers({
  stageWidth = STAGE_WIDTH,
  stageHeight = STAGE_HEIGHT,
  sprite,
  isRunning,
  gridXUnit,
  gridYUnit,
  camX,
  camY,
  playerWorldX,
  playerWorldY,
  animState,
  facing,
  frameIndex,
  activeLayout,
  activeDecorations,
  mapMode = 'natural',
  onSpriteClick,
}: StageLayersProps) {
  const isModeEmpty = mapMode === 'empty';
  const scale = ((sprite.size || 100) / 100) * CHARACTER_BASE_SCALE;

  // Viewport center tự động theo kích thước thực tế sân khấu
  const centerX = stageWidth / 2;
  const centerY = stageHeight / 2;

  // 1. Xác định action và frame hiện tại từ Asset Registry
  let currentAction: CharacterAction;
  if (animState === 'CELEBRATE') {
    currentAction = 'celebrate';
  } else {
    // WALK hoặc IDLE: lấy action theo hướng đối ứng ('walk-up', 'walk-down', 'walk-left', 'walk-right')
    currentAction = directionToWalkAction(facing);
  }

  // Lấy frame từ Registry
  const frameToRender = getCharacterFrame('monkey', currentAction, frameIndex);

  // 2. Tính toán Screen Position cho Player (chỉ Screen Position được làm tròn round(world - camera))
  const playerScreenX = Math.round(playerWorldX - camX + centerX);
  const playerScreenY = Math.round(playerWorldY - camY + centerY);

  // Dynamic Y-sorting: Player Feet Y trong thế giới quyết định z-index
  const playerFeetWorldY = playerWorldY;
  const playerZIndex = 1000 + Math.floor(playerFeetWorldY);

  // Tầm nhìn Tile quanh Camera: tính động theo kích thước sân khấu để luôn phủ tràn 100% khung viền
  const camCol = Math.floor(camX / TILE_SIZE);
  const camRow = Math.floor(camY / TILE_SIZE);

  return (
    <>
      {/* ── LAYER 1: GROUND LAYER (z-index: 100) ── */}
      {(() => {
        const tiles = [];
        // Luôn bao phủ toàn bộ khung nhìn màn hình tràn viền (không để lộ bất kỳ pixel đen nào)
        const halfCols = Math.ceil(stageWidth / (2 * TILE_SIZE)) + 2;
        const halfRows = Math.ceil(stageHeight / (2 * TILE_SIZE)) + 2;
        const rStart = camRow - halfRows;
        const rEnd = camRow + halfRows;
        const cStart = camCol - halfCols;
        const cEnd = camCol + halfCols;


        for (let r = rStart; r <= rEnd; r++) {
          for (let c = cStart; c <= cEnd; c++) {
            let tileName = 'grass/grass_00';

            if (!isModeEmpty) {
              const isInside = r >= 0 && r < WORLD_ROWS && c >= 0 && c < WORLD_COLS;
              if (isInside) {
                const cell = activeLayout[r]?.[c] || 'W';
                const terrain =
                  cell === 'B' ? 'bridge' : cell === 'D' ? 'dirt' : cell === 'W' ? 'water' : 'grass';
                const neighbors = getNeighbors(r, c, cell, activeLayout);
                const blobIdx = getBlobAutotileIndex(neighbors);
                const padIdx = String(blobIdx).padStart(2, '0');
                tileName = `${terrain}/${terrain}_${padIdx}`;
              } else {
                // Vùng hé rìa xung quanh (Peek Margin): Render liền mạch theo địa hình mép gần nhất
                const clampR = Math.max(0, Math.min(WORLD_ROWS - 1, r));
                const clampC = Math.max(0, Math.min(WORLD_COLS - 1, c));
                const edgeCell = activeLayout[clampR]?.[clampC] || 'G';
                tileName = edgeCell === 'W' ? 'water/water_47' : 'grass/grass_00';
              }
            }


            // Screen position làm tròn theo Camera
            const tileScreenX = Math.round(c * TILE_SIZE - camX + centerX);
            const tileScreenY = Math.round(r * TILE_SIZE - camY + centerY);

            tiles.push(
              <PixelTile
                key={`ground_${r}_${c}`}
                name={tileName}
                size={TILE_SIZE}
                style={{
                  position: 'absolute',
                  left: `${tileScreenX}px`,
                  top: `${tileScreenY}px`,
                  imageRendering: 'pixelated',
                  display: 'block',
                  zIndex: 100,
                  pointerEvents: 'none',
                }}
              />
            );
          }
        }
        return tiles;
      })()}

      {/* ── LAYER 2: GROUND DETAIL LAYER (z-index: 200 - Cờ Xuất Phát 0,0 & Hoa cỏ dẹt) ── */}
      {(() => {
        const spawnWorldX = SPAWN_WORLD_COL * TILE_SIZE;
        const spawnWorldY = SPAWN_WORLD_ROW * TILE_SIZE;
        const flagScreenX = Math.round(spawnWorldX - camX + centerX);
        const flagScreenY = Math.round(spawnWorldY - camY + centerY);

        const isVisible =
          flagScreenX >= -64 &&
          flagScreenX <= STAGE_WIDTH + 64 &&
          flagScreenY >= -64 &&
          flagScreenY <= STAGE_HEIGHT + 64;

        if (!isVisible) return null;

        return (
          <div
            key="start_flag_ground_detail"
            style={{
              position: 'absolute',
              left: `${flagScreenX}px`,
              top: `${flagScreenY}px`,
              width: `${TILE_SIZE}px`,
              height: `${TILE_SIZE}px`,
              pointerEvents: 'none',
              zIndex: 200,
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

      {/* ── LAYER 3: OBJECTS & DECORATIONS WITH DYNAMIC Y-SORTING ── */}
      {(() => {
        const decElements = [];

        for (const dec of activeDecorations) {
          const decWorldX = dec.col * TILE_SIZE + (dec.offsetX ?? 0);
          const decWorldY = dec.row * TILE_SIZE + (dec.offsetY ?? 0);

          const decScreenX = Math.round(decWorldX - camX + centerX);
          const decScreenY = Math.round(decWorldY - camY + centerY);

          // Culling ngoài màn hình
          if (
            decScreenX < -dec.size ||
            decScreenX > STAGE_WIDTH + dec.size ||
            decScreenY < -dec.size ||
            decScreenY > STAGE_HEIGHT + dec.size
          ) {
            continue;
          }

          const isTree = dec.name.includes('tree');
          const isFlower = dec.name.includes('flower');

          if (isFlower) {
            // Hoa: Thuộc nhóm Ground Detail (thấp hơn Player)
            decElements.push(
              <PixelIcon
                key={`flower_${dec.row}_${dec.col}_${dec.name}`}
                name={dec.name}
                category="obstacles"
                size={dec.size}
                style={{
                  position: 'absolute',
                  left: `${decScreenX}px`,
                  top: `${decScreenY}px`,
                  imageRendering: 'pixelated',
                  display: 'block',
                  pointerEvents: 'none',
                  zIndex: 250,
                }}
              />
            );
          } else if (isTree) {
            // Split Tree Rule: Thân cây (Base) và Tán cây (Top Canopy)
            const trunkBaseWorldY = decWorldY + dec.size;
            const treeBaseZIndex = 1000 + Math.floor(trunkBaseWorldY);
            // Tán cây luôn ở trên cùng (layer 5: Tree Canopy)
            const treeTopZIndex = 5000 + Math.floor(trunkBaseWorldY);

            decElements.push(
              // 1. Thân cây (Tree Trunk) -> Dynamic Y-Sort
              <div
                key={`tree_base_${dec.row}_${dec.col}_${dec.name}`}
                style={{
                  position: 'absolute',
                  left: `${decScreenX}px`,
                  top: `${decScreenY}px`,
                  width: `${dec.size}px`,
                  height: `${dec.size}px`,
                  clipPath: 'inset(66% 0 0 0)',
                  imageRendering: 'pixelated',
                  pointerEvents: 'none',
                  zIndex: treeBaseZIndex,
                }}
              >
                <PixelIcon
                  name={dec.name}
                  category="obstacles"
                  size={dec.size}
                  style={{ imageRendering: 'pixelated', display: 'block' }}
                />
              </div>,
              // 2. Tán cây (Canopy) -> Trên đầu Player
              <div
                key={`tree_top_${dec.row}_${dec.col}_${dec.name}`}
                style={{
                  position: 'absolute',
                  left: `${decScreenX}px`,
                  top: `${decScreenY}px`,
                  width: `${dec.size}px`,
                  height: `${dec.size}px`,
                  clipPath: 'inset(0 0 34% 0)',
                  imageRendering: 'pixelated',
                  pointerEvents: 'none',
                  zIndex: treeTopZIndex,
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
            // Chướng ngại vật khác: Hòn đá (Stone), Gốc cây (Stump)
            const obstacleBaseWorldY = decWorldY + dec.size * 0.85;
            const itemZIndex = 1000 + Math.floor(obstacleBaseWorldY);

            decElements.push(
              <PixelIcon
                key={`obstacle_${dec.row}_${dec.col}_${dec.name}`}
                name={dec.name}
                category="obstacles"
                size={dec.size}
                style={{
                  position: 'absolute',
                  left: `${decScreenX}px`,
                  top: `${decScreenY}px`,
                  imageRendering: 'pixelated',
                  display: 'block',
                  pointerEvents: 'none',
                  zIndex: itemZIndex,
                }}
              />
            );
          }
        }

        return decElements;
      })()}

      {/* ── LAYER 4: PLAYER ENTITY WITH BOUNDING BOX 120x135 & CENTER-BOTTOM ANCHOR ── */}
      {sprite.visible && (
        <div
          onClick={onSpriteClick}
          style={{
            position: 'absolute',
            left: `${playerScreenX}px`,
            top: `${playerScreenY}px`,
            width: `${BOUNDING_BOX_WIDTH}px`,
            height: `${BOUNDING_BOX_HEIGHT}px`,
            // Anchor: center-bottom (tọa độ tại chân nhân vật)
            transform: `translate(-50%, -100%) scale(${scale})`,
            transformOrigin: 'bottom center',
            cursor: 'pointer',
            zIndex: playerZIndex,
            pointerEvents: 'auto',
          }}
          title="Chú Khỉ Thông Thái — Lập trình để di chuyển!"
        >
          {/* Bóng đổ chuẩn tại chân (Shadow at center-bottom) */}
          <div
            style={{
              position: 'absolute',
              bottom: '-3px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '56px',
              height: '14px',
              backgroundColor: 'rgba(0, 0, 0, 0.35)',
              borderRadius: '9999px',
              filter: 'blur(1px)',
              pointerEvents: 'none',
              zIndex: -1,
            }}
          />

          {/* Frame ảnh từ Manifest: Căn đáy (bottom: 0), không scale từng frame, không flip ảnh */}
          <img
            src={frameToRender.url}
            width={frameToRender.width}
            height={frameToRender.height}
            alt={frameToRender.id}
            style={{
              position: 'absolute',
              bottom: 0,
              left: '50%',
              transform: 'translateX(-50%)',
              width: `${frameToRender.width}px`,
              height: `${frameToRender.height}px`,
              maxWidth: 'none',
              maxHeight: 'none',
              imageRendering: 'pixelated',
              display: 'block',
              userSelect: 'none',
              pointerEvents: 'auto',
            }}
          />

          {/* Bong bóng thoại Scratch (Say / Think) */}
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
      )}
    </>
  );
}

import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { PixelTile, PixelIcon, Mascot, getBlobAutotileIndex } from '@ngochoinct/ui-builder/react';
import { SpriteState, TileCode, ObstacleItem, MapMode } from '../types';
import { CharacterSprite } from '../../../game-engines/CharacterSprite';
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
  getMascotPoseForCharacter,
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
  onSpritePointerDown?: (e: React.PointerEvent) => void;
  onSpritePointerMove?: (e: React.PointerEvent) => void;
  onSpritePointerUp?: (e: React.PointerEvent) => void;
  isDragging?: boolean;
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
  onSpritePointerDown,
  onSpritePointerMove,
  onSpritePointerUp,
  isDragging = false,
}: StageLayersProps) {
  const isModeEmpty = mapMode === 'empty';
  const isScratchBackdrop = mapMode === 'backdrop' || isModeEmpty;

  // Tỷ lệ nhân vật: Ở Phông Nền tăng lên 1.45 (tương đương ~96px chuẩn Scratch Cat), ở Bản Đồ 2D là 1.15 để cân đối với ô gạch
  const baseScale = isScratchBackdrop ? 1.45 : 1.15;
  const scale = ((sprite.size || 100) / 100) * baseScale;

  // Viewport center tự động theo kích thước thực tế sân khấu
  const centerX = stageWidth / 2;
  const centerY = stageHeight / 2;

  // 1. Xác định Mascot pose và hướng xoay từ Asset Registry
  const bubbleType = sprite.speechBubble?.type;
  const isMoving = animState === 'WALK';
  const mascotPose = getMascotPoseForCharacter(animState, facing, bubbleType);
  const isFacingLeft = facing === 'LEFT';

  // 2. Tính toán Screen Position cho Player
  // Cả Phông Nền và Bản Đồ 2D đều đồng bộ hệ camera động & toạ độ đơn vị (1 đơn vị = 1 tile = 32px)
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
        // Khi ở chế độ Phông Nền Sân Khấu (backdrop / empty), không phủ gạch lên
        // để hiển thị trọn vẹn 100% hình nền PixelBackground sắc nét phía sau
        if (mapMode === 'backdrop' || isModeEmpty) {
          return null;
        }

        const tiles = [];
        // Luôn bao phủ toàn bộ khung nhìn màn hình tràn viền (không để lộ bất kỳ pixel đen nào)
        const halfCols = Math.ceil(stageWidth / (2 * TILE_SIZE)) + 4;
        const halfRows = Math.ceil(stageHeight / (2 * TILE_SIZE)) + 4;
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
        const spawnWorldX = SPAWN_WORLD_COL * TILE_SIZE + TILE_SIZE / 2;
        const spawnWorldY = SPAWN_WORLD_ROW * TILE_SIZE + TILE_SIZE / 2;
        const flagScreenX = Math.round(spawnWorldX - camX + centerX);
        const flagScreenY = Math.round(spawnWorldY - camY + centerY);

        const isVisible =
          flagScreenX >= -64 &&
          flagScreenX <= stageWidth + 64 &&
          flagScreenY >= -64 &&
          flagScreenY <= stageHeight + 64;

        if (!isVisible) return null;

        return (
          <div
            key="start_flag_ground_detail"
            style={{
              position: 'absolute',
              left: `${flagScreenX}px`,
              top: `${flagScreenY}px`,
              transform: 'translate(-50%, -50%)',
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
        if (isScratchBackdrop) return null;

        const decElements = [];

        for (const dec of activeDecorations) {
          const decWorldX = dec.col * TILE_SIZE + (dec.offsetX ?? 0);
          const decWorldY = dec.row * TILE_SIZE + (dec.offsetY ?? 0);
          const decScreenX = Math.round(decWorldX - camX + centerX);
          const decScreenY = Math.round(decWorldY - camY + centerY);

          // Culling ngoài màn hình
          if (
            decScreenX < -dec.size * 2 ||
            decScreenX > stageWidth + dec.size * 2 ||
            decScreenY < -dec.size * 2 ||
            decScreenY > stageHeight + dec.size * 2
          ) {
            continue;
          }

          const isRiver = dec.name.includes('water') || dec.name.includes('river');
          const isTree = dec.name.includes('tree');
          const isFlower = dec.name.includes('flower');

          if (isRiver) {
            // Sông / Nước: Render dạng tile nước pixel
            decElements.push(
              <PixelTile
                key={`river_${dec.row}_${dec.col}_${dec.name}`}
                name={dec.name.includes('water') ? dec.name : 'water/water_00'}
                size={dec.size}
                className="rounded-lg shadow-inner"
                style={{
                  position: 'absolute',
                  left: `${decScreenX}px`,
                  top: `${decScreenY}px`,
                  imageRendering: 'pixelated',
                  display: 'block',
                  pointerEvents: 'none',
                  zIndex: 200,
                }}
              />
            );
          } else if (isFlower) {
            // Hoa: Thuộc nhóm Ground Detail (thấp hơn Player)
            decElements.push(
              <PixelIcon
                key={`flower_${dec.row}_${dec.col}_${dec.name}`}
                name={dec.name}
                category="obstacles"
                size={dec.size}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                }}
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
            const trunkBaseWorldY = dec.row * TILE_SIZE + dec.size;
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
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                  }}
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
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                  }}
                  style={{ imageRendering: 'pixelated', display: 'block' }}
                />
              </div>
            );
          } else {
            // Chướng ngại vật khác: Hòn đá (Stone), Gốc cây (Stump)
            const obstacleBaseWorldY = dec.row * TILE_SIZE + dec.size * 0.85;
            const itemZIndex = 1000 + Math.floor(obstacleBaseWorldY);

            decElements.push(
              <PixelIcon
                key={`obstacle_${dec.row}_${dec.col}_${dec.name}`}
                name={dec.name}
                category="obstacles"
                size={dec.size}
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                }}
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
          data-sprite="true"
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={onSpriteClick}
          onPointerDown={onSpritePointerDown}
          onPointerMove={onSpritePointerMove}
          onPointerUp={onSpritePointerUp}
          onPointerCancel={onSpritePointerUp}
          style={{
            position: 'absolute',
            left: `${playerScreenX}px`,
            top: `${playerScreenY}px`,
            width: `${BOUNDING_BOX_WIDTH}px`,
            height: `${BOUNDING_BOX_HEIGHT}px`,
            // Anchor: RPG & Phông Nền chuẩn bottom center (chân đứng tại giao điểm tọa độ)
            transform: `translate(-50%, -100%) scale(${isDragging ? scale * 1.08 : scale})`,
            transformOrigin: 'bottom center',
            cursor: isDragging ? 'grabbing' : isRunning ? 'pointer' : 'grab',
            zIndex: isDragging ? 999999 : playerZIndex,
            pointerEvents: 'auto',
            touchAction: 'none',
          }}
          title={isRunning ? "Chú Khỉ đang chạy kịch bản!" : "Bấm giữ và kéo thả Chú Khỉ đến vị trí bắt đầu mới tuỳ ý!"}
        >
          {/* Badge hiển thị tọa độ thời gian thực khi đang kéo thả */}
          {isDragging && (
            <div
              className="absolute -top-8 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-slate-950/90 text-amber-300 font-mono font-black text-[11px] whitespace-nowrap border border-amber-400/80 shadow-xl pointer-events-none z-50 flex items-center gap-1.5 animate-pulse"
            >
              <span>X: {sprite.x}</span>
              <span className="text-slate-500">|</span>
              <span>Y: {sprite.y}</span>
            </div>
          )}
          {/* Bóng đổ chuẩn tại chân (Shadow at center-bottom) */}
          <div
            style={{
              position: 'absolute',
              bottom: '-2px',
              left: '50%',
              transform: 'translateX(-50%)',
              width: '44px',
              height: '12px',
              backgroundColor: 'rgba(0, 0, 0, 0.35)',
              borderRadius: '9999px',
              filter: 'blur(1px)',
              pointerEvents: 'none',
              zIndex: -1,
            }}
          />

          {/* Render Mascot hoặc CharacterSprite với animation frame tự nhiên từ @ngochoinct/ui-builder */}
          {(() => {
            const isMonkey = !sprite.costume || sprite.costume === 'monkey';
            let monkeyFrameSrc: string | null = null;
            let useFacingFlip = false;

            if (isMonkey) {
              if (animState === 'COLLISION' || bubbleType === 'error') {
                // Va chạm: Dùng Mascot khóc (pose='cry'), KHÔNG chạy frame ăn mừng
                monkeyFrameSrc = null;
                useFacingFlip = isFacingLeft;
              } else if (animState === 'WALK') {
                const dir = facing.toLowerCase(); // 'down' | 'left' | 'right' | 'up'
                const fNum = String((frameIndex % 8) + 1).padStart(2, '0');
                monkeyFrameSrc = `/assets/characters/monkey/walk-${dir}-${fNum}.webp`;
                useFacingFlip = false;
              } else if (animState === 'CELEBRATE') {
                const fNum = String((frameIndex % 6) + 1).padStart(2, '0');
                monkeyFrameSrc = `/assets/characters/monkey/celebrate-${fNum}.webp`;
                useFacingFlip = false;
              } else {
                // IDLE: Sử dụng mascot chính thức (@ngochoinct/ui-builder Mascot) với các pose biểu cảm sống động
                monkeyFrameSrc = null;
                useFacingFlip = isFacingLeft;
              }
            }

            return (
              <div
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: '50%',
                  transform: `translate(-50%, 0) ${sprite.costume && sprite.costume !== 'monkey' ? '' : useFacingFlip ? 'scaleX(-1)' : ''}`,
                  transformOrigin: 'center bottom',
                  transition: 'transform 0.08s ease-out',
                  display: 'flex',
                  alignItems: 'flex-end',
                  justifyContent: 'center',
                }}
              >
                {sprite.costume && sprite.costume !== 'monkey' ? (
                  <CharacterSprite
                    theme={sprite.costume}
                    size={64}
                    direction={facing.toLowerCase() as any}
                    isRunning={isMoving}
                    isGoal={animState === 'CELEBRATE'}
                    isHit={animState === 'COLLISION' || bubbleType === 'error'}
                  />
                ) : monkeyFrameSrc ? (
                  // Frame di chuyển / ăn mừng từ /assets/characters/monkey
                  // Chiều cao trực quan điều chỉnh thành 88px để tỷ lệ cơ thể khớp chính xác 1:1 với Mascot 58px khi đứng yên
                  <img
                    src={monkeyFrameSrc}
                    alt="monkey character animation"
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    width={76}
                    height={88}
                    style={{
                      imageRendering: 'pixelated',
                      display: 'block',
                      userSelect: 'none',
                      pointerEvents: 'auto',
                      objectFit: 'contain',
                      transformOrigin: 'center bottom',
                    }}
                  />
                ) : (
                  // Mascot đứng yên / biểu cảm chính thức từ @ngochoinct/ui-builder
                  <Mascot
                    pose={mascotPose}
                    size={58}
                    style={{
                      imageRendering: 'pixelated',
                      display: 'block',
                      userSelect: 'none',
                      pointerEvents: 'auto',
                    }}
                  />
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ── LAYER 5: SPEECH & DIALOGUE BUBBLE (Clean, Legible Vector Font for Kids) ── */}
      {sprite.visible && sprite.speechBubble && (() => {
        const bubbleType = sprite.speechBubble.type || 'say';
        const isError = bubbleType === 'error';
        const isWarning = bubbleType === 'warning';
        const isThink = bubbleType === 'think';

        // Màu sắc & Đường viền theo chủ đề
        const borderColor = isError
          ? '#f43f5e' // Rose Red cho lỗi
          : isWarning
          ? '#f59e0b' // Amber cho cảnh báo
          : '#4f46e5'; // Indigo cho thoại thường

        const bgGradient = isError
          ? 'bg-rose-50 text-rose-950 border-rose-500'
          : isWarning
          ? 'bg-amber-50 text-amber-950 border-amber-500'
          : 'bg-white text-slate-900 border-indigo-600';

        // Bong bóng LUÔN NẰM Ở TRÊN ĐẦU NHÂN VẬT theo đúng ý muốn của người dùng
        const mascotHeight = Math.round(52 * scale);
        const mascotHeadY = playerScreenY - mascotHeight;

        // Neo đáy đuôi bong bóng chạm ngay đỉnh đầu nhân vật (giữ khoảng cách tối thiểu với mép trên để không bị cắt chữ)
        const bubbleBottomY = Math.max(68, mascotHeadY - 4);

        // Giới hạn trục X để bong bóng không bị tràn/cắt ở hai mép trái / phải sân khấu
        const bubbleScreenX = Math.max(120, Math.min(stageWidth - 120, playerScreenX));

        return (
          <div
            style={{
              position: 'absolute',
              left: `${bubbleScreenX}px`,
              top: `${bubbleBottomY}px`,
              transform: 'translate(-50%, -100%)',
              zIndex: 999999,
              pointerEvents: 'none',
            }}
          >
            <AnimatePresence>
              <motion.div
                key="speech-bubble"
                initial={{ opacity: 0, y: 6, scale: 0.9 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85, transition: { duration: 0.12 } }}
                transition={{ type: 'spring', stiffness: 380, damping: 24 }}
              >
                <div
                  className={`relative ${bgGradient} text-[13px] sm:text-[14px] font-bold leading-snug px-3.5 py-2 rounded-2xl shadow-xl border-2 text-center min-w-[130px] max-w-[260px] sm:max-w-[320px] break-words`}
                  style={{
                    fontFamily: '"Plus Jakarta Sans", "Fredoka", system-ui, -apple-system, sans-serif',
                    boxShadow: '0 4px 14px rgba(0,0,0,0.18), 0 2px 0 rgba(0,0,0,0.08)',
                  }}
                >
                  {isError && (
                    <div className="flex items-center justify-center gap-1.5 text-[10px] font-black text-rose-600 mb-0.5 tracking-wider uppercase font-sans">
                      <Mascot pose="cry" size={20} />
                      <span>CHÚ Ý!</span>
                    </div>
                  )}
                  {isWarning && (
                    <div className="flex items-center justify-center gap-1.5 text-[10px] font-black text-amber-600 mb-0.5 tracking-wider uppercase font-sans">
                      <Mascot pose="idea" size={20} />
                      <span>GỢI Ý!</span>
                    </div>
                  )}
                  <div className="tracking-normal font-bold">
                    {sprite.speechBubble.text}
                  </div>

                  {/* Đuôi bong bóng thoại ở đáy, mũi nhọn chúc xuống đỉnh đầu nhân vật */}
                  {!isThink ? (
                    <>
                      <div
                        className="absolute top-full left-1/2 -translate-x-1/2 w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[8px]"
                        style={{ borderTopColor: borderColor }}
                      />
                      <div
                        className="absolute top-full left-1/2 -translate-x-1/2 -mt-[2px] w-0 h-0 border-l-[4px] border-l-transparent border-r-[4px] border-r-transparent border-t-[6px]"
                        style={{
                          borderTopColor: isError ? '#fff1f2' : isWarning ? '#fffbeb' : '#ffffff',
                        }}
                      />
                    </>
                  ) : (
                    /* Bong bóng suy nghĩ (Think) hình tròn */
                    <div className="absolute top-full left-1/2 -translate-x-1/2 flex flex-col items-center mt-1 gap-0.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-white border-2 border-indigo-600 shadow-sm" />
                      <span className="w-1.5 h-1.5 rounded-full bg-white border border-indigo-600 -mt-0.5" />
                    </div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        );
      })()}
    </>
  );
}

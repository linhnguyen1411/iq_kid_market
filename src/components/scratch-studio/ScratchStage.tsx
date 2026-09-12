import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ScratchStageProps } from './stage-modules/types';
import {
  STAGE_WIDTH,
  STAGE_HEIGHT,
  TILE_SIZE,
  WORLD_WIDTH_PX,
  WORLD_HEIGHT_PX,
  EMPTY_LAYOUT,
  SPAWN_WORLD_ROW,
  SPAWN_WORLD_COL,
  DEAD_ZONE_WIDTH,
  DEAD_ZONE_HEIGHT,
  CAMERA_LERP,
  CAMERA_PEEK_MARGIN_X,
  CAMERA_PEEK_MARGIN_Y,
  MIN_CAM_X,
  MAX_CAM_X,
  MIN_CAM_Y,
  MAX_CAM_Y,
  MAX_LEASH_X,
  MAX_LEASH_Y,
  VIEWPORT_SAFE_BORDER_X,
  VIEWPORT_SAFE_BORDER_Y,
  MIN_PLAYER_WORLD_X,
  MAX_PLAYER_WORLD_X,
  MIN_PLAYER_WORLD_Y,
  MAX_PLAYER_WORLD_Y,
} from './stage-modules/constants';


import { MAP_PRESETS } from './stage-modules/presets';
import StageToolbar from './stage-modules/components/StageToolbar';
import StageCanvasGrid from './stage-modules/components/StageCanvasGrid';
import StageLayers from './stage-modules/components/StageLayers';
import StageFooter from './stage-modules/components/StageFooter';
import {
  CharacterDirection,
  CharacterState,
  degreesToDirection,
} from '../../lib/assets';

// Re-export toàn bộ types, constants, map utilities và presets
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
  onCelebrate,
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

  // Kích thước thực tế của Sân Khấu để render tràn viền 100% không còn vệt đen ở 2 bên
  const [stageDimensions, setStageDimensions] = useState({ width: STAGE_WIDTH, height: STAGE_HEIGHT });
  const stageDimensionsRef = useRef({ width: STAGE_WIDTH, height: STAGE_HEIGHT });

  useEffect(() => {
    if (!stageContainerRef.current) return;
    const updateSize = () => {
      if (stageContainerRef.current) {
        const rect = stageContainerRef.current.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          const w = Math.round(rect.width);
          const h = Math.round(rect.height);
          stageDimensionsRef.current = { width: w, height: h };
          setStageDimensions({ width: w, height: h });
        }
      }
    };
    updateSize();
    const observer = new ResizeObserver(() => updateSize());
    observer.observe(stageContainerRef.current);
    return () => observer.disconnect();
  }, []);

  // Preset, layout & decorations hiện tại
  const activePreset = MAP_PRESETS[presetIndex] || MAP_PRESETS[0];
  const activeLayout = mapMode === 'empty' ? EMPTY_LAYOUT : activePreset.layout;
  const activeDecorations = mapMode === 'empty' ? [] : (decorations || activePreset.decorations);

  // 1. Tọa độ World mục tiêu (Spawn tại Row 10, Col 15)
  const spawnWorldX = SPAWN_WORLD_COL * TILE_SIZE + TILE_SIZE / 2;
  const spawnWorldY = SPAWN_WORLD_ROW * TILE_SIZE + TILE_SIZE / 2;

  const rawTargetWorldX = sprite.worldX ?? (spawnWorldX + sprite.x * TILE_SIZE);
  const rawTargetWorldY = sprite.worldY ?? (spawnWorldY - sprite.y * TILE_SIZE);
  const targetWorldX = Math.max(MIN_PLAYER_WORLD_X, Math.min(MAX_PLAYER_WORLD_X, rawTargetWorldX));
  const targetWorldY = Math.max(MIN_PLAYER_WORLD_Y, Math.min(MAX_PLAYER_WORLD_Y, rawTargetWorldY));

  const gridXUnit = sprite.x;
  const gridYUnit = sprite.y;

  // Render position độc lập, nội suy mượt mà qua requestAnimationFrame (60 FPS)
  const playerRenderPosRef = useRef({ x: targetWorldX, y: targetWorldY });
  const [renderedPlayerPos, setRenderedPlayerPos] = useState({ x: targetWorldX, y: targetWorldY });

  // Tích lũy quãng đường di chuyển để chuyển frame animation đúng theo bước chân thực tế
  const walkDistanceRef = useRef(0);
  const [walkFrameIndex, setWalkFrameIndex] = useState(0);
  const [isMoving, setIsMoving] = useState(false);

  // Camera System: Khởi tạo trong vùng giới hạn clamp [MIN_CAM_X..MAX_CAM_X, MIN_CAM_Y..MAX_CAM_Y]
  const initialCamX = Math.max(MIN_CAM_X, Math.min(MAX_CAM_X, targetWorldX));
  const initialCamY = Math.max(MIN_CAM_Y, Math.min(MAX_CAM_Y, targetWorldY));
  const camRef = useRef({ x: initialCamX, y: initialCamY });
  const [camPos, setCamPos] = useState({ x: initialCamX, y: initialCamY });

  // Direction: UP, DOWN, LEFT, RIGHT
  const currentFacing = sprite.facing ?? degreesToDirection(sprite.direction);
  // "Khi không di chuyển: IDLE phải giữ hướng cuối cùng. Không quay về DOWN mặc định."
  const lastFacingRef = useRef<CharacterDirection>('RIGHT');

  // Vòng lặp RAF 60 FPS: Đồng bộ mượt mà nhân vật di chuyển và Camera LERP
  useEffect(() => {
    let animId: number;

    const updateLoop = () => {
      const curPlayer = playerRenderPosRef.current;
      const dx = targetWorldX - curPlayer.x;
      const dy = targetWorldY - curPlayer.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.5) {
        // Tốc độ lướt mượt mà, tự động điều chỉnh theo cự ly để không bị giật
        const speed = Math.max(3.2, Math.min(10, dist * 0.24));
        const step = Math.min(dist, speed);
        curPlayer.x += (dx / dist) * step;
        curPlayer.y += (dy / dist) * step;

        // Stride Matching: Cứ mỗi ~5.5px di chuyển thực tế trên mặt đất = tiến đúng 1 frame bước chân
        walkDistanceRef.current += step;
        const nextFrame = Math.floor(walkDistanceRef.current / 5.5) % 8;
        setWalkFrameIndex(nextFrame);
        setIsMoving(true);
        lastFacingRef.current = currentFacing;
      } else {
        curPlayer.x = targetWorldX;
        curPlayer.y = targetWorldY;
        setIsMoving(false);
      }

      // Cập nhật Camera LERP với Dead Zone nhỏ gọn (32x24 px)
      const curCam = camRef.current;
      const camDiffX = curPlayer.x - curCam.x;
      const camDiffY = curPlayer.y - curCam.y;

      const halfDeadX = DEAD_ZONE_WIDTH / 2; // 16px
      const halfDeadY = DEAD_ZONE_HEIGHT / 2; // 12px

      let targetCamDx = 0;
      if (camDiffX > halfDeadX) targetCamDx = camDiffX - halfDeadX;
      else if (camDiffX < -halfDeadX) targetCamDx = camDiffX + halfDeadX;

      let targetCamDy = 0;
      if (camDiffY > halfDeadY) targetCamDy = camDiffY - halfDeadY;
      else if (camDiffY < -halfDeadY) targetCamDy = camDiffY + halfDeadY;

      if (Math.abs(targetCamDx) > 0.05 || Math.abs(targetCamDy) > 0.05) {
        curCam.x += targetCamDx * CAMERA_LERP;
        curCam.y += targetCamDy * CAMERA_LERP;
      }

      // Safe Leash: Kéo camera ngay lập tức nếu nhân vật di chuyển nhanh vượt quá khoảng cách an toàn
      // Giúp nhân vật luôn nằm vững vàng ở trung tâm màn hình, không bị trôi dạt ra rìa
      if (curPlayer.x - curCam.x > MAX_LEASH_X) curCam.x = curPlayer.x - MAX_LEASH_X;
      else if (curPlayer.x - curCam.x < -MAX_LEASH_X) curCam.x = curPlayer.x + MAX_LEASH_X;

      if (curPlayer.y - curCam.y > MAX_LEASH_Y) curCam.y = curPlayer.y - MAX_LEASH_Y;
      else if (curPlayer.y - curCam.y < -MAX_LEASH_Y) curCam.y = curPlayer.y + MAX_LEASH_Y;

      // Kích thước thực tế viewport sân khấu
      const curStageW = stageDimensionsRef.current.width;
      const curStageH = stageDimensionsRef.current.height;
      const halfW = curStageW / 2;
      const halfH = curStageH / 2;

      // Giới hạn Camera động thích ứng theo kích thước thực tế sân khấu
      const dynamicMinCamX = Math.min(halfW, halfW - CAMERA_PEEK_MARGIN_X);
      const dynamicMaxCamX = Math.max(halfW, WORLD_WIDTH_PX - halfW + CAMERA_PEEK_MARGIN_X);
      const dynamicMinCamY = Math.min(halfH, halfH - CAMERA_PEEK_MARGIN_Y);
      const dynamicMaxCamY = Math.max(halfH, WORLD_HEIGHT_PX - halfH + CAMERA_PEEK_MARGIN_Y);

      // KHÓA MÀN HÌNH (Camera Clamp): Chỉ cho phép hé tối đa 32px (1 ô tile) xung quanh bản đồ chính
      curCam.x = Math.max(dynamicMinCamX, Math.min(dynamicMaxCamX, curCam.x));
      curCam.y = Math.max(dynamicMinCamY, Math.min(dynamicMaxCamY, curCam.y));

      // ĐẢM BẢO NHÂN VẬT LUÔN NẰM TRONG MÀN HÌNH (Viewport Safe Clamp)
      // Khi camera đã chạm kịch biên màn hình, nhân vật vẫn phải nằm cách mép màn hình ít nhất VIEWPORT_SAFE_BORDER
      const minSafeScreenX = curCam.x - halfW + VIEWPORT_SAFE_BORDER_X;
      const maxSafeScreenX = curCam.x + halfW - VIEWPORT_SAFE_BORDER_X;
      const minSafeScreenY = curCam.y - halfH + VIEWPORT_SAFE_BORDER_Y;
      const maxSafeScreenY = curCam.y + halfH - VIEWPORT_SAFE_BORDER_Y;

      curPlayer.x = Math.max(minSafeScreenX, Math.min(maxSafeScreenX, curPlayer.x));
      curPlayer.y = Math.max(minSafeScreenY, Math.min(maxSafeScreenY, curPlayer.y));

      setCamPos({ x: curCam.x, y: curCam.y });
      setRenderedPlayerPos({ x: curPlayer.x, y: curPlayer.y });

      animId = requestAnimationFrame(updateLoop);
    };

    animId = requestAnimationFrame(updateLoop);
    return () => cancelAnimationFrame(animId);
  }, [targetWorldX, targetWorldY, currentFacing]);


  // Hoạt cảnh Celebrate: tổng thời lượng đúng 3 giây (3000ms)
  const CELEBRATE_TOTAL_DURATION_MS = 3000;
  const CELEBRATE_FRAME_DURATION_MS = 250; // 250ms/frame -> 6 frames x 2 chu kỳ nhịp nhàng trong đúng 3s
  const [celebrateTimeLeft, setCelebrateTimeLeft] = useState<number | null>(null);

  const handleCelebrate = useCallback(() => {
    if (celebrateTimeLeft !== null) return;
    setCelebrateTimeLeft(CELEBRATE_TOTAL_DURATION_MS);
    if (onCelebrate) onCelebrate();
  }, [celebrateTimeLeft, onCelebrate]);

  useEffect(() => {
    if (celebrateTimeLeft === null) return;
    const interval = 50;
    const timer = setInterval(() => {
      setCelebrateTimeLeft((prev) => {
        if (prev === null) return null;
        const next = prev - interval;
        if (next <= 0) {
          return null; // Đủ 3 giây, tự động trở về IDLE cùng hướng
        }
        return next;
      });
    }, interval);
    return () => clearInterval(timer);
  }, [celebrateTimeLeft]);

  // Xác định State & Frame Index
  const isCelebrating = celebrateTimeLeft !== null;
  let animState: CharacterState = 'IDLE';
  let frameIndex = 0;
  let activeFacing = lastFacingRef.current;

  if (isCelebrating) {
    animState = 'CELEBRATE';
    const elapsed = CELEBRATE_TOTAL_DURATION_MS - (celebrateTimeLeft ?? CELEBRATE_TOTAL_DURATION_MS);
    frameIndex = Math.floor(elapsed / CELEBRATE_FRAME_DURATION_MS) % 6;
  } else if (isMoving || isRunning) {
    animState = 'WALK';
    activeFacing = currentFacing;
    lastFacingRef.current = currentFacing;
    frameIndex = walkFrameIndex;
  } else {
    animState = 'IDLE';
    frameIndex = 0; // Frame đầu tiên của hướng đối ứng khi đứng yên
  }

  // Kéo thả chuột trực tiếp trên sân khấu để quan sát xung quanh (Pan Viewport)
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ mx: 0, my: 0, px: 0, py: 0 });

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
    // Khóa độ nhún Pan chuột trong phạm vi hé tối đa 32px (1 ô tile), không bao giờ làm lộ khoảng đen ngoài map
    const newPanX = Math.max(-CAMERA_PEEK_MARGIN_X, Math.min(CAMERA_PEEK_MARGIN_X, panStartRef.current.px + dx));
    const newPanY = Math.max(-CAMERA_PEEK_MARGIN_Y, Math.min(CAMERA_PEEK_MARGIN_Y, panStartRef.current.py + dy));
    setPan({ x: newPanX, y: newPanY });
  }, [isPanning]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  const handleResetCamera = useCallback(() => {
    setPan({ x: 0, y: 0 });
    const safeCamX = Math.max(MIN_CAM_X, Math.min(MAX_CAM_X, targetWorldX));
    const safeCamY = Math.max(MIN_CAM_Y, Math.min(MAX_CAM_Y, targetWorldY));
    camRef.current = { x: safeCamX, y: safeCamY };
    playerRenderPosRef.current = { x: targetWorldX, y: targetWorldY };
    setCamPos({ x: safeCamX, y: safeCamY });
    setRenderedPlayerPos({ x: targetWorldX, y: targetWorldY });
  }, [targetWorldX, targetWorldY]);


  // Tọa độ làm tròn cho Canvas Grid
  const renderCamX = Math.round(spawnWorldX - camPos.x);
  const renderCamY = Math.round(spawnWorldY - camPos.y);

  return (
    <div className="flex flex-col bg-[#111827] rounded-3xl p-3 md:p-4 border border-slate-800 shadow-2xl text-white">
      {/* 1. Header Toolbar */}
      <StageToolbar
        isRunning={isRunning}
        onRun={onRun}
        onStop={onStop}
        onCelebrate={handleCelebrate}
        isCelebrating={isCelebrating}
        mapMode={mapMode}
        onMapModeChange={onMapModeChange}
        presetIndex={presetIndex}
        onSelectPreset={onSelectPreset}
        showGrid={showGrid}
        onToggleGrid={onToggleGrid}
        onReset={onReset}
        onResetCamera={handleResetCamera}
      />

      {/* 2. Sân Khấu Render Chuẩn 15x11 tiles (Tỉ lệ chuẩn 4:3, Pixel Perfect) */}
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
            transform: `translate(${pan.x}px, ${pan.y}px)`,
            transition: isPanning ? 'none' : 'transform 0.12s ease-out',
            overflow: 'hidden',
          }}
        >
          {/* Render các lớp theo quy tắc Pixel Perfect & Y-Sorting */}
          <StageLayers
            stageWidth={stageDimensions.width}
            stageHeight={stageDimensions.height}
            sprite={sprite}
            isRunning={isRunning}
            gridXUnit={gridXUnit}
            gridYUnit={gridYUnit}
            camX={camPos.x}
            camY={camPos.y}
            playerWorldX={renderedPlayerPos.x}
            playerWorldY={renderedPlayerPos.y}
            animState={animState}
            facing={activeFacing}
            frameIndex={frameIndex}
            activeLayout={activeLayout}
            activeDecorations={activeDecorations}
            mapMode={mapMode}
            onSpriteClick={() => {
              handleCelebrate();
              if (onSpriteClick) onSpriteClick();
            }}
          />

          {/* Lưới Canvas Overlay 1x1 */}
          <StageCanvasGrid
            stageWidth={stageDimensions.width}
            stageHeight={stageDimensions.height}
            showGrid={showGrid}
            renderCamX={renderCamX}
            renderCamY={renderCamY}
          />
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

      {/* 3. Footer Status Bar */}
      <StageFooter
        sprite={sprite}
        gridXUnit={gridXUnit}
        gridYUnit={gridYUnit}
      />
    </div>
  );
}

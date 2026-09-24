import React, { useRef, useEffect, useState, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ScratchStageProps } from './stage-modules/types';
import { PixelBackground } from '@ngochoinct/ui-builder/react';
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
import { PIXEL_STAGES } from './stage-modules/presets/pixelStages';
import StageToolbar from './stage-modules/components/StageToolbar';
import StageCanvasGrid from './stage-modules/components/StageCanvasGrid';
import StageLayers from './stage-modules/components/StageLayers';
import StageFooter from './stage-modules/components/StageFooter';
import {
  CharacterDirection,
  CharacterState,
  degreesToDirection,
} from '../../lib/assets';
import { playSynthSound } from '../game-engines/soundUtils';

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
  onSpritePositionChange,
  showGrid = false,
  onToggleGrid,
  mapMode = 'natural',
  onMapModeChange,
  presetIndex = 0,
  onSelectPreset,
  selectedStageId,
  onSelectStageId,
  selectedBackground,
  onSelectBackground,
  onSelectStage,
  decorations,
  toastMessage,
  triggerCelebrate,
  triggerCollision,
  compact = false,
}: ScratchStageProps) {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);

  // Kéo thả Chú Khỉ Mascot để thay đổi vị trí xuất phát tùy ý
  const [isDraggingSprite, setIsDraggingSprite] = useState(false);
  const isDraggingSpriteRef = useRef(false);
  const dragStartRef = useRef<{
    startX: number;
    startY: number;
    initialWorldX: number;
    initialWorldY: number;
    offsetWorldX: number;
    offsetWorldY: number;
    moved: boolean;
    active: boolean;
    pointerId: number;
  }>({
    startX: 0,
    startY: 0,
    initialWorldX: 0,
    initialWorldY: 0,
    offsetWorldX: 0,
    offsetWorldY: 0,
    moved: false,
    active: false,
    pointerId: -1,
  });
  const justDraggedRef = useRef(false);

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

  // Preset, layout, stage & decorations hiện tại
  const activePreset = MAP_PRESETS[presetIndex] || MAP_PRESETS[0];
  const currentStage = PIXEL_STAGES.find((s) => s.id === selectedStageId);
  const currentBg = selectedBackground || currentStage?.backgroundName || activePreset.backgroundName || 'bg-01-skyday';
  const currentStageName = currentStage?.name || activePreset.name;

  const isModeEmpty = mapMode === 'empty' || mapMode === 'backdrop';
  const activeLayout = isModeEmpty ? EMPTY_LAYOUT : activePreset.layout;
  const activeDecorations = isModeEmpty ? [] : ((decorations && decorations.length > 0) ? decorations : activePreset.decorations);

  // 1. Tọa độ World mục tiêu (Spawn tại Row 20, Col 25)
  const spawnWorldX = SPAWN_WORLD_COL * TILE_SIZE + TILE_SIZE / 2;
  const spawnWorldY = SPAWN_WORLD_ROW * TILE_SIZE + TILE_SIZE / 2;

  const scaleRatio = (stageDimensions.width || STAGE_WIDTH) / STAGE_WIDTH;

  const rawTargetWorldX = isModeEmpty
    ? sprite.x * scaleRatio
    : (sprite.worldX ?? (spawnWorldX + sprite.x * TILE_SIZE));
  const rawTargetWorldY = isModeEmpty
    ? -sprite.y * scaleRatio
    : (sprite.worldY ?? (spawnWorldY - sprite.y * TILE_SIZE));
  // Ở chế độ Phông Nền: không giới hạn tọa độ nhân vật để di chuyển tự do trên sân khấu chuẩn Scratch
  const targetWorldX = isModeEmpty ? rawTargetWorldX : Math.max(MIN_PLAYER_WORLD_X, Math.min(MAX_PLAYER_WORLD_X, rawTargetWorldX));
  const targetWorldY = isModeEmpty ? rawTargetWorldY : Math.max(MIN_PLAYER_WORLD_Y, Math.min(MAX_PLAYER_WORLD_Y, rawTargetWorldY));

  const gridXUnit = sprite.x;
  const gridYUnit = sprite.y;

  // Render position độc lập, nội suy mượt mà qua requestAnimationFrame (60 FPS)
  const initialPlayerX = targetWorldX;
  const initialPlayerY = targetWorldY;
  const playerRenderPosRef = useRef({ x: initialPlayerX, y: initialPlayerY });
  const [renderedPlayerPos, setRenderedPlayerPos] = useState({ x: initialPlayerX, y: initialPlayerY });

  // Tích lũy quãng đường di chuyển để chuyển frame animation đúng theo bước chân thực tế
  const walkDistanceRef = useRef(0);
  const [walkFrameIndex, setWalkFrameIndex] = useState(0);
  const [isMoving, setIsMoving] = useState(false);

  // Camera System: Tự động bám theo nhân vật trong Bản Đồ 2D RPG, ở Phông Nền camera cố định tại (0, 0)
  const initialCamX = isModeEmpty ? 0 : Math.max(MIN_CAM_X, Math.min(MAX_CAM_X, targetWorldX));
  const initialCamY = isModeEmpty ? 0 : Math.max(MIN_CAM_Y, Math.min(MAX_CAM_Y, targetWorldY));
  const camRef = useRef({ x: initialCamX, y: initialCamY });
  const [camPos, setCamPos] = useState({ x: initialCamX, y: initialCamY });

  // Đồng bộ hóa vị trí nhân vật và camera tức thời khi chuyển đổi qua lại giữa Phông Nền và Bản Đồ 2D
  useEffect(() => {
    const initCamX = isModeEmpty ? 0 : Math.max(MIN_CAM_X, Math.min(MAX_CAM_X, targetWorldX));
    const initCamY = isModeEmpty ? 0 : Math.max(MIN_CAM_Y, Math.min(MAX_CAM_Y, targetWorldY));
    camRef.current = { x: initCamX, y: initCamY };
    setCamPos({ x: initCamX, y: initCamY });
    playerRenderPosRef.current = { x: targetWorldX, y: targetWorldY };
    setRenderedPlayerPos({ x: targetWorldX, y: targetWorldY });
  }, [mapMode]);

  // Direction: UP, DOWN, LEFT, RIGHT
  const currentFacing = sprite.facing ?? degreesToDirection(sprite.direction);
  // "Khi không di chuyển: IDLE phải giữ hướng cuối cùng. Không quay về DOWN mặc định."
  const lastFacingRef = useRef<CharacterDirection>('RIGHT');

  // Vòng lặp RAF 60 FPS: Đồng bộ mượt mà nhân vật di chuyển và Camera LERP
  useEffect(() => {
    let animId: number;

    const updateLoop = () => {
      // Khi đang được kéo thả (Drag): Để pointermove cập nhật trực tiếp 60FPS mượt mà, không ghi đè
      if (isDraggingSpriteRef.current) {
        setIsMoving(false);
        animId = requestAnimationFrame(updateLoop);
        return;
      }

      const curPlayer = playerRenderPosRef.current;
      const dx = targetWorldX - curPlayer.x;
      const dy = targetWorldY - curPlayer.y;
      const dist = Math.hypot(dx, dy);

      if (dist > 0.1) {
        // Tốc độ lướt nhanh và nhạy bén hơn theo tốc độ di chuyển mới
        const speed = Math.max(3.5, Math.min(22, dist * 0.5));
        const step = Math.min(dist, speed);
        curPlayer.x += (dx / dist) * step;
        curPlayer.y += (dy / dist) * step;

        // Stride Matching: Cứ mỗi 4.0px di chuyển thực tế = tiến đúng 1 frame bước chân (32px 1 tile = đủ chu kỳ 8 frame)
        walkDistanceRef.current += step;
        const nextFrame = Math.floor(walkDistanceRef.current / 4.0) % 8;
        setWalkFrameIndex(nextFrame);
        setIsMoving(true);
        lastFacingRef.current = currentFacing;
      } else {
        curPlayer.x = targetWorldX;
        curPlayer.y = targetWorldY;
        if (!isRunning) {
          setIsMoving(false);
        }
      }

      if (!isModeEmpty) {
        const curCam = camRef.current;

        // Cập nhật Camera LERP với Dead Zone nhỏ gọn (32x24 px) để bám mượt theo nhân vật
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

        // KHÓA MÀN HÌNH (Camera Clamp) & VIEWPORT SAFE CLAMP: Chỉ áp dụng cho Bản Đồ 2D RPG
        const curStageW = stageDimensionsRef.current.width;
        const curStageH = stageDimensionsRef.current.height;
        const halfW = curStageW / 2;
        const halfH = curStageH / 2;

        const dynamicMinCamX = Math.min(halfW, halfW - CAMERA_PEEK_MARGIN_X);
        const dynamicMaxCamX = Math.max(halfW, WORLD_WIDTH_PX - halfW + CAMERA_PEEK_MARGIN_X);
        const dynamicMinCamY = Math.min(halfH, halfH - CAMERA_PEEK_MARGIN_Y);
        const dynamicMaxCamY = Math.max(halfH, WORLD_HEIGHT_PX - halfH + CAMERA_PEEK_MARGIN_Y);

        curCam.x = Math.max(dynamicMinCamX, Math.min(dynamicMaxCamX, curCam.x));
        curCam.y = Math.max(dynamicMinCamY, Math.min(dynamicMaxCamY, curCam.y));

        const minSafeScreenX = curCam.x - halfW + VIEWPORT_SAFE_BORDER_X;
        const maxSafeScreenX = curCam.x + halfW - VIEWPORT_SAFE_BORDER_X;
        const minSafeScreenY = curCam.y - halfH + VIEWPORT_SAFE_BORDER_Y;
        const maxSafeScreenY = curCam.y + halfH - VIEWPORT_SAFE_BORDER_Y;

        curPlayer.x = Math.max(minSafeScreenX, Math.min(maxSafeScreenX, curPlayer.x));
        curPlayer.y = Math.max(minSafeScreenY, Math.min(maxSafeScreenY, curPlayer.y));

        setCamPos({ x: curCam.x, y: curCam.y });
      } else {
        camRef.current = { x: 0, y: 0 };
        setCamPos({ x: 0, y: 0 });
      }

      setRenderedPlayerPos({ x: curPlayer.x, y: curPlayer.y });

      animId = requestAnimationFrame(updateLoop);
    };

    animId = requestAnimationFrame(updateLoop);
    return () => cancelAnimationFrame(animId);
  }, [targetWorldX, targetWorldY, currentFacing, isModeEmpty, sprite.x, sprite.y, isRunning]);


  // Hoạt cảnh Celebrate: tổng thời lượng 2.5 giây
  const CELEBRATE_TOTAL_DURATION_MS = 2500;
  const CELEBRATE_FRAME_DURATION_MS = 125; // 125ms/frame -> đúng chuẩn 8 FPS theo animation.json
  const [celebrateTimeLeft, setCelebrateTimeLeft] = useState<number | null>(null);
  const celebrateTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastProcessedTriggerRef = useRef<number>(0);

  // Hoạt cảnh Collision / Khóc khi va chạm vật cản
  const COLLISION_TOTAL_DURATION_MS = 2500;
  const [collisionTimeLeft, setCollisionTimeLeft] = useState<number | null>(null);
  const collisionTimerRef = useRef<NodeJS.Timeout | null>(null);
  const lastProcessedCollisionRef = useRef<number>(0);

  const stopCelebration = useCallback(() => {
    if (celebrateTimerRef.current) {
      clearInterval(celebrateTimerRef.current);
      celebrateTimerRef.current = null;
    }
    setCelebrateTimeLeft(null);
  }, []);

  const stopCollision = useCallback(() => {
    if (collisionTimerRef.current) {
      clearInterval(collisionTimerRef.current);
      collisionTimerRef.current = null;
    }
    setCollisionTimeLeft(null);
  }, []);

  const handleCollision = useCallback(() => {
    stopCelebration();
    if (collisionTimerRef.current) {
      clearInterval(collisionTimerRef.current);
      collisionTimerRef.current = null;
    }
    setCollisionTimeLeft(COLLISION_TOTAL_DURATION_MS);

    const interval = 50;
    collisionTimerRef.current = setInterval(() => {
      setCollisionTimeLeft((prev) => {
        if (prev === null || prev <= interval) {
          if (collisionTimerRef.current) {
            clearInterval(collisionTimerRef.current);
            collisionTimerRef.current = null;
          }
          return null;
        }
        return prev - interval;
      });
    }, interval);
  }, [stopCelebration]);

  const handleCelebrate = useCallback(() => {
    // Nếu đang va chạm/khóc thì không ăn mừng
    if (collisionTimeLeft !== null || sprite.speechBubble?.type === 'error') {
      return;
    }
    if (celebrateTimerRef.current) {
      clearInterval(celebrateTimerRef.current);
      celebrateTimerRef.current = null;
    }
    setCelebrateTimeLeft(CELEBRATE_TOTAL_DURATION_MS);
    playSynthSound('celebrate');
    if (onCelebrate) onCelebrate();

    const interval = 50;
    celebrateTimerRef.current = setInterval(() => {
      setCelebrateTimeLeft((prev) => {
        if (prev === null || prev <= interval) {
          if (celebrateTimerRef.current) {
            clearInterval(celebrateTimerRef.current);
            celebrateTimerRef.current = null;
          }
          return null; // Kết thúc đúng 2.5s, tự động dừng ăn mừng và về IDLE
        }
        return prev - interval;
      });
    }, interval);
  }, [onCelebrate, collisionTimeLeft, sprite.speechBubble?.type]);

  // Tự động dừng hoạt cảnh ăn mừng và va chạm cũ ngay khi kịch bản mới bắt đầu chạy
  useEffect(() => {
    if (isRunning) {
      stopCelebration();
      stopCollision();
    }
  }, [isRunning, stopCelebration, stopCollision]);

  // Nhận tín hiệu Va chạm mới từ Engine
  useEffect(() => {
    if (triggerCollision && triggerCollision > lastProcessedCollisionRef.current) {
      lastProcessedCollisionRef.current = triggerCollision;
      stopCelebration();
      handleCollision();
    }
  }, [triggerCollision, stopCelebration, handleCollision]);

  // Tự động kích hoạt ăn mừng khi nhận tín hiệu MỚI từ Engine (chỉ kích hoạt 1 lần duy nhất cho mỗi timestamp, và không có va chạm)
  useEffect(() => {
    if (triggerCelebrate && triggerCelebrate > lastProcessedTriggerRef.current) {
      lastProcessedTriggerRef.current = triggerCelebrate;
      if (!isRunning && collisionTimeLeft === null && sprite.speechBubble?.type !== 'error') {
        handleCelebrate();
      }
    }
  }, [triggerCelebrate, isRunning, collisionTimeLeft, sprite.speechBubble?.type, handleCelebrate]);

  // Dọn dẹp timers khi component unmount
  useEffect(() => {
    return () => {
      if (celebrateTimerRef.current) clearInterval(celebrateTimerRef.current);
      if (collisionTimerRef.current) clearInterval(collisionTimerRef.current);
    };
  }, []);

  // Xác định State & Frame Index
  const isColliding = collisionTimeLeft !== null || sprite.speechBubble?.type === 'error';
  const isCelebrating = !isColliding && celebrateTimeLeft !== null;
  let animState: CharacterState = 'IDLE';
  let frameIndex = 0;
  let activeFacing = lastFacingRef.current;

  if (isColliding) {
    // Ưu tiên cao nhất khi va chạm vật cản: Khóc (pose='cry'), tuyệt đối không ăn mừng
    animState = 'COLLISION';
    frameIndex = 0;
  } else if (isMoving) {
    animState = 'WALK';
    activeFacing = currentFacing;
    lastFacingRef.current = currentFacing;
    frameIndex = walkFrameIndex;
  } else if (isCelebrating) {
    animState = 'CELEBRATE';
    const elapsed = CELEBRATE_TOTAL_DURATION_MS - celebrateTimeLeft!;
    frameIndex = Math.floor(elapsed / CELEBRATE_FRAME_DURATION_MS) % 6;
  } else {
    animState = 'IDLE';
    frameIndex = 0; // Frame đầu tiên của hướng đối ứng khi đứng yên
  }

  // Kéo thả chuột trực tiếp trên sân khấu để quan sát xung quanh (Pan Viewport)
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef({ mx: 0, my: 0, px: 0, py: 0 });

  // Tự động đưa pan về tâm khi kịch bản chạy
  useEffect(() => {
    if (isRunning) {
      setPan({ x: 0, y: 0 });
    }
  }, [isRunning]);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (isModeEmpty) return; // Sân khấu Scratch cố định, không kích hoạt kéo pan chuột
    if (isDraggingSpriteRef.current) return;
    if ((e.target as HTMLElement).closest('button, [data-sprite]')) return;
    e.preventDefault();
    setIsPanning(true);
    panStartRef.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y };
  }, [pan, isModeEmpty]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (isModeEmpty) return;
    if (!isPanning) return;
    const dx = e.clientX - panStartRef.current.mx;
    const dy = e.clientY - panStartRef.current.my;
    // Cho phép kéo quan sát xung quanh nhân vật trong phạm vi rộng rãi (lên tới 120px = ~4 tiles)
    const MAX_PAN = 120;
    const newPanX = Math.max(-MAX_PAN, Math.min(MAX_PAN, panStartRef.current.px + dx));
    const newPanY = Math.max(-MAX_PAN, Math.min(MAX_PAN, panStartRef.current.py + dy));
    setPan({ x: newPanX, y: newPanY });
  }, [isPanning, isModeEmpty]);

  const handleMouseUp = useCallback(() => {
    setIsPanning(false);
  }, []);

  const handleResetCamera = useCallback(() => {
    setPan({ x: 0, y: 0 });
    const safeCamX = isModeEmpty ? 0 : Math.max(MIN_CAM_X, Math.min(MAX_CAM_X, targetWorldX));
    const safeCamY = isModeEmpty ? 0 : Math.max(MIN_CAM_Y, Math.min(MAX_CAM_Y, targetWorldY));
    camRef.current = { x: safeCamX, y: safeCamY };
    playerRenderPosRef.current = { x: targetWorldX, y: targetWorldY };
    setCamPos({ x: safeCamX, y: safeCamY });
    setRenderedPlayerPos({ x: targetWorldX, y: targetWorldY });
  }, [isModeEmpty, targetWorldX, targetWorldY]);

  // Đặt lại TẤT CẢ khi bấm nút "Về (0, 0)": Reset camera về tâm, xóa pan, dừng ăn mừng/khóc và reset kịch bản
  const handleResetAll = useCallback(() => {
    stopCelebration();
    stopCollision();
    setPan({ x: 0, y: 0 });
    const initCamX = isModeEmpty ? 0 : Math.max(MIN_CAM_X, Math.min(MAX_CAM_X, spawnWorldX));
    const initCamY = isModeEmpty ? 0 : Math.max(MIN_CAM_Y, Math.min(MAX_CAM_Y, spawnWorldY));
    const initPlayerX = isModeEmpty ? 0 : spawnWorldX;
    const initPlayerY = isModeEmpty ? 0 : spawnWorldY;
    camRef.current = { x: initCamX, y: initCamY };
    playerRenderPosRef.current = { x: initPlayerX, y: initPlayerY };
    setCamPos({ x: initCamX, y: initCamY });
    setRenderedPlayerPos({ x: initPlayerX, y: initPlayerY });
    lastFacingRef.current = 'RIGHT';
    onReset();
  }, [stopCelebration, stopCollision, isModeEmpty, spawnWorldX, spawnWorldY, onReset]);


  // Kích thước thực tế và toạ độ Camera ảo kết hợp độ lệch Pan kéo chuột
  const curStageW = stageDimensions.width;
  const curStageH = stageDimensions.height;
  const halfW = curStageW / 2;
  const halfH = curStageH / 2;

  const rawCamX = camPos.x - pan.x;
  const rawCamY = camPos.y - pan.y;

  // Giới hạn camera trong thế giới cho Bản Đồ 2D RPG, ở Phông Nền camera cố định tại (0, 0)
  const effectiveCamX = isModeEmpty ? 0 : Math.max(halfW, Math.min(WORLD_WIDTH_PX - halfW, rawCamX));
  const effectiveCamY = isModeEmpty ? 0 : Math.max(halfH, Math.min(WORLD_HEIGHT_PX - halfH, rawCamY));

  // Tọa độ làm tròn cho Canvas Grid
  const renderCamX = isModeEmpty ? 0 : Math.round(spawnWorldX - effectiveCamX);
  const renderCamY = isModeEmpty ? 0 : Math.round(spawnWorldY - effectiveCamY);

  // Xử lý kéo thả nhân vật Mascot để đặt vị trí xuất phát tùy ý (mượt mà, không giật vị trí)
  const handleSpritePointerDown = useCallback((e: React.PointerEvent) => {
    if (isRunning) return;
    if (e.button !== 0) return;
    e.stopPropagation();

    const target = e.currentTarget as HTMLElement;
    try {
      target.setPointerCapture(e.pointerId);
    } catch {}

    if (!stageContainerRef.current) return;
    const rect = stageContainerRef.current.getBoundingClientRect();
    const curW = stageDimensionsRef.current.width || rect.width;
    const curH = stageDimensionsRef.current.height || rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const centerX = curW / 2;
    const centerY = curH / 2;

    const clickWorldX = mouseX - centerX + effectiveCamX;
    const clickWorldY = mouseY - centerY + effectiveCamY;
    const curPlayerX = playerRenderPosRef.current.x;
    const curPlayerY = playerRenderPosRef.current.y;

    dragStartRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      initialWorldX: curPlayerX,
      initialWorldY: curPlayerY,
      offsetWorldX: clickWorldX - curPlayerX,
      offsetWorldY: clickWorldY - curPlayerY,
      moved: false,
      active: true,
      pointerId: e.pointerId,
    };
  }, [isRunning, effectiveCamX, effectiveCamY]);

  const handleSpritePointerMove = useCallback((e: React.PointerEvent) => {
    if (!dragStartRef.current.active) return;
    e.stopPropagation();

    const dx = e.clientX - dragStartRef.current.startX;
    const dy = e.clientY - dragStartRef.current.startY;

    if (!dragStartRef.current.moved) {
      if (Math.hypot(dx, dy) >= 3) {
        dragStartRef.current.moved = true;
        isDraggingSpriteRef.current = true;
        setIsDraggingSprite(true);
      }
    }

    if (!dragStartRef.current.moved) return;
    if (!stageContainerRef.current) return;

    const rect = stageContainerRef.current.getBoundingClientRect();
    const curW = stageDimensionsRef.current.width || rect.width;
    const curH = stageDimensionsRef.current.height || rect.height;
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    const centerX = curW / 2;
    const centerY = curH / 2;

    // Bù trừ khoảng cách ban đầu giữa con trỏ chuột và chân nhân vật để không bao giờ bị nhảy/giật
    const rawTargetX = (mouseX - centerX + effectiveCamX) - dragStartRef.current.offsetWorldX;
    const rawTargetY = (mouseY - centerY + effectiveCamY) - dragStartRef.current.offsetWorldY;

    // Ở Phông Nền: không giới hạn phạm vi kéo thả của nhân vật
    const nextWorldX = isModeEmpty ? rawTargetX : Math.max(MIN_PLAYER_WORLD_X, Math.min(MAX_PLAYER_WORLD_X, rawTargetX));
    const nextWorldY = isModeEmpty ? rawTargetY : Math.max(MIN_PLAYER_WORLD_Y, Math.min(MAX_PLAYER_WORLD_Y, rawTargetY));

    const scaleRatio = (stageDimensionsRef.current.width || STAGE_WIDTH) / STAGE_WIDTH;
    const relativeX = isModeEmpty
      ? Math.round(nextWorldX / scaleRatio)
      : Math.round((nextWorldX - spawnWorldX) / TILE_SIZE);
    const relativeY = isModeEmpty
      ? Math.round(-nextWorldY / scaleRatio)
      : Math.round((spawnWorldY - nextWorldY) / TILE_SIZE);

    playerRenderPosRef.current = { x: nextWorldX, y: nextWorldY };
    setRenderedPlayerPos({ x: nextWorldX, y: nextWorldY });

    if (onSpritePositionChange) {
      onSpritePositionChange(relativeX, relativeY, undefined, undefined);
    }
  }, [effectiveCamX, effectiveCamY, spawnWorldX, spawnWorldY, isModeEmpty, onSpritePositionChange]);

  const handleSpritePointerUp = useCallback((e: React.PointerEvent) => {
    if (!dragStartRef.current.active) return;
    e.stopPropagation();

    const target = e.currentTarget as HTMLElement;
    try {
      target.releasePointerCapture(e.pointerId);
    } catch {}

    const wasMoved = dragStartRef.current.moved;
    dragStartRef.current.active = false;
    isDraggingSpriteRef.current = false;
    setIsDraggingSprite(false);

    if (wasMoved) {
      justDraggedRef.current = true;
      // Snap nhẹ nhàng vào tâm ô tọa độ khi thả chuột
      const curX = playerRenderPosRef.current.x;
      const curY = playerRenderPosRef.current.y;
      const scaleRatio = (stageDimensionsRef.current.width || STAGE_WIDTH) / STAGE_WIDTH;

      let finalGridX = 0;
      let finalGridY = 0;
      let snapWorldX = 0;
      let snapWorldY = 0;

      if (isModeEmpty) {
        finalGridX = Math.round(curX / scaleRatio);
        finalGridY = Math.round(-curY / scaleRatio);
        snapWorldX = finalGridX * scaleRatio;
        snapWorldY = -finalGridY * scaleRatio;
      } else {
        finalGridX = Math.round((curX - spawnWorldX) / TILE_SIZE);
        finalGridY = Math.round((spawnWorldY - curY) / TILE_SIZE);
        snapWorldX = spawnWorldX + finalGridX * TILE_SIZE;
        snapWorldY = spawnWorldY - finalGridY * TILE_SIZE;
      }

      playerRenderPosRef.current = { x: snapWorldX, y: snapWorldY };
      setRenderedPlayerPos({ x: snapWorldX, y: snapWorldY });

      if (onSpritePositionChange) {
        // Chỉ truyền finalGridX, finalGridY; truyền undefined cho worldX, worldY để xóa khóa tọa độ
        onSpritePositionChange(finalGridX, finalGridY, undefined, undefined);
      }

      playSynthSound('click');
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 200);
    }
  }, [spawnWorldX, spawnWorldY, isModeEmpty, onSpritePositionChange]);

  return (
    <div className={`flex flex-col bg-[#111827] border border-slate-800 shadow-2xl text-white ${
      compact ? 'p-1.5 sm:p-2 rounded-2xl w-full h-full justify-between' : 'p-3 md:p-4 rounded-3xl'
    }`}>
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
        currentStageId={selectedStageId}
        currentStageName={currentStageName}
        onSelectStage={onSelectStage}
        showGrid={showGrid}
        onToggleGrid={onToggleGrid}
        onReset={handleResetAll}
        onResetCamera={handleResetCamera}
        compact={compact}
      />

      {/* 2. Sân Khấu Render Chuẩn 15x11 tiles (Cố định chuẩn tỷ lệ 4:3 không bao giờ bị bẹp) */}
      <div
        ref={stageContainerRef}
        className="relative w-full aspect-[4/3] rounded-xl overflow-hidden border-2 border-slate-700/80 shadow-inner select-none bg-slate-950 mx-auto shrink-0"
        style={{ cursor: isPanning ? 'grabbing' : isDraggingSprite ? 'grabbing' : 'default' }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        {/* Nền Pixel Background chuẩn theo chế độ map */}
        <div className="absolute inset-0 pointer-events-none z-0">
          <PixelBackground
            name={currentBg}
            fit="cover"
            style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }}
            overlay={mapMode === 'backdrop' ? undefined : (mapMode === 'empty' ? 'rgba(15, 23, 42, 0.45)' : undefined)}
          />
        </div>

        <div
          style={{
            position: 'absolute',
            inset: 0,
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
            camX={effectiveCamX}
            camY={effectiveCamY}
            playerWorldX={renderedPlayerPos.x}
            playerWorldY={renderedPlayerPos.y}
            animState={animState}
            facing={activeFacing}
            frameIndex={frameIndex}
            activeLayout={activeLayout}
            activeDecorations={activeDecorations}
            mapMode={mapMode}
            onSpriteClick={() => {
              if (justDraggedRef.current) return;
              handleCelebrate();
              if (onSpriteClick) onSpriteClick();
            }}
            onSpritePointerDown={handleSpritePointerDown}
            onSpritePointerMove={handleSpritePointerMove}
            onSpritePointerUp={handleSpritePointerUp}
            isDragging={isDraggingSprite}
          />

          {/* Lưới Canvas Overlay Scratch / RPG */}
          <StageCanvasGrid
            stageWidth={stageDimensions.width}
            stageHeight={stageDimensions.height}
            showGrid={showGrid}
            renderCamX={renderCamX}
            renderCamY={renderCamY}
            mapMode={mapMode}
          />
        </div>
      </div>

      {/* 3. Footer Status Bar */}
      {!compact && (
        <StageFooter
          sprite={sprite}
          gridXUnit={gridXUnit}
          gridYUnit={gridYUnit}
        />
      )}
    </div>
  );
}

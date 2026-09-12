import React, { useRef, useEffect } from 'react';
import { STAGE_WIDTH, STAGE_HEIGHT, TILE_SIZE } from '../constants';

interface StageCanvasGridProps {
  stageWidth?: number;
  stageHeight?: number;
  showGrid: boolean;
  renderCamX?: number;
  renderCamY?: number;
}

export default function StageCanvasGrid({
  stageWidth = STAGE_WIDTH,
  stageHeight = STAGE_HEIGHT,
  showGrid,
  renderCamX = 0,
  renderCamY = 0,
}: StageCanvasGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = stageWidth;
    canvas.height = stageHeight;
    ctx.clearRect(0, 0, stageWidth, stageHeight);

    if (showGrid) {
      ctx.save();

      // 1. Lưới ô Tile 32x32px lặp vô hạn (Infinite Virtual Grid)
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';

      const startX = ((renderCamX % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const startY = ((renderCamY % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;

      for (let x = startX - TILE_SIZE; x <= stageWidth + TILE_SIZE; x += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, stageHeight);
        ctx.stroke();
      }

      for (let y = startY - TILE_SIZE; y <= stageHeight + TILE_SIZE; y += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(stageWidth, y);
        ctx.stroke();
      }

      // 2. Trục X và Y chính ở Tâm Thế Giới (0, 0)
      const originX = stageWidth / 2 + renderCamX;
      const originY = stageHeight / 2 + renderCamY;

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f59e0b'; // Amber pixel axis

      // Trục hoành X (Y = 0)
      if (originY >= 0 && originY <= stageHeight) {
        ctx.beginPath();
        ctx.moveTo(0, originY);
        ctx.lineTo(stageWidth, originY);
        ctx.stroke();
      }

      // Trục tung Y (X = 0)
      if (originX >= 0 && originX <= stageWidth) {
        ctx.beginPath();
        ctx.moveTo(originX, 0);
        ctx.lineTo(originX, stageHeight);
        ctx.stroke();
      }

      // 3. Nhãn chỉ số tọa độ tại tâm (0,0) nếu đang nằm trong màn hình
      if (
        originX >= -40 &&
        originX <= stageWidth + 40 &&
        originY >= -40 &&
        originY <= stageHeight + 40
      ) {
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.fillStyle = '#f59e0b';
        ctx.shadowColor = 'rgba(0,0,0,0.8)';
        ctx.shadowBlur = 4;
        ctx.fillText('(0, 0)', originX + 8, originY - 8);
      }

      ctx.restore();
    }
  }, [showGrid, renderCamX, renderCamY, stageWidth, stageHeight]);

  return (
    <canvas
      ref={canvasRef}
      width={stageWidth}
      height={stageHeight}
      className="absolute inset-0 pointer-events-none z-[1200]"
      style={{ imageRendering: 'pixelated', width: '100%', height: '100%' }}
    />
  );
}

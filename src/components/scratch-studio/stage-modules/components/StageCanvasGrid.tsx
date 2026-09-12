import React, { useRef, useEffect } from 'react';
import { STAGE_WIDTH, STAGE_HEIGHT, TILE_SIZE } from '../constants';

interface StageCanvasGridProps {
  showGrid: boolean;
  renderCamX?: number;
  renderCamY?: number;
}

export default function StageCanvasGrid({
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

    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    if (showGrid) {
      ctx.save();

      // 1. Lưới ô Tile 32x32px lặp vô hạn (Infinite Virtual Grid)
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';

      const startX = ((renderCamX % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const startY = ((renderCamY % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;

      for (let x = startX - TILE_SIZE; x <= STAGE_WIDTH + TILE_SIZE; x += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, STAGE_HEIGHT);
        ctx.stroke();
      }

      for (let y = startY - TILE_SIZE; y <= STAGE_HEIGHT + TILE_SIZE; y += TILE_SIZE) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(STAGE_WIDTH, y);
        ctx.stroke();
      }

      // 2. Trục X và Y chính ở Tâm Thế Giới (0, 0)
      const originX = 240 + renderCamX;
      const originY = 176 + renderCamY;

      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f59e0b'; // Amber pixel axis

      // Trục hoành X (Y = 0)
      if (originY >= 0 && originY <= STAGE_HEIGHT) {
        ctx.beginPath();
        ctx.moveTo(0, originY);
        ctx.lineTo(STAGE_WIDTH, originY);
        ctx.stroke();
      }

      // Trục tung Y (X = 0)
      if (originX >= 0 && originX <= STAGE_WIDTH) {
        ctx.beginPath();
        ctx.moveTo(originX, 0);
        ctx.lineTo(originX, STAGE_HEIGHT);
        ctx.stroke();
      }

      // 3. Nhãn chỉ số tọa độ tại tâm (0,0) nếu đang nằm trong màn hình
      if (
        originX >= -40 &&
        originX <= STAGE_WIDTH + 40 &&
        originY >= -20 &&
        originY <= STAGE_HEIGHT + 20
      ) {
        ctx.font = '9px PixelVN, monospace';
        ctx.fillStyle = '#fef08a';
        ctx.fillText('(0,0)', originX + 4, originY + 14);
      }

      ctx.restore();
    }
  }, [showGrid, renderCamX, renderCamY]);

  return (
    <canvas
      ref={canvasRef}
      width={STAGE_WIDTH}
      height={STAGE_HEIGHT}
      className="absolute inset-0 w-full h-full pointer-events-none z-[7000]"
      style={{ imageRendering: 'pixelated' }}
    />
  );
}

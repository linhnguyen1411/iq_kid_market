import React, { useRef, useEffect } from 'react';
import { STAGE_WIDTH, STAGE_HEIGHT, VISIBLE_COLS, VISIBLE_ROWS, TILE_SIZE } from '../constants';

interface StageCanvasGridProps {
  showGrid: boolean;
}

export default function StageCanvasGrid({ showGrid }: StageCanvasGridProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, STAGE_WIDTH, STAGE_HEIGHT);

    if (showGrid) {
      ctx.save();

      // Lưới ô Tile 32x32px (1 ô = 1 đơn vị tọa độ)
      ctx.lineWidth = 0.8;
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';

      for (let c = 0; c <= VISIBLE_COLS; c++) {
        const x = c * TILE_SIZE;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, STAGE_HEIGHT);
        ctx.stroke();
      }
      for (let r = 0; r <= VISIBLE_ROWS; r++) {
        const y = r * TILE_SIZE;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(STAGE_WIDTH, y);
        ctx.stroke();
      }

      // Trục X và Y chính ở Tâm (0,0)
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#f59e0b'; // Amber pixel axis
      ctx.beginPath(); ctx.moveTo(0, 176); ctx.lineTo(480, 176); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(240, 0); ctx.lineTo(240, 352); ctx.stroke();

      // Nhãn chỉ số ô ở các trục
      ctx.font = '9px PixelVN, monospace';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('(0,0)', 244, 190);
      ctx.fillText('-7', 4, 172);
      ctx.fillText('+7', 460, 172);
      ctx.fillText('+5', 244, 14);
      ctx.fillText('-5', 244, 346);

      ctx.restore();
    }
  }, [showGrid]);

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

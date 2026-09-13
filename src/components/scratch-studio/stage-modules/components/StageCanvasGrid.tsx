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

      const originX = stageWidth / 2 + renderCamX;
      const originY = stageHeight / 2 + renderCamY;

      // Helper vẽ badge nhãn toạ độ có nền tối để đọc cực rõ trên mọi địa hình
      const drawBadge = (
        text: string,
        x: number,
        y: number,
        color: string,
        bgColor = 'rgba(15, 23, 42, 0.88)'
      ) => {
        ctx.save();
        ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
        const metrics = ctx.measureText(text);
        const w = metrics.width + 8;
        const h = 15;
        const rx = x - w / 2;
        const ry = y - h / 2;

        ctx.fillStyle = bgColor;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(rx, ry, w, h, 4);
        } else {
          ctx.rect(rx, ry, w, h);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, x, y);
        ctx.restore();
      };

      // Helper vẽ mũi tên trục toạ độ
      const drawArrow = (
        fromX: number,
        fromY: number,
        toX: number,
        toY: number,
        color: string
      ) => {
        const headlen = 8;
        const angle = Math.atan2(toY - fromY, toX - fromX);
        ctx.save();
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.lineTo(toX, toY);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(toX, toY);
        ctx.lineTo(
          toX - headlen * Math.cos(angle - Math.PI / 6),
          toY - headlen * Math.sin(angle - Math.PI / 6)
        );
        ctx.lineTo(
          toX - headlen * Math.cos(angle + Math.PI / 6),
          toY - headlen * Math.sin(angle + Math.PI / 6)
        );
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      };

      // ── 1. LƯỚI Ô TILE RÕ RÀNG (Infinite Virtual Grid) ──
      const startX = ((originX % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const startY = ((originY % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;

      // Các đường thẳng đứng (Dọc theo trục X)
      for (let x = startX - TILE_SIZE; x <= stageWidth + TILE_SIZE; x += TILE_SIZE) {
        const gridX = Math.round((x - originX) / TILE_SIZE);
        const isMajor = gridX % 5 === 0;

        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, stageHeight);
        ctx.lineWidth = isMajor ? 1.4 : 0.9;
        ctx.strokeStyle = isMajor
          ? 'rgba(255, 255, 255, 0.65)'
          : 'rgba(255, 255, 255, 0.35)';
        ctx.stroke();

        // Đánh số toạ độ dọc theo trục X nếu trục X đang nằm trong màn hình
        if (gridX !== 0 && originY >= 15 && originY <= stageHeight - 15) {
          const signText = gridX > 0 ? `+${gridX}` : `${gridX}`;
          drawBadge(signText, x, originY + 12, '#fbbf24');
        }
      }

      // Các đường nằm ngang (Ngang theo trục Y)
      for (let y = startY - TILE_SIZE; y <= stageHeight + TILE_SIZE; y += TILE_SIZE) {
        const gridY = Math.round((originY - y) / TILE_SIZE);
        const isMajor = gridY % 5 === 0;

        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(stageWidth, y);
        ctx.lineWidth = isMajor ? 1.4 : 0.9;
        ctx.strokeStyle = isMajor
          ? 'rgba(255, 255, 255, 0.65)'
          : 'rgba(255, 255, 255, 0.35)';
        ctx.stroke();

        // Đánh số toạ độ dọc theo trục Y nếu trục Y đang nằm trong màn hình
        if (gridY !== 0 && originX >= 25 && originX <= stageWidth - 25) {
          const signText = gridY > 0 ? `+${gridY}` : `${gridY}`;
          drawBadge(signText, originX + 16, y, '#38bdf8');
        }
      }

      // ── 2. TRỤC HOÀNH X CHÍNH (Màu Vàng Hổ Phách rực rỡ, Y = 0) ──
      if (originY >= 0 && originY <= stageHeight) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 4;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#f59e0b';
        ctx.beginPath();
        ctx.moveTo(0, originY);
        ctx.lineTo(stageWidth, originY);
        ctx.stroke();
        ctx.restore();

        // Mũi tên và nhãn +X (bên phải), -X (bên trái)
        drawArrow(stageWidth - 28, originY, stageWidth - 6, originY, '#f59e0b');
        drawBadge('+X', stageWidth - 24, originY - 14, '#f59e0b');

        drawArrow(28, originY, 6, originY, '#f59e0b');
        drawBadge('-X', 24, originY - 14, '#f59e0b');
      }

      // ── 3. TRỤC TUNG Y CHÍNH (Màu Xanh Biển Điện Tử, X = 0) ──
      if (originX >= 0 && originX <= stageWidth) {
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
        ctx.shadowBlur = 4;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(originX, 0);
        ctx.lineTo(originX, stageHeight);
        ctx.stroke();
        ctx.restore();

        // Mũi tên và nhãn +Y (ở trên), -Y (ở dưới)
        drawArrow(originX, 28, originX, 6, '#38bdf8');
        drawBadge('+Y', originX + 18, 20, '#38bdf8');

        drawArrow(originX, stageHeight - 28, originX, stageHeight - 6, '#38bdf8');
        drawBadge('-Y', originX + 18, stageHeight - 20, '#38bdf8');
      }

      // ── 4. TÂM THẾ GIỚI (0, 0) VỚI BIA NGẮM NỔI BẬT ──
      if (
        originX >= -40 &&
        originX <= stageWidth + 40 &&
        originY >= -40 &&
        originY <= stageHeight + 40
      ) {
        ctx.save();
        // Vòng tròn phát sáng tâm
        ctx.beginPath();
        ctx.arc(originX, originY, 9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(245, 158, 11, 0.2)';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#fbbf24';
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(originX, originY, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();

        // Badge tâm (0, 0)
        drawBadge('(0, 0)', originX - 18, originY - 14, '#fbbf24', 'rgba(15, 23, 42, 0.95)');
        ctx.restore();
      }

      // ── 5. HUD CHÚ THÍCH LƯỚI TỌA ĐỘ (Top-Right Legend) ──
      ctx.save();
      const legendText = '📐 Trục X (Cam) • Trục Y (Xanh)';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      const textW = ctx.measureText(legendText).width;
      const lx = stageWidth - textW - 20;
      const ly = 8;
      const lw = textW + 14;
      const lh = 22;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(lx, ly, lw, lh, 6);
      } else {
        ctx.rect(lx, ly, lw, lh);
      }
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#f1f5f9';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(legendText, lx + lw / 2, ly + lh / 2);
      ctx.restore();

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

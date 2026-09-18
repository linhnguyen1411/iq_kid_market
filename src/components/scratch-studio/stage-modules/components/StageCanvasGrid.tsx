import React, { useRef, useEffect } from 'react';
import { STAGE_WIDTH, STAGE_HEIGHT, TILE_SIZE } from '../constants';
import { MapMode } from '../types';

interface StageCanvasGridProps {
  stageWidth?: number;
  stageHeight?: number;
  showGrid: boolean;
  renderCamX?: number;
  renderCamY?: number;
  mapMode?: MapMode;
}

export default function StageCanvasGrid({
  stageWidth = STAGE_WIDTH,
  stageHeight = STAGE_HEIGHT,
  showGrid,
  renderCamX = 0,
  renderCamY = 0,
  mapMode = 'backdrop',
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

    // Khi không bật hiển thị lưới, canvas trong suốt 100% để hiển thị phông nền pixel art sắc nét
    if (!showGrid) {
      return;
    }

    ctx.save();

    // Helper vẽ badge nhãn toạ độ có nền tối để đọc cực rõ trên mọi phông nền
    const drawBadge = (
      text: string,
      x: number,
      y: number,
      color: string,
      bgColor = 'rgba(15, 23, 42, 0.92)'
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

    const isScratchBackdrop = mapMode === 'backdrop' || mapMode === 'empty';

    if (isScratchBackdrop) {
      // ════════════════════════════════════════════════════════════════════════
      // 🌟 HỆ TRỤC TỌA ĐỘ CHUẨN SCRATCH 480 x 360 (TÂM LÀ 0, 0 Ở CHÍNH GIỮA)
      // ════════════════════════════════════════════════════════════════════════
      const originX = stageWidth / 2;
      const originY = stageHeight / 2;
      const scaleX = stageWidth / 480;
      const scaleY = stageHeight / 360;

      // Lớp phủ mờ nhẹ để các trục và nhãn tọa độ hiển thị nổi bật trên phông nền
      ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
      ctx.fillRect(0, 0, stageWidth, stageHeight);

      // Các bước chia trục chuẩn Scratch: X: ±60, ±120, ±180, ±240 | Y: ±60, ±120, ±180
      const xSteps = [-180, -120, -60, 60, 120, 180];
      const ySteps = [-120, -60, 60, 120];

      // 1. Các đường gióng dọc (theo trục X)
      for (const gx of xSteps) {
        const sx = originX + gx * scaleX;
        ctx.beginPath();
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, stageHeight);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Badge toạ độ X
        const signText = gx > 0 ? `+${gx}` : `${gx}`;
        drawBadge(signText, sx, originY + 14, '#fbbf24');
      }

      // 2. Các đường gióng ngang (theo trục Y)
      for (const gy of ySteps) {
        const sy = originY - gy * scaleY;
        ctx.beginPath();
        ctx.moveTo(0, sy);
        ctx.lineTo(stageWidth, sy);
        ctx.lineWidth = 1;
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.setLineDash([4, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Badge toạ độ Y
        const signText = gy > 0 ? `+${gy}` : `${gy}`;
        drawBadge(signText, originX + 20, sy, '#38bdf8');
      }

      // 3. Trục hoành X chính (Màu Vàng Amber, Y = 0)
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 4;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#f59e0b';
      ctx.beginPath();
      ctx.moveTo(0, originY);
      ctx.lineTo(stageWidth, originY);
      ctx.stroke();
      ctx.restore();

      // Mũi tên và nhãn trục X
      drawArrow(stageWidth - 28, originY, stageWidth - 6, originY, '#f59e0b');
      drawBadge('X: +240', stageWidth - 28, originY - 14, '#f59e0b');

      drawArrow(28, originY, 6, originY, '#f59e0b');
      drawBadge('X: -240', 28, originY - 14, '#f59e0b');

      // 4. Trục tung Y chính (Màu Xanh Sky, X = 0)
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 4;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(originX, 0);
      ctx.lineTo(originX, stageHeight);
      ctx.stroke();
      ctx.restore();

      // Mũi tên và nhãn trục Y
      drawArrow(originX, 28, originX, 6, '#38bdf8');
      drawBadge('Y: +180', originX + 26, 20, '#38bdf8');

      drawArrow(originX, stageHeight - 28, originX, stageHeight - 6, '#38bdf8');
      drawBadge('Y: -180', originX + 26, stageHeight - 20, '#38bdf8');

      // 5. Điểm gốc tọa độ (0, 0) chính giữa sân khấu
      ctx.save();
      ctx.beginPath();
      ctx.arc(originX, originY, 10, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#fbbf24';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(originX, originY, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      drawBadge('(0, 0)', originX - 22, originY - 14, '#fbbf24', 'rgba(15, 23, 42, 0.95)');
      ctx.restore();

      // 6. Nhãn 4 góc sân khấu
      drawBadge('(-240, 180)', 34, 14, '#94a3b8');
      drawBadge('(240, 180)', stageWidth - 34, 14, '#94a3b8');
      drawBadge('(-240, -180)', 34, stageHeight - 14, '#94a3b8');
      drawBadge('(240, -180)', stageWidth - 34, stageHeight - 14, '#94a3b8');

      // 7. HUD Tiêu đề Lưới Scratch
      ctx.save();
      const legendText = '📐 Lưới Tọa Độ Scratch (X: -240..240, Y: -180..180)';
      ctx.font = 'bold 10px system-ui, -apple-system, sans-serif';
      const textW = ctx.measureText(legendText).width;
      const lx = originX - textW / 2 - 8;
      const ly = 8;
      const lw = textW + 16;
      const lh = 22;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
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
      ctx.fillText(legendText, originX, ly + lh / 2);
      ctx.restore();

    } else {
      // ════════════════════════════════════════════════════════════════════════
      // 🗺️ LƯỚI Ô TILE RPG CHO BẢN ĐỒ 2D (Natural Tile Map)
      // ════════════════════════════════════════════════════════════════════════
      const originX = stageWidth / 2 + renderCamX;
      const originY = stageHeight / 2 + renderCamY;

      const startX = ((originX % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;
      const startY = ((originY % TILE_SIZE) + TILE_SIZE) % TILE_SIZE;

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

        if (gridX !== 0 && originY >= 15 && originY <= stageHeight - 15) {
          const signText = gridX > 0 ? `+${gridX}` : `${gridX}`;
          drawBadge(signText, x, originY + 12, '#fbbf24');
        }
      }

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

        if (gridY !== 0 && originX >= 25 && originX <= stageWidth - 25) {
          const signText = gridY > 0 ? `+${gridY}` : `${gridY}`;
          drawBadge(signText, originX + 16, y, '#38bdf8');
        }
      }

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

        drawArrow(stageWidth - 28, originY, stageWidth - 6, originY, '#f59e0b');
        drawBadge('+X', stageWidth - 24, originY - 14, '#f59e0b');

        drawArrow(28, originY, 6, originY, '#f59e0b');
        drawBadge('-X', 24, originY - 14, '#f59e0b');
      }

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

        drawArrow(originX, 28, originX, 6, '#38bdf8');
        drawBadge('+Y', originX + 18, 20, '#38bdf8');

        drawArrow(originX, stageHeight - 28, originX, stageHeight - 6, '#38bdf8');
        drawBadge('-Y', originX + 18, stageHeight - 20, '#38bdf8');
      }

      if (
        originX >= -40 &&
        originX <= stageWidth + 40 &&
        originY >= -40 &&
        originY <= stageHeight + 40
      ) {
        ctx.save();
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

        drawBadge('(0, 0)', originX - 18, originY - 14, '#fbbf24', 'rgba(15, 23, 42, 0.95)');
        ctx.restore();
      }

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
    }

    ctx.restore();
  }, [showGrid, renderCamX, renderCamY, stageWidth, stageHeight, mapMode]);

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

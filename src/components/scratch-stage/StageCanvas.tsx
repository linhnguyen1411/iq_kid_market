import React, { useEffect, useRef, useState } from 'react';
import CharacterSprite, { type CharacterTheme } from '../game-engines/CharacterSprite';
import {
  STAGE_BACKDROPS,
  STAGE_CHARACTERS,
  getCharacterTheme,
  getColorZonesForConfig,
  type StageConfig,
} from './stageRegistry';
import type { RuntimeSpriteState, RuntimeVariableState, StageRuntimeState } from './stageRunner';

export interface StageStartMarker {
  x: number;
  y: number;
  label?: string;
}

export interface StageCanvasProps {
  runtime: Pick<StageRuntimeState, 'backdrop' | 'sprites'> &
    Partial<Pick<StageRuntimeState, 'variables' | 'computed' | 'game' | 'running' | 'elapsed'>>;
  config?: StageConfig | null;
  selectedSpriteId?: string | null;
  dragEnabled?: boolean;
  startMarker?: StageStartMarker | null;
  onSelectSprite?: (id: string) => void;
  onSpriteClick?: (id: string) => void;
  onSpriteMove?: (id: string, x: number, y: number) => void;
}

const STAGE_X_LIMIT = 240;
const STAGE_Y_LIMIT = 180;

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function directionName(degrees: number): 'right' | 'left' | 'up' | 'down' {
  const rad = (degrees * Math.PI) / 180;
  // Scratch convention: 0° = up, 90° = right, 180° = down, 270° = left.
  const dx = Math.sin(rad);
  const dy = Math.cos(rad);
  if (dy > 0.55) return 'up';
  if (dy < -0.55) return 'down';
  if (dx < -0.1) return 'left';
  return 'right';
}

function costumeState(costume: string): { isGoal: boolean; isHit: boolean; isRunning: boolean } {
  return {
    isGoal: costume === 'celebrate' || costume === 'happy',
    isHit: costume === 'dizzy',
    isRunning: costume === 'run' || costume === 'active',
  };
}

function spriteEffectsFilter(sprite: RuntimeSpriteState): string {
  const parts: string[] = [];
  if (sprite.effects.brightness) {
    parts.push(`brightness(${clamp(1 + sprite.effects.brightness / 100, 0.1, 2)})`);
  }
  if (sprite.effects.color) {
    parts.push(`hue-rotate(${sprite.effects.color * 3.6}deg)`);
  }
  return parts.length ? parts.join(' ') : 'none';
}

function formatVarValue(v: RuntimeVariableState): string {
  const n = Number.isFinite(v.value) ? v.value : 0;
  const rounded = Math.round((n + Math.sign(n) * Number.EPSILON) * 100) / 100;
  return String(Object.is(rounded, -0) ? 0 : rounded);
}

export const StageCanvas: React.FC<StageCanvasProps> = ({
  runtime,
  config,
  selectedSpriteId,
  dragEnabled = false,
  startMarker = null,
  onSelectSprite,
  onSpriteClick,
  onSpriteMove,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [stageWidth, setStageWidth] = useState(480);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);
  const dragRef = useRef<{
    id: string;
    pointerId: number;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const update = () => setStageWidth(el.clientWidth || 480);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const backdropMeta = STAGE_BACKDROPS[runtime.backdrop] || STAGE_BACKDROPS.forest;
  const stageHeight = Math.round(stageWidth * 0.75);
  const colorZones = getColorZonesForConfig(config);
  const variables = (runtime.variables || []).filter((v) => v.visible);
  const computed = runtime.computed || [];
  const game = runtime.game;

  const handlePointerDown = (e: React.PointerEvent, sprite: RuntimeSpriteState, x: number, y: number) => {
    if (!dragEnabled || !onSpriteMove) return;
    dragRef.current = {
      id: sprite.id,
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: x,
      origY: y,
      moved: false,
    };
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // ignore capture errors
    }
  };

  const handlePointerMove = (e: React.PointerEvent, sprite: RuntimeSpriteState) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== sprite.id) return;
    const dxPx = e.clientX - drag.startClientX;
    const dyPx = e.clientY - drag.startClientY;
    if (!drag.moved && Math.hypot(dxPx, dyPx) < 6) return;
    drag.moved = true;
    const scale = stageWidth / (STAGE_X_LIMIT * 2);
    const nextX = clamp(Math.round(drag.origX + dxPx / scale), -STAGE_X_LIMIT, STAGE_X_LIMIT);
    const nextY = clamp(Math.round(drag.origY - dyPx / scale), -STAGE_Y_LIMIT, STAGE_Y_LIMIT);
    setDragPos({ id: sprite.id, x: nextX, y: nextY });
  };

  const finishDrag = (e: React.PointerEvent, sprite: RuntimeSpriteState) => {
    const drag = dragRef.current;
    if (!drag || drag.id !== sprite.id) return;
    dragRef.current = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(drag.pointerId);
    } catch {
      // ignore
    }
    if (drag.moved) {
      suppressClickRef.current = true;
      const finalPos = dragPos && dragPos.id === sprite.id ? dragPos : null;
      if (finalPos && onSpriteMove) {
        onSpriteMove(sprite.id, finalPos.x, finalPos.y);
      }
      setTimeout(() => {
        suppressClickRef.current = false;
      }, 0);
    }
    setDragPos(null);
  };

  return (
    <div className="w-full min-w-0" data-testid="stage-canvas-wrap">
      <div
        ref={containerRef}
        data-testid="stage-canvas"
        className="relative w-full aspect-[4/3] rounded-2xl overflow-hidden border-4 border-slate-800 bg-sky-100 shadow-inner select-none touch-manipulation"
        style={{ maxWidth: '100%' }}
      >
      {backdropMeta ? (
        <img
          src={backdropMeta.image}
          alt={backdropMeta.label}
          className="absolute inset-0 w-full h-full object-cover pointer-events-none"
          draggable={false}
        />
      ) : (
        <div className="absolute inset-0 bg-gradient-to-b from-sky-300 to-emerald-200" />
      )}

      {colorZones.map((zone) => {
        const w = Math.abs(Number(zone.width) || 0);
        const h = Math.abs(Number(zone.height) || 0);
        const cx = Number(zone.x) || 0;
        const cy = Number(zone.y) || 0;
        const left = 50 + ((cx - w / 2) / (STAGE_X_LIMIT * 2)) * 100;
        const top = 50 - ((cy + h / 2) / (STAGE_Y_LIMIT * 2)) * 100;
        return (
          <div
            key={zone.id}
            data-testid={`stage-color-zone-${zone.id}`}
            className="absolute z-[5] flex items-start justify-center rounded-xl border-2 border-dashed pointer-events-none"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              width: `${(w / (STAGE_X_LIMIT * 2)) * 100}%`,
              height: `${(h / (STAGE_Y_LIMIT * 2)) * 100}%`,
              backgroundColor: zone.color || '#fde68a',
              borderColor: 'rgba(15, 23, 42, 0.35)',
              opacity: 0.72,
            }}
          >
            {zone.label && (
              <span className="mt-1 rounded-full bg-black/50 px-1.5 py-0.5 text-[10px] font-bold text-white leading-none">
                {zone.label}
              </span>
            )}
          </div>
        );
      })}

      {startMarker && (
        <div
          data-testid="stage-start-marker"
          className="absolute z-[6] -translate-x-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center justify-center"
          style={{
            left: `${50 + (startMarker.x / (STAGE_X_LIMIT * 2)) * 100}%`,
            top: `${50 - (startMarker.y / (STAGE_Y_LIMIT * 2)) * 100}%`,
            width: Math.max(96, Math.round(stageWidth * 0.24)),
            height: Math.max(96, Math.round(stageWidth * 0.24)),
          }}
        >
          <span
            className="absolute inset-0 rounded-full border-4 border-dashed border-amber-500 bg-amber-300/25"
            aria-hidden="true"
          />
          <span
            className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-amber-100/95 border-2 border-amber-500 px-2 py-0.5 text-[10px] sm:text-[11px] font-black text-amber-900 shadow-sm"
            style={startMarker.y >= 0 ? { top: '100%', marginTop: 2 } : { bottom: '100%', marginBottom: 2 }}
          >
            🚩 {startMarker.label || 'Điểm xuất phát'}
          </span>
        </div>
      )}

      {runtime.sprites.map((sprite) => {
        if (!sprite.visible) return null;
        const pos = dragPos && dragPos.id === sprite.id ? dragPos : { id: sprite.id, x: sprite.x, y: sprite.y };
        const leftPct = 50 + (pos.x / (STAGE_X_LIMIT * 2)) * 100;
        const topPct = 50 - (pos.y / (STAGE_Y_LIMIT * 2)) * 100;
        const spritePx = Math.max(38, Math.round(stageWidth * 0.17 * (sprite.size / 100)));
        const emoji = STAGE_CHARACTERS[sprite.character]?.emoji;
        const theme: CharacterTheme = getCharacterTheme(sprite.character);
        const flags = costumeState(sprite.costume);
        const ghost = clamp(sprite.effects.ghost, 0, 100) / 100;
        const opacity = clamp(1 - ghost, 0, 1);
        const isSelected = selectedSpriteId === sprite.id;

        return (
          <div
            key={sprite.id}
            role="button"
            tabIndex={0}
            aria-label={sprite.name}
            data-sprite-id={sprite.id}
            data-sprite-character={sprite.character}
            className={`absolute z-10 flex items-center justify-center rounded-full outline-none focus-visible:ring-4 focus-visible:ring-amber-300 ${
              isSelected ? 'ring-4 ring-amber-400/90 ring-offset-2 ring-offset-transparent' : ''
            } ${dragEnabled ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              transform: 'translate(-50%, -50%)',
              opacity,
              touchAction: dragEnabled ? 'none' : 'manipulation',
              padding: 4,
            }}
            onPointerDown={(e) => handlePointerDown(e, sprite, pos.x, pos.y)}
            onPointerMove={(e) => handlePointerMove(e, sprite)}
            onPointerUp={(e) => finishDrag(e, sprite)}
            onPointerCancel={(e) => finishDrag(e, sprite)}
            onClick={() => {
              if (suppressClickRef.current) return;
              onSelectSprite?.(sprite.id);
              onSpriteClick?.(sprite.id);
            }}
            onKeyDown={(e) => {
              // Enter selects/activates the sprite; Space is reserved for "when key pressed" scripts.
              if (e.key === 'Enter') {
                e.preventDefault();
                onSelectSprite?.(sprite.id);
                onSpriteClick?.(sprite.id);
              }
            }}
          >
            <div style={{ filter: spriteEffectsFilter(sprite), opacity: 1 }}>
              {emoji ? (
                <span
                  aria-hidden="true"
                  className="inline-flex items-center justify-center leading-none"
                  style={{
                    fontSize: Math.round(spritePx * 0.95),
                    width: spritePx,
                    height: spritePx,
                    filter: 'drop-shadow(0 2px 2px rgba(15, 23, 42, 0.35))',
                  }}
                >
                  {emoji}
                </span>
              ) : (
                <CharacterSprite
                  theme={theme}
                  size={spritePx}
                  direction={directionName(sprite.direction)}
                  isGoal={flags.isGoal}
                  isHit={flags.isHit}
                  isRunning={flags.isRunning}
                />
              )}
            </div>
          </div>
        );
      })}

      {runtime.sprites.map((sprite) => {
        if (!sprite.visible || !sprite.bubble) return null;
        const pos = dragPos && dragPos.id === sprite.id ? dragPos : { id: sprite.id, x: sprite.x, y: sprite.y };
        const leftPct = 50 + (pos.x / (STAGE_X_LIMIT * 2)) * 100;
        const topPct = 50 - (pos.y / (STAGE_Y_LIMIT * 2)) * 100;
        const spritePx = Math.max(38, Math.round(stageWidth * 0.17 * (sprite.size / 100)));
        const centerX = (leftPct / 100) * stageWidth;
        const centerY = (topPct / 100) * stageHeight;
        const bubbleBelow = topPct < 36;
        const maxW = Math.max(96, Math.min(stageWidth * 0.36, 220));
        const left = clamp(centerX, maxW / 2 + 4, Math.max(maxW / 2 + 4, stageWidth - maxW / 2 - 4));
        const gap = 6;
        const verticalStyle: React.CSSProperties = bubbleBelow
          ? { top: Math.round(centerY + spritePx / 2 + gap) }
          : { bottom: Math.round(stageHeight - (centerY - spritePx / 2 - gap)) };

        return (
          <div
            key={`bubble-${sprite.id}`}
            data-bubble-sprite-id={sprite.id}
            className="absolute z-30 -translate-x-1/2 pointer-events-none"
            style={{ left, maxWidth: maxW, width: 'max-content', ...verticalStyle }}
          >
            <div
              className={`relative rounded-2xl px-2.5 py-1.5 text-[12px] sm:text-[13px] font-extrabold shadow-lg border-2 leading-snug ${
                sprite.bubble.kind === 'think'
                  ? 'bg-sky-50 border-sky-400 text-sky-900 rounded-bl-none'
                  : 'bg-white border-slate-800 text-slate-900 rounded-bl-none'
              }`}
              style={{ overflowWrap: 'anywhere', wordBreak: 'break-word', whiteSpace: 'normal' }}
            >
              {sprite.bubble.kind === 'think' ? '💭 ' : ''}
              {sprite.bubble.text}
            </div>
          </div>
        );
      })}

      {game?.result && (
        <div
          data-testid="stage-game-result"
          data-result={game.result}
          className="absolute inset-0 z-40 flex items-center justify-center bg-slate-900/45 pointer-events-none p-3"
        >
          <div
            className={`w-full max-w-[280px] rounded-3xl border-4 px-4 py-3 text-center shadow-2xl ${
              game.result === 'win'
                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                : 'bg-rose-50 border-rose-400 text-rose-900'
            }`}
          >
            <div className="text-2xl leading-none mb-1">{game.result === 'win' ? '🏆' : '😢'}</div>
            <p className="text-base sm:text-lg font-black">
              {game.result === 'win' ? 'Bé thắng rồi!' : 'Thua rồi!'}
            </p>
            {game.message && (
              <p className="mt-1 text-xs sm:text-sm font-bold whitespace-pre-line">{game.message}</p>
            )}
            <p className="mt-2 text-[10px] sm:text-[11px] font-bold opacity-75">
              Bấm Chạy để chơi ván mới nhé!
            </p>
          </div>
        </div>
      )}
      </div>

      <div
        data-testid="stage-hud-strip"
        className="mt-2 flex flex-wrap items-center gap-1.5 min-w-0"
      >
        <div
          data-testid="stage-backdrop-label"
          className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 text-white text-[11px] sm:text-xs font-bold px-2.5 py-1"
        >
          <span>🎬</span>
          <span>{backdropMeta?.label || runtime.backdrop}</span>
        </div>
        {variables.length > 0 && (
          <div
            data-testid="stage-variable-hud"
            className="flex flex-wrap items-center gap-1.5 min-w-0"
          >
            {variables.map((v) => (
              <div
                key={v.name}
                data-testid={`stage-var-${v.name}`}
                data-var-value={formatVarValue(v)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 text-white px-2.5 py-1 shadow-sm border border-slate-700"
              >
                <span className="text-[10px] sm:text-xs font-bold text-amber-200 truncate max-w-[110px]">
                  {v.label}
                </span>
                <span className="text-sm sm:text-base font-black tabular-nums leading-none">
                  {formatVarValue(v)}
                  {v.unit ? <span className="text-[10px] font-bold ml-0.5">{v.unit}</span> : null}
                </span>
              </div>
            ))}
          </div>
        )}
        {computed.length > 0 && (
          <div
            data-testid="stage-computed"
            className="flex flex-wrap items-center gap-1 min-w-0"
          >
            {computed.map((c) => (
              <div
                key={c.blockId}
                data-computed-block-id={c.blockId}
                className="inline-flex items-center gap-1 rounded-lg bg-white border border-slate-300 px-2 py-0.5 text-[10px] sm:text-[11px] font-bold text-slate-800 shadow-sm"
              >
                <span className="text-indigo-600">{c.label}:</span>
                <span className="tabular-nums">{c.valueText}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default StageCanvas;

import { CharacterAction, CharacterDirection, CharacterState } from '../../../lib/assets';
import { BackgroundName } from '@ngochoinct/ui-builder/react';
import type { PixelStageDefinition } from './presets/pixelStages';

export interface SpriteState {
  x: number; // -7 to +7 (or relative unit from spawn)
  y: number; // -5 to +5 (or relative unit from spawn)
  direction: number; // 0=up, 90=right, 180=down, 270/-90=left
  size: number; // Percentage, 100 is default
  visible: boolean;
  costume?: 'monkey' | 'cat' | 'robot' | 'spaceship';
  speechBubble: {
    text: string;
    type?: 'say' | 'think' | 'error' | 'warning';
  } | null;

  // World System & Animation State
  worldX?: number; // Absolute World X in pixels (0 to 30 * 32 = 960)
  worldY?: number; // Absolute World Y in pixels (0 to 20 * 32 = 640)
  animState?: CharacterState; // 'IDLE' | 'WALK' | 'CELEBRATE'
  facing?: CharacterDirection; // 'UP' | 'DOWN' | 'LEFT' | 'RIGHT'
  frameIndex?: number;
}

export type MapMode = 'empty' | 'natural' | 'backdrop';

export type TileCode = 'G' | 'D' | 'W' | 'B';

export type ObstacleItem = {
  row: number;
  col: number;
  name: string;
  size: number;
  offsetX?: number;
  offsetY?: number;
};

export interface MapPreset {
  id: number;
  name: string;
  icon: string;
  backgroundName: BackgroundName;
  matrix: number[][];
  layout: TileCode[][];
  decorations: ObstacleItem[];
}

export interface ScratchStageProps {
  sprite: SpriteState;
  isRunning: boolean;
  onRun: () => void;
  onStop: () => void;
  onReset: () => void;
  onSpriteClick?: () => void;
  onCelebrate?: () => void;
  onSpritePositionChange?: (x: number, y: number, worldX?: number, worldY?: number) => void;
  showGrid?: boolean;
  onToggleGrid?: () => void;
  mapMode?: MapMode;
  onMapModeChange?: (mode: MapMode) => void;
  presetIndex?: number;
  onSelectPreset?: (index: number) => void;
  selectedStageId?: string;
  onSelectStageId?: (stageId: string) => void;
  selectedBackground?: BackgroundName;
  onSelectBackground?: (bg: BackgroundName) => void;
  onSelectStage?: (stage: PixelStageDefinition) => void;
  decorations?: ObstacleItem[];
  toastMessage?: string | null;
  triggerCelebrate?: number;
  triggerCollision?: number;
  compact?: boolean;
}

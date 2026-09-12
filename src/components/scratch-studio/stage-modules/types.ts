export interface SpriteState {
  x: number; // -7 to +7 (or -240 to +240 in raw Scratch px)
  y: number; // -5 to +5 (or -180 to +180 in raw Scratch px)
  direction: number; // 0=up, 90=right, 180=down, 270/-90=left
  size: number; // Percentage, 100 is default
  visible: boolean;
  speechBubble: {
    text: string;
    type?: 'say' | 'think';
  } | null;
}

export type MapMode = 'empty' | 'natural';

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
  showGrid?: boolean;
  onToggleGrid?: () => void;
  mapMode?: MapMode;
  onMapModeChange?: (mode: MapMode) => void;
  presetIndex?: number;
  onSelectPreset?: (index: number) => void;
  decorations?: ObstacleItem[];
  toastMessage?: string | null;
}

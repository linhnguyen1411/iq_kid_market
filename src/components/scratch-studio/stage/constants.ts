import { TileCode } from './types';

export const STAGE_WIDTH = 480;
export const STAGE_HEIGHT = 360;

// ─── Tile Map Layout (50 cols x 40 rows = 1600x1280 World using 32px tiles) ───────────
export const WORLD_COLS = 50;
export const WORLD_ROWS = 40;
export const VISIBLE_COLS = 15;
export const VISIBLE_ROWS = 11;
export const COLS = VISIBLE_COLS;
export const ROWS = VISIBLE_ROWS;
export const TILE_SIZE = 32;

// Spawn Point is World (0,0) -> Grid (Row 20, Col 25)
export const SPAWN_WORLD_ROW = 20;
export const SPAWN_WORLD_COL = 25;

export const EMPTY_LAYOUT: TileCode[][] = Array.from({ length: WORLD_ROWS }, () => Array(WORLD_COLS).fill('G'));

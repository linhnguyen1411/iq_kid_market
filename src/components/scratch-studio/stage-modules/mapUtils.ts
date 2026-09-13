import { TileCode, ObstacleItem, MapMode } from './types';
import { WORLD_COLS, WORLD_ROWS, SPAWN_WORLD_ROW, SPAWN_WORLD_COL } from './constants';

// ── Helper Generator Cho Ma Trận Địa Hình ──
export function createMapMatrix(config: {
  waterCells?: [number, number][];
  pathCells?: [number, number][];
  bridgeCells?: [number, number][];
}): number[][] {
  const matrix: number[][] = Array.from({ length: WORLD_ROWS }, () => Array(WORLD_COLS).fill(0));

  config.waterCells?.forEach(([r, c]) => {
    if (r >= 0 && r < WORLD_ROWS && c >= 0 && c < WORLD_COLS) matrix[r][c] = 2;
  });

  config.pathCells?.forEach(([r, c]) => {
    if (r >= 0 && r < WORLD_ROWS && c >= 0 && c < WORLD_COLS) matrix[r][c] = 4;
  });

  config.bridgeCells?.forEach(([r, c]) => {
    if (r >= 0 && r < WORLD_ROWS && c >= 0 && c < WORLD_COLS) matrix[r][c] = 5;
  });

  return matrix;
}

export function matrixToLayout(matrix: number[][]): TileCode[][] {
  return matrix.map((row) =>
    row.map((code) => {
      if (code === 2) return 'W';
      if (code === 5) return 'B';
      if (code === 4) return 'D';
      return 'G';
    })
  );
}

// Autotiling Neighbor Helper 8 Hướng
export function getNeighbors(
  row: number,
  col: number,
  targetType: TileCode,
  layout: TileCode[][]
): boolean[] {
  const dirs = [
    [-1, -1], [-1, 0], [-1, 1],
    [0, -1],          [0, 1],
    [1, -1],  [1, 0],  [1, 1]
  ];
  return dirs.map(([dr, dc]) => {
    const r = row + dr;
    const c = col + dc;
    if (r < 0 || r >= WORLD_ROWS || c < 0 || c >= WORLD_COLS) return true;
    return layout[r][c] === targetType;
  });
}

// ── Kiểm tra va chạm Tile (Collision Matrix Antigravity Spec) ──
export function checkTileCollision(
  gridX: number,
  gridY: number,
  mapMode: MapMode = 'natural',
  customDecorations: ObstacleItem[] = [],
  customLayout?: TileCode[][]
): { blocked: boolean; obstacleName?: string } {
  // 1. Ở chế độ Backdrop / Empty: Sân phẳng tự do để học lập trình Scratch, tuyệt đối KHÔNG CÓ TƯỜNG hay vật cản!
  if (mapMode === 'empty' || mapMode === 'backdrop') {
    return { blocked: false };
  }

  const roundedX = Math.round(gridX);
  const roundedY = Math.round(gridY);

  const mapRow = SPAWN_WORLD_ROW - roundedY;
  const mapCol = SPAWN_WORLD_COL + roundedX;

  // 2. Va chạm Rìa Thế Giới (30 cols x 20 rows) - chỉ áp dụng cho Natural map khi chạm mép ngoài cùng
  if (mapRow <= 0 || mapRow >= WORLD_ROWS - 1 || mapCol <= 0 || mapCol >= WORLD_COLS - 1) {
    return { blocked: true, obstacleName: 'rìa thế giới 🧱' };
  }


  if (customLayout) {
    const terrain = customLayout[mapRow]?.[mapCol];
    // 3. Va chạm Nước (Nước bị chặn, Cầu 'B' đi qua bình thường)
    if (terrain === 'W') {
      return { blocked: true, obstacleName: 'dòng nước 🌊' };
    }
  }

  // 3. Va chạm Chướng ngại vật (Tree Base, Stones, Stumps, Fences)
  for (const dec of customDecorations) {
    if (dec.row === mapRow && dec.col === mapCol) {
      if (dec.name.includes('tree')) {
        return { blocked: true, obstacleName: 'cây 🌲' };
      }
      if (dec.name.includes('stone')) {
        return { blocked: true, obstacleName: 'hòn đá 🪨' };
      }
      if (dec.name.includes('stump')) {
        return { blocked: true, obstacleName: 'gốc cây 🪵' };
      }
      if (dec.name.includes('fence')) {
        return { blocked: true, obstacleName: 'hàng rào 🪵' };
      }
    }
  }

  return { blocked: false };
}

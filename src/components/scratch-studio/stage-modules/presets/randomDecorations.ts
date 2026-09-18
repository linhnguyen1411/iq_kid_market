import { ObstacleItem, TileCode } from '../types';
import { WORLD_COLS, WORLD_ROWS, SPAWN_WORLD_ROW, SPAWN_WORLD_COL } from '../constants';
import { MAP_LAYOUT } from './index';

export function generateRandomNaturalDecorations(): ObstacleItem[] {
  const result: ObstacleItem[] = [];
  const occupied = new Set<string>();

  const isOccupied = (r: number, c: number) => occupied.has(`${r},${c}`);
  const markOccupied = (r: number, c: number) => occupied.add(`${r},${c}`);

  const distanceToWater = (r: number, c: number): number => {
    let minDist = 99;
    for (let wr = 0; wr < WORLD_ROWS; wr++) {
      for (let wc = 0; wc < WORLD_COLS; wc++) {
        if (MAP_LAYOUT[wr][wc] === 'W') {
          const d = Math.max(Math.abs(r - wr), Math.abs(c - wc));
          if (d < minDist) minDist = d;
        }
      }
    }
    return minDist;
  };

  const treePool = ['obj-tree-48x48-01', 'obj-tree-48x48-02', 'obj-tree-002', 'obj-tree-006', 'obj-tree-07'];
  const stonePool = ['obj-stone-015', 'obj-stone-028', 'obj-stone-005', 'obj-stone-011', 'obj-stone-003'];
  const flowerPool = ['obj-flower-02', 'obj-flower-87', 'obj-flower-83', 'obj-flower-84', 'obj-flower-88', 'obj-flower-86'];
  const grassPool = ['obj-grass-03', 'obj-grass-07', 'obj-grass-10', 'obj-grass-81', 'obj-grass-84'];
  const mushroomPool = ['obj-mushroom-05', 'obj-mushroom-83', 'obj-mushroom-09'];
  const stumpPool = ['obj-stump-01', 'obj-stump-02'];

  const randChoice = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  // 1. SINH CỤM RỪNG RẬM (Forest Clusters - 12 Anchors phủ đều bản đồ)
  const clusterAnchors = [
    { anchorR: 3, anchorC: 4, maxTrees: 9 },    // Tây Bắc Sâu
    { anchorR: 7, anchorC: 12, maxTrees: 8 },   // Tây Bắc Giữa
    { anchorR: 15, anchorC: 17, maxTrees: 8 },  // Tây Bắc Cận Spawn
    { anchorR: 3, anchorC: 44, maxTrees: 9 },   // Đông Bắc Sâu
    { anchorR: 7, anchorC: 36, maxTrees: 8 },   // Đông Bắc Giữa
    { anchorR: 15, anchorC: 33, maxTrees: 8 },  // Đông Bắc Cận Spawn
    { anchorR: 35, anchorC: 4, maxTrees: 9 },   // Tây Nam Sâu
    { anchorR: 29, anchorC: 12, maxTrees: 8 },  // Tây Nam Giữa
    { anchorR: 25, anchorC: 17, maxTrees: 8 },  // Tây Nam Cận Spawn
    { anchorR: 35, anchorC: 44, maxTrees: 9 },  // Đông Nam Sâu
    { anchorR: 29, anchorC: 36, maxTrees: 8 },  // Đông Nam Giữa
    { anchorR: 25, anchorC: 33, maxTrees: 8 },  // Đông Nam Cận Spawn
  ];

  clusterAnchors.forEach(({ anchorR, anchorC, maxTrees }) => {
    let placedTrees = 0;
    let lastTreeName = '';
    let repeatCount = 0;

    for (let dr = -3; dr <= 3 && placedTrees < maxTrees; dr++) {
      for (let dc = -3; dc <= 3 && placedTrees < maxTrees; dc++) {
        const r = anchorR + dr;
        const c = anchorC + dc;

        if (r < 0 || r >= WORLD_ROWS || c < 0 || c >= WORLD_COLS) continue;
        if (isOccupied(r, c)) continue;

        const terrain = MAP_LAYOUT[r][c];
        if (terrain !== 'G') continue;

        if (distanceToWater(r, c) <= 1) continue;

        // Bảo vệ Quảng trường Spawn (bán kính 3 ô xung quanh Row 20, Col 25)
        if (Math.abs(r - SPAWN_WORLD_ROW) <= 3 && Math.abs(c - SPAWN_WORLD_COL) <= 3) continue;

        const distToAnchor = Math.sqrt(dr * dr + dc * dc);
        const chance = distToAnchor <= 1.2 ? 0.95 : distToAnchor <= 2.2 ? 0.70 : 0.35;

        if (Math.random() < chance) {
          let treeName = randChoice(treePool);
          if (treeName === lastTreeName) {
            repeatCount++;
            if (repeatCount >= 3) {
              treeName = treePool.find((t) => t !== lastTreeName) || 'obj-tree-07';
              repeatCount = 1;
            }
          } else {
            repeatCount = 1;
          }
          lastTreeName = treeName;

          result.push({
            row: r,
            col: c,
            name: treeName,
            size: 96,
            offsetX: -32,
            offsetY: -64,
          });
          markOccupied(r, c);
          placedTrees++;
        }
      }
    }
  });

  // 2. SINH VÙNG CHUYỂN TIẾP MÉP NƯỚC (Buffer Zone)
  for (let r = 0; r < WORLD_ROWS; r++) {
    for (let c = 0; c < WORLD_COLS; c++) {
      if (isOccupied(r, c)) continue;
      if (MAP_LAYOUT[r][c] !== 'G') continue;

      const dWater = distanceToWater(r, c);
      if (dWater >= 1 && dWater <= 2) {
        const rand = Math.random();
        if (rand < 0.35) {
          result.push({ row: r, col: c, name: randChoice(grassPool), size: 24, offsetX: 4, offsetY: 8 });
          markOccupied(r, c);
        } else if (rand < 0.55) {
          result.push({ row: r, col: c, name: randChoice(flowerPool), size: 24, offsetX: 6, offsetY: 8 });
          markOccupied(r, c);
        } else if (rand < 0.75) {
          result.push({ row: r, col: c, name: randChoice(stonePool), size: 20, offsetX: 8, offsetY: 10 });
          markOccupied(r, c);
        } else if (rand < 0.85) {
          result.push({ row: r, col: c, name: randChoice(mushroomPool), size: 24, offsetX: 8, offsetY: 8 });
          markOccupied(r, c);
        }
      }
    }
  }

  // 3. SINH TRANG TRÍ CÁNH ĐỒNG & ĐÁ RẢI RÁC (Open Field & Rock Density)
  for (let r = 0; r < WORLD_ROWS; r++) {
    for (let c = 0; c < WORLD_COLS; c++) {
      if (isOccupied(r, c)) continue;
      if (MAP_LAYOUT[r][c] !== 'G') continue;

      if (Math.abs(r - SPAWN_WORLD_ROW) <= 1 && Math.abs(c - SPAWN_WORLD_COL) <= 1) continue;

      const rand = Math.random();
      if (rand < 0.12) {
        result.push({ row: r, col: c, name: randChoice(flowerPool), size: 24, offsetX: 4 + Math.floor(Math.random() * 6), offsetY: 6 + Math.floor(Math.random() * 6) });
        markOccupied(r, c);
      } else if (rand < 0.34) {
        result.push({ row: r, col: c, name: randChoice(grassPool), size: 24, offsetX: 4 + Math.floor(Math.random() * 6), offsetY: 6 + Math.floor(Math.random() * 6) });
        markOccupied(r, c);
      } else if (rand < 0.42) {
        result.push({ row: r, col: c, name: randChoice(stonePool), size: 20, offsetX: 6 + Math.floor(Math.random() * 6), offsetY: 8 + Math.floor(Math.random() * 6) });
        markOccupied(r, c);
      } else if (rand < 0.48) {
        const itemPool = [...mushroomPool, ...stumpPool];
        result.push({ row: r, col: c, name: randChoice(itemPool), size: 24, offsetX: 4, offsetY: 4 });
        markOccupied(r, c);
      }
    }
  }

  return validateAndSanitizeDecorations(result);
}

// ── Hàm Kiểm Định & Sửa Lỗi Tự Động (Validation Pipeline 50x40) ──
function validateAndSanitizeDecorations(decs: ObstacleItem[]): ObstacleItem[] {
  return decs.filter((dec) => {
    const terrain = MAP_LAYOUT[dec.row][dec.col];
    const isTree = dec.name.includes('tree');

    // Rule 1: Không được nằm trên đường đi hoặc nước
    if (terrain === 'D' || terrain === 'B' || terrain === 'W') return false;

    // Rule 2: Cây không nằm sát mép nước (Minimum distance >= 1)
    if (isTree) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = dec.row + dr;
          const nc = dec.col + dc;
          if (nr >= 0 && nr < WORLD_ROWS && nc >= 0 && nc < WORLD_COLS) {
            if (MAP_LAYOUT[nr][nc] === 'W') return false;
          }
        }
      }
    }

    // Rule 3: Tuyệt đối không có chướng ngại vật (cây, đá, gốc cây) tại Quảng trường Spawn (bán kính 3 ô xung quanh Row 20, Col 25)
    if (Math.abs(dec.row - SPAWN_WORLD_ROW) <= 3 && Math.abs(dec.col - SPAWN_WORLD_COL) <= 3) {
      if (isTree || dec.name.includes('stone') || dec.name.includes('stump')) return false;
    }

    return true;
  });
}

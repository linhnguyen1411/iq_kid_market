import { ObstacleItem } from '../types';
import { createMapMatrix } from '../mapUtils';

// ── 1. Địa hình Hồ Nước & Đường Đi (World 50 cols x 40 rows) ──
const waterP1: [number, number][] = [];
const pondP1: { r: number; cols: number[] }[] = [
  { r: 4,  cols: [37, 38, 39, 40, 41] },
  { r: 5,  cols: [35, 36, 37, 38, 39, 40, 41, 42] },
  { r: 6,  cols: [34, 35, 36, 37, 38, 39, 40, 41, 42, 43] },
  { r: 7,  cols: [34, 35, 36, 37, 38, 39] },
  { r: 8,  cols: [34, 35, 36, 37, 38, 39] },
  { r: 9,  cols: [35, 36, 37, 38, 39, 40, 41, 42] },
  { r: 10, cols: [36, 37, 38, 39, 40, 41, 42, 43] },
  { r: 11, cols: [37, 38, 39, 40, 41, 42] },
  { r: 12, cols: [38, 39, 40, 41] },
];
pondP1.forEach(({ r, cols }) => cols.forEach((c) => waterP1.push([r, c])));

const pathP1: [number, number][] = [];
// Đường trục ngang & dọc giao nhau tại Tâm Spawn (Row 20, Col 25)
for (let c = 1; c <= 48; c++) { pathP1.push([19, c]); pathP1.push([20, c]); }
for (let r = 0; r <= 39; r++) { pathP1.push([r, 24]); pathP1.push([r, 25]); }

const zigzagP1: [number, number][] = [
  [18, 26], [17, 27], [16, 28], [15, 29], [14, 30], [13, 31],
  [12, 32], [11, 33], [10, 34], [9, 35], [8, 36], [7, 36]
];
zigzagP1.forEach(([r, c]) => { pathP1.push([r, c]); pathP1.push([r, c+1]); });

const swBranchP1: [number, number][] = [
  [21, 23], [22, 22], [23, 21], [24, 21], [25, 20], [26, 20], [27, 21], [28, 22]
];
swBranchP1.forEach(([r, c]) => { pathP1.push([r, c]); pathP1.push([r, c+1]); });

const bridgeP1: [number, number][] = [[7, 39], [7, 40], [8, 39], [8, 40]];
const MATRIX_PRESET_1 = createMapMatrix({ waterCells: waterP1, pathCells: pathP1, bridgeCells: bridgeP1 });

// Tập hợp các ô đường đi và nước để tránh đặt vật cản đá / gốc cây lên đó
const blockedCells = new Set<string>();
pathP1.forEach(([r, c]) => blockedCells.add(`${r},${c}`));
waterP1.forEach(([r, c]) => blockedCells.add(`${r},${c}`));
// Vùng bảo vệ Spawn 3x3 (Row 19..21, Col 24..26)
for (let r = 19; r <= 21; r++) {
  for (let c = 24; c <= 26; c++) {
    blockedCells.add(`${r},${c}`);
  }
}

// ── 2. Đồ trang trí Cánh Đồng Hoa Xuân ──────────────────────────────────────
const DECORATIONS_PRESET_1: ObstacleItem[] = [
  // ── [RÌA THẾ GIỚI: CÂY BAO QUANH BIÊN (World Border Trees)] ──
  // Hàng Bắc (Row 1)
  { row: 1, col: 1,  name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 4,  name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 7,  name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 10, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 13, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 16, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 19, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 21, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 28, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 31, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 34, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 37, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 40, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 43, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 46, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 1, col: 48, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },

  // Hàng Nam (Row 38)
  { row: 38, col: 1,  name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 4,  name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 7,  name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 10, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 13, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 16, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 19, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 21, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 28, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 31, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 34, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 37, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 40, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 43, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 46, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 38, col: 48, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },

  // Cột Tây (Col 1)
  { row: 4,  col: 1, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 7,  col: 1, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 10, col: 1, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 13, col: 1, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 16, col: 1, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 23, col: 1, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 26, col: 1, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 29, col: 1, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 32, col: 1, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 35, col: 1, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },

  // Cột Đông (Col 48)
  { row: 4,  col: 48, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 7,  col: 48, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 10, col: 48, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 13, col: 48, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 16, col: 48, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 23, col: 48, name: 'obj-tree-07',       size: 96, offsetX: -32, offsetY: -64 },
  { row: 26, col: 48, name: 'obj-tree-48x48-01', size: 96, offsetX: -32, offsetY: -64 },
  { row: 29, col: 48, name: 'obj-tree-48x48-02', size: 96, offsetX: -32, offsetY: -64 },
  { row: 32, col: 48, name: 'obj-tree-002',      size: 96, offsetX: -32, offsetY: -64 },
  { row: 35, col: 48, name: 'obj-tree-006',      size: 96, offsetX: -32, offsetY: -64 },

  // ── [CÁC GỐC CÂY (STUMPS) RẢI RÁC TỰ NHIÊN TRÊN ĐỒNG CỎ] ──
  { row: 4,  col: 6,  name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 6,  col: 15, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 9,  col: 8,  name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 12, col: 19, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 15, col: 5,  name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 17, col: 14, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 4,  col: 28, name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 6,  col: 44, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 13, col: 33, name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 16, col: 42, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 23, col: 7,  name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 26, col: 17, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 29, col: 6,  name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 33, col: 12, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 35, col: 19, name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 23, col: 36, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 27, col: 42, name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 30, col: 31, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },
  { row: 34, col: 37, name: 'obj-stump-01', size: 28, offsetX: 4, offsetY: 4 },
  { row: 36, col: 29, name: 'obj-stump-02', size: 28, offsetX: 4, offsetY: 4 },

  // ── [CÁC KHỐI ĐÁ TỰ NHIÊN (STONES & ROCKS) VEN BỜ HỒ & ĐỒNG HOA] ──
  { row: 5,  col: 34, name: 'obj-stone-015', size: 22, offsetX: 6, offsetY: 10 },
  { row: 7,  col: 33, name: 'obj-stone-028', size: 22, offsetX: 6, offsetY: 10 },
  { row: 9,  col: 34, name: 'obj-stone-005', size: 22, offsetX: 6, offsetY: 10 },
  { row: 11, col: 36, name: 'obj-stone-011', size: 22, offsetX: 6, offsetY: 10 },
  { row: 13, col: 38, name: 'obj-stone-003', size: 22, offsetX: 6, offsetY: 10 },
  { row: 5,  col: 43, name: 'obj-stone-028', size: 22, offsetX: 6, offsetY: 10 },
  { row: 9,  col: 43, name: 'obj-stone-015', size: 22, offsetX: 6, offsetY: 10 },
  { row: 12, col: 42, name: 'obj-stone-005', size: 22, offsetX: 6, offsetY: 10 },
  { row: 5,  col: 12, name: 'obj-stone-011', size: 22, offsetX: 6, offsetY: 10 },
  { row: 8,  col: 4,  name: 'obj-stone-003', size: 22, offsetX: 6, offsetY: 10 },
  { row: 10, col: 17, name: 'obj-stone-015', size: 22, offsetX: 6, offsetY: 10 },
  { row: 14, col: 9,  name: 'obj-stone-028', size: 22, offsetX: 6, offsetY: 10 },
  { row: 17, col: 19, name: 'obj-stone-005', size: 22, offsetX: 6, offsetY: 10 },
  { row: 24, col: 14, name: 'obj-stone-011', size: 22, offsetX: 6, offsetY: 10 },
  { row: 28, col: 9,  name: 'obj-stone-003', size: 22, offsetX: 6, offsetY: 10 },
  { row: 31, col: 17, name: 'obj-stone-015', size: 22, offsetX: 6, offsetY: 10 },
  { row: 35, col: 7,  name: 'obj-stone-028', size: 22, offsetX: 6, offsetY: 10 },
  { row: 24, col: 30, name: 'obj-stone-005', size: 22, offsetX: 6, offsetY: 10 },
  { row: 27, col: 35, name: 'obj-stone-011', size: 22, offsetX: 6, offsetY: 10 },
  { row: 31, col: 41, name: 'obj-stone-003', size: 22, offsetX: 6, offsetY: 10 },
  { row: 35, col: 32, name: 'obj-stone-015', size: 22, offsetX: 6, offsetY: 10 },
  { row: 36, col: 44, name: 'obj-stone-028', size: 22, offsetX: 6, offsetY: 10 },

  // Nấm xinh xắn ven đá và gốc cây
  { row: 4,  col: 7,  name: 'obj-mushroom-05', size: 24, offsetX: 4, offsetY: 4 },
  { row: 6,  col: 16, name: 'obj-mushroom-83', size: 24, offsetX: 4, offsetY: 4 },
  { row: 12, col: 20, name: 'obj-mushroom-09', size: 24, offsetX: 4, offsetY: 4 },
  { row: 26, col: 18, name: 'obj-mushroom-05', size: 24, offsetX: 4, offsetY: 4 },
  { row: 30, col: 32, name: 'obj-mushroom-83', size: 24, offsetX: 4, offsetY: 4 },
  { row: 34, col: 38, name: 'obj-mushroom-09', size: 24, offsetX: 4, offsetY: 4 },

  // ── [BIỂN HOA XUÂN DÀY ĐẶC (DENSE SPRING FLOWER CARPET)] ──
  // 🌸 VÙNG TÂY BẮC (North-West: Rows 3..18, Cols 3..23)
  { row: 3,  col: 3,  name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 8 },
  { row: 3,  col: 5,  name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },
  { row: 3,  col: 7,  name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 9 },
  { row: 3,  col: 9,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 7 },
  { row: 3,  col: 11, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },
  { row: 3,  col: 14, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },
  { row: 3,  col: 17, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },
  { row: 3,  col: 20, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 6 },
  { row: 3,  col: 22, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 8 },

  { row: 4,  col: 4,  name: 'obj-flower-84', size: 24, offsetX: 3, offsetY: 7 },
  { row: 4,  col: 8,  name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 9 },
  { row: 4,  col: 10, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 6 },
  { row: 4,  col: 13, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 8 },
  { row: 4,  col: 16, name: 'obj-flower-09', size: 24, offsetX: 5, offsetY: 7 },
  { row: 4,  col: 19, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 9 },
  { row: 4,  col: 21, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },

  { row: 5,  col: 3,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 8 },
  { row: 5,  col: 6,  name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 7 },
  { row: 5,  col: 9,  name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 9 },
  { row: 5,  col: 14, name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 6 },
  { row: 5,  col: 17, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 8 },
  { row: 5,  col: 20, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 7 },
  { row: 5,  col: 22, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 9 },

  { row: 6,  col: 5,  name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 8 },
  { row: 6,  col: 8,  name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 6 },
  { row: 6,  col: 11, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 9 },
  { row: 6,  col: 13, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 7 },
  { row: 6,  col: 17, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 8 },
  { row: 6,  col: 20, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 6 },

  { row: 7,  col: 3,  name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 7 },
  { row: 7,  col: 6,  name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 9 },
  { row: 7,  col: 9,  name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 6 },
  { row: 7,  col: 12, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 8 },
  { row: 7,  col: 15, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 7 },
  { row: 7,  col: 18, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 9 },
  { row: 7,  col: 21, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 6 },

  { row: 8,  col: 5,  name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 8 },
  { row: 8,  col: 7,  name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 6 },
  { row: 8,  col: 10, name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 9 },
  { row: 8,  col: 13, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 7 },
  { row: 8,  col: 16, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 8 },
  { row: 8,  col: 19, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 6 },
  { row: 8,  col: 22, name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 9 },

  { row: 9,  col: 3,  name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },
  { row: 9,  col: 6,  name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 6 },
  { row: 9,  col: 11, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 9 },
  { row: 9,  col: 14, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 7 },
  { row: 9,  col: 18, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 8 },
  { row: 9,  col: 21, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 6 },

  { row: 10, col: 4,  name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 7 },
  { row: 10, col: 7,  name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 9 },
  { row: 10, col: 9,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 6 },
  { row: 10, col: 13, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },
  { row: 10, col: 15, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },
  { row: 10, col: 20, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 9 },
  { row: 10, col: 22, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 6 },

  { row: 11, col: 3,  name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 8 },
  { row: 11, col: 6,  name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 7 },
  { row: 11, col: 8,  name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 9 },
  { row: 11, col: 11, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 6 },
  { row: 11, col: 16, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 8 },
  { row: 11, col: 18, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 7 },
  { row: 11, col: 21, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 9 },

  { row: 12, col: 4,  name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 6 },
  { row: 12, col: 7,  name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 8 },
  { row: 12, col: 10, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 7 },
  { row: 12, col: 13, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 9 },
  { row: 12, col: 15, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 6 },
  { row: 12, col: 17, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 8 },
  { row: 12, col: 22, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },

  { row: 13, col: 3,  name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 9 },
  { row: 13, col: 6,  name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 6 },
  { row: 13, col: 9,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 8 },
  { row: 13, col: 12, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 7 },
  { row: 13, col: 16, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 9 },
  { row: 13, col: 18, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 6 },
  { row: 13, col: 20, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 8 },

  { row: 14, col: 4,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 7 },
  { row: 14, col: 7,  name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 9 },
  { row: 14, col: 11, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 6 },
  { row: 14, col: 14, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 8 },
  { row: 14, col: 17, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 7 },
  { row: 14, col: 21, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 9 },

  { row: 15, col: 3,  name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 6 },
  { row: 15, col: 7,  name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 8 },
  { row: 15, col: 10, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 7 },
  { row: 15, col: 13, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 9 },
  { row: 15, col: 16, name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 6 },
  { row: 15, col: 19, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 8 },
  { row: 15, col: 22, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },

  { row: 16, col: 4,  name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 16, col: 8,  name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 6 },
  { row: 16, col: 11, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 9 },
  { row: 16, col: 15, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 7 },
  { row: 16, col: 18, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 8 },
  { row: 16, col: 21, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 6 },

  { row: 17, col: 3,  name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 7 },
  { row: 17, col: 6,  name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 9 },
  { row: 17, col: 9,  name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 6 },
  { row: 17, col: 12, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 17, col: 16, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 7 },
  { row: 17, col: 20, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 9 },

  { row: 18, col: 4,  name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 8 },
  { row: 18, col: 8,  name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 6 },
  { row: 18, col: 11, name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 9 },
  { row: 18, col: 15, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 7 },
  { row: 18, col: 18, name: 'obj-flower-87', size: 24, offsetX: 4, offsetY: 8 },
  { row: 18, col: 22, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 6 },

  // 🌸 VÙNG ĐÔNG BẮC (North-East quanh Hồ Nước: Rows 3..18, Cols 27..47)
  { row: 3,  col: 27, name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 8 },
  { row: 3,  col: 30, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },
  { row: 3,  col: 33, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 9 },
  { row: 3,  col: 36, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 7 },
  { row: 3,  col: 39, name: 'obj-flower-84', size: 24, offsetX: 3, offsetY: 8 },
  { row: 3,  col: 42, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },
  { row: 3,  col: 45, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },
  { row: 3,  col: 47, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 6 },

  { row: 4,  col: 29, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 7 },
  { row: 4,  col: 32, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 9 },
  { row: 4,  col: 35, name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 6 },
  { row: 4,  col: 44, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 8 },
  { row: 4,  col: 46, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 7 },

  { row: 5,  col: 27, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 8 },
  { row: 5,  col: 30, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 6 },
  { row: 5,  col: 32, name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 9 },
  { row: 5,  col: 45, name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 7 },
  { row: 5,  col: 47, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 8 },

  { row: 6,  col: 28, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 7 },
  { row: 6,  col: 31, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 9 },
  { row: 6,  col: 46, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },

  { row: 7,  col: 27, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 8 },
  { row: 7,  col: 30, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 7 },
  { row: 7,  col: 33, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 9 },
  { row: 7,  col: 42, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 6 },
  { row: 7,  col: 45, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 8 },
  { row: 7,  col: 47, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },

  { row: 8,  col: 28, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 9 },
  { row: 8,  col: 31, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 6 },
  { row: 8,  col: 43, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 8 },
  { row: 8,  col: 46, name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 7 },

  { row: 9,  col: 27, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 8 },
  { row: 9,  col: 30, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },
  { row: 9,  col: 33, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 9 },
  { row: 9,  col: 44, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 7 },
  { row: 9,  col: 47, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },

  { row: 10, col: 28, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 7 },
  { row: 10, col: 31, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 9 },
  { row: 10, col: 45, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },

  { row: 11, col: 27, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 8 },
  { row: 11, col: 30, name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 7 },
  { row: 11, col: 33, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 9 },
  { row: 11, col: 44, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 6 },
  { row: 11, col: 46, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 8 },

  { row: 12, col: 28, name: 'obj-flower-87', size: 24, offsetX: 4, offsetY: 8 },
  { row: 12, col: 31, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 6 },
  { row: 12, col: 44, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 9 },
  { row: 12, col: 47, name: 'obj-flower-09', size: 24, offsetX: 5, offsetY: 7 },

  { row: 13, col: 27, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 9 },
  { row: 13, col: 30, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 7 },
  { row: 13, col: 36, name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 8 },
  { row: 13, col: 41, name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 6 },
  { row: 13, col: 45, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 9 },

  { row: 14, col: 28, name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 8 },
  { row: 14, col: 32, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 6 },
  { row: 14, col: 36, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 9 },
  { row: 14, col: 40, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 7 },
  { row: 14, col: 44, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 14, col: 47, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 6 },

  { row: 15, col: 27, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 7 },
  { row: 15, col: 31, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 9 },
  { row: 15, col: 35, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 6 },
  { row: 15, col: 39, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 8 },
  { row: 15, col: 43, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 7 },
  { row: 15, col: 46, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },

  { row: 16, col: 29, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 8 },
  { row: 16, col: 33, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },
  { row: 16, col: 37, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 9 },
  { row: 16, col: 41, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 7 },
  { row: 16, col: 45, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 8 },
  { row: 16, col: 47, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },

  { row: 17, col: 28, name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 9 },
  { row: 17, col: 31, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 7 },
  { row: 17, col: 35, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 8 },
  { row: 17, col: 39, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 6 },
  { row: 17, col: 43, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 9 },
  { row: 17, col: 46, name: 'obj-flower-87', size: 24, offsetX: 4, offsetY: 7 },

  { row: 18, col: 27, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 8 },
  { row: 18, col: 30, name: 'obj-flower-84', size: 24, offsetX: 3, offsetY: 6 },
  { row: 18, col: 34, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 9 },
  { row: 18, col: 38, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 7 },
  { row: 18, col: 42, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 8 },
  { row: 18, col: 45, name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 6 },
  { row: 18, col: 47, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 9 },

  // 🌸 VÙNG TÂY NAM (South-West: Rows 22..37, Cols 3..23)
  { row: 22, col: 4,  name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 8 },
  { row: 22, col: 6,  name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },
  { row: 22, col: 9,  name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 9 },
  { row: 22, col: 12, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 7 },
  { row: 22, col: 15, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },
  { row: 22, col: 18, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },
  { row: 22, col: 21, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },

  { row: 23, col: 3,  name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 7 },
  { row: 23, col: 5,  name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 9 },
  { row: 23, col: 9,  name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 6 },
  { row: 23, col: 12, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 8 },
  { row: 23, col: 16, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 7 },
  { row: 23, col: 19, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 9 },

  { row: 24, col: 4,  name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },
  { row: 24, col: 7,  name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 8 },
  { row: 24, col: 10, name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 7 },
  { row: 24, col: 13, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 9 },
  { row: 24, col: 17, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 6 },
  { row: 24, col: 22, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 8 },

  { row: 25, col: 3,  name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 9 },
  { row: 25, col: 6,  name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 7 },
  { row: 25, col: 9,  name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 8 },
  { row: 25, col: 13, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },
  { row: 25, col: 16, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 9 },
  { row: 25, col: 21, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 7 },

  { row: 26, col: 4,  name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 26, col: 7,  name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 6 },
  { row: 26, col: 10, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 9 },
  { row: 26, col: 14, name: 'obj-flower-84', size: 24, offsetX: 3, offsetY: 7 },
  { row: 26, col: 19, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 8 },
  { row: 26, col: 22, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 6 },

  { row: 27, col: 3,  name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 9 },
  { row: 27, col: 6,  name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 7 },
  { row: 27, col: 9,  name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 8 },
  { row: 27, col: 13, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 6 },
  { row: 27, col: 16, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 9 },
  { row: 27, col: 20, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 7 },

  { row: 28, col: 4,  name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 8 },
  { row: 28, col: 7,  name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 6 },
  { row: 28, col: 11, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 9 },
  { row: 28, col: 14, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 7 },
  { row: 28, col: 17, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 8 },
  { row: 28, col: 21, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 6 },

  { row: 29, col: 3,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 9 },
  { row: 29, col: 8,  name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 7 },
  { row: 29, col: 11, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 8 },
  { row: 29, col: 15, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 6 },
  { row: 29, col: 18, name: 'obj-flower-09', size: 24, offsetX: 5, offsetY: 9 },
  { row: 29, col: 22, name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 7 },

  { row: 30, col: 4,  name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 8 },
  { row: 30, col: 7,  name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 6 },
  { row: 30, col: 10, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 9 },
  { row: 30, col: 13, name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 7 },
  { row: 30, col: 16, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 8 },
  { row: 30, col: 20, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 6 },

  { row: 31, col: 3,  name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 9 },
  { row: 31, col: 6,  name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 7 },
  { row: 31, col: 9,  name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },
  { row: 31, col: 12, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 6 },
  { row: 31, col: 15, name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 9 },
  { row: 31, col: 19, name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 7 },
  { row: 31, col: 22, name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 8 },

  { row: 32, col: 4,  name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 7 },
  { row: 32, col: 7,  name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 9 },
  { row: 32, col: 10, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 6 },
  { row: 32, col: 14, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 8 },
  { row: 32, col: 17, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 7 },
  { row: 32, col: 21, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 9 },

  { row: 33, col: 3,  name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 6 },
  { row: 33, col: 6,  name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 8 },
  { row: 33, col: 9,  name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 7 },
  { row: 33, col: 14, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 9 },
  { row: 33, col: 17, name: 'obj-flower-09', size: 24, offsetX: 5, offsetY: 6 },
  { row: 33, col: 20, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 8 },
  { row: 33, col: 22, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 7 },

  { row: 34, col: 4,  name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 9 },
  { row: 34, col: 7,  name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 6 },
  { row: 34, col: 11, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 34, col: 14, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 7 },
  { row: 34, col: 16, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 9 },
  { row: 34, col: 19, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 6 },
  { row: 34, col: 21, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 8 },

  { row: 35, col: 3,  name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 7 },
  { row: 35, col: 5,  name: 'obj-flower-84', size: 24, offsetX: 3, offsetY: 9 },
  { row: 35, col: 9,  name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 6 },
  { row: 35, col: 12, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 8 },
  { row: 35, col: 15, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 7 },
  { row: 35, col: 18, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 9 },
  { row: 35, col: 22, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 6 },

  { row: 36, col: 4,  name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 36, col: 7,  name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 7 },
  { row: 36, col: 10, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 9 },
  { row: 36, col: 13, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 6 },
  { row: 36, col: 16, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 8 },
  { row: 36, col: 19, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 7 },
  { row: 36, col: 22, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 9 },

  // 🌸 VÙNG ĐÔNG NAM (South-East: Rows 22..37, Cols 27..47)
  { row: 22, col: 28, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 8 },
  { row: 22, col: 31, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },
  { row: 22, col: 34, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 9 },
  { row: 22, col: 37, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 7 },
  { row: 22, col: 40, name: 'obj-flower-84', size: 24, offsetX: 3, offsetY: 8 },
  { row: 22, col: 43, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 7 },
  { row: 22, col: 46, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },

  { row: 23, col: 29, name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 7 },
  { row: 23, col: 32, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 9 },
  { row: 23, col: 35, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 6 },
  { row: 23, col: 38, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 8 },
  { row: 23, col: 41, name: 'obj-flower-87', size: 24, offsetX: 5, offsetY: 7 },
  { row: 23, col: 45, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 9 },
  { row: 23, col: 47, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },

  { row: 24, col: 28, name: 'obj-flower-87', size: 24, offsetX: 4, offsetY: 8 },
  { row: 24, col: 31, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 6 },
  { row: 24, col: 34, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 9 },
  { row: 24, col: 37, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 7 },
  { row: 24, col: 40, name: 'obj-flower-83', size: 24, offsetX: 3, offsetY: 8 },
  { row: 24, col: 44, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 7 },
  { row: 24, col: 46, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },

  { row: 25, col: 29, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 7 },
  { row: 25, col: 32, name: 'obj-flower-86', size: 24, offsetX: 5, offsetY: 9 },
  { row: 25, col: 36, name: 'obj-flower-83', size: 24, offsetX: 2, offsetY: 6 },
  { row: 25, col: 39, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 8 },
  { row: 25, col: 42, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 7 },
  { row: 25, col: 45, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 9 },
  { row: 25, col: 47, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 6 },

  { row: 26, col: 28, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 8 },
  { row: 26, col: 31, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 6 },
  { row: 26, col: 34, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 9 },
  { row: 26, col: 38, name: 'obj-flower-09', size: 24, offsetX: 3, offsetY: 7 },
  { row: 26, col: 41, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 8 },
  { row: 26, col: 44, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 6 },
  { row: 26, col: 46, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 9 },

  { row: 27, col: 29, name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 8 },
  { row: 27, col: 32, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 6 },
  { row: 27, col: 36, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 9 },
  { row: 27, col: 39, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 7 },
  { row: 27, col: 43, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 8 },
  { row: 27, col: 45, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 7 },
  { row: 27, col: 47, name: 'obj-flower-09', size: 24, offsetX: 4, offsetY: 9 },

  { row: 28, col: 28, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 7 },
  { row: 28, col: 31, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 9 },
  { row: 28, col: 34, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 6 },
  { row: 28, col: 38, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 8 },
  { row: 28, col: 41, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 7 },
  { row: 28, col: 44, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 9 },
  { row: 28, col: 46, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 6 },

  { row: 29, col: 29, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 8 },
  { row: 29, col: 32, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 6 },
  { row: 29, col: 35, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 9 },
  { row: 29, col: 39, name: 'obj-flower-88', size: 24, offsetX: 3, offsetY: 7 },
  { row: 29, col: 42, name: 'obj-flower-02', size: 24, offsetX: 5, offsetY: 8 },
  { row: 29, col: 45, name: 'obj-flower-09', size: 24, offsetX: 2, offsetY: 6 },
  { row: 29, col: 47, name: 'obj-flower-86', size: 24, offsetX: 6, offsetY: 9 },

  { row: 30, col: 28, name: 'obj-flower-02', size: 24, offsetX: 4, offsetY: 8 },
  { row: 30, col: 32, name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 6 },
  { row: 30, col: 35, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 9 },
  { row: 30, col: 38, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 7 },
  { row: 30, col: 42, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 8 },
  { row: 30, col: 45, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 7 },
  { row: 30, col: 47, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 9 },

  { row: 31, col: 29, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 7 },
  { row: 31, col: 32, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 9 },
  { row: 31, col: 36, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 6 },
  { row: 31, col: 39, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 8 },
  { row: 31, col: 43, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 7 },
  { row: 31, col: 46, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 9 },

  { row: 32, col: 28, name: 'obj-flower-09', size: 24, offsetX: 5, offsetY: 8 },
  { row: 32, col: 31, name: 'obj-flower-86', size: 24, offsetX: 2, offsetY: 6 },
  { row: 32, col: 35, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 9 },
  { row: 32, col: 38, name: 'obj-flower-87', size: 24, offsetX: 3, offsetY: 7 },
  { row: 32, col: 42, name: 'obj-flower-84', size: 24, offsetX: 5, offsetY: 8 },
  { row: 32, col: 45, name: 'obj-flower-88', size: 24, offsetX: 2, offsetY: 6 },
  { row: 32, col: 47, name: 'obj-flower-02', size: 24, offsetX: 6, offsetY: 9 },

  { row: 33, col: 29, name: 'obj-flower-84', size: 24, offsetX: 4, offsetY: 8 },
  { row: 33, col: 32, name: 'obj-flower-88', size: 24, offsetX: 6, offsetY: 6 },
  { row: 33, col: 36, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 9 },
  { row: 33, col: 39, name: 'obj-flower-09', size: 24, offsetX: 5, offsetY: 7 },
  { row: 33, col: 43, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 8 },
  { row: 33, col: 46, name: 'obj-flower-83', size: 24, offsetX: 6, offsetY: 7 },

  { row: 34, col: 28, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 7 },
  { row: 34, col: 31, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 9 },
  { row: 34, col: 35, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 6 },
  { row: 34, col: 39, name: 'obj-flower-84', size: 24, offsetX: 6, offsetY: 8 },
  { row: 34, col: 42, name: 'obj-flower-88', size: 24, offsetX: 4, offsetY: 7 },
  { row: 34, col: 45, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 9 },
  { row: 34, col: 47, name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 6 },

  { row: 35, col: 29, name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 8 },
  { row: 35, col: 33, name: 'obj-flower-02', size: 24, offsetX: 2, offsetY: 6 },
  { row: 35, col: 37, name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 9 },
  { row: 35, col: 40, name: 'obj-flower-86', size: 24, offsetX: 3, offsetY: 7 },
  { row: 35, col: 43, name: 'obj-flower-83', size: 24, offsetX: 5, offsetY: 8 },
  { row: 35, col: 46, name: 'obj-flower-87', size: 24, offsetX: 2, offsetY: 6 },

  { row: 36, col: 28, name: 'obj-flower-83', size: 24, offsetX: 4, offsetY: 8 },
  { row: 36, col: 31, name: 'obj-flower-87', size: 24, offsetX: 6, offsetY: 6 },
  { row: 36, col: 35, name: 'obj-flower-84', size: 24, offsetX: 2, offsetY: 9 },
  { row: 36, col: 39, name: 'obj-flower-88', size: 24, offsetX: 5, offsetY: 7 },
  { row: 36, col: 42, name: 'obj-flower-02', size: 24, offsetX: 3, offsetY: 8 },
  { row: 36, col: 45, name: 'obj-flower-09', size: 24, offsetX: 6, offsetY: 7 },
  { row: 36, col: 47, name: 'obj-flower-86', size: 24, offsetX: 4, offsetY: 9 },

  // Điểm xuyết các khóm cỏ mềm mại
  { row: 18, col: 22, name: 'obj-grass-10', size: 24, offsetX: 4, offsetY: 8 },
  { row: 18, col: 27, name: 'obj-grass-03', size: 24, offsetX: 4, offsetY: 8 },
  { row: 21, col: 22, name: 'obj-grass-07', size: 24, offsetX: 4, offsetY: 8 },
  { row: 21, col: 27, name: 'obj-grass-10', size: 24, offsetX: 4, offsetY: 8 },
  { row: 8,  col: 22, name: 'obj-grass-81', size: 24, offsetX: 4, offsetY: 8 },
  { row: 28, col: 22, name: 'obj-grass-84', size: 24, offsetX: 4, offsetY: 8 },
];

export { MATRIX_PRESET_1, DECORATIONS_PRESET_1 };

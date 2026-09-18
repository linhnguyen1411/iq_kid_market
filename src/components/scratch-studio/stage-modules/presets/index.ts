import { MapPreset } from '../types';
import { matrixToLayout } from '../mapUtils';
import { MATRIX_PRESET_1, DECORATIONS_PRESET_1 } from './map1_canh_dong_hoa_xuan';
import { MATRIX_PRESET_2, DECORATIONS_PRESET_2 } from './map2_rung_nguyen_sinh';
import { MATRIX_PRESET_3, DECORATIONS_PRESET_3 } from './map3_thung_lung_ho_ngoc';
import { MATRIX_PRESET_4, DECORATIONS_PRESET_4 } from './map4_cao_nguyen_thac_khoi';

export * from './map1_canh_dong_hoa_xuan';
export * from './map2_rung_nguyen_sinh';
export * from './map3_thung_lung_ho_ngoc';
export * from './map4_cao_nguyen_thac_khoi';
export * from './randomDecorations';
export * from './pixelStages';

export const MAP_PRESETS: MapPreset[] = [
  {
    id: 1,
    name: 'Cánh Đồng Hoa Xuân',
    icon: 'obj-flower-84',
    backgroundName: 'bg-15',
    matrix: MATRIX_PRESET_1,
    layout: matrixToLayout(MATRIX_PRESET_1),
    decorations: DECORATIONS_PRESET_1,
  },
  {
    id: 2,
    name: 'Rừng Nguyên Sinh Xích Đạo',
    icon: 'obj-tree-002',
    backgroundName: 'bg-04-forest',
    matrix: MATRIX_PRESET_2,
    layout: matrixToLayout(MATRIX_PRESET_2),
    decorations: DECORATIONS_PRESET_2,
  },
  {
    id: 3,
    name: 'Thung Lũng Hồ Ngọc',
    icon: 'obj-mushroom-05',
    backgroundName: 'bg-05',
    matrix: MATRIX_PRESET_3,
    layout: matrixToLayout(MATRIX_PRESET_3),
    decorations: DECORATIONS_PRESET_3,
  },
  {
    id: 4,
    name: 'Cao Nguyên Thác Khói',
    icon: 'obj-stone-001',
    backgroundName: 'bg-16',
    matrix: MATRIX_PRESET_4,
    layout: matrixToLayout(MATRIX_PRESET_4),
    decorations: DECORATIONS_PRESET_4,
  },
];

// Lấy ngẫu nhiên 1 trong các preset bản đồ
export function getRandomMapPreset(): MapPreset {
  const index = Math.floor(Math.random() * MAP_PRESETS.length);
  return MAP_PRESETS[index];
}

// Mặc định lấy Map Preset 1
export const TILE_DATA_MATRIX = MAP_PRESETS[0].matrix;
export const MAP_LAYOUT = MAP_PRESETS[0].layout;
export const DECORATIONS = MAP_PRESETS[0].decorations;

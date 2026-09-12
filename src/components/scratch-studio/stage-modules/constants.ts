import { TileCode } from './types';

// Visible Screen: 15 cols x 11 rows (15*32 = 480, 11*32 = 352, standard 4:3 Scratch stage 480x360)
export const STAGE_WIDTH = 480;
export const STAGE_HEIGHT = 352;

// World System: 30 cols x 20 rows (30*32 = 960px, 20*32 = 640px)
export const WORLD_COLS = 30;
export const WORLD_ROWS = 20;
export const VISIBLE_COLS = 15;
export const VISIBLE_ROWS = 11;
export const COLS = VISIBLE_COLS;
export const ROWS = VISIBLE_ROWS;
export const TILE_SIZE = 32;

// World pixel dimensions
export const WORLD_WIDTH_PX = WORLD_COLS * TILE_SIZE; // 960px
export const WORLD_HEIGHT_PX = WORLD_ROWS * TILE_SIZE; // 640px

// Spawn Point is World (0,0) -> Grid Center (Row 10, Col 15)
export const SPAWN_WORLD_ROW = 10;
export const SPAWN_WORLD_COL = 15;

// Fixed Bounding Box for Characters: 120 x 135 px, Anchor: center-bottom
export const BOUNDING_BOX_WIDTH = 120;
export const BOUNDING_BOX_HEIGHT = 135;

// Camera Dead Zone: 32 x 24 px (thu hẹp để camera phản hồi nhanh, mượt mà)
export const DEAD_ZONE_WIDTH = 32;
export const DEAD_ZONE_HEIGHT = 24;

// Camera LERP factor
export const CAMERA_LERP = 0.18;

// Tầm ngắm hé xung quanh bản đồ chính (1 tile = 32px padding, bảo đảm đã render 100%)
export const CAMERA_PEEK_MARGIN_X = 32;
export const CAMERA_PEEK_MARGIN_Y = 32;

// Giới hạn Camera trong bản đồ (World 960x640, màn hình 480x352, hé đúng 32px xung quanh)
export const MIN_CAM_X = STAGE_WIDTH / 2 - CAMERA_PEEK_MARGIN_X; // 240 - 32 = 208px
export const MAX_CAM_X = WORLD_WIDTH_PX - STAGE_WIDTH / 2 + CAMERA_PEEK_MARGIN_X; // 960 - 240 + 32 = 752px
export const MIN_CAM_Y = STAGE_HEIGHT / 2 - CAMERA_PEEK_MARGIN_Y; // 176 - 32 = 144px
export const MAX_CAM_Y = WORLD_HEIGHT_PX - STAGE_HEIGHT / 2 + CAMERA_PEEK_MARGIN_Y; // 640 - 176 + 32 = 496px

// Giới hạn độ lệch tối đa giữa nhân vật và tâm camera (Leash) - nhân vật không bao giờ trôi ra rìa màn hình
export const MAX_LEASH_X = 72; // Nhân vật luôn nằm trong khoảng an toàn cách mép màn hình ít nhất 168px khi camera chưa chạm biên
export const MAX_LEASH_Y = 56;

// Khoảng cách an toàn tối thiểu giữa nhân vật và mép màn hình (khi camera đã chạm kịch biên map)
export const VIEWPORT_SAFE_BORDER_X = 64; // Cách mép trái/phải màn hình ít nhất 64px (2 tiles)
export const VIEWPORT_SAFE_BORDER_Y = 56; // Cách mép trên/dưới màn hình ít nhất 56px

// Giới hạn vùng di chuyển thế giới của nhân vật (cách rìa thế giới 2 tiles)
export const MIN_PLAYER_WORLD_X = 64;
export const MAX_PLAYER_WORLD_X = WORLD_WIDTH_PX - 64; // 896px
export const MIN_PLAYER_WORLD_Y = 64;
export const MAX_PLAYER_WORLD_Y = WORLD_HEIGHT_PX - 64; // 576px

export const EMPTY_LAYOUT: TileCode[][] = Array.from({ length: WORLD_ROWS }, () => Array(WORLD_COLS).fill('G'));


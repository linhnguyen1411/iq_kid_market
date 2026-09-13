import { BackgroundName } from '@ngochoinct/ui-builder/react';

export type StageType = 'backdrop' | 'tilemap';
export type StageCategory = 'all' | 'nature' | 'fantasy' | 'space' | 'school' | 'tilemap';

export interface PixelStageDefinition {
  id: string;
  name: string;
  type: StageType;
  category: 'nature' | 'fantasy' | 'space' | 'school' | 'tilemap';
  backgroundName: BackgroundName;
  icon: string;
  description: string;
  themeColor: string;
  presetIndex?: number; // Liên kết với MAP_PRESETS nếu là tilemap
}

export const PIXEL_STAGES: PixelStageDefinition[] = [
  // ── PHÔNG NỀN THIÊN NHIÊN (NATURE BACKDROPS) ──
  {
    id: 'stage-skyday',
    name: 'Bầu Trời Ban Ngày',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-01-skyday',
    icon: 'coin-gold',
    description: 'Đồi cỏ xanh ngát dưới ánh nắng ban mai rực rỡ',
    themeColor: 'from-sky-500 to-emerald-500',
  },
  {
    id: 'stage-sunset',
    name: 'Hoàng Hôn Rực Rỡ',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-02-sunset',
    icon: 'crown-gold',
    description: 'Chân trời ánh vàng cam buổi chiều tà ấm áp',
    themeColor: 'from-amber-500 to-rose-500',
  },
  {
    id: 'stage-night',
    name: 'Đêm Ngàn Sao',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-03-night',
    icon: 'trophy-gold',
    description: 'Bầu trời đêm huyền ảo lấp lánh muôn vì sao',
    themeColor: 'from-indigo-900 to-slate-900',
  },
  {
    id: 'stage-forest',
    name: 'Rừng Nguyên Sinh',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-04-forest',
    icon: 'obj-tree-002',
    description: 'Rừng cây đại ngàn tươi tốt và râm mát',
    themeColor: 'from-emerald-700 to-teal-900',
  },
  {
    id: 'stage-snow',
    name: 'Hồ Núi Tuyết',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-05',
    icon: 'obj-flower-02',
    description: 'Dãy núi tuyết hùng vĩ bên mặt hồ phẳng lặng',
    themeColor: 'from-cyan-600 to-blue-800',
  },
  {
    id: 'stage-desert',
    name: 'Sa Mạc Cát Vàng',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-07',
    icon: 'obj-stone-001',
    description: 'Vùng đất sa mạc rực nắng với cây xương rồng gai',
    themeColor: 'from-amber-600 to-orange-700',
  },
  {
    id: 'stage-beach',
    name: 'Bãi Biển Nhiệt Đới',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-08',
    icon: 'obj-flower-84',
    description: 'Bờ cát trắng mịn cùng làn sóng biển xanh biếc',
    themeColor: 'from-teal-500 to-cyan-600',
  },
  {
    id: 'stage-winter',
    name: 'Mùa Đông Tuyết Rơi',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-12',
    icon: 'obj-stone-015',
    description: 'Rừng thông phủ đầy tuyết trắng xóa cổ tích',
    themeColor: 'from-sky-700 to-indigo-900',
  },
  {
    id: 'stage-autumn',
    name: 'Rừng Thu Lá Vàng',
    type: 'backdrop',
    category: 'nature',
    backgroundName: 'bg-14',
    icon: 'obj-flower-88',
    description: 'Khung cảnh mùa thu lãng mạn ngập tràn lá phong',
    themeColor: 'from-orange-600 to-amber-700',
  },

  // ── PHÔNG NỀN KỲ ẢO & KHÔNG GIAN (FANTASY & SPACE) ──
  {
    id: 'stage-space',
    name: 'Vũ Trụ Ngân Hà',
    type: 'backdrop',
    category: 'space',
    backgroundName: 'bg-11',
    icon: 'brain-pink',
    description: 'Khám phá các vì tinh tú và hành tinh ngoài không gian',
    themeColor: 'from-purple-900 to-slate-950',
  },
  {
    id: 'stage-sakura',
    name: 'Vườn Hoa Anh Đào',
    type: 'backdrop',
    category: 'fantasy',
    backgroundName: 'bg-15',
    icon: 'obj-flower-86',
    description: 'Cánh hoa anh đào phấp phới trong làn gió xuân',
    themeColor: 'from-pink-500 to-rose-600',
  },
  {
    id: 'stage-skycastle',
    name: 'Lâu Đài Trên Mây',
    type: 'backdrop',
    category: 'fantasy',
    backgroundName: 'bg-16',
    icon: 'crown-gold',
    description: 'Hòn đảo bay huyền ảo và tòa lâu đài cổ tích',
    themeColor: 'from-violet-600 to-purple-800',
  },

  // ── PHÔNG NỀN TRƯỜNG HỌC & TRI THỨC (SCHOOL & STUDY) ──
  {
    id: 'stage-classroom',
    name: 'Lớp Học Thông Minh',
    type: 'backdrop',
    category: 'school',
    backgroundName: 'bg-09',
    icon: 'book-open',
    description: 'Không gian lớp học ấm cúng đầy cảm hứng sáng tạo',
    themeColor: 'from-blue-600 to-indigo-700',
  },
  {
    id: 'stage-library',
    name: 'Thư Viện Tri Thức',
    type: 'backdrop',
    category: 'school',
    backgroundName: 'bg-10',
    icon: 'book-open',
    description: 'Những giá sách cổ kính ngập tràn tri thức bao la',
    themeColor: 'from-amber-800 to-yellow-900',
  },
  {
    id: 'stage-schoolyard',
    name: 'Sân Chơi Trường Học',
    type: 'backdrop',
    category: 'school',
    backgroundName: 'background-1',
    icon: 'trophy-gold',
    description: 'Sân vận động trường học vui tươi náo nhiệt',
    themeColor: 'from-green-600 to-emerald-700',
  },

  // ── BẢN ĐỒ 2D RPG TƯƠNG TÁC (INTERACTIVE 2D TILE MAPS) ──
  {
    id: 'stage-map-1',
    name: 'Bản Đồ Hoa Xuân 2D',
    type: 'tilemap',
    category: 'tilemap',
    backgroundName: 'bg-15',
    icon: 'obj-flower-84',
    description: 'Địa hình 2D Stardew với suối nước, cầu gỗ và bụi hoa',
    themeColor: 'from-emerald-600 to-teal-700',
    presetIndex: 0,
  },
  {
    id: 'stage-map-2',
    name: 'Bản Đồ Rừng Xanh 2D',
    type: 'tilemap',
    category: 'tilemap',
    backgroundName: 'bg-04-forest',
    icon: 'obj-tree-002',
    description: 'Mê cung rừng rậm 2D với cây cổ thụ và lối đi uốn lượn',
    themeColor: 'from-emerald-800 to-teal-900',
    presetIndex: 1,
  },
  {
    id: 'stage-map-3',
    name: 'Bản Đồ Thung Lũng 2D',
    type: 'tilemap',
    category: 'tilemap',
    backgroundName: 'bg-05',
    icon: 'obj-mushroom-05',
    description: 'Thung lũng hồ nước trong vắt cùng cụm nấm phát sáng',
    themeColor: 'from-cyan-700 to-blue-900',
    presetIndex: 2,
  },
  {
    id: 'stage-map-4',
    name: 'Bản Đồ Cao Nguyên 2D',
    type: 'tilemap',
    category: 'tilemap',
    backgroundName: 'bg-16',
    icon: 'obj-stone-001',
    description: 'Cao nguyên đá và thác nước kỳ vĩ 2D',
    themeColor: 'from-slate-700 to-indigo-900',
    presetIndex: 3,
  },
];

import React, { useState, useEffect, useRef } from 'react';
import { 
  Play, RotateCcw, Plus, Trash2, ArrowRight, ArrowLeft,
  Award, BrainCircuit, Flag, Octagon, Sparkles, Volume2, HelpCircle,
  Compass, Bot, Cat, Rocket, Grid3X3
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Mascot, PixelIcon, PixelBackground, PixelTile, BackgroundName, MascotPose } from '@ngochoinct/ui-builder/react';
import { playSynthSound } from './soundUtils';
import { CharacterSprite } from './CharacterSprite';

export const MAZE_THEMES: {
  id: string;
  name: string;
  bg: BackgroundName;
  icon: string;
  category?: 'icons' | 'obstacles';
}[] = [
  { id: 'space', name: 'Vũ trụ', bg: 'bg-11', icon: 'medal-rank-1', category: 'icons' },
  { id: 'forest', name: 'Rừng xanh', bg: 'bg-04-forest', icon: 'obj-tree-002', category: 'obstacles' },
  { id: 'sunset', name: 'Hoàng hôn', bg: 'bg-02-sunset', icon: 'coin-gold', category: 'icons' },
  { id: 'castle', name: 'Lâu đài', bg: 'bg-16', icon: 'crown-gold', category: 'icons' },
];

export interface AlgorithmMazeLesson {
  lesson_num: number;
  title: string;
  content: string;
  target_block_sequence: string;
  start_scene_json: string;
  xp_reward: number;
}

export interface AlgorithmMazeProps {
  lesson: AlgorithmMazeLesson;
  defaultTheme?: 'monkey' | 'cat' | 'robot' | 'spaceship';
  onLessonComplete: (submittedBlocks: string[]) => void;
  onBack: () => void;
}

interface ToolboxItem {
  code: string;
  label: string;
  category: 'motion' | 'turn' | 'control' | 'action';
  color: string;
  desc: string;
}

const TOOLBOX: ToolboxItem[] = [
  {
    code: 'move_forward',
    label: 'Tiến 1 bước',
    category: 'motion',
    color: 'bg-blue-600 border-blue-700 hover:bg-blue-500',
    desc: 'Đi thẳng 1 ô về phía trước',
  },
  {
    code: 'turn_right',
    label: 'Quay phải 90°',
    category: 'turn',
    color: 'bg-indigo-600 border-indigo-700 hover:bg-indigo-500',
    desc: 'Xoay hướng sang phải theo chiều kim đồng hồ',
  },
  {
    code: 'turn_left',
    label: 'Quay trái 90°',
    category: 'turn',
    color: 'bg-purple-600 border-purple-700 hover:bg-purple-500',
    desc: 'Xoay hướng sang trái 90°',
  },
  {
    code: 'jump_forward',
    label: 'Nhảy vọt 2 bước',
    category: 'motion',
    color: 'bg-cyan-600 border-cyan-700 hover:bg-cyan-500',
    desc: 'Nhảy qua 2 ô thẳng hàng',
  },
  {
    code: 'repeat_2[move_forward]',
    label: 'Lặp lại 2 lần [Tiến]',
    category: 'control',
    color: 'bg-orange-500 border-orange-600 hover:bg-orange-400',
    desc: 'Thực hiện 2 bước tiến liên tiếp',
  },
  {
    code: 'repeat_3[move_forward]',
    label: 'Lặp lại 3 lần [Tiến]',
    category: 'control',
    color: 'bg-amber-500 border-amber-600 hover:bg-amber-400',
    desc: 'Thực hiện 3 bước tiến liên tiếp',
  },
  {
    code: 'meow_sound',
    label: 'Phát tín hiệu vui nhộn',
    category: 'action',
    color: 'bg-pink-600 border-pink-700 hover:bg-pink-500',
    desc: 'Nhân vật phát âm thanh chào mừng',
  },
];

export default function AlgorithmMazeEngine({
  lesson,
  defaultTheme = 'monkey',
  onLessonComplete,
  onBack,
}: AlgorithmMazeProps) {
  // Parse initial scene
  let initialScene: any = { cat_pos: [0, 0], star_pos: [3, 3], obstacles: [] };
  try {
    if (typeof lesson.start_scene_json === 'string') {
      initialScene = JSON.parse(lesson.start_scene_json);
    } else if (lesson.start_scene_json) {
      initialScene = lesson.start_scene_json;
    }
  } catch (e) {
    console.warn('Lỗi parse start_scene_json trong AlgorithmMazeEngine:', e);
  }

  const GRID_SIZE = initialScene.grid_size || 4; // 4x4
  const starPos: [number, number] = initialScene.star_pos || [GRID_SIZE - 1, 0];

  // Chuẩn hóa danh sách vật cản từ dữ liệu bài học (hỗ trợ cả [x, y], {x, y}, {pos: [x, y]})
  const rawObstacles: any[] = Array.isArray(initialScene.obstacles) ? initialScene.obstacles : [];
  const rawObstacleDetails: any[] = Array.isArray(initialScene.obstacle_details) ? initialScene.obstacle_details : [];

  const normalizedObstacles: [number, number][] = rawObstacles
    .map((obs: any) => {
      if (Array.isArray(obs) && obs.length >= 2) return [Number(obs[0]), Number(obs[1])];
      if (obs && typeof obs === 'object') {
        if (Array.isArray(obs.pos) && obs.pos.length >= 2) return [Number(obs.pos[0]), Number(obs.pos[1])];
        if (obs.x !== undefined && obs.y !== undefined) return [Number(obs.x), Number(obs.y)];
        if (obs.col !== undefined && obs.row !== undefined) return [Number(obs.col), Number(obs.row)];
      }
      return null;
    })
    .filter((pos): pos is [number, number] => pos !== null);

  // Bổ sung các vật cản chặn đường từ obstacle_details nếu chưa có trong obstacles
  rawObstacleDetails.forEach((d: any) => {
    const pos = d.pos || [d.x ?? d.col, d.y ?? d.row];
    if (pos && pos.length >= 2 && d.type !== 'grass') {
      const [ox, oy] = [Number(pos[0]), Number(pos[1])];
      if (!normalizedObstacles.some(([x, y]) => x === ox && y === oy)) {
        normalizedObstacles.push([ox, oy]);
      }
    }
  });

  const obstacles: [number, number][] = normalizedObstacles;

  // Lấy chi tiết thông tin và ảnh render của chướng ngại vật
  const getObstacleInfo = (x: number, y: number) => {
    const item = rawObstacleDetails.find((d: any) => {
      const pos = d.pos || [d.x ?? d.col, d.y ?? d.row];
      return pos?.[0] === x && pos?.[1] === y;
    });

    const rawType = String(item?.type || item?.name || 'rock').toLowerCase().trim();

    if (rawType.includes('tree') || rawType.includes('cay')) {
      return { type: 'tree', name: 'obj-tree-002', label: 'Rừng cây', bg: 'bg-emerald-500/10 border-emerald-400/40' };
    }
    if (rawType.includes('river') || rawType.includes('water') || rawType.includes('song') || rawType.includes('suoi')) {
      return { type: 'river', name: 'water/water_00', label: 'Dòng sông', bg: 'bg-sky-500/15 border-sky-400/40' };
    }
    if (rawType.includes('grass') || rawType.includes('co')) {
      return { type: 'grass', name: 'obj-grass-03', label: 'Bãi cỏ', bg: 'bg-lime-500/10 border-lime-400/30' };
    }
    if (rawType.includes('flower') || rawType.includes('hoa')) {
      return { type: 'flower', name: 'obj-flower-02', label: 'Bụi hoa', bg: 'bg-pink-500/10 border-pink-400/30' };
    }
    if (rawType.includes('stump') || rawType.includes('goc')) {
      return { type: 'stump', name: 'obj-stump-01', label: 'Gốc cây', bg: 'bg-amber-800/15 border-amber-700/40' };
    }
    if (rawType.startsWith('obj-')) {
      return { type: 'custom', name: rawType, label: 'Vật cản', bg: 'bg-white/5 border-white/20' };
    }
    return { type: 'rock', name: 'obj-stone-001', label: 'Tảng đá', bg: 'bg-white/5 border-white/20' };
  };

  // Kiểm tra ô có cỏ trang trí (đi qua được)
  const isDecorativeGrassAt = (x: number, y: number) => {
    return rawObstacleDetails.some((d: any) => {
      const pos = d.pos || [d.x ?? d.col, d.y ?? d.row];
      return pos?.[0] === x && pos?.[1] === y && (d.type === 'grass' || String(d.type).includes('co'));
    });
  };

  const [spriteTheme, setSpriteTheme] = useState<'monkey' | 'cat' | 'robot' | 'spaceship'>(
    initialScene.character_sprite || initialScene.sprite_theme || defaultTheme || 'monkey'
  );
  const [mazeThemeBg, setMazeThemeBg] = useState<BackgroundName>('bg-11');
  const [characterPos, setCharacterPos] = useState<[number, number]>(initialScene.cat_pos || [0, 0]);
  const [characterDir, setCharacterDir] = useState<'right' | 'down' | 'left' | 'up'>(initialScene.cat_dir || 'right');
  const [blocksWorkplace, setBlocksWorkplace] = useState<string[]>([]);
  const [isRunning, setIsRunning] = useState(false);
  const [activeStepIndex, setActiveStepIndex] = useState<number>(-1);
  const [message, setMessage] = useState<string>('Bấm chọn các khối lệnh bên trái rồi nhấn Chạy Thuật Toán ⛳!');
  const [success, setSuccess] = useState(false);
  const [isHitObstacle, setIsHitObstacle] = useState(false);
  const [showCoordinates, setShowCoordinates] = useState(false);

  // Cancellation guard for async loop
  const isCancelledRef = useRef(false);

  useEffect(() => {
    isCancelledRef.current = false;
    return () => {
      isCancelledRef.current = true;
    };
  }, []);

  // Reset when lesson changes
  useEffect(() => {
    resetSimulation();
    setBlocksWorkplace([]);
    setSuccess(false);
  }, [lesson.lesson_num, lesson.title, lesson.start_scene_json]);

  const resetSimulation = () => {
    isCancelledRef.current = true;
    setCharacterPos(initialScene.cat_pos || [0, 0]);
    setCharacterDir(initialScene.cat_dir || 'right');
    setIsRunning(false);
    setActiveStepIndex(-1);
    setIsHitObstacle(false);
    setMessage('Đã đưa nhân vật về điểm xuất phát. Sẵn sàng thử lại!');
  };

  const addBlock = (code: string) => {
    if (blocksWorkplace.length >= 10) {
      setMessage('Kịch bản tối đa chứa 10 khối lệnh!');
      return;
    }
    playSynthSound('click');
    setBlocksWorkplace([...blocksWorkplace, code]);
  };

  const removeBlock = (index: number) => {
    playSynthSound('click');
    const updated = [...blocksWorkplace];
    updated.splice(index, 1);
    setBlocksWorkplace(updated);
  };

  const clearBlocks = () => {
    isCancelledRef.current = true;
    setIsRunning(false);
    setActiveStepIndex(-1);
    playSynthSound('click');
    setBlocksWorkplace([]);
  };

  const runSimulation = async () => {
    if (isRunning) return;
    if (blocksWorkplace.length === 0) {
      setMessage('Hãy chọn ít nhất một bước đi vào kịch bản!');
      return;
    }

    isCancelledRef.current = false;
    setIsRunning(true);
    setIsHitObstacle(false);
    setMessage('Đang thực thi từng bước thuật toán...');
    playSynthSound('click');

    // Reset position
    let curX = initialScene.cat_pos?.[0] || 0;
    let curY = initialScene.cat_pos?.[1] || 0;
    let curDir: 'right' | 'down' | 'left' | 'up' = initialScene.cat_dir || 'right';

    setCharacterPos([curX, curY]);
    setCharacterDir(curDir);

    // Expand commands (unroll loops)
    const expandedList: { cmd: string; origIdx: number }[] = [];
    blocksWorkplace.forEach((b, idx) => {
      if (b === 'repeat_2[move_forward]') {
        expandedList.push({ cmd: 'move_forward', origIdx: idx });
        expandedList.push({ cmd: 'move_forward', origIdx: idx });
      } else if (b === 'repeat_3[move_forward]') {
        expandedList.push({ cmd: 'move_forward', origIdx: idx });
        expandedList.push({ cmd: 'move_forward', origIdx: idx });
        expandedList.push({ cmd: 'move_forward', origIdx: idx });
      } else {
        expandedList.push({ cmd: b, origIdx: idx });
      }
    });

    for (let i = 0; i < expandedList.length; i++) {
      if (isCancelledRef.current) return;
      const { cmd, origIdx } = expandedList[i];
      setActiveStepIndex(origIdx);
      playSynthSound('click');

      await new Promise((resolve) => setTimeout(resolve, 520));
      if (isCancelledRef.current) return;

      if (cmd === 'move_forward') {
        if (curDir === 'right') curX += 1;
        else if (curDir === 'down') curY += 1;
        else if (curDir === 'left') curX -= 1;
        else if (curDir === 'up') curY -= 1;
      } else if (cmd === 'jump_forward') {
        if (curDir === 'right') curX += 2;
        else if (curDir === 'down') curY += 2;
        else if (curDir === 'left') curX -= 2;
        else if (curDir === 'up') curY -= 2;
      } else if (cmd === 'turn_right') {
        const order: Array<'right' | 'down' | 'left' | 'up'> = ['right', 'down', 'left', 'up'];
        const cIdx = order.indexOf(curDir);
        curDir = order[(cIdx + 1) % 4];
        setCharacterDir(curDir);
      } else if (cmd === 'turn_left') {
        const order: Array<'right' | 'down' | 'left' | 'up'> = ['right', 'down', 'left', 'up'];
        const cIdx = order.indexOf(curDir);
        curDir = order[(cIdx + 3) % 4];
        setCharacterDir(curDir);
      } else if (cmd === 'meow_sound') {
        playSynthSound('correct');
        const soundMsg =
          spriteTheme === 'monkey'
            ? 'Nhân vật phát âm thanh: "Khẹc Khẹc!"'
            : spriteTheme === 'cat'
            ? 'Nhân vật kêu: "Meo Meo!"'
            : spriteTheme === 'robot'
            ? 'Robot phát tín hiệu: "Bíp Bíp!"'
            : 'Phi thuyền phát tín hiệu sonar!';
        setMessage(soundMsg);
      }

      // Check wall bounds
      if (curX < 0 || curX >= GRID_SIZE || curY < 0 || curY >= GRID_SIZE) {
        const clampedX = Math.max(0, Math.min(GRID_SIZE - 1, curX));
        const clampedY = Math.max(0, Math.min(GRID_SIZE - 1, curY));
        setCharacterPos([clampedX, clampedY]);
        setIsHitObstacle(true);
        playSynthSound('incorrect');
        setMessage('Ôi không! Nhân vật bị đâm vào tường mép sân khấu! Bé hãy sửa lại lệnh nhé!');
        setIsRunning(false);
        setActiveStepIndex(-1);
        return;
      }

      // Check obstacles
      const isObstacle = obstacles.some(([ox, oy]) => ox === curX && oy === curY);
      if (isObstacle) {
        setCharacterPos([curX, curY]);
        setIsHitObstacle(true);
        playSynthSound('incorrect');
        const obs = getObstacleInfo(curX, curY);
        setMessage(`Ôi không! Đã va phải ${obs.label}! Bé hãy rẽ sang đường khác nhé!`);
        setIsRunning(false);
        setActiveStepIndex(-1);
        return;
      }

      setCharacterPos([curX, curY]);
    }

    if (isCancelledRef.current) return;

    // Evaluation
    const isTargetReached = curX === starPos[0] && curY === starPos[1];
    if (isTargetReached) {
      setSuccess(true);
      playSynthSound('victory');
      setMessage('XUẤT SẮC! Nhân vật đã vượt qua mê cung và chạm tới Ngôi Sao Vàng!');
    } else {
      playSynthSound('incorrect');
      setMessage('Chưa đến được Ngôi Sao. Hãy bổ sung thêm các bước đi nhé!');
    }

    setIsRunning(false);
    setActiveStepIndex(-1);
  };

  const handleClaimSuccessReward = () => {
    playSynthSound('victory');
    onLessonComplete(blocksWorkplace);
  };

  const getSpritePose = (): MascotPose => {
    if (isHitObstacle) return 'cry';
    if (success) return 'celebrate';
    if (characterDir === 'up') return 'back';
    if (isRunning) return 'run';
    return 'cheer';
  };

  const renderSprite = (theme: 'monkey' | 'cat' | 'robot' | 'spaceship') => {
    return (
      <CharacterSprite
        theme={theme}
        direction={characterDir}
        isHit={isHitObstacle}
        isGoal={success}
        isRunning={isRunning}
        size={42}
      />
    );
  };

  return (
    <div className="bg-white rounded-3xl p-5 md:p-8 shadow-xl border border-slate-200/80 max-w-6xl mx-auto text-left">
      {/* 1. Top Header Bar */}
      <div className="flex flex-wrap justify-between items-center pb-4 mb-5 border-b border-slate-100 gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              isCancelledRef.current = true;
              onBack();
            }}
            className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trở Lại</span>
          </button>
          <div>
            <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
              <BrainCircuit className="w-3.5 h-3.5" /> TƯ DUY THUẬT TOÁN & MÊ CUNG CHÚ KHỈ
              <Mascot pose="banana" size={18} />
            </span>
            <h3 className="text-lg md:text-xl font-black text-slate-800">
              Bài {lesson.lesson_num}: {lesson.title}
            </h3>
          </div>
        </div>

        {/* Theme Avatar Selector & XP */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-600 border border-slate-200">
            <button
              onClick={() => setSpriteTheme('monkey')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'monkey'
                  ? 'bg-amber-100 shadow-xs text-amber-900 font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Chú Khỉ Thông Minh (Mặc định)"
            >
              <CharacterSprite theme="monkey" size={18} />
              <span>Khỉ Con</span>
            </button>
            <button
              onClick={() => setSpriteTheme('cat')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'cat'
                  ? 'bg-amber-500 text-white shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Mèo Con"
            >
              <CharacterSprite theme="cat" size={18} />
              <span>Mèo</span>
            </button>
            <button
              onClick={() => setSpriteTheme('robot')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'robot'
                  ? 'bg-sky-600 text-white shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Robot Trí Tuệ"
            >
              <CharacterSprite theme="robot" size={18} />
              <span>Robot</span>
            </button>
            <button
              onClick={() => setSpriteTheme('spaceship')}
              className={`px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'spaceship'
                  ? 'bg-rose-600 text-white shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Phi Thuyền"
            >
              <CharacterSprite theme="spaceship" size={18} />
              <span>Tàu</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 text-amber-700 px-3 py-1.5 rounded-xl text-xs font-bold shadow-2xs">
            <Sparkles className="w-4 h-4 text-amber-500" />
            <span>+{lesson.xp_reward || 100} XP</span>
          </div>
        </div>
      </div>

      {/* Pedagogical Concept Bar */}
      <div className="bg-indigo-50/60 border border-indigo-100 rounded-2xl p-3 mb-5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 text-indigo-900 font-bold">
          <Compass className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Mục tiêu bài học:</span>
          <span className="font-normal text-slate-700">{lesson.content || 'Dẫn đường cho nhân vật vượt chướng ngại vật đến ngôi sao vàng'}</span>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">🧩 Tuần tự</span>
          <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">↩️ Hướng xoay</span>
          <span className="bg-white px-2 py-0.5 rounded-md border border-slate-200">🔄 Vòng lặp</span>
        </div>
      </div>

      {/* 2. Main 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Column 1: Toolbox Block Palette (4 Cols) */}
        <div className="lg:col-span-4 order-3 lg:order-1 bg-slate-50 rounded-2xl p-4 border border-slate-200/80">
          <h4 className="text-xs font-black text-slate-700 mb-3 uppercase tracking-wider flex items-center justify-between pb-2 border-b border-slate-200">
            <span>📦 KHO LỆNH THUẬT TOÁN</span>
            <span className="text-[10px] text-slate-400 font-normal">Bấm để thêm</span>
          </h4>

          <div className="flex flex-col gap-2">
            {TOOLBOX.map((tool) => (
              <button
                key={tool.code}
                type="button"
                onClick={() => addBlock(tool.code)}
                disabled={isRunning || success}
                className={`w-full text-left p-3 text-white rounded-xl border font-bold text-xs flex items-center justify-between shadow-xs transition-all cursor-pointer active:scale-98 disabled:opacity-50 disabled:cursor-not-allowed ${tool.color}`}
              >
                <div>
                  <span className="block text-xs font-extrabold">{tool.label}</span>
                  <span className="text-[10px] text-white/80 font-normal block">{tool.desc}</span>
                </div>
                <Plus className="w-4 h-4 text-white/80" />
              </button>
            ))}
          </div>
        </div>

        {/* Column 2: Scripting Workspace (4 Cols) */}
        <div className="lg:col-span-4 order-2 lg:order-2 bg-purple-50/40 rounded-2xl p-4 border-2 border-dashed border-purple-200 min-h-[300px] flex flex-col justify-between">
          <div>
            <div className="flex justify-between items-center mb-3 pb-2 border-b border-purple-100">
              <h4 className="text-xs font-black text-purple-900 uppercase tracking-wider">
                📑 KỊCH BẢN THUẬT TOÁN ({blocksWorkplace.length}/10)
              </h4>
              {blocksWorkplace.length > 0 && !isRunning && (
                <button
                  onClick={clearBlocks}
                  className="text-xs text-rose-500 hover:text-rose-700 font-bold flex items-center gap-1 cursor-pointer"
                  title="Xóa hết kịch bản"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Xóa hết</span>
                </button>
              )}
            </div>

            {blocksWorkplace.length === 0 ? (
              <div className="text-center py-12 sm:py-20 text-xs text-slate-400 font-medium">
                Bấm các bước lệnh ở mục "KHO LỆNH" để lập trình đường đi! 🧭
              </div>
            ) : (
              <div className="space-y-2">
                {blocksWorkplace.map((code, idx) => {
                  const resolved = TOOLBOX.find((t) => t.code === code);
                  const isStepping = activeStepIndex === idx;

                  return (
                    <div
                      key={idx}
                      className={`p-2.5 rounded-xl text-xs font-bold flex items-center justify-between text-white shadow-xs transition-all ${
                        isStepping
                          ? 'ring-3 ring-amber-400 scale-103 bg-amber-600 shadow-md'
                          : resolved?.color || 'bg-indigo-600'
                      }`}
                    >
                      <span>
                        {idx + 1}. {resolved?.label || code}
                      </span>
                      {!isRunning && (
                        <button
                          onClick={() => removeBlock(idx)}
                          className="text-white/70 hover:text-white p-0.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Execution Controls */}
          <div className="pt-4 border-t border-purple-100 flex gap-2">
            {!success ? (
              <>
                <button
                  type="button"
                  onClick={runSimulation}
                  disabled={isRunning || blocksWorkplace.length === 0}
                  className="flex-1 py-3 bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 transition-all active:scale-98"
                >
                  <Flag className="w-4 h-4 fill-white" />
                  <span>{isRunning ? 'Đang Chạy...' : 'CHẠY THUẬT TOÁN'}</span>
                </button>
                <button
                  type="button"
                  onClick={resetSimulation}
                  disabled={isRunning}
                  className="py-3 px-4 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center cursor-pointer transition-colors"
                  title="Đặt lại vị trí ban đầu"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleClaimSuccessReward}
                className="w-full py-3.5 bg-gradient-to-r from-amber-400 to-yellow-500 hover:opacity-95 text-slate-950 font-black text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all active:scale-98 animate-bounce"
              >
                <Award className="w-5 h-5" />
                <span>NHẬN +{lesson.xp_reward || 100} XP & HOÀN THÀNH</span>
              </button>
            )}
          </div>
        </div>

        {/* Column 3: Live 2D Stage Canvas Arena (4 Cols) */}
        <div className="lg:col-span-4 order-1 lg:order-3 bg-slate-900 rounded-3xl p-4 sm:p-5 border-4 border-slate-800 text-white flex flex-col items-center">
          <div className="w-full flex items-center justify-between mb-2">
            <div className="text-[10px] font-mono font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-indigo-400" />
              <span>SÂN KHẤU MÊ CUNG 2D ({GRID_SIZE}x{GRID_SIZE})</span>
            </div>

            {/* Toggle Coordinate Grid Mode */}
            <button
              type="button"
              onClick={() => setShowCoordinates(!showCoordinates)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center gap-1 border ${
                showCoordinates
                  ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 shadow-xs'
                  : 'bg-slate-800 text-slate-400 border-slate-700 hover:text-white'
              }`}
              title="Bật/Tắt hiển thị số tọa độ (X, Y) trên từng ô"
            >
              <Grid3X3 className="w-3 h-3" />
              <span>{showCoordinates ? 'Ẩn Tọa Độ' : 'Hiện Tọa Độ'}</span>
            </button>
          </div>

          {/* Theme Selector Pills */}
          <div className="w-full flex items-center justify-center gap-1 mb-3 p-1 bg-slate-950/80 border border-slate-800 rounded-xl">
            {MAZE_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                onClick={() => setMazeThemeBg(theme.bg)}
                className={`flex-1 px-1.5 py-1 rounded-lg text-[10px] font-bold transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  mazeThemeBg === theme.bg
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
                }`}
                title={`Đổi phông nền sân khấu sang ${theme.name}`}
              >
                {theme.id === 'space' ? (
                  <Rocket className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                ) : (
                  <PixelIcon
                    name={theme.icon}
                    category={theme.category || 'icons'}
                    size={14}
                    style={{ imageRendering: 'pixelated' }}
                  />
                )}
                <span className="hidden sm:inline">{theme.name}</span>
              </button>
            ))}
          </div>

          {/* Grid Stage with Pixel Art Backdrop */}
          <div className="relative w-full aspect-square max-w-[340px] sm:max-w-[400px] rounded-2xl overflow-hidden border-2 border-indigo-500/40 shadow-2xl p-2.5 select-none bg-slate-950/20">
            {/* Background Pixel Art */}
            <div className="absolute inset-0 pointer-events-none z-0">
              <PixelBackground
                name={mazeThemeBg}
                fit="cover"
                overlay="rgba(0, 0, 0, 0.1)"
                style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }}
              />
            </div>

            {/* Grid Cells */}
            <div
              className="relative z-10 w-full h-full grid gap-1.5"
              style={{
                gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
              }}
            >
              {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, i) => {
                const x = i % GRID_SIZE;
                const y = Math.floor(i / GRID_SIZE);
                const isCharHere = characterPos[0] === x && characterPos[1] === y;
                const isStarHere = starPos[0] === x && starPos[1] === y;
                const isStartHere = (initialScene.cat_pos?.[0] ?? 0) === x && (initialScene.cat_pos?.[1] ?? 0) === y;
                const isObstacleHere = obstacles.some(([ox, oy]) => ox === x && oy === y);
                const isGrassHere = !isObstacleHere && !isCharHere && !isStarHere && isDecorativeGrassAt(x, y);
                const obsInfo = isObstacleHere ? getObstacleInfo(x, y) : isGrassHere ? { type: 'grass', name: 'obj-grass-03', label: 'Bụi cỏ', bg: 'bg-lime-500/10 border-lime-400/30' } : null;

                return (
                  <div
                    key={i}
                    className={`relative rounded-xl flex items-center justify-center border transition-all overflow-hidden ${
                      isCharHere && isHitObstacle
                        ? 'bg-rose-950/80 border-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.6)] animate-shake'
                        : isStarHere
                        ? 'bg-amber-500/15 border-amber-400/70 shadow-[0_0_12px_rgba(251,191,36,0.3)]'
                        : isObstacleHere
                        ? obsInfo?.bg || 'bg-white/5 border-white/15'
                        : isGrassHere
                        ? 'bg-lime-500/10 border-lime-400/30'
                        : isStartHere
                        ? 'bg-emerald-500/10 border-emerald-400/40 shadow-xs'
                        : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/15'
                    }`}
                  >
                    {/* Star Goal: Trophy gold PixelIcon with glowing effect */}
                    {isStarHere && (
                      <div className="flex items-center justify-center animate-bounce select-none">
                        <PixelIcon name="trophy-gold" size={32} style={{ imageRendering: 'pixelated' }} />
                      </div>
                    )}

                    {/* Obstacle Representation */}
                    {isObstacleHere && (
                      <div className="flex items-center justify-center select-none">
                        {obsInfo?.type === 'river' ? (
                          <PixelTile
                            name="water/water_00"
                            size={34}
                            className="rounded-lg shadow-inner"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        ) : obsInfo?.type === 'tree' ? (
                          <PixelIcon
                            name={obsInfo.name || 'obj-tree-002'}
                            category="obstacles"
                            size={32}
                            style={{ imageRendering: 'pixelated' }}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                            }}
                          />
                        ) : obsInfo?.type === 'grass' ? (
                          <PixelIcon
                            name={obsInfo.name || 'obj-grass-03'}
                            category="obstacles"
                            size={26}
                            style={{ imageRendering: 'pixelated' }}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                            }}
                          />
                        ) : (
                          <PixelIcon
                            name={obsInfo?.name || 'obj-stone-001'}
                            category="obstacles"
                            size={30}
                            style={{ imageRendering: 'pixelated' }}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                            }}
                          />
                        )}
                      </div>
                    )}

                    {/* Decorative grass (walkable) */}
                    {isGrassHere && (
                      <div className="flex items-center justify-center select-none opacity-80 pointer-events-none">
                        <PixelIcon
                          name="obj-grass-03"
                          category="obstacles"
                          size={24}
                          style={{ imageRendering: 'pixelated' }}
                          onError={(e) => {
                            (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                          }}
                        />
                      </div>
                    )}

                    {/* Start Indicator Dot (subtle) */}
                    {isStartHere && !isStarHere && !isObstacleHere && (
                      <div className="w-2 h-2 rounded-full bg-emerald-400/70 shadow-[0_0_6px_rgba(52,211,153,0.8)]" />
                    )}

                    {/* Optional Coordinate Badge */}
                    {showCoordinates && (
                      <span className="absolute bottom-0.5 right-1 text-[8px] font-mono font-bold text-white/80 bg-black/60 px-1 rounded select-none border border-white/10">
                        {x},{y}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Smooth Gliding Mascot Layer */}
            <motion.div
              className="absolute z-20 pointer-events-none flex items-center justify-center"
              animate={{
                left: `${(characterPos[0] / GRID_SIZE) * 100}%`,
                top: `${(characterPos[1] / GRID_SIZE) * 100}%`,
                width: `${100 / GRID_SIZE}%`,
                height: `${100 / GRID_SIZE}%`,
              }}
              transition={{
                type: 'spring',
                stiffness: 300,
                damping: 25,
                mass: 0.7,
              }}
            >
              <div
                className={`relative flex items-center justify-center transition-transform duration-200 ${
                  isHitObstacle ? 'animate-shake' : ''
                }`}
              >
                {renderSprite(spriteTheme)}
              </div>
            </motion.div>
          </div>

          {/* Console / Status Message */}
          <div className="w-full mt-4 bg-slate-950 border border-slate-800 rounded-xl p-3 text-center">
            <p
              className={`text-xs font-bold leading-relaxed ${
                success
                  ? 'text-emerald-400'
                  : isHitObstacle
                  ? 'text-rose-400'
                  : 'text-amber-300'
              }`}
            >
              {message}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

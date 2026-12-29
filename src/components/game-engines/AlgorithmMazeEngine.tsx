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
import { PlayFullscreenButton } from '../play/PlayModeShell';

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
    color: 'bg-sky-300 border-sky-400 hover:bg-sky-200 text-black',
    desc: 'Đi thẳng 1 ô về phía trước',
  },
  {
    code: 'turn_right',
    label: 'Quay phải 90°',
    category: 'turn',
    color: 'bg-amber-400 border-amber-500 hover:bg-amber-300 text-black',
    desc: 'Xoay sang phải',
  },
  {
    code: 'turn_left',
    label: 'Quay trái 90°',
    category: 'turn',
    color: 'bg-purple-300 border-purple-400 hover:bg-purple-200 text-black',
    desc: 'Xoay sang trái 90°',
  },
  {
    code: 'jump_forward',
    label: 'Nhảy vọt 2 bước',
    category: 'motion',
    color: 'bg-emerald-300 border-emerald-400 hover:bg-emerald-200 text-black',
    desc: 'Nhảy qua 2 ô thẳng hàng',
  },
  {
    code: 'repeat_2[move_forward]',
    label: 'Lặp 2 lần [Tiến]',
    category: 'control',
    color: 'bg-orange-300 border-orange-400 hover:bg-orange-200 text-black',
    desc: 'Thực hiện 2 bước tiến',
  },
  {
    code: 'repeat_3[move_forward]',
    label: 'Lặp 3 lần [Tiến]',
    category: 'control',
    color: 'bg-yellow-300 border-yellow-400 hover:bg-yellow-200 text-black',
    desc: 'Thực hiện 3 bước tiến',
  },
  {
    code: 'meow_sound',
    label: 'Phát tín hiệu vui',
    category: 'action',
    color: 'bg-pink-300 border-pink-400 hover:bg-pink-200 text-black',
    desc: 'Nhân vật phát âm thanh',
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
  const [isClaimingReward, setIsClaimingReward] = useState(false);
  const [isLandscapeCompact, setIsLandscapeCompact] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.matchMedia('(orientation: landscape) and (max-height: 520px) and (max-width: 1023px)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined') return;
    let mq: MediaQueryList;
    try {
      mq = window.matchMedia('(orientation: landscape) and (max-height: 520px) and (max-width: 1023px)');
    } catch {
      return;
    }
    const handler = (e: MediaQueryListEvent) => setIsLandscapeCompact(e.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', handler);
      return () => mq.removeEventListener('change', handler);
    }
    (mq as any).addListener?.(handler);
    return () => {
      (mq as any).removeListener?.(handler);
    };
  }, []);

  const [toastVisible, setToastVisible] = useState(true);

  useEffect(() => {
    if (!message) return;
    setToastVisible(true);
    if (isRunning) return;
    const timer = setTimeout(() => setToastVisible(false), 5000);
    return () => clearTimeout(timer);
  }, [message, isRunning, lesson.lesson_num, lesson.title]);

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
    setIsClaimingReward(false);
  }, [lesson.lesson_num, lesson.title, lesson.start_scene_json]);

  const resetSimulation = () => {
    isCancelledRef.current = true;
    setCharacterPos(initialScene.cat_pos || [0, 0]);
    setCharacterDir(initialScene.cat_dir || 'right');
    setIsRunning(false);
    setActiveStepIndex(-1);
    setIsHitObstacle(false);
    setIsClaimingReward(false);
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

  const handleClaimSuccessReward = async () => {
    if (isClaimingReward) return;
    setIsClaimingReward(true);
    setMessage(
      lesson.xp_reward
        ? `🎉 Xuất sắc! Đang ghi nhận kết quả và chuyển sang màn tiếp theo... 🚀`
        : `🎉 Xuất sắc! Bé đã hoàn thành bài học! 🚀`
    );
    try {
      await onLessonComplete(blocksWorkplace);
    } catch (e) {
      console.error('Lỗi khi nhận thưởng bài học:', e);
      setIsClaimingReward(false);
    }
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
    <div className="flex flex-col text-left w-full font-sans max-lg:fixed max-lg:inset-0 max-lg:z-50 max-lg:bg-slate-950 max-lg:h-[100dvh] max-lg:w-screen max-lg:overflow-hidden max-lg:pt-[max(0.375rem,env(safe-area-inset-top))] max-lg:pb-[max(0.375rem,env(safe-area-inset-bottom))] max-lg:pl-[max(0.375rem,env(safe-area-inset-left))] max-lg:pr-[max(0.375rem,env(safe-area-inset-right))] max-lg:gap-1.5 lg:relative lg:h-auto lg:gap-3.5 lg:bg-white lg:rounded-3xl lg:p-5 lg:md:p-8 lg:shadow-xl lg:border lg:border-slate-200/80 lg:max-w-6xl lg:mx-auto">
      
      {/* 1A. Mini Header Cố Định Cho Mobile & iPad (~42px, không cuộn) */}
      <div className="max-lg:flex lg:hidden items-center justify-between gap-1.5 bg-slate-900/95 border border-slate-800 px-2 py-1.5 rounded-xl text-white shrink-0 shadow-md">
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <button
            onClick={() => {
              isCancelledRef.current = true;
              onBack();
            }}
            aria-label="Quay lại"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors cursor-pointer shrink-0"
            title="Quay lại"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="sr-only">Quay lại</span>
          </button>
          <div className="min-w-0 flex-1">
            <span className="font-black text-[11px] text-slate-100 leading-snug break-words line-clamp-2 block">
              Bài {lesson.lesson_num}: {lesson.title}
            </span>
          </div>
        </div>

        {/* Nút hành động trực tiếp trên Mobile Header */}
        <div className="flex items-center gap-1.5 shrink-0">
          {!success ? (
            <>
              <button
                type="button"
                onClick={runSimulation}
                disabled={isRunning || blocksWorkplace.length === 0}
                className={`min-h-[52px] flex items-center gap-1 px-3 rounded-xl text-xs font-black shadow-sm transition-all cursor-pointer ${
                  isRunning
                    ? 'bg-emerald-400 opacity-85 animate-pulse text-black ring-2 ring-emerald-300'
                    : 'bg-emerald-400 hover:bg-emerald-300 active:scale-95 text-black disabled:opacity-50'
                }`}
                aria-label="Chạy thuật toán"
                title="Chạy thuật toán"
              >
                <Flag className="w-4 h-4 fill-black text-black shrink-0" />
                <span>{isRunning ? 'Chạy...' : 'Chạy'}</span>
              </button>

              <button
                type="button"
                onClick={resetSimulation}
                disabled={isRunning}
                aria-label="Đặt lại vị trí"
                className="min-w-[48px] min-h-[48px] px-2 flex items-center justify-center gap-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer"
                title="Đặt lại vị trí"
              >
                <RotateCcw className="w-4 h-4 shrink-0" />
                <span className="text-[11px] font-black hidden min-[400px]:inline">Đặt lại</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleClaimSuccessReward}
              disabled={isClaimingReward}
              className="min-h-[52px] flex items-center gap-1.5 px-2.5 sm:px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-black text-[11px] sm:text-xs shadow-lg cursor-pointer transition-all active:scale-95 animate-bounce motion-reduce:animate-none disabled:opacity-80 disabled:cursor-wait"
            >
              <Award className="w-4 h-4 text-black shrink-0" />
              <span>{isClaimingReward ? 'Đang Chuyển...' : 'Nhận Thưởng'}</span>
            </button>
          )}
          <PlayFullscreenButton />
        </div>
      </div>

      {/* 1B. Top Header Bar Cho Desktop (>= 1024px) */}
      <div className="hidden lg:flex flex-wrap justify-between items-center pb-4 mb-3 border-b border-slate-100 gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => {
              isCancelledRef.current = true;
              onBack();
            }}
            className="min-h-[48px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors cursor-pointer flex items-center gap-1.5 shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trở Lại</span>
          </button>
          <div className="min-w-0">
            <span className="text-[10px] font-black text-amber-700 uppercase tracking-wider flex items-center gap-1.5">
              <BrainCircuit className="w-3.5 h-3.5 shrink-0" /> TƯ DUY THUẬT TOÁN & MÊ CUNG CHÚ KHỈ
              <Mascot pose="banana" size={18} />
            </span>
            <h3 className="text-lg md:text-xl font-black text-slate-800 break-words">
              Bài {lesson.lesson_num}: {lesson.title}
            </h3>
          </div>
        </div>

        {/* Theme Avatar Selector & XP */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl text-xs font-bold text-slate-600 border border-slate-200">
            <button
              onClick={() => setSpriteTheme('monkey')}
              className={`min-h-[48px] px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'monkey'
                  ? 'bg-amber-400 text-black shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Chú Khỉ Thông Minh (Mặc định)"
            >
              <CharacterSprite theme="monkey" size={18} />
              <span>Khỉ Con</span>
            </button>
            <button
              onClick={() => setSpriteTheme('cat')}
              className={`min-h-[48px] px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'cat'
                  ? 'bg-amber-400 text-black shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Mèo Con"
            >
              <CharacterSprite theme="cat" size={18} />
              <span>Mèo</span>
            </button>
            <button
              onClick={() => setSpriteTheme('robot')}
              className={`min-h-[48px] px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'robot'
                  ? 'bg-sky-300 text-black shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Robot Trí Tuệ"
            >
              <CharacterSprite theme="robot" size={18} />
              <span>Robot</span>
            </button>
            <button
              onClick={() => setSpriteTheme('spaceship')}
              className={`min-h-[48px] px-2.5 py-1 rounded-lg transition-all flex items-center gap-1.5 ${
                spriteTheme === 'spaceship'
                  ? 'bg-rose-300 text-black shadow-xs font-black'
                  : 'hover:bg-slate-200 text-slate-600'
              }`}
              title="Nhân vật Phi Thuyền"
            >
              <CharacterSprite theme="spaceship" size={18} />
              <span>Tàu</span>
            </button>
          </div>

          {Boolean(lesson.xp_reward) && (
            <div className="flex items-center gap-1.5 min-h-[48px] bg-amber-400 border border-amber-500 text-black px-3 py-1.5 rounded-xl text-xs font-black shadow-2xs">
              <Sparkles className="w-4 h-4 text-black" />
              <span>+{lesson.xp_reward} XP</span>
            </div>
          )}
          <PlayFullscreenButton />
        </div>
      </div>

      {/* Pedagogical Concept Bar (Desktop only) */}
      <div className="hidden lg:flex bg-indigo-50/60 border border-indigo-100 rounded-2xl p-3 mb-3 items-center justify-between gap-3 text-xs shrink-0">
        <div className="flex items-center gap-2 text-indigo-900 font-bold">
          <Compass className="w-4 h-4 text-indigo-600 shrink-0" />
          <span>Mục tiêu bài học:</span>
          <span className="font-normal text-slate-700">{lesson.content || 'Dẫn đường cho nhân vật vượt chướng ngại vật đến ngôi sao vàng'}</span>
        </div>
        <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-slate-700">
          <span className="bg-amber-400 text-black px-2 py-0.5 rounded-md border border-amber-500">🧩 Tuần tự</span>
          <span className="bg-sky-300 text-black px-2 py-0.5 rounded-md border border-sky-400">↩️ Hướng xoay</span>
          <span className="bg-orange-300 text-black px-2 py-0.5 rounded-md border border-orange-400">🔄 Vòng lặp</span>
        </div>
      </div>

      {/* Floating Toast trên Mobile/iPad */}
      {message && toastVisible && (
        <div className={`max-lg:pointer-events-none max-lg:fixed max-lg:top-[max(4rem,calc(env(safe-area-inset-top)+3.5rem))] max-lg:left-1/2 max-lg:-translate-x-1/2 max-lg:z-50 max-lg:px-3 max-lg:py-1.5 max-lg:rounded-xl max-lg:text-xs max-lg:font-black max-lg:shadow-xl max-lg:max-w-[90vw] max-lg:flex max-lg:items-center max-lg:gap-2 ${
          success
            ? 'max-lg:bg-emerald-400 max-lg:text-black max-lg:border-2 max-lg:border-emerald-500'
            : isHitObstacle
            ? 'max-lg:bg-rose-500 max-lg:text-white max-lg:border-2 max-lg:border-rose-600'
            : 'max-lg:bg-amber-400 max-lg:text-black max-lg:border-2 max-lg:border-amber-500'
        } lg:hidden`}>
          <Mascot pose={getSpritePose()} size={18} />
          <span className="truncate">{message}</span>
        </div>
      )}

      {/* 2. Main Workspace: Cố định 2 phần Trên-Dưới trên Mobile/iPad */}
      <div
        className={
          isLandscapeCompact
            ? 'flex-1 min-h-0 w-full grid grid-cols-12 gap-2 overflow-hidden items-stretch'
            : 'flex-1 min-h-0 w-full flex flex-col max-lg:overflow-hidden max-lg:gap-1.5 lg:grid lg:grid-cols-12 lg:gap-5 lg:items-start'
        }
      >
        
        {/* === PHẦN 1: SÂN KHẤU MÊ CUNG 2D (Cố định ở NỬA TRÊN trên Mobile/iPad, Cột 3 trên Desktop) === */}
        <div
          className={
            isLandscapeCompact
              ? 'col-span-5 bg-slate-900 rounded-2xl p-1.5 border-2 border-slate-800 text-white flex flex-col items-center min-w-0 min-h-0 h-full overflow-y-auto no-scrollbar'
              : 'order-1 lg:order-3 lg:col-span-4 bg-slate-900 rounded-2xl lg:rounded-3xl p-1.5 lg:p-5 border-2 lg:border-4 border-slate-800 text-white flex flex-col items-center shrink-0 w-full max-lg:max-w-[340px] max-lg:sm:max-w-[400px] max-lg:mx-auto'
          }
        >
          {/* Top toolbar of Stage */}
          <div className="w-full flex flex-wrap items-center justify-between gap-1 mb-1 px-1">
            <div className="text-[10px] font-mono font-black uppercase tracking-wider text-white flex items-center gap-1.5 min-w-0">
              <Compass className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span className="truncate">SÂN KHẤU MÊ CUNG ({GRID_SIZE}x{GRID_SIZE})</span>
              {Boolean(lesson.xp_reward) && (
                <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black bg-amber-400 text-black shrink-0">
                  +{lesson.xp_reward} XP
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setShowCoordinates(!showCoordinates)}
                className={`min-h-[48px] px-2 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center gap-1 border ${
                  showCoordinates
                    ? 'bg-sky-300 text-black border-sky-400 shadow-xs'
                    : 'bg-slate-800 text-slate-200 border-slate-700 hover:text-white'
                }`}
                title="Bật/Tắt hiển thị số tọa độ (X, Y) trên từng ô"
              >
                <Grid3X3 className="w-3 h-3 text-current" />
                <span>{showCoordinates ? 'Ẩn Tọa Độ' : 'Tọa Độ'}</span>
              </button>
            </div>
          </div>

          {/* Theme Selector Pills */}
          <div className="w-full grid grid-cols-2 sm:grid-cols-4 gap-1 mb-1 p-1 bg-slate-950/80 border border-slate-800 rounded-xl">
            {MAZE_THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                onClick={() => setMazeThemeBg(theme.bg)}
                className={`col-span-1 min-w-0 min-h-[48px] px-1.5 py-1 rounded-lg text-[10px] font-black transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  mazeThemeBg === theme.bg
                    ? 'bg-amber-400 text-black shadow-sm'
                    : 'text-slate-200 hover:text-white hover:bg-slate-800 bg-slate-900/60'
                }`}
                title={`Đổi phông nền sân khấu sang ${theme.name}`}
              >
                {theme.id === 'space' ? (
                  <Rocket className="w-3 h-3 shrink-0 text-current" />
                ) : (
                  <PixelIcon
                    name={theme.icon}
                    category={theme.category || 'icons'}
                    size={12}
                    style={{ imageRendering: 'pixelated' }}
                  />
                )}
                <span className="whitespace-nowrap">{theme.name}</span>
              </button>
            ))}
          </div>

          {/* Grid Stage: Cố định tỷ lệ vuông không bẹp hay tràn màn hình */}
          <div
            className={`relative w-full aspect-square rounded-xl overflow-hidden border-2 border-indigo-500/40 shadow-xl p-2 select-none bg-slate-950/20 mx-auto ${
              isLandscapeCompact
                ? 'max-w-[min(280px,calc(100dvh-200px))]'
                : 'max-w-[min(320px,32vh)] sm:max-w-[min(380px,32vh)]'
            }`}
          >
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
                        <PixelIcon name="trophy-gold" size={28} style={{ imageRendering: 'pixelated' }} />
                      </div>
                    )}

                    {/* Obstacle Representation */}
                    {isObstacleHere && (
                      <div className="flex items-center justify-center select-none">
                        {obsInfo?.type === 'river' ? (
                          <PixelTile
                            name="water/water_00"
                            size={30}
                            className="rounded-lg shadow-inner"
                            style={{ imageRendering: 'pixelated' }}
                          />
                        ) : obsInfo?.type === 'tree' ? (
                          <PixelIcon
                            name={obsInfo.name || 'obj-tree-002'}
                            category="obstacles"
                            size={28}
                            style={{ imageRendering: 'pixelated' }}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                            }}
                          />
                        ) : obsInfo?.type === 'grass' ? (
                          <PixelIcon
                            name={obsInfo.name || 'obj-grass-03'}
                            category="obstacles"
                            size={24}
                            style={{ imageRendering: 'pixelated' }}
                            onError={(e) => {
                              (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                            }}
                          />
                        ) : (
                          <PixelIcon
                            name={obsInfo?.name || 'obj-stone-001'}
                            category="obstacles"
                            size={26}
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
                          size={22}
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

          {/* Console / Status Message (Desktop) */}
          <div className="hidden lg:block w-full mt-3 bg-slate-950 border border-slate-800 rounded-xl p-2.5 text-center">
            <p
              className={`text-xs font-black leading-relaxed ${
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

        {/* === PHẦN 2: KHU VỰC LẬP TRÌNH (Cố định ở NỬA DƯỚI trên Mobile/iPad, 2 Cột Trái trên Desktop) === */}
        <div
          className={
            isLandscapeCompact
              ? 'col-span-7 h-full min-h-0 min-w-0 w-full grid grid-cols-2 gap-2 overflow-hidden'
              : 'order-2 flex-1 min-h-0 w-full max-lg:grid max-lg:grid-cols-2 max-lg:gap-1.5 lg:contents'
          }
        >
          
          {/* CỘT 1: KHO LỆNH THUẬT TOÁN */}
          <div className="lg:col-span-4 lg:order-1 bg-slate-900 max-lg:border max-lg:border-slate-800 lg:bg-slate-50 rounded-2xl p-2 lg:p-4 border-slate-200/80 flex flex-col h-full overflow-hidden">
            <h4 className="text-xs font-black text-white lg:text-slate-900 mb-2 uppercase tracking-wider flex items-center justify-between pb-1.5 border-b border-slate-800 lg:border-slate-200 shrink-0">
              <span>📦 KHO LỆNH</span>
              <span className="text-[10px] text-slate-200 lg:text-slate-600 font-bold">Chạm để thêm</span>
            </h4>

            <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
              {TOOLBOX.map((tool) => (
                <button
                  key={tool.code}
                  type="button"
                  onClick={() => addBlock(tool.code)}
                  disabled={isRunning || success}
                  className={`w-full min-h-[48px] text-left p-2 sm:p-2.5 rounded-xl border font-black text-xs flex items-center justify-between gap-1 shadow-xs transition-all cursor-pointer active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed ${tool.color}`}
                >
                  <div className="min-w-0">
                    <span className="block text-xs font-black text-black leading-tight break-words">{tool.label}</span>
                    <span className="text-[10px] font-bold text-black block leading-tight break-words">{tool.desc}</span>
                  </div>
                  <Plus className="w-4 h-4 shrink-0 stroke-[3] text-black" />
                </button>
              ))}
            </div>
          </div>

          {/* CỘT 2: KỊCH BẢN THUẬT TOÁN */}
          <div className="lg:col-span-4 lg:order-2 bg-slate-900 max-lg:border max-lg:border-slate-800 lg:bg-purple-50/40 rounded-2xl p-2 lg:p-4 lg:border-2 lg:border-dashed lg:border-purple-200 flex flex-col h-full overflow-hidden justify-between">
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="flex justify-between items-center gap-1 mb-2 pb-1.5 border-b border-slate-800 lg:border-purple-100 shrink-0">
                <h4 className="text-xs font-black text-amber-300 lg:text-purple-950 uppercase tracking-wider truncate min-w-0">
                  📑 KỊCH BẢN ({blocksWorkplace.length}/10)
                </h4>
                {blocksWorkplace.length > 0 && !isRunning && (
                  <button
                    onClick={clearBlocks}
                    className="min-w-[48px] min-h-[48px] -my-2 flex items-center justify-center gap-1 text-[10px] sm:text-xs text-rose-300 hover:text-rose-200 lg:text-rose-600 font-black cursor-pointer shrink-0"
                    title="Xóa hết kịch bản"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Xóa hết</span>
                  </button>
                )}
              </div>

              {blocksWorkplace.length === 0 ? (
                <div className="flex-1 flex items-center justify-center text-center p-3 text-xs text-white font-bold bg-slate-800/80 rounded-xl border border-slate-700">
                  Chạm lệnh ở Kho Lệnh để lập trình đường đi! 🧭
                </div>
              ) : (
                <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 pr-0.5">
                  {blocksWorkplace.map((code, idx) => {
                    const resolved = TOOLBOX.find((t) => t.code === code);
                    const isStepping = activeStepIndex === idx;

                    return (
                      <div
                        key={idx}
                        className={`p-1.5 pl-2 min-h-[48px] rounded-xl text-xs font-black flex items-center justify-between gap-1 shadow-xs transition-all ${
                          isStepping
                            ? 'ring-3 ring-amber-400 scale-102 bg-amber-400 text-black shadow-md'
                            : resolved?.color || 'bg-amber-300 text-black border border-amber-400'
                        }`}
                      >
                        <span className="truncate text-black font-black min-w-0">
                          {idx + 1}. {resolved?.label || code}
                        </span>
                        {!isRunning && (
                          <button
                            onClick={() => removeBlock(idx)}
                            aria-label="Xóa bước này"
                            className="min-w-[48px] min-h-[48px] flex items-center justify-center text-black hover:text-rose-700 cursor-pointer shrink-0"
                            title="Xóa bước này"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Execution Controls on Desktop */}
            <div className="hidden lg:flex pt-3 border-t border-purple-100 gap-2 shrink-0">
              {!success ? (
                <>
                  <button
                    type="button"
                    onClick={runSimulation}
                    disabled={isRunning || blocksWorkplace.length === 0}
                    className="flex-1 min-h-[52px] py-2.5 bg-gradient-to-r from-emerald-400 to-green-400 hover:from-emerald-300 hover:to-green-300 text-black font-black text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 transition-all active:scale-98"
                  >
                    <Flag className="w-4 h-4 fill-black text-black" />
                    <span>{isRunning ? 'Đang Chạy...' : 'CHẠY THUẬT TOÁN'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={resetSimulation}
                    disabled={isRunning}
                    className="min-w-[48px] min-h-[48px] py-2.5 px-4 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                    title="Đặt lại vị trí ban đầu"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Đặt lại</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={handleClaimSuccessReward}
                  disabled={isClaimingReward}
                  className="w-full py-3 bg-gradient-to-r from-amber-400 to-yellow-400 hover:opacity-95 text-black font-black text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all active:scale-98 animate-bounce motion-reduce:animate-none disabled:opacity-80 disabled:cursor-wait"
                >
                  <Award className="w-5 h-5 text-black" />
                  <span>
                    {isClaimingReward
                      ? 'ĐANG CẬP NHẬT THƯỞNG & CHUYỂN MÀN...'
                      : lesson.xp_reward
                      ? `NHẬN +${lesson.xp_reward} XP & TIẾP TỤC ➜`
                      : 'HOÀN THÀNH BÀI HỌC ➜'}
                  </span>
                </button>
              )}
            </div>
          </div>

        </div>

      </div>
    </div>
  );
}

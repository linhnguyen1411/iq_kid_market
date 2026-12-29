import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Code, Plus, Trash2, Pencil, CheckCircle2, XCircle,
  ExternalLink, Layers, BookOpen, Sparkles, Play, RotateCcw,
  Compass, Flag, HelpCircle, ArrowRight, Wand2, Dices, Eraser,
  Bot, Rocket, Eye
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Mascot, PixelIcon, PixelBackground, PixelTile, MascotPose } from '@ngochoinct/ui-builder/react';
import { ScratchCourse, ScratchLesson } from '../../types';
import { api } from '../../services/api';
import { paths } from '../../routes/paths';
import { playSynthSound } from '../../components/game-engines/soundUtils';
import { CharacterSprite } from '../../components/game-engines/CharacterSprite';
import { AdminStageLessonEditor } from './AdminStageLessonEditor';

type ToolMode = 'character' | 'star' | 'rock' | 'tree' | 'river' | 'grass' | 'erase';
type Direction = 'right' | 'down' | 'left' | 'up';
type SpriteTheme = 'monkey' | 'cat' | 'robot' | 'spaceship';
type GoalTheme = 'star' | 'flag' | 'banana';
type ObstacleType = 'rock' | 'tree' | 'river' | 'grass';

interface ObstacleItem {
  pos: [number, number];
  type: ObstacleType;
}

const DIRS: Direction[] = ['right', 'down', 'left', 'up'];
const DIR_DELTAS: Record<Direction, [number, number]> = {
  right: [1, 0],
  down: [0, 1],
  left: [-1, 0],
  up: [0, -1],
};

const DIR_ROTATION: Record<Direction, string> = {
  right: 'rotate-0',
  down: 'rotate-90',
  left: 'rotate-180',
  up: 'rotate-270',
};

const DIR_LABEL: Record<Direction, string> = {
  right: 'Đông (Phải)',
  down: 'Nam (Dưới)',
  left: 'Tây (Trái)',
  up: 'Bắc (Trên)',
};

function turnRight(d: Direction): Direction {
  return DIRS[(DIRS.indexOf(d) + 1) % 4];
}

function turnLeft(d: Direction): Direction {
  return DIRS[(DIRS.indexOf(d) + 3) % 4];
}

// Available command toolbox blocks
const AVAILABLE_BLOCKS = [
  { code: 'move_forward', label: 'Tiến 1 bước', color: 'bg-blue-600 hover:bg-blue-500 border-blue-700' },
  { code: 'turn_right', label: 'Quay phải 90°', color: 'bg-indigo-600 hover:bg-indigo-500 border-indigo-700' },
  { code: 'turn_left', label: 'Quay trái 90°', color: 'bg-purple-600 hover:bg-purple-500 border-purple-700' },
  { code: 'jump_forward', label: 'Nhảy vọt 2 bước', color: 'bg-cyan-600 hover:bg-cyan-500 border-cyan-700' },
  { code: 'repeat_2[move_forward]', label: 'Lặp 2 lần [Tiến]', color: 'bg-orange-500 hover:bg-orange-400 border-orange-600' },
  { code: 'repeat_3[move_forward]', label: 'Lặp 3 lần [Tiến]', color: 'bg-amber-500 hover:bg-amber-400 border-amber-600' },
  { code: 'meow_sound', label: 'Phát tín hiệu âm thanh', color: 'bg-pink-600 hover:bg-pink-500 border-pink-700' },
];

export const AdminScratchTab: React.FC = () => {
  const [courses, setCourses] = useState<ScratchCourse[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<string>('');
  const [editingLessonId, setEditingLessonId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Lesson Metadata Form
  const [lessonNum, setLessonNum] = useState<number>(1);
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonContent, setLessonContent] = useState('');
  const [xpReward, setXpReward] = useState(50);
  const [engineType, setEngineType] = useState<'algorithm_maze' | 'scratch_studio' | 'stage_story'>('algorithm_maze');

  // Visual 2D Grid Studio States
  const [gridSize, setGridSize] = useState<number>(4);
  const [characterPos, setCharacterPos] = useState<[number, number]>([0, 0]);
  const [characterDir, setCharacterDir] = useState<Direction>('right');
  const [characterSprite, setCharacterSprite] = useState<SpriteTheme>('monkey');
  const [starPos, setStarPos] = useState<[number, number]>([3, 0]);
  const [starIcon, setStarIcon] = useState<GoalTheme>('star');
  const [obstacles, setObstacles] = useState<[number, number][]>([]);
  const [obstacleDetails, setObstacleDetails] = useState<ObstacleItem[]>([]);
  const [toolMode, setToolMode] = useState<ToolMode>('rock');
  const [autoSyncScript, setAutoSyncScript] = useState<boolean>(true);

  // Target Script Blocks
  const [targetBlocks, setTargetBlocks] = useState<string[]>(['move_forward', 'move_forward', 'turn_right', 'move_forward']);

  // Simulation test state
  const [isSimulating, setIsSimulating] = useState(false);
  const [simPos, setSimPos] = useState<[number, number]>([0, 0]);
  const [simDir, setSimDir] = useState<Direction>('right');
  const [simActiveStep, setSimActiveStep] = useState<number>(-1);
  const [simHitObstacle, setSimHitObstacle] = useState(false);
  const [simStatusMsg, setSimStatusMsg] = useState<string | null>(null);
  const isCancelledRef = useRef(false);

  // New Course Form Modal / toggle
  const [showNewCourseModal, setShowNewCourseModal] = useState(false);
  const [newCourseTitle, setNewCourseTitle] = useState('');
  const [newCourseDesc, setNewCourseDesc] = useState('');
  const [newCourseDifficulty, setNewCourseDifficulty] = useState('Cơ bản');
  const [newCourseType, setNewCourseType] = useState<'algorithm_maze' | 'scratch_studio' | 'stage_story'>('algorithm_maze');

  // Stage story lesson authoring
  const [stageLesson, setStageLesson] = useState<ScratchLesson | null>(null);
  const [stageCreating, setStageCreating] = useState(false);
  const [stageEditorNonce, setStageEditorNonce] = useState(0);
  const [deleteTarget, setDeleteTarget] = useState<ScratchLesson | null>(null);
  const [deleting, setDeleting] = useState(false);
  const stageEditorActive = stageCreating || stageLesson !== null;

  const loadCourses = useCallback(async () => {
    try {
      setLoading(true);
      const data = await api.scratch.getCourses();
      setCourses(data || []);
      if (!selectedCourseId && data && data.length > 0) {
        setSelectedCourseId(data[0].id);
      }
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi tải danh sách khóa học Scratch' });
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId]);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0];

  // ----------------------------------------------------
  // BFS Pathfinder Algorithm to calculate optimal path & command sequence
  // ----------------------------------------------------
  const pathfindingResult = useMemo(() => {
    const isBlocked = (x: number, y: number) =>
      obstacles.some(([ox, oy]) => ox === x && oy === y);

    if (characterPos[0] === starPos[0] && characterPos[1] === starPos[1]) {
      return { success: true, commands: [], pathCoords: [characterPos] };
    }

    interface QueueState {
      x: number;
      y: number;
      dir: Direction;
      commands: string[];
      pathCoords: [number, number][];
    }

    const queue: QueueState[] = [
      {
        x: characterPos[0],
        y: characterPos[1],
        dir: characterDir,
        commands: [],
        pathCoords: [characterPos],
      },
    ];

    const visited = new Set<string>();
    visited.add(`${characterPos[0]},${characterPos[1]},${characterDir}`);

    while (queue.length > 0) {
      const cur = queue.shift()!;

      if (cur.x === starPos[0] && cur.y === starPos[1]) {
        return {
          success: true,
          commands: cur.commands,
          pathCoords: cur.pathCoords,
        };
      }

      // 1. Action: move_forward
      const [dx, dy] = DIR_DELTAS[cur.dir];
      const nextX = cur.x + dx;
      const nextY = cur.y + dy;

      if (
        nextX >= 0 &&
        nextX < gridSize &&
        nextY >= 0 &&
        nextY < gridSize &&
        !isBlocked(nextX, nextY)
      ) {
        const key = `${nextX},${nextY},${cur.dir}`;
        if (!visited.has(key)) {
          visited.add(key);
          queue.push({
            x: nextX,
            y: nextY,
            dir: cur.dir,
            commands: [...cur.commands, 'move_forward'],
            pathCoords: [...cur.pathCoords, [nextX, nextY]],
          });
        }
      }

      // 2. Action: turn_right
      const nextDirR = turnRight(cur.dir);
      const keyR = `${cur.x},${cur.y},${nextDirR}`;
      if (!visited.has(keyR)) {
        visited.add(keyR);
        queue.push({
          x: cur.x,
          y: cur.y,
          dir: nextDirR,
          commands: [...cur.commands, 'turn_right'],
          pathCoords: cur.pathCoords,
        });
      }

      // 3. Action: turn_left
      const nextDirL = turnLeft(cur.dir);
      const keyL = `${cur.x},${cur.y},${nextDirL}`;
      if (!visited.has(keyL)) {
        visited.add(keyL);
        queue.push({
          x: cur.x,
          y: cur.y,
          dir: nextDirL,
          commands: [...cur.commands, 'turn_left'],
          pathCoords: cur.pathCoords,
        });
      }
    }

    return { success: false, commands: [], pathCoords: [] };
  }, [gridSize, characterPos, characterDir, starPos, obstacles]);

  // Auto-sync calculated path commands to targetBlocks if enabled
  useEffect(() => {
    if (autoSyncScript && pathfindingResult.success && pathfindingResult.commands.length > 0) {
      setTargetBlocks(pathfindingResult.commands);
    }
  }, [autoSyncScript, pathfindingResult]);

  // ----------------------------------------------------
  // Grid Interaction Handlers
  // ----------------------------------------------------
  const handleApplyToolToCell = (x: number, y: number, mode: ToolMode) => {
    playSynthSound('click');

    if (mode === 'character') {
      if (starPos[0] === x && starPos[1] === y) return;
      setCharacterPos([x, y]);
      // Remove obstacles from this cell
      setObstacles((prev) => prev.filter(([ox, oy]) => !(ox === x && oy === y)));
      setObstacleDetails((prev) => prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)));
    } else if (mode === 'star') {
      if (characterPos[0] === x && characterPos[1] === y) return;
      setStarPos([x, y]);
      // Remove obstacles from this cell
      setObstacles((prev) => prev.filter(([ox, oy]) => !(ox === x && oy === y)));
      setObstacleDetails((prev) => prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)));
    } else if (mode === 'erase') {
      if ((characterPos[0] === x && characterPos[1] === y) || (starPos[0] === x && starPos[1] === y)) return;
      setObstacles((prev) => prev.filter(([ox, oy]) => !(ox === x && oy === y)));
      setObstacleDetails((prev) => prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)));
    } else {
      // Placing obstacles: rock, tree, river, grass
      if ((characterPos[0] === x && characterPos[1] === y) || (starPos[0] === x && starPos[1] === y)) return;

      const isWalkable = mode === 'grass';
      const existingObs = obstacles.some(([ox, oy]) => ox === x && oy === y);

      if (isWalkable) {
        // Grass removes blocking obstacle and adds decorative grass
        setObstacles((prev) => prev.filter(([ox, oy]) => !(ox === x && oy === y)));
        setObstacleDetails((prev) => [
          ...prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)),
          { pos: [x, y], type: 'grass' },
        ]);
      } else {
        // Blocking obstacle (rock, tree, river)
        if (existingObs) {
          // Update type if already exists, or toggle off if clicking same type
          const curDetail = obstacleDetails.find((o) => o.pos[0] === x && o.pos[1] === y);
          if (curDetail?.type === mode) {
            setObstacles((prev) => prev.filter(([ox, oy]) => !(ox === x && oy === y)));
            setObstacleDetails((prev) => prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)));
          } else {
            setObstacleDetails((prev) => [
              ...prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)),
              { pos: [x, y], type: mode },
            ]);
          }
        } else {
          setObstacles((prev) => [...prev, [x, y]]);
          setObstacleDetails((prev) => [
            ...prev.filter((o) => !(o.pos[0] === x && o.pos[1] === y)),
            { pos: [x, y], type: mode },
          ]);
        }
      }
    }
  };

  const handleCellClick = (x: number, y: number) => {
    // If clicking on character, rotate direction
    if (characterPos[0] === x && characterPos[1] === y) {
      playSynthSound('click');
      setCharacterDir((prev) => turnRight(prev));
      return;
    }
    handleApplyToolToCell(x, y, toolMode);
  };

  // Clear or reset form
  const clearLessonForm = () => {
    setEditingLessonId(null);
    setStageLesson(null);
    setStageCreating(false);
    setLessonNum((selectedCourse?.lessons?.length || 0) + 1);
    setLessonTitle('');
    setLessonContent('Lắp ráp các khối lệnh để điều khiển nhân vật vượt chướng ngại vật đến đích.');
    setGridSize(4);
    setCharacterPos([0, 0]);
    setCharacterDir('right');
    setCharacterSprite('monkey');
    setStarPos([3, 0]);
    setStarIcon('star');
    setObstacles([]);
    setObstacleDetails([]);
    setTargetBlocks(['move_forward', 'move_forward', 'turn_right', 'move_forward']);
    setXpReward(50);
    setEngineType(
      selectedCourse?.course_type === 'stage_story' ? 'stage_story' : (selectedCourse?.course_type || 'algorithm_maze')
    );
    setSimStatusMsg(null);
  };

  const openStageLesson = (lesson: ScratchLesson | null) => {
    setMsg(null);
    setStageLesson(lesson);
    setStageCreating(lesson === null);
    setStageEditorNonce((n) => n + 1);
    setEditingLessonId(lesson ? Number(lesson.id) : null);
  };

  const openNewLesson = () => {
    if (selectedCourse?.course_type === 'stage_story') {
      openStageLesson(null);
    } else {
      clearLessonForm();
    }
  };

  const handleStageSaved = async (lesson: any, message: string) => {
    setMsg({ type: 'ok', text: message });
    playSynthSound('victory');
    if (lesson?.id) {
      setEditingLessonId(Number(lesson.id));
      setStageCreating(false);
      setStageLesson(lesson);
    }
    await loadCourses();
  };

  const confirmDeleteLesson = async () => {
    if (!deleteTarget) return;
    const lesson = deleteTarget;
    setDeleting(true);
    setMsg(null);
    try {
      await api.scratch.deleteLesson(Number(lesson.id));
      setMsg({ type: 'ok', text: `Đã xóa bài học "${lesson.title}"!` });
      playSynthSound('victory');
      if (editingLessonId === Number(lesson.id)) {
        clearLessonForm();
      }
      setDeleteTarget(null);
      await loadCourses();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi xóa bài học' });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const handleSelectLessonToEdit = (lesson: ScratchLesson) => {
    setEditingLessonId(Number(lesson.id) || null);
    setLessonNum(lesson.lesson_num);
    setLessonTitle(lesson.title);
    setLessonContent(lesson.content || '');
    setXpReward(lesson.xp_reward || 50);
    setEngineType(lesson.engine_type || selectedCourse?.course_type || 'algorithm_maze');
    setSimStatusMsg(null);

    try {
      let parsed: any = {};
      if (typeof lesson.start_scene_json === 'string' && lesson.start_scene_json.trim()) {
        parsed = JSON.parse(lesson.start_scene_json);
      } else if (lesson.start_scene_json) {
        parsed = lesson.start_scene_json;
      }

      const size = parsed.grid_size || 4;
      setGridSize(size);
      setCharacterPos(parsed.cat_pos || [0, 0]);
      setCharacterDir(parsed.cat_dir || 'right');
      setCharacterSprite(parsed.character_sprite || parsed.sprite_theme || 'monkey');
      setStarPos(parsed.star_pos || [size - 1, 0]);
      const rawObs = parsed.obstacles || [];
      const normalizedObs: [number, number][] = rawObs
        .map((o: any) => {
          if (Array.isArray(o) && o.length >= 2) return [Number(o[0]), Number(o[1])];
          if (o && typeof o === 'object') {
            if (Array.isArray(o.pos)) return [Number(o.pos[0]), Number(o.pos[1])];
            if (o.x !== undefined && o.y !== undefined) return [Number(o.x), Number(o.y)];
            if (o.col !== undefined && o.row !== undefined) return [Number(o.col), Number(o.row)];
          }
          return null;
        })
        .filter((p): p is [number, number] => p !== null);

      setObstacles(normalizedObs);

      const rawDetails = parsed.obstacle_details || [];
      const normalizedDetails: ObstacleItem[] = rawDetails.map((d: any) => {
        const p = d.pos || [d.x ?? d.col, d.y ?? d.row];
        return {
          pos: [Number(p?.[0] ?? 0), Number(p?.[1] ?? 0)] as [number, number],
          type: (d.type || 'rock') as ObstacleType,
        };
      });

      if (normalizedDetails.length === 0 && normalizedObs.length > 0) {
        normalizedObs.forEach(([x, y]) => {
          normalizedDetails.push({ pos: [x, y], type: 'rock' });
        });
      }

      setObstacleDetails(normalizedDetails);
    } catch (e) {
      console.warn('Lỗi parse start_scene_json:', e);
    }

    if (lesson.target_block_sequence) {
      const raw: any = lesson.target_block_sequence;
      const blocks: string[] = Array.isArray(raw)
        ? raw
        : typeof raw === 'string'
        ? raw.split(',')
        : [];
      setTargetBlocks(blocks.map((s: string) => String(s).trim()).filter(Boolean));
    } else {
      setTargetBlocks([]);
    }
  };

  // Randomize a fun solvable maze
  const handleRandomizeMaze = () => {
    playSynthSound('click');
    const size = gridSize;
    const start: [number, number] = [0, 0];
    const goal: [number, number] = [size - 1, Math.floor(Math.random() * size)];
    setCharacterPos(start);
    setCharacterDir('right');
    setStarPos(goal);

    // Try placing random obstacles until a valid path exists
    const obsTypes: ObstacleType[] = ['rock', 'tree', 'river', 'grass'];
    let validObs: [number, number][] = [];
    let validDetails: ObstacleItem[] = [];

    // Attempt count
    const targetObstacleCount = Math.min(Math.floor(size * 1.5), 6);
    let attempts = 0;
    while (validObs.length < targetObstacleCount && attempts < 40) {
      attempts++;
      const rx = Math.floor(Math.random() * size);
      const ry = Math.floor(Math.random() * size);
      if ((rx === start[0] && ry === start[1]) || (rx === goal[0] && ry === goal[1])) continue;
      if (validObs.some(([ox, oy]) => ox === rx && oy === ry)) continue;

      const randomType = obsTypes[Math.floor(Math.random() * (obsTypes.length - 1))]; // rock, tree, river
      const candidateObs: [number, number][] = [...validObs, [rx, ry]];

      // Check if candidate still leaves a path
      const res = findPath(size, start, 'right', goal, candidateObs);
      if (res.success) {
        validObs = candidateObs;
        validDetails.push({ pos: [rx, ry], type: randomType });
      }
    }

    setObstacles(validObs);
    setObstacleDetails(validDetails);
    playSynthSound('powerup');
  };

  // Helper BFS for randomizer
  function findPath(
    sz: number,
    start: [number, number],
    dir: Direction,
    goal: [number, number],
    obs: [number, number][]
  ) {
    const isObs = (x: number, y: number) => obs.some(([ox, oy]) => ox === x && oy === y);
    const q: Array<{ x: number; y: number; dir: Direction }> = [{ x: start[0], y: start[1], dir }];
    const visited = new Set<string>();
    visited.add(`${start[0]},${start[1]},${dir}`);

    while (q.length > 0) {
      const cur = q.shift()!;
      if (cur.x === goal[0] && cur.y === goal[1]) return { success: true };

      const [dx, dy] = DIR_DELTAS[cur.dir];
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx >= 0 && nx < sz && ny >= 0 && ny < sz && !isObs(nx, ny)) {
        const k = `${nx},${ny},${cur.dir}`;
        if (!visited.has(k)) {
          visited.add(k);
          q.push({ x: nx, y: ny, dir: cur.dir });
        }
      }

      const rDir = turnRight(cur.dir);
      const kr = `${cur.x},${cur.y},${rDir}`;
      if (!visited.has(kr)) {
        visited.add(kr);
        q.push({ x: cur.x, y: cur.y, dir: rDir });
      }

      const lDir = turnLeft(cur.dir);
      const kl = `${cur.x},${cur.y},${lDir}`;
      if (!visited.has(kl)) {
        visited.add(kl);
        q.push({ x: cur.x, y: cur.y, dir: lDir });
      }
    }
    return { success: false };
  }

  // Clear all obstacles
  const handleClearObstacles = () => {
    playSynthSound('click');
    setObstacles([]);
    setObstacleDetails([]);
  };

  // Apply calculated optimal path to script
  const handleApplyCalculatedPath = () => {
    if (pathfindingResult.success && pathfindingResult.commands.length > 0) {
      playSynthSound('powerup');
      setTargetBlocks(pathfindingResult.commands);
      setSimStatusMsg(`⚡ Đã đồng bộ ${pathfindingResult.commands.length} khối lệnh tối ưu vào kịch bản!`);
    }
  };

  // Compress commands into loops (e.g. 2x move -> repeat_2[move_forward])
  const handleCompressLoops = () => {
    playSynthSound('click');
    const result: string[] = [];
    let i = 0;
    while (i < targetBlocks.length) {
      if (
        i + 2 < targetBlocks.length &&
        targetBlocks[i] === 'move_forward' &&
        targetBlocks[i + 1] === 'move_forward' &&
        targetBlocks[i + 2] === 'move_forward'
      ) {
        result.push('repeat_3[move_forward]');
        i += 3;
      } else if (
        i + 1 < targetBlocks.length &&
        targetBlocks[i] === 'move_forward' &&
        targetBlocks[i + 1] === 'move_forward'
      ) {
        result.push('repeat_2[move_forward]');
        i += 2;
      } else {
        result.push(targetBlocks[i]);
        i++;
      }
    }
    setTargetBlocks(result);
  };

  // Save Lesson to Backend API
  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId || !lessonTitle.trim()) {
      setMsg({ type: 'err', text: 'Vui lòng nhập tên bài học!' });
      return;
    }
    if (targetBlocks.length === 0) {
      setMsg({ type: 'err', text: 'Vui lòng thiết lập chuỗi khối lệnh mục tiêu!' });
      return;
    }

    const sceneData = {
      grid_size: gridSize,
      cat_pos: characterPos,
      cat_dir: characterDir,
      character_sprite: characterSprite,
      star_pos: starPos,
      obstacles: obstacles,
      obstacle_details: obstacleDetails,
    };

    setLoading(true);
    setMsg(null);
    try {
      if (editingLessonId != null) {
        await api.scratch.updateLesson(editingLessonId, {
          title: lessonTitle.trim(),
          content: lessonContent.trim(),
          target_block_sequence: targetBlocks.join(','),
          start_scene_json: JSON.stringify(sceneData),
          xp_reward: xpReward,
          engine_type: engineType,
        });
        setMsg({ type: 'ok', text: `Đã cập nhật bài học "${lessonTitle}" thành công!` });
      } else {
        await api.scratch.createLesson({
          course_id: selectedCourseId,
          lesson_num: lessonNum,
          title: lessonTitle.trim(),
          content: lessonContent.trim(),
          target_block_sequence: targetBlocks.join(','),
          start_scene_json: JSON.stringify(sceneData),
          xp_reward: xpReward,
          engine_type: engineType,
        });
        setMsg({ type: 'ok', text: `Đã thêm bài học "${lessonTitle}" vào khóa học!` });
        clearLessonForm();
      }
      playSynthSound('victory');
      await loadCourses();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi lưu bài học Scratch' });
      playSynthSound('incorrect');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteLesson = (lesson: ScratchLesson) => {
    setDeleteTarget(lesson);
  };

  // Run Test Simulation inside the editor
  const handleRunSimulation = async () => {
    if (isSimulating) return;
    if (targetBlocks.length === 0) {
      setSimStatusMsg('⚠️ Kịch bản chưa có khối lệnh nào để chạy!');
      return;
    }

    isCancelledRef.current = false;
    setIsSimulating(true);
    setSimHitObstacle(false);
    setSimPos(characterPos);
    setSimDir(characterDir);
    setSimActiveStep(-1);
    setSimStatusMsg('Đang chạy thử nghiệm từng bước...');
    playSynthSound('click');

    let curX = characterPos[0];
    let curY = characterPos[1];
    let curD = characterDir;

    // Unroll loops
    const expanded: { cmd: string; origIdx: number }[] = [];
    targetBlocks.forEach((b, idx) => {
      if (b === 'repeat_2[move_forward]') {
        expanded.push({ cmd: 'move_forward', origIdx: idx });
        expanded.push({ cmd: 'move_forward', origIdx: idx });
      } else if (b === 'repeat_3[move_forward]') {
        expanded.push({ cmd: 'move_forward', origIdx: idx });
        expanded.push({ cmd: 'move_forward', origIdx: idx });
        expanded.push({ cmd: 'move_forward', origIdx: idx });
      } else {
        expanded.push({ cmd: b, origIdx: idx });
      }
    });

    for (let i = 0; i < expanded.length; i++) {
      if (isCancelledRef.current) break;
      const { cmd, origIdx } = expanded[i];
      setSimActiveStep(origIdx);
      playSynthSound('click');

      await new Promise((r) => setTimeout(r, 450));
      if (isCancelledRef.current) break;

      if (cmd === 'move_forward') {
        const [dx, dy] = DIR_DELTAS[curD];
        curX += dx;
        curY += dy;
      } else if (cmd === 'jump_forward') {
        const [dx, dy] = DIR_DELTAS[curD];
        curX += dx * 2;
        curY += dy * 2;
      } else if (cmd === 'turn_right') {
        curD = turnRight(curD);
        setSimDir(curD);
      } else if (cmd === 'turn_left') {
        curD = turnLeft(curD);
        setSimDir(curD);
      } else if (cmd === 'meow_sound') {
        playSynthSound('meow');
      }

      // Check bounds
      if (curX < 0 || curX >= gridSize || curY < 0 || curY >= gridSize) {
        setSimHitObstacle(true);
        playSynthSound('incorrect');
        setSimStatusMsg('Ôi không! Nhân vật bị đâm ra ngoài đường biên!');
        setIsSimulating(false);
        return;
      }

      // Check obstacles
      const hit = obstacles.some(([ox, oy]) => ox === curX && oy === curY);
      if (hit) {
        setSimPos([curX, curY]);
        setSimHitObstacle(true);
        playSynthSound('incorrect');
        const d = obstacleDetails.find((o) => o.pos[0] === curX && o.pos[1] === curY);
        const name = d?.type === 'tree' ? 'cây cối' : d?.type === 'river' ? 'dòng sông' : 'tảng đá';
        setSimStatusMsg(`Ôi không! Nhân vật đã va phải ${name}!`);
        setIsSimulating(false);
        return;
      }

      setSimPos([curX, curY]);
    }

    if (isCancelledRef.current) return;

    if (curX === starPos[0] && curY === starPos[1]) {
      playSynthSound('victory');
      setSimStatusMsg('THÀNH CÔNG RỰC RỠ! Nhân vật đã đến đúng đích!');
    } else {
      playSynthSound('incorrect');
      setSimStatusMsg('Chưa đến được đích. Hãy kiểm tra và bổ sung khối lệnh nhé!');
    }
    setIsSimulating(false);
  };

  const handleStopSimulation = () => {
    isCancelledRef.current = true;
    setIsSimulating(false);
    setSimActiveStep(-1);
    setSimPos(characterPos);
    setSimDir(characterDir);
    setSimStatusMsg('Đã đặt lại vị trí thử nghiệm ban đầu.');
  };

  // Helper to render character avatar
  const renderCharacterAvatar = (
    theme: SpriteTheme,
    size: number = 28,
    dir: Direction = 'right',
    isHit: boolean = false,
    isGoal: boolean = false
  ) => {
    return (
      <CharacterSprite
        theme={theme}
        size={size}
        direction={dir}
        isHit={isHit}
        isGoal={isGoal}
      />
    );
  };

  // Helper to render goal icon
  const renderGoalIcon = (theme: GoalTheme, size: number = 24) => {
    switch (theme) {
      case 'star':
        return <PixelIcon name="trophy-gold" size={size} />;
      case 'flag':
        return <PixelIcon name="crown-gold" size={size} />;
      case 'banana':
        return <PixelIcon name="coin-gold" size={size} />;
      default:
        return <PixelIcon name="trophy-gold" size={size} />;
    }
  };

  const handleCreateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseTitle.trim()) return;
    setLoading(true);
    setMsg(null);
    try {
      await api.scratch.createCourse({
        title: newCourseTitle,
        description: newCourseDesc || 'Khóa học lập trình kéo thả Scratch thông minh',
        difficulty: newCourseDifficulty,
        course_type: newCourseType,
      });
      setMsg({ type: 'ok', text: `Đã tạo khóa học Scratch "${newCourseTitle}"!` });
      setShowNewCourseModal(false);
      setNewCourseTitle('');
      setNewCourseDesc('');
      await loadCourses();
    } catch (err: any) {
      setMsg({ type: 'err', text: err.message || 'Lỗi khi tạo khóa học' });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header Information Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs">
        <div>
          <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider flex items-center gap-2">
            <Code className="w-4 h-4 text-indigo-600" />
            <span>STUDIO SOẠN BÀI HỌC SCRATCH & MÊ CUNG TRỰC QUAN</span>
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Thiết kế sân khấu 2D kéo thả nhân vật, chướng ngại vật & tự động tính toán kịch bản khối lệnh chuẩn.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to={paths.scratch}
            target="_blank"
            rel="noreferrer"
            className="px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:opacity-95 text-white font-bold text-xs shadow-xs flex items-center gap-1.5"
          >
            <span>Mở Studio Học Sinh</span>
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button
            type="button"
            onClick={() => setShowNewCourseModal(true)}
            className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-xs flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" /> Thêm Khóa Học
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`p-4 rounded-2xl text-xs font-bold flex items-center gap-2 ${
            msg.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          {msg.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          <span>{msg.text}</span>
        </div>
      )}

      {/* 2. Course Selection Tabs */}
      <div className="flex flex-wrap gap-2">
        {courses.map((c) => {
          const isSelected = selectedCourseId === c.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setSelectedCourseId(c.id);
                clearLessonForm();
              }}
              className={`px-4 py-3 rounded-2xl text-xs font-bold transition flex items-center gap-2 border ${
                isSelected
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                  : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200/80'
              }`}
            >
              <span>{c.thumbnail ? c.thumbnail : <PixelIcon name="book-open" size={18} />}</span>
              <span>{c.title}</span>
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] ${
                  isSelected ? 'bg-indigo-500 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {c.lessons?.length || 0} bài
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. Main Workspace: Course Lessons List (Left) + Visual Grid Game Builder (Right) */}
      {selectedCourse && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Lessons List (4 Cols) */}
          <div className="lg:col-span-4 bg-white p-5 rounded-3xl border border-slate-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <h4 className="text-xs font-black text-slate-800 uppercase tracking-wider">
                Danh Sách Bài Học ({selectedCourse.lessons?.length || 0})
              </h4>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={openNewLesson}
                  className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-700 font-bold text-xs hover:bg-indigo-100 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Soạn bài mới
                </button>
                <button
                  type="button"
                  onClick={() => openStageLesson(null)}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-700 font-bold text-xs hover:bg-amber-100 flex items-center gap-1 cursor-pointer"
                  title="Soạn bài sân khấu kể chuyện (Stage Story)"
                >
                  <Plus className="w-3.5 h-3.5" /> Bài sân khấu
                </button>
              </div>
            </div>

            <div className="space-y-2 max-h-[650px] overflow-y-auto pr-1">
              {(selectedCourse.lessons || []).map((l) => {
                const isEditing = editingLessonId === Number(l.id);
                const isStage = l.engine_type === 'stage_story';
                const isDraft = l.status === 'draft';
                const selectLesson = () => {
                  if (isStage) {
                    openStageLesson(l);
                  } else {
                    setStageLesson(null);
                    setStageCreating(false);
                    handleSelectLessonToEdit(l);
                  }
                };
                return (
                  <div
                    key={l.id}
                    className={`p-3 rounded-2xl border transition flex items-center justify-between gap-2.5 ${
                      isEditing
                        ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-200'
                        : 'border-slate-200/80 bg-slate-50/50 hover:bg-slate-100/80'
                    }`}
                  >
                    <div className="min-w-0 flex-1 cursor-pointer" onClick={selectLesson}>
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-lg bg-indigo-100 text-indigo-700 font-mono font-bold text-[11px] flex items-center justify-center shrink-0">
                          {l.lesson_num}
                        </span>
                        <p className="font-bold text-xs text-slate-800 truncate">{l.title}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1">
                        <span
                          className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                            isStage
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-sky-100 text-sky-700'
                          }`}
                        >
                          {isStage ? 'Sân khấu' : 'Mê cung'}
                        </span>
                        {isStage && (
                          <span
                            className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold ${
                              isDraft
                                ? 'bg-slate-200 text-slate-600'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isDraft ? 'Nháp' : 'Đã xuất bản'}
                          </span>
                        )}
                        {isStage && l.lesson_code && (
                          <span className="text-[10px] font-mono text-slate-400">{l.lesson_code}</span>
                        )}
                        {isStage && l.grade_level != null && (
                          <span className="text-[10px] text-slate-400">Lớp {l.grade_level}</span>
                        )}
                      </div>
                      {isStage ? (
                        <p className="text-[11px] text-slate-400 mt-1 line-clamp-1">
                          {l.goal || l.description || 'Chưa có mục tiêu'}
                        </p>
                      ) : (
                        <p className="text-[11px] text-slate-400 mt-1 line-clamp-1 font-mono">
                          Lệnh: <span className="text-indigo-600 font-bold">{l.target_block_sequence || '—'}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={selectLesson}
                        className="p-1.5 rounded-lg text-indigo-600 hover:bg-indigo-100 font-bold"
                        title={isStage ? 'Chỉnh sửa bài sân khấu' : 'Chỉnh sửa bài học trên Grid'}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteLesson(l)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-100 font-bold"
                        title="Xóa bài học"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {(selectedCourse.lessons || []).length === 0 && (
                <div className="text-center py-10 text-slate-400 text-xs">
                  Khóa học này chưa có bài học nào. Bấm nút <strong>Soạn bài mới</strong> hoặc <strong>Bài sân khấu</strong> để bắt đầu tạo bài!
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Stage Editor or Visual 2D Grid Game Builder (8 Cols) */}
          {stageEditorActive ? (
            <div className="lg:col-span-8 bg-white p-5 sm:p-6 rounded-3xl border border-slate-200/80 shadow-xs">
              <AdminStageLessonEditor
                key={`stage-editor-${stageEditorNonce}`}
                courseId={selectedCourseId}
                courseTitle={selectedCourse.title}
                lesson={stageLesson}
                nextLessonNum={(selectedCourse.lessons?.reduce((m, l) => Math.max(m, l.lesson_num), 0) || 0) + 1}
                onSaved={handleStageSaved}
                onCancel={clearLessonForm}
              />
            </div>
          ) : (
          <div className="lg:col-span-8 bg-white p-6 rounded-3xl border border-slate-200/80 shadow-xs space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-widest block">
                  {editingLessonId ? `Chỉnh sửa màn chơi số ${lessonNum}` : 'Thiết Kế Màn Chơi Mới'}
                </span>
                <h3 className="text-base font-black text-slate-800">
                  {lessonTitle.trim() || 'Màn Chơi Mê Cung Thuật Toán'}
                </h3>
              </div>

              {editingLessonId && (
                <button
                  type="button"
                  onClick={clearLessonForm}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs"
                >
                  Hủy sửa / Tạo mới
                </button>
              )}
            </div>

            {/* A. Lesson Info Form */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-2">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Màn số:</label>
                <input
                  type="number"
                  value={lessonNum}
                  onChange={(e) => setLessonNum(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-mono font-bold"
                />
              </div>

              <div className="sm:col-span-7">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Tên bài học / Màn chơi:</label>
                <input
                  type="text"
                  value={lessonTitle}
                  onChange={(e) => setLessonTitle(e.target.value)}
                  placeholder="Ví dụ: Bẻ Lái Tránh Núi Đá, Vượt Sông Bắt Ngôi Sao..."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-bold text-slate-800"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Thưởng XP:</label>
                <input
                  type="number"
                  value={xpReward}
                  onChange={(e) => setXpReward(Number(e.target.value))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-mono font-bold"
                />
              </div>

              <div className="sm:col-span-12">
                <label className="text-[11px] font-bold text-slate-600 block mb-1">Nhiệm vụ & Hướng dẫn (Content):</label>
                <input
                  type="text"
                  value={lessonContent}
                  onChange={(e) => setLessonContent(e.target.value)}
                  placeholder="Lắp ráp các khối lệnh để điều khiển nhân vật hoàn thành nhiệm vụ."
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs"
                />
              </div>
            </div>

            {/* B. Visual 2D Grid Studio Workspace */}
            <div className="bg-slate-900 rounded-3xl p-5 border-4 border-slate-800 text-white space-y-4">
              {/* Tool Palette & Controls Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
                {/* Grid Size Chooser */}
                <div className="flex items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                  <span className="text-[10px] font-bold text-slate-400 px-1">Lưới:</span>
                  {([4, 5, 6] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => {
                        setGridSize(sz);
                        // Clamp positions if exceeding new size
                        setCharacterPos(([x, y]) => [Math.min(x, sz - 1), Math.min(y, sz - 1)]);
                        setStarPos(([x, y]) => [Math.min(x, sz - 1), Math.min(y, sz - 1)]);
                        setObstacles((prev) => prev.filter(([ox, oy]) => ox < sz && oy < sz));
                        setObstacleDetails((prev) => prev.filter((o) => o.pos[0] < sz && o.pos[1] < sz));
                      }}
                      className={`px-2.5 py-1 rounded-lg font-bold font-mono transition ${
                        gridSize === sz
                          ? 'bg-indigo-600 text-white shadow-xs'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {sz}x{sz}
                    </button>
                  ))}
                </div>

                {/* Quick Map Actions */}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleRandomizeMaze}
                    className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-bold text-xs border border-amber-500/40 flex items-center gap-1 cursor-pointer"
                    title="Tự động sinh mê cung ngẫu nhiên có đường đi hợp lệ"
                  >
                    <Dices className="w-3.5 h-3.5" />
                    <span>Sinh ngẫu nhiên</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleClearObstacles}
                    className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs border border-slate-700 flex items-center gap-1 cursor-pointer"
                    title="Xóa toàn bộ vật cản"
                  >
                    <Eraser className="w-3.5 h-3.5" />
                    <span>Dọn vật cản</span>
                  </button>
                </div>
              </div>

              {/* Tools Selection Palette (Drag or Click) */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest block">
                  CÔNG CỤ DÁN VẬT THỂ & THỬ THÁCH (Kéo thả hoặc Bấm chọn để dán):
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {([
                    { id: 'character', icon: renderCharacterAvatar(characterSprite, 22), label: 'Nhân vật (Khởi điểm)', bg: 'bg-indigo-900/60 border-indigo-500 text-indigo-200' },
                    { id: 'star', icon: renderGoalIcon(starIcon, 20), label: 'Đích đến', bg: 'bg-amber-900/60 border-amber-500 text-amber-200' },
                    { id: 'rock', icon: <PixelIcon name="obj-stone-001" category="obstacles" size={20} />, label: 'Núi đá', bg: 'bg-slate-800 border-slate-600 text-slate-200' },
                    { id: 'tree', icon: <PixelIcon name="obj-tree-002" category="obstacles" size={20} />, label: 'Cây cối', bg: 'bg-emerald-900/60 border-emerald-500 text-emerald-200' },
                    { id: 'river', icon: <PixelTile name="water/water_00" size={20} className="rounded-md" style={{ imageRendering: 'pixelated' }} />, label: 'Dòng sông', bg: 'bg-sky-900/60 border-sky-500 text-sky-200' },
                    { id: 'grass', icon: <PixelIcon name="obj-grass-03" category="obstacles" size={20} />, label: 'Bụi cỏ', bg: 'bg-lime-900/50 border-lime-500 text-lime-200' },
                    { id: 'erase', icon: <Eraser className="w-4 h-4 text-rose-300" />, label: 'Tẩy ô', bg: 'bg-rose-900/40 border-rose-500 text-rose-200' },
                  ] as const).map((tool) => (
                    <button
                      key={tool.id}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('text/plain', tool.id);
                      }}
                      onClick={() => setToolMode(tool.id)}
                      className={`px-3 py-2 rounded-2xl border text-xs font-bold transition flex items-center gap-1.5 cursor-grab active:cursor-grabbing ${
                        toolMode === tool.id
                          ? 'ring-2 ring-white scale-105 shadow-md ' + tool.bg
                          : 'bg-slate-950/80 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                      title={`Chọn ${tool.label} (Có thể kéo thả vào ô)`}
                    >
                      <span className="flex items-center justify-center shrink-0">{tool.icon}</span>
                      <span>{tool.label}</span>
                    </button>
                  ))}
                </div>

                {/* Sub-controls for Character (Direction & Sprite) */}
                {toolMode === 'character' && (
                  <div className="bg-slate-950 p-3 rounded-2xl border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-slate-400 font-bold">Hướng nhìn:</span>
                      {DIRS.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setCharacterDir(d)}
                          className={`px-2.5 py-1 rounded-xl border text-xs font-bold transition ${
                            characterDir === d
                              ? 'bg-indigo-600 text-white border-indigo-500'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800'
                          }`}
                        >
                          {DIR_LABEL[d]}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-slate-400 font-bold">Avatar:</span>
                      {([
                        { id: 'monkey', label: 'Khỉ' },
                        { id: 'cat', label: 'Mèo' },
                        { id: 'robot', label: 'Robot' },
                        { id: 'spaceship', label: 'Tàu' },
                      ] as const).map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => setCharacterSprite(s.id)}
                          className={`px-2 py-1 rounded-xl border text-xs font-bold transition flex items-center gap-1.5 ${
                            characterSprite === s.id
                              ? 'bg-indigo-600 text-white border-indigo-400 shadow-xs'
                              : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-800'
                          }`}
                          title={`Chọn nhân vật ${s.label}`}
                        >
                          {renderCharacterAvatar(s.id, 18)}
                          <span>{s.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Grid 2D Stage Canvas Arena */}
              <div className="flex flex-col items-center justify-center py-2">
                <div className="relative w-full max-w-[340px] aspect-square rounded-2xl overflow-hidden border-2 border-slate-700/90 shadow-2xl p-2 select-none">
                  {/* Pixel Background Backdrop */}
                  <div className="absolute inset-0 pointer-events-none z-0">
                    <PixelBackground
                      name="bg-04-forest"
                      fit="cover"
                      overlay="rgba(15, 23, 42, 0.75)"
                      style={{ width: '100%', height: '100%', imageRendering: 'pixelated' }}
                    />
                  </div>

                  <div
                    className="relative z-10 w-full h-full grid gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${gridSize}, minmax(0, 1fr))`,
                    }}
                  >
                  {Array.from({ length: gridSize * gridSize }).map((_, i) => {
                    const x = i % gridSize;
                    const y = Math.floor(i / gridSize);

                    const isChar = isSimulating
                      ? simPos[0] === x && simPos[1] === y
                      : characterPos[0] === x && characterPos[1] === y;
                    const isGoal = starPos[0] === x && starPos[1] === y;
                    const isObs = obstacles.some(([ox, oy]) => ox === x && oy === y);
                    const obsDetail = obstacleDetails.find((o) => o.pos[0] === x && o.pos[1] === y);

                    // Calculated path step number
                    const pathIndex = pathfindingResult.pathCoords.findIndex(([px, py]) => px === x && py === y);
                    const isOnPath = pathIndex > 0 && !isChar && !isGoal;

                    // Direction for avatar
                    const dirToUse = isSimulating ? simDir : characterDir;

                    return (
                      <div
                        key={i}
                        onClick={() => handleCellClick(x, y)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={(e) => {
                          e.preventDefault();
                          const tool = (e.dataTransfer.getData('text/plain') as ToolMode) || toolMode;
                          handleApplyToolToCell(x, y, tool);
                        }}
                        className={`relative rounded-xl flex items-center justify-center border transition-all cursor-pointer overflow-hidden ${
                          isChar
                            ? simHitObstacle
                              ? 'bg-rose-950 border-rose-500 animate-pulse'
                              : 'bg-indigo-950/80 border-indigo-500 shadow-md ring-2 ring-indigo-500/40'
                            : isGoal
                            ? 'bg-amber-950/80 border-amber-500 shadow-md ring-2 ring-amber-500/40'
                            : isObs
                            ? obsDetail?.type === 'tree'
                              ? 'bg-emerald-950/80 border-emerald-700/60'
                              : obsDetail?.type === 'river'
                              ? 'bg-sky-950/80 border-sky-600/60'
                              : 'bg-slate-800 border-slate-700'
                            : obsDetail?.type === 'grass'
                            ? 'bg-lime-950/40 border-lime-800/40'
                            : isOnPath
                            ? 'bg-indigo-950/30 border-indigo-800/60'
                            : 'bg-slate-900/50 backdrop-blur-[2px] border-slate-700/60 hover:border-slate-500 hover:bg-slate-800/60'
                        }`}
                      >
                        {/* Goal */}
                        {isGoal && (
                          <div className="select-none animate-bounce flex items-center justify-center">
                            {renderGoalIcon(starIcon, 28)}
                          </div>
                        )}

                        {/* Obstacle */}
                        {isObs && !isChar && (
                          <div className="select-none flex items-center justify-center">
                            {obsDetail?.type === 'tree' ? (
                              <PixelIcon
                                name="obj-tree-002"
                                category="obstacles"
                                size={26}
                                style={{ imageRendering: 'pixelated' }}
                                onError={(e) => {
                                  (e.currentTarget as HTMLImageElement).src = '/assets/obstacles/obj-stone-001.webp';
                                }}
                              />
                            ) : obsDetail?.type === 'river' || obsDetail?.type === 'water' ? (
                              <PixelTile
                                name="water/water_00"
                                size={26}
                                className="rounded-lg shadow-inner"
                                style={{ imageRendering: 'pixelated' }}
                              />
                            ) : (
                              <PixelIcon
                                name="obj-stone-001"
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

                        {/* Decorative grass */}
                        {!isObs && !isChar && !isGoal && obsDetail?.type === 'grass' && (
                          <div className="select-none opacity-80 flex items-center justify-center">
                            <PixelIcon name="obj-grass-03" category="obstacles" size={22} />
                          </div>
                        )}

                        {/* Character Avatar */}
                        {isChar && (
                          <div className="select-none transition-all duration-200 flex items-center justify-center">
                            {renderCharacterAvatar(
                              characterSprite,
                              32,
                              dirToUse,
                              simHitObstacle,
                              simPos[0] === starPos[0] && simPos[1] === starPos[1]
                            )}
                          </div>
                        )}

                        {/* Path Step Badge */}
                        {isOnPath && !isObs && (
                          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                            <span className="w-5 h-5 rounded-full bg-indigo-500/80 text-white font-mono font-bold text-[10px] flex items-center justify-center shadow-xs">
                              {pathIndex}
                            </span>
                          </div>
                        )}

                        {/* Coordinates */}
                        <span className="absolute bottom-0.5 right-1 text-[8px] font-mono text-slate-400 select-none">
                          {x},{y}
                        </span>
                      </div>
                    );
                  })}
                  </div>
                </div>
              </div>

              {/* C. Auto-Pathfinding & AI Analysis Status */}
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Wand2 className="w-4 h-4 text-amber-400" />
                    <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                      TÍNH TOÁN ĐƯỜNG ĐI MẪU (PATHFINDER AI)
                    </span>
                  </div>

                  <label className="flex items-center gap-1.5 text-xs text-slate-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoSyncScript}
                      onChange={(e) => setAutoSyncScript(e.target.checked)}
                      className="rounded accent-indigo-600"
                    />
                    <span>Tự động đồng bộ lệnh khi vẽ map</span>
                  </label>
                </div>

                {pathfindingResult.success ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-950/40 border border-emerald-700/60 p-3 rounded-xl text-emerald-300 text-xs">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      <div>
                        <p className="font-bold">
                          Đã tìm thấy đường đi tối ưu: {pathfindingResult.pathCoords.length - 1} bước ({pathfindingResult.commands.length} khối lệnh)!
                        </p>
                        <p className="text-[11px] text-emerald-400/80 font-mono mt-0.5">
                          {pathfindingResult.commands.join(' ➔ ') || 'Nhân vật đã ở ngay đích'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleApplyCalculatedPath}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center gap-1 cursor-pointer shadow-xs"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Áp dụng kịch bản này</span>
                    </button>
                  </div>
                ) : (
                  <div className="bg-rose-950/40 border border-rose-700/60 p-3 rounded-xl text-rose-300 text-xs flex items-center gap-2">
                    <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <div>
                      <p className="font-bold">BỊ BÍT ĐƯỜNG: Không có lối đi hợp lệ từ Nhân Vật đến Đích!</p>
                      <p className="text-[11px] text-rose-400/80 mt-0.5">
                        Hãy dùng công cụ Tẩy ô hoặc bấm "Dọn vật cản" để mở lối thoát.
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* D. Script Workspace & Toolbox */}
              <div className="bg-slate-950 p-4 rounded-2xl border border-slate-800 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                    <span>KỊCH BẢN KHỐI LỆNH MẪU ({targetBlocks.length} khối lệnh)</span>
                  </span>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCompressLoops}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-[11px] border border-slate-700 flex items-center gap-1"
                      title="Nén 2-3 bước đi thẳng thành vòng lặp repeat_2/repeat_3"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Rút gọn bằng Vòng lặp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setTargetBlocks([])}
                      className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/60 text-rose-400 font-bold text-[11px] border border-slate-700"
                    >
                      Xóa hết lệnh
                    </button>
                  </div>
                </div>

                {/* Toolbox Add Buttons */}
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {AVAILABLE_BLOCKS.map((b) => (
                    <button
                      key={b.code}
                      type="button"
                      onClick={() => {
                        playSynthSound('click');
                        setTargetBlocks([...targetBlocks, b.code]);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-white font-bold text-xs border shadow-xs transition active:scale-95 cursor-pointer ${b.color}`}
                    >
                      + {b.label}
                    </button>
                  ))}
                </div>

                {/* Ordered Script Blocks Display */}
                <div className="p-3 bg-slate-900 rounded-xl border border-slate-800 min-h-[70px] flex flex-wrap items-center gap-2">
                  {targetBlocks.map((code, idx) => {
                    const blockMeta = AVAILABLE_BLOCKS.find((b) => b.code === code);
                    const isStepping = simActiveStep === idx;

                    return (
                      <div
                        key={idx}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-2 border text-white transition-all shadow-xs ${
                          isStepping
                            ? 'ring-3 ring-amber-400 scale-105 bg-amber-600 border-amber-400'
                            : blockMeta?.color || 'bg-indigo-600 border-indigo-700'
                        }`}
                      >
                        <span className="font-mono text-[11px] opacity-75">{idx + 1}.</span>
                        <span>{blockMeta?.label || code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            playSynthSound('click');
                            const updated = [...targetBlocks];
                            updated.splice(idx, 1);
                            setTargetBlocks(updated);
                          }}
                          className="text-white/60 hover:text-white ml-1 p-0.5"
                        >
                          ×
                        </button>
                      </div>
                    );
                  })}

                  {targetBlocks.length === 0 && (
                    <span className="text-xs text-slate-500 italic">
                      Chưa có khối lệnh. Bấm vào các nút ở trên hoặc bấm "Áp dụng kịch bản này" để nạp tự động!
                    </span>
                  )}
                </div>

                {/* Test Simulation Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                  <div className="flex items-center gap-2">
                    {!isSimulating ? (
                      <button
                        type="button"
                        onClick={handleRunSimulation}
                        disabled={targetBlocks.length === 0}
                        className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-green-600 hover:opacity-95 text-white font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50 transition active:scale-98"
                      >
                        <Play className="w-4 h-4 fill-white" />
                        <span>CHẠY THỬ MÔ PHỎNG ▶️</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleStopSimulation}
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>DỪNG & ĐẶT LẠI</span>
                      </button>
                    )}
                  </div>

                  {simStatusMsg && (
                    <div className="text-xs font-bold text-amber-300">
                      {simStatusMsg}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* E. Action Submit Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={handleSaveLesson}
                disabled={loading}
                className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-indigo-600 via-indigo-700 to-purple-600 hover:opacity-95 text-white font-black text-sm shadow-md disabled:opacity-50 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{loading ? 'Đang lưu vào CSDL...' : editingLessonId ? 'Lưu Thay Đổi Bài Học' : 'Tạo Bài Học Mới'}</span>
              </button>
            </div>
          </div>
          )}
        </div>
      )}

      {/* Modal: Confirm Delete Lesson */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs" data-testid="confirm-delete-modal">
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xl max-w-md w-full space-y-4">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-100">
              XÓA BÀI HỌC
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Bạn có chắc muốn xóa bài học <strong className="text-slate-800">“{deleteTarget.title}”</strong>
              {deleteTarget.engine_type === 'stage_story' ? ' (bài sân khấu)' : ' (bài mê cung)'}?
              Hành động này không thể hoàn tác.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={confirmDeleteLesson}
                disabled={deleting}
                data-testid="confirm-delete-btn"
                className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs shadow-xs disabled:opacity-50"
              >
                {deleting ? 'Đang xóa...' : 'Xóa bài học'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Add New Course */}
      {showNewCourseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-3xl p-6 border border-slate-200 shadow-xl max-w-md w-full space-y-4">
            <h3 className="text-sm font-black text-slate-800 uppercase tracking-wider pb-2 border-b border-slate-100">
              TẠO KHÓA HỌC SCRATCH MỚI
            </h3>
            <form onSubmit={handleCreateCourse} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">Tên khóa học:</label>
                <input
                  type="text"
                  value={newCourseTitle}
                  onChange={(e) => setNewCourseTitle(e.target.value)}
                  placeholder="Ví dụ: Chinh phục Scratch Vũ Trụ Tinh Vân"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-600 block mb-1">Mô tả:</label>
                <textarea
                  value={newCourseDesc}
                  onChange={(e) => setNewCourseDesc(e.target.value)}
                  rows={2}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-xs font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Độ khó:</label>
                  <select
                    value={newCourseDifficulty}
                    onChange={(e) => setNewCourseDifficulty(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-bold"
                  >
                    <option value="Cơ bản">Cơ bản</option>
                    <option value="Trung bình">Trung bình</option>
                    <option value="Nâng cao">Nâng cao</option>
                  </select>
                </div>

                <div>
                  <label className="text-xs font-bold text-slate-600 block mb-1">Loại bài học:</label>
                  <select
                    value={newCourseType}
                    onChange={(e) => setNewCourseType(e.target.value as any)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2 text-xs font-bold"
                  >
                    <option value="algorithm_maze">Mê cung thuật toán</option>
                    <option value="scratch_studio">Scratch khối lệnh</option>
                    <option value="stage_story">Sân khấu kể chuyện (Unit 3+)</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewCourseModal(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 font-bold text-xs"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs shadow-xs"
                >
                  Tạo khóa học
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

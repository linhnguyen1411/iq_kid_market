import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, Check, Flag, Hand, Plus, RotateCcw, Save, Send, Square, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import CharacterSprite from '../game-engines/CharacterSprite';
import { PlayFullscreenButton } from '../play/PlayModeShell';
import { useAuth } from '../../context/AuthContext';
import StageCanvas from './StageCanvas';
import StageScriptEditor from './StageScriptEditor';
import StageGuidancePanel from './StageGuidancePanel';
import {
  StageRunner,
  type StageRunReport,
  type StageRuntimeState,
} from './stageRunner';
import {
  STAGE_BACKDROPS,
  STAGE_CHARACTERS,
  cloneStageProgram,
  formatCompactNumber,
  normalizeStageProgram,
  roundNumber,
  type StageConfig,
  type StageGameRuleDef,
  type StageProgram,
  type StageProjectTemplate,
  type StageSpriteInit,
} from './stageRegistry';
import {
  StageAudio,
  isStageSoundEnabled,
  onStageSoundChange,
  setStageSoundEnabled,
} from './stageAudio';
import {
  evaluateStageChecklistWithReports,
  evaluateStageSubmission,
  type StageChecklistResult,
} from './stageChecklist';
import { collectStageProgramIssues } from './stageValidation';
import {
  clearStageChecklistProgress,
  loadStageDraft,
  loadStageChecklistProgress,
  saveStageDraft,
  saveStageChecklistProgress,
} from './stageStorage';

export interface StageStoryLesson {
  id?: string | number;
  course_id?: string;
  lesson_num: number;
  title: string;
  content?: string;
  goal?: string | null;
  hints?: string[] | null;
  stage_config?: any;
  engine_type?: string;
  xp_reward?: number;
  lesson_code?: string | null;
  status?: string;
  grade_level?: number | null;
}

export interface StageStoryEngineProps {
  lesson: StageStoryLesson;
  onLessonComplete: (payload: any) => void | Promise<void>;
  onBack: () => void;
  guestMode?: boolean;
  previewMode?: boolean;
}

type Phase = 'debug' | 'project';

interface PhaseChecklistStore {
  programKey: string;
  reports: StageRunReport[];
}

const CHECKLIST_MAX_REPORTS = 8;

function programSignature(program: StageProgram): string {
  return JSON.stringify(program);
}

function trimReportForStorage(report: StageRunReport): StageRunReport {
  const copy: StageRunReport = JSON.parse(JSON.stringify(report));
  copy.computed = [];
  copy.conditionResults = [];
  copy.executedBlocks = 0;
  return copy;
}

interface Feedback {
  type: 'error';
  message: string;
  missing?: string[];
}

function parseStageConfig(raw: any): StageConfig {
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = null;
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { palette: [], stage: { backdrop: 'forest' }, sprites: [], checklist: [] };
  }
  return {
    palette: Array.isArray(parsed.palette) ? parsed.palette : [],
    stage:
      parsed.stage && typeof parsed.stage === 'object'
        ? {
            ...parsed.stage,
            backdrop: typeof parsed.stage.backdrop === 'string' ? parsed.stage.backdrop : 'forest',
            backdrops: Array.isArray(parsed.stage.backdrops) ? parsed.stage.backdrops : undefined,
            colorZones: Array.isArray(parsed.stage.colorZones) ? parsed.stage.colorZones : undefined,
          }
        : { backdrop: 'forest' },
    sprites: Array.isArray(parsed.sprites) ? parsed.sprites : [],
    variables: Array.isArray(parsed.variables) ? parsed.variables : undefined,
    messages: Array.isArray(parsed.messages) ? parsed.messages : undefined,
    checklist: Array.isArray(parsed.checklist) ? parsed.checklist : [],
    game: parsed.game && typeof parsed.game === 'object' ? parsed.game : undefined,
    project: parsed.project && typeof parsed.project === 'object' ? parsed.project : undefined,
  };
}

function SpriteGlyph({ character, size }: { character: string; size: number }) {
  const emoji = STAGE_CHARACTERS[character]?.emoji;
  if (emoji) {
    return (
      <span aria-hidden="true" style={{ fontSize: Math.round(size * 0.95), lineHeight: 1 }}>
        {emoji}
      </span>
    );
  }
  const theme =
    character === 'cat'
      ? 'cat'
      : character === 'robot'
        ? 'robot'
        : character === 'astronaut'
          ? 'spaceship'
          : 'monkey';
  return <CharacterSprite theme={theme} size={size} />;
}

function StageTouchPad({
  onDown,
  onUp,
  disabled = false,
}: {
  onDown: (key: string) => void;
  onUp: (key: string) => void;
  disabled?: boolean;
}) {
  const pointers = useRef<Map<number, string>>(new Map());

  const press = (e: React.PointerEvent<HTMLButtonElement>, key: string) => {
    if (disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    const el = e.currentTarget;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      // ignore capture errors
    }
    if (pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, key);
    onDown(key);
  };

  const release = (e: React.PointerEvent<HTMLButtonElement>) => {
    const key = pointers.current.get(e.pointerId);
    if (key === undefined) return;
    pointers.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    onUp(key);
  };

  useEffect(() => {
    const map = pointers.current;
    return () => {
      for (const key of map.values()) onUp(key);
      map.clear();
    };
  }, [onUp]);

  const padBtnClass =
    'min-w-[52px] min-h-[52px] rounded-2xl border-2 border-slate-300 bg-white text-slate-800 text-xl font-black inline-flex items-center justify-center shadow-sm active:bg-indigo-100 active:border-indigo-400 select-none cursor-pointer disabled:opacity-40 touch-none';

  const padProps = (key: string) => ({
    type: 'button' as const,
    disabled,
    className: padBtnClass,
    'data-pad-key': key,
    style: { touchAction: 'none' as const, WebkitUserSelect: 'none' as const, userSelect: 'none' as const },
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => press(e, key),
    onPointerUp: release,
    onPointerCancel: release,
    onLostPointerCapture: release,
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  });

  return (
    <div
      data-testid="stage-touch-pad"
      className="rounded-2xl border-2 border-slate-200 bg-white p-2.5 flex flex-wrap items-center gap-3 min-w-0"
    >
      <div className="grid grid-cols-3 gap-1.5 shrink-0" aria-label="Nút mũi tên cảm ứng">
        <span />
        <button {...padProps('ArrowUp')} aria-label="Đi lên">↑</button>
        <span />
        <button {...padProps('ArrowLeft')} aria-label="Đi trái">←</button>
        <button {...padProps('ArrowDown')} aria-label="Đi xuống">↓</button>
        <button {...padProps('ArrowRight')} aria-label="Đi phải">→</button>
      </div>
      <button
        {...padProps('space')}
        aria-label="Phím cách"
        className="min-h-[52px] px-3 rounded-2xl border-2 border-slate-300 bg-white text-slate-800 text-sm font-black inline-flex items-center justify-center shadow-sm active:bg-indigo-100 active:border-indigo-400 select-none cursor-pointer disabled:opacity-40 touch-none"
      >
        Phím cách
      </button>
      <p className="text-[11px] sm:text-xs font-semibold text-slate-500 min-w-[140px] flex-1">
        Giữ nút để nhân vật đi liên tục, nhả ra để dừng. Trên máy tính bé cũng có thể giữ phím mũi tên hoặc phím cách.
      </p>
    </div>
  );
}

function spriteFromInit(s: StageSpriteInit, keepScripts: boolean): StageProgram['sprites'][number] {
  return {
    id: s.id,
    character: s.character,
    name: s.name,
    costume: s.costume,
    costumes: Array.isArray(s.costumes) ? [...s.costumes] : undefined,
    x: s.x,
    y: s.y,
    direction: s.direction,
    size: s.size,
    visible: s.visible,
    scripts: keepScripts && Array.isArray(s.scripts) ? cloneStageProgram(s.scripts as any) : [],
  };
}

function buildTemplateProgram(config: StageConfig): StageProgram {
  return normalizeStageProgram({
    sprites: (config.sprites || []).map((s) => spriteFromInit(s, true)),
    backdrops:
      Array.isArray(config.stage?.backdrops) && config.stage.backdrops.length
        ? [...config.stage.backdrops]
        : undefined,
    backdrop: config.stage?.backdrop,
  });
}

type StageRuleMap = NonNullable<NonNullable<StageProgram['meta']>['rules']>;

function ruleBaseValue(def: StageGameRuleDef | undefined, template: StageProjectTemplate | null, key: string): number {
  const templateValue = Number(template?.initialProgram?.meta?.rules?.[key as keyof StageRuleMap]);
  if (Number.isFinite(templateValue)) return templateValue;
  const fallback = Number(def?.default);
  return Number.isFinite(fallback) ? fallback : 0;
}

function defaultRulesFor(config: StageConfig, template?: StageProjectTemplate | null): StageRuleMap {
  const out: Record<string, number> = {};
  const defs = config.project?.rules || {};
  Object.keys(defs).forEach((key) => {
    const def = defs[key as keyof typeof defs];
    if (def) out[key] = ruleBaseValue(def, template || null, key);
  });
  return out;
}

function buildProjectProgram(config: StageConfig): StageProgram {
  const templates = config.project?.templates || [];
  if (templates.length > 0 && templates[0]?.initialProgram) {
    const template = templates[0];
    const base = normalizeStageProgram(cloneStageProgram(template.initialProgram as StageProgram));
    return {
      ...base,
      meta: {
        ...(base.meta || {}),
        templateId: base.meta?.templateId || template.id,
        rules: { ...defaultRulesFor(config, template), ...(base.meta?.rules || {}) },
      },
    };
  }
  const initial = config.project?.initialProgram;
  if (initial && Array.isArray(initial.sprites) && initial.sprites.length > 0) {
    return normalizeStageProgram(cloneStageProgram(initial));
  }
  const sprites = (config.sprites || []).map((s) => spriteFromInit(s, false));
  const backdrops =
    Array.isArray(config.stage?.backdrops) && config.stage.backdrops.length
      ? [...config.stage.backdrops]
      : [config.stage?.backdrop || 'forest'];
  return normalizeStageProgram({
    sprites,
    backdrops,
    backdrop: config.stage?.backdrop || backdrops[0],
  });
}

function mergeProgramWithTemplate(program: StageProgram, template: StageProgram): StageProgram {
  const sprites = program.sprites.map((s) => ({
    ...s,
    scripts: Array.isArray(s.scripts) ? s.scripts : [],
  }));
  for (const ts of template.sprites) {
    if (!sprites.some((s) => s.id === ts.id)) {
      sprites.push({
        ...ts,
        scripts: Array.isArray(ts.scripts) ? cloneStageProgram(ts.scripts as any) : [],
      });
    }
  }
  return normalizeStageProgram({ ...program, sprites });
}

function loadProgramDraft(
  userId: string | null,
  courseId: string | undefined,
  lessonNum: number,
  phase: Phase,
  fallback: StageProgram,
  template: StageProgram
): StageProgram {
  const saved = loadStageDraft<StageProgram>(userId, courseId, lessonNum, phase);
  if (!saved || !Array.isArray(saved.sprites)) return fallback;
  const normalized = normalizeStageProgram(saved);
  return phase === 'project' ? normalized : mergeProgramWithTemplate(normalized, template);
}

function stagePhaseConfig(config: StageConfig, name: Phase): StageConfig {
  if (name !== 'project') return config;
  // Project phase builds its backdrop list from the child's program.backdrops.
  return { ...config, sprites: [], stage: { ...config.stage, backdrops: undefined } };
}

export const StageStoryEngine: React.FC<StageStoryEngineProps> = ({
  lesson,
  onLessonComplete,
  onBack,
  guestMode = false,
  previewMode = false,
}) => {
  const { user } = useAuth();
  const userId = user?.id || null;
  const courseId = lesson.course_id;
  const lessonNum = lesson.lesson_num;
  const hints = Array.isArray(lesson.hints) ? lesson.hints.filter((h) => typeof h === 'string' && h.trim()).slice(0, 3) : [];

  const config = useMemo(() => parseStageConfig(lesson.stage_config), [lesson.stage_config]);
  const projectEnabled = Boolean(config.project?.enabled);
  const startMarker = useMemo(() => {
    if (!config.stage?.showStartMarker) return null;
    const initSprites = config.sprites || [];
    const sprite = initSprites.find((s) => s.id === 'monkey') || initSprites[0];
    if (!sprite) return null;
    const x = Number.isFinite(Number(sprite.x)) ? Number(sprite.x) : 0;
    const y = Number.isFinite(Number(sprite.y)) ? Number(sprite.y) : 0;
    return { x, y, label: 'Điểm xuất phát' };
  }, [config]);
  const templateProgram = useMemo(() => buildTemplateProgram(config), [config]);
  const projectTemplate = useMemo(() => buildProjectProgram(config), [config]);

  const [programs, setPrograms] = useState<Record<Phase, StageProgram>>(() => ({
    debug: previewMode
      ? templateProgram
      : loadProgramDraft(userId, courseId, lessonNum, 'debug', templateProgram, templateProgram),
    project: previewMode
      ? projectTemplate
      : loadProgramDraft(userId, courseId, lessonNum, 'project', projectTemplate, projectTemplate),
  }));
  const [phase, setPhase] = useState<Phase>('debug');
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;

  const audio = useMemo(() => new StageAudio(), []);
  const runnersRef = useRef<Partial<Record<Phase, StageRunner>>>({});
  const lastProgramRef = useRef<Partial<Record<Phase, StageProgram>>>({});
  const [checklistStores, setChecklistStores] = useState<Partial<Record<Phase, PhaseChecklistStore>>>(() => {
    const out: Partial<Record<Phase, PhaseChecklistStore>> = {};
    if (previewMode) return out;
    const phases: Phase[] = projectEnabled ? ['debug', 'project'] : ['debug'];
    for (const p of phases) {
      const stored = loadStageChecklistProgress<StageRunReport>(userId, courseId, lessonNum, p);
      if (stored && stored.reports.length > 0) {
        out[p] = { programKey: programSignature(programs[p]), reports: stored.reports };
      }
    }
    return out;
  });
  const checklistStoresRef = useRef(checklistStores);
  checklistStoresRef.current = checklistStores;
  const [runtimeByPhase, setRuntimeByPhase] = useState<Partial<Record<Phase, StageRuntimeState>>>({});

  // Create the runner for a phase lazily. Project phase uses an empty config sprite list so
  // children can remove or add sprites freely.
  if (!runnersRef.current[phase]) {
    const p = phase;
    const prog = programs[p];
    const runner = new StageRunner({
      config: stagePhaseConfig(config, p),
      program: prog,
      audio,
      onState: (state) => {
        setRuntimeByPhase((prev) => ({ ...prev, [p]: state }));
      },
    });
    runnersRef.current[p] = runner;
    lastProgramRef.current[p] = prog;
  }
  const activeRunner = runnersRef.current[phase] as StageRunner;
  const runtime = runtimeByPhase[phase] || activeRunner.getState();
  const program = programs[phase];

  const editorConfig = useMemo<StageConfig>(() => {
    if (phase !== 'project') return config;
    const backdrops =
      Array.isArray(program.backdrops) && program.backdrops.length > 0
        ? program.backdrops
        : config.stage.backdrops;
    return {
      ...config,
      stage: {
        ...config.stage,
        backdrop: program.backdrop || config.stage.backdrop || 'forest',
        backdrops,
      },
      sprites: program.sprites as unknown as StageSpriteInit[],
    };
  }, [config, phase, program.backdrops, program.backdrop, program.sprites]);

  // Keep runners in sync when the child edits the program.
  useEffect(() => {
    const phases: Phase[] = projectEnabled ? ['debug', 'project'] : ['debug'];
    for (const p of phases) {
      const runner = runnersRef.current[p];
      if (!runner) continue;
      if (lastProgramRef.current[p] !== programs[p]) {
        runner.setProgram(programs[p]);
        lastProgramRef.current[p] = programs[p];
      }
    }
  }, [programs, projectEnabled]);

  // Autosave drafts to localStorage (per account when logged in, guest otherwise).
  useEffect(() => {
    if (previewMode) return;
    const timer = setTimeout(() => {
      saveStageDraft(userId, courseId, lessonNum, 'debug', programs.debug);
      if (projectEnabled) saveStageDraft(userId, courseId, lessonNum, 'project', programs.project);
    }, 350);
    return () => clearTimeout(timer);
  }, [programs, userId, courseId, lessonNum, projectEnabled, previewMode]);

  useEffect(() => {
    return () => {
      const runners = runnersRef.current;
      (Object.keys(runners) as Phase[]).forEach((p) => {
        try {
          runners[p]?.stop();
        } catch {
          // ignore
        }
      });
      audio.stopAll();
    };
  }, [audio]);

  const [selectedSpriteByPhase, setSelectedSpriteByPhase] = useState<Partial<Record<Phase, string>>>({});
  const selectedSpriteId =
    selectedSpriteByPhase[phase] && program.sprites.some((s) => s.id === selectedSpriteByPhase[phase])
      ? (selectedSpriteByPhase[phase] as string)
      : program.sprites[0]?.id || runtime.sprites[0]?.id || '';
  const editorSprite = program.sprites.find((s) => s.id === selectedSpriteId) || program.sprites[0] || null;

  const setSelectedSprite = (id: string) => {
    setSelectedSpriteByPhase((prev) => ({ ...prev, [phase]: id }));
  };

  const [dragMode, setDragMode] = useState(false);
  const [revealedHints, setRevealedHints] = useState(0);
  const [showSpriteLibrary, setShowSpriteLibrary] = useState(false);
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [soundOn, setSoundOn] = useState(() => isStageSoundEnabled());

  useEffect(() => onStageSoundChange(setSoundOn), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  // Keyboard sensors for "when key pressed" scripts + held-key state.
  useEffect(() => {
    const STAGE_KEYS_ALLOWED = ['space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Enter'];
    const mapKey = (key: string) => (key === ' ' || key === 'Spacebar' ? 'space' : key);
    const isTypingTarget = (target: EventTarget | null) => {
      const el = target as HTMLElement | null;
      if (!el || typeof el.closest !== 'function') return false;
      return Boolean(el.closest('input, textarea, select, [contenteditable="true"]'));
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const mapped = mapKey(e.key);
      if (!STAGE_KEYS_ALLOWED.includes(mapped)) return;
      if (isTypingTarget(e.target)) return;
      if (e.defaultPrevented) return;
      // Always block page scrolling on arrows/space, even on auto-repeat.
      e.preventDefault();
      if (e.repeat) return;
      runnersRef.current[phaseRef.current]?.keyDown(mapped);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const mapped = mapKey(e.key);
      if (!STAGE_KEYS_ALLOWED.includes(mapped)) return;
      if (isTypingTarget(e.target)) return;
      runnersRef.current[phaseRef.current]?.keyUp(mapped);
    };
    const releaseAll = () => {
      const runner = runnersRef.current[phaseRef.current];
      if (runner && typeof runner.clearHeldKeys === 'function') runner.clearHeldKeys();
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', releaseAll);
    };
  }, []);

  const checklistForPhase = (p: Phase) =>
    p === 'project' ? config.project?.checklist || [] : config.checklist || [];

  const storedReportsFor = (p: Phase): StageRunReport[] => {
    const store = checklistStoresRef.current[p];
    return store && store.reports.length > 0 ? store.reports : [];
  };

  const reportFor = (p: Phase): StageRunReport | undefined => {
    const runner = runnersRef.current[p];
    if (runner) return runner.getReport();
    return runtimeByPhase[p]?.report;
  };

  const commitChecklistStores = (next: Partial<Record<Phase, PhaseChecklistStore>>) => {
    checklistStoresRef.current = next;
    setChecklistStores(next);
  };

  const captureChecklistReport = (p: Phase) => {
    const checklist = checklistForPhase(p);
    const programForPhase = programs[p];
    if (!checklist.length || !programForPhase) return;
    const runner = runnersRef.current[p];
    const rawReport = runner ? runner.getReport() : runtimeByPhase[p]?.report;
    if (!rawReport) return;
    const existing = storedReportsFor(p);
    const beforeResults = evaluateStageChecklistWithReports(
      checklist,
      config,
      programForPhase,
      existing
    );
    const beforeIds = new Set(beforeResults.filter((r) => r.passed).map((r) => r.id));
    const rawResults = evaluateStageChecklistWithReports(checklist, config, programForPhase, [rawReport]);
    const addsNew = rawResults.some((r) => r.passed && !beforeIds.has(r.id));
    if (!addsNew) return;
    let reports = [...existing, trimReportForStorage(rawReport)];
    while (reports.length > CHECKLIST_MAX_REPORTS) {
      const allResults = evaluateStageChecklistWithReports(checklist, config, programForPhase, reports);
      const coveredIds = allResults.filter((r) => r.passed).map((r) => r.id);
      let dropped = false;
      for (let i = 0; i < reports.length; i += 1) {
        const trial = reports.filter((_, idx) => idx !== i);
        const trialResults = evaluateStageChecklistWithReports(checklist, config, programForPhase, trial);
        const trialPassed = new Set(trialResults.filter((r) => r.passed).map((r) => r.id));
        if (coveredIds.every((id) => trialPassed.has(id))) {
          reports = trial;
          dropped = true;
          break;
        }
      }
      if (!dropped) break;
    }
    commitChecklistStores({
      ...checklistStoresRef.current,
      [p]: { programKey: programSignature(programForPhase), reports },
    });
  };

  // Keep achieved checklist items across Reset/Replay/reload; drop items only when
  // an edit removes their required blocks/conditions.
  useEffect(() => {
    const phases: Phase[] = projectEnabled ? ['debug', 'project'] : ['debug'];
    const current = checklistStoresRef.current;
    let changed = false;
    const next: Partial<Record<Phase, PhaseChecklistStore>> = { ...current };
    for (const p of phases) {
      const store = current[p];
      if (!store || store.reports.length === 0) continue;
      const checklist = checklistForPhase(p);
      const prog = programs[p];
      const sig = programSignature(prog);
      const kept = store.reports.filter((report) => {
        const res = evaluateStageChecklistWithReports(checklist, config, prog, [report]);
        return res.some((r) => r.passed);
      });
      if (kept.length !== store.reports.length) {
        changed = true;
        if (kept.length === 0) delete next[p];
        else next[p] = { programKey: sig, reports: kept };
      } else if (store.programKey !== sig) {
        changed = true;
        next[p] = { ...store, programKey: sig };
      }
    }
    if (changed) commitChecklistStores(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [programs, config, projectEnabled]);

  useEffect(() => {
    if (previewMode) return;
    const phases: Phase[] = projectEnabled ? ['debug', 'project'] : ['debug'];
    for (const p of phases) {
      const store = checklistStores[p];
      if (store && store.reports.length > 0) {
        saveStageChecklistProgress(userId, courseId, lessonNum, p, store);
      } else {
        clearStageChecklistProgress(userId, courseId, lessonNum, p);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checklistStores, userId, courseId, lessonNum, projectEnabled, previewMode]);

  // Snapshot reports as runs emit so Reset/Replay + reload keeps checklist progress.
  useEffect(() => {
    const p = phase;
    const runner = runnersRef.current[p];
    if (!runner || lastProgramRef.current[p] !== programs[p]) return;
    captureChecklistReport(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, programs, runtimeByPhase, config]);

  const updateProgram = (updater: (prev: StageProgram) => StageProgram) => {
    setFeedback(null);
    setPrograms((prev) => {
      const current = prev[phase];
      const next = updater(current);
      if (next === current) return prev;
      return {
        ...prev,
        [phase]: normalizeStageProgram(next),
      };
    });
  };

  const paramIssues = useMemo(
    () => collectStageProgramIssues(program, editorConfig),
    [program, editorConfig]
  );

  const phaseChecklist = checklistForPhase(phase);
  const runnerSynced = lastProgramRef.current[phase] === program;
  const storedPhaseReports = checklistStores[phase]?.reports || [];
  const reportForLive = runnerSynced ? runtime.report : undefined;
  const reportsForLive = useMemo(() => {
    const list = [...storedPhaseReports];
    if (reportForLive) list.push(reportForLive);
    return list;
  }, [storedPhaseReports, reportForLive]);
  const liveResults: StageChecklistResult[] = useMemo(
    () => evaluateStageChecklistWithReports(phaseChecklist, config, program, reportsForLive),
    [phaseChecklist, config, program, reportsForLive]
  );

  const blurStageControls = () => {
    const el = document.activeElement as HTMLElement | null;
    if (el && typeof el.blur === 'function') el.blur();
  };

  const handleRun = () => {
    blurStageControls();
    if (paramIssues.length > 0) {
      setFeedback({
        type: 'error',
        message: `Có khối lệnh cần sửa trước khi chạy: ${paramIssues[0].message}.`,
      });
      return;
    }
    captureChecklistReport(phase);
    setFeedback(null);
    activeRunner.run();
  };

  const handleStop = () => {
    blurStageControls();
    activeRunner.stop();
  };

  const handleReset = () => {
    blurStageControls();
    captureChecklistReport(phase);
    activeRunner.reset();
    setFeedback(null);
  };

  const handleSpriteClick = (id: string) => {
    activeRunner.triggerSpriteClick(id);
  };

  const handlePadDown = useCallback((key: string) => {
    runnersRef.current[phaseRef.current]?.keyDown(key);
  }, []);

  const handlePadUp = useCallback((key: string) => {
    runnersRef.current[phaseRef.current]?.keyUp(key);
  }, []);

  const handleSpriteMove = (id: string, x: number, y: number) => {
    updateProgram((prev) => ({
      ...prev,
      sprites: prev.sprites.map((s) => (s.id === id ? { ...s, x, y } : s)),
    }));
  };

  const switchPhase = (next: Phase) => {
    if (next === phase) return;
    captureChecklistReport(phase);
    const current = runnersRef.current[phase];
    try {
      if (current?.isRunning()) current.stop();
      current?.clearHeldKeys?.();
    } catch {
      // ignore
    }
    setPhase(next);
    setFeedback(null);
    setRevealedHints(0);
    setShowSpriteLibrary(false);
    setPendingTemplateId(null);
  };

  const handleToggleSound = () => {
    const next = !soundOn;
    setStageSoundEnabled(next);
    setSoundOn(next);
  };

  const projectMinSprites = config.project?.spritesMin ?? 2;
  const projectMaxSprites = config.project?.spritesMax ?? 3;

  const addProjectSprite = (character: string) => {
    if (program.sprites.length >= projectMaxSprites) {
      setToast(`Tối đa ${projectMaxSprites} nhân vật cho dự án này nhé!`);
      return;
    }
    const meta = STAGE_CHARACTERS[character] || STAGE_CHARACTERS.monkey;
    let name = meta.label;
    let suffix = 2;
    while (program.sprites.some((s) => (s.name || '') === name)) {
      name = `${meta.label} ${suffix}`;
      suffix += 1;
    }
    let newId = `sp_${character}_${Math.random().toString(36).slice(2, 6)}`;
    while (program.sprites.some((s) => s.id === newId)) {
      newId = `sp_${character}_${Math.random().toString(36).slice(2, 6)}`;
    }
    const positions = [
      { x: -130, y: -10 },
      { x: 110, y: -10 },
      { x: 0, y: 40 },
      { x: -60, y: 10 },
      { x: 90, y: 40 },
    ];
    const pos = positions[program.sprites.length % positions.length];
    const newSprite = {
      id: newId,
      character,
      name,
      costume: meta.costumes[0],
      costumes: [...meta.costumes],
      x: pos.x,
      y: pos.y,
      direction: 90,
      size: 100,
      visible: true,
      scripts: [],
    };
    updateProgram((prev) => ({ ...prev, sprites: [...prev.sprites, newSprite] }));
    setSelectedSprite(newId);
    setShowSpriteLibrary(false);
    setToast(`Đã thêm ${name} vào dự án!`);
  };

  const removeProjectSprite = (id: string) => {
    if (program.sprites.length <= projectMinSprites) {
      setToast(`Dự án cần ít nhất ${projectMinSprites} nhân vật nhé!`);
      return;
    }
    const remaining = program.sprites.filter((s) => s.id !== id);
    updateProgram((prev) => ({ ...prev, sprites: prev.sprites.filter((s) => s.id !== id) }));
    if (selectedSpriteId === id && remaining[0]) setSelectedSprite(remaining[0].id);
    try {
      activeRunner.stop();
    } catch {
      // ignore
    }
  };

  const toggleProjectBackdrop = (key: string) => {
    updateProgram((prev) => {
      const current = Array.isArray(prev.backdrops) && prev.backdrops.length > 0
        ? prev.backdrops
        : [config.stage.backdrop || 'forest'];
      let next: string[];
      if (current.includes(key)) {
        if (current.length <= 1) return prev;
        next = current.filter((b) => b !== key);
      } else {
        next = [...current, key];
      }
      let backdrop = prev.backdrop || config.stage.backdrop || next[0];
      if (!next.includes(backdrop)) backdrop = next[0];
      return { ...prev, backdrops: next, backdrop };
    });
  };

  const setProjectBackdrop = (key: string) => {
    updateProgram((prev) => ({ ...prev, backdrop: key }));
  };

  const projectMeta = program.meta || {};
  const projectRuleDefs = config.project?.rules || {};
  const projectRuleKeys = Object.keys(projectRuleDefs);
  const projectTemplates = config.project?.templates || [];
  const currentTemplate =
    projectTemplates.find((t) => t.id === projectMeta.templateId) || null;

  const updateMeta = (patch: Partial<NonNullable<StageProgram['meta']>>) => {
    updateProgram((prev) => ({
      ...prev,
      meta: { ...(prev.meta || {}), ...patch },
    }));
  };

  const updateRuleValue = (key: string, next: number) => {
    updateProgram((prev) => {
      const meta = prev.meta || {};
      const rules: Record<string, number> = { ...((meta.rules as Record<string, number>) || {}) };
      rules[key] = roundNumber(next, 2);
      return { ...prev, meta: { ...meta, rules: rules as StageRuleMap } };
    });
  };

  const applyProjectTemplate = (template: StageProjectTemplate) => {
    if (!template.initialProgram) return;
    try {
      runnersRef.current.project?.stop();
    } catch {
      // ignore
    }
    updateProgram((prev) => {
      const base = normalizeStageProgram(cloneStageProgram(template.initialProgram as StageProgram));
      return {
        ...base,
        backdrops: base.backdrops && base.backdrops.length ? base.backdrops : prev.backdrops,
        backdrop: base.backdrop || prev.backdrop || config.stage.backdrop,
        meta: {
          ...(base.meta || {}),
          name: prev.meta?.name || base.meta?.name || '',
          templateId: template.id,
          rules: defaultRulesFor(config, template),
        },
      };
    });
    setSelectedSpriteByPhase((prev) => ({ ...prev, project: undefined }));
    setPendingTemplateId(null);
    setFeedback(null);
    setToast(`Đã chọn mẫu "${template.label}". Bé có thể đặt tên, chọn quy tắc và sửa kịch bản nhé!`);
  };

  const saveProjectNow = () => {
    if (previewMode) {
      setToast('Đây là bản xem trước — không lưu dự án vào tiến độ.');
      return;
    }
    saveStageDraft(userId, courseId, lessonNum, 'debug', programs.debug);
    if (projectEnabled) saveStageDraft(userId, courseId, lessonNum, 'project', programs.project);
    setToast('Đã lưu dự án trên thiết bị này! Bé có thể quay lại chỉnh sửa tiếp.');
  };

  const collectFailedLabels = (results: StageChecklistResult[], checklistItems: any[], prefix: string): string[] => {
    const missing: string[] = [];
    const byId = new Map(results.map((r) => [r.id, r]));
    for (const item of checklistItems || []) {
      if (!item) continue;
      const result = byId.get(item.id);
      if (!result || !result.passed) {
        const base = `${prefix}${item.label || item.id}`;
        missing.push(result?.detail ? `${base} (${result.detail})` : base);
      }
    }
    return missing;
  };

  const handleSubmit = async () => {
    if (submitting) return;
    const phasesToCheck: Phase[] = projectEnabled ? ['debug', 'project'] : [phase];
    for (const p of phasesToCheck) {
      if (lastProgramRef.current[p] !== programs[p]) {
        const runner = runnersRef.current[p];
        if (runner) {
          runner.setProgram(programs[p]);
          lastProgramRef.current[p] = programs[p];
        }
      }
    }
    const editorCfgFor = (p: Phase, prog: StageProgram): StageConfig => {
      if (p !== 'project') return config;
      const backdrops =
        Array.isArray(prog.backdrops) && prog.backdrops.length > 0 ? prog.backdrops : config.stage.backdrops;
      return {
        ...config,
        stage: { ...config.stage, backdrop: prog.backdrop || config.stage.backdrop || 'forest', backdrops },
        sprites: prog.sprites as unknown as StageSpriteInit[],
      };
    };

    for (const p of phasesToCheck) {
      const prog = programs[p];
      const issues = collectStageProgramIssues(prog, editorCfgFor(p, prog));
      if (issues.length > 0) {
        const label = projectEnabled ? (p === 'debug' ? 'Phần sửa lỗi: ' : 'Phần dự án: ') : '';
        setFeedback({ type: 'error', message: `${label}${issues[0].message}. Bé sửa khối lệnh rồi thử lại nhé!` });
        return;
      }
    }

    for (const p of phasesToCheck) captureChecklistReport(p);

    let payload: any;
    if (projectEnabled) {
      const debugReport = reportFor('debug');
      const projectReport = reportFor('project');
      payload = {
        debug: {
          program: programs.debug,
          runReport: debugReport,
          runReports: storedReportsFor('debug'),
        },
        project: {
          program: programs.project,
          runReport: projectReport,
          runReports: storedReportsFor('project'),
        },
      };
    } else {
      payload = {
        program: programs[phase],
        runReport: reportFor(phase),
        runReports: storedReportsFor(phase),
      };
    }

    const evaluation = evaluateStageSubmission(config, payload);
    if (!evaluation.isCorrect) {
      const missing: string[] = [];
      if (projectEnabled) {
        const allResults = evaluation.results;
        const debugResults = allResults.slice(0, config.checklist?.length || 0);
        const projectResults = allResults.slice(config.checklist?.length || 0);
        if (debugReportFailed(debugResults, config.checklist)) {
          missing.push(...collectFailedLabels(debugResults, config.checklist || [], 'Sửa lỗi: '));
        }
        if (projectReportFailed(projectResults, config.project?.checklist)) {
          missing.push(...collectFailedLabels(projectResults, config.project?.checklist || [], 'Dự án: '));
        }
        if (evaluation.results.length === 0) {
          missing.push('Hoàn thành cả phần Sửa lỗi và phần Dự án của bé.');
        }
      } else {
        missing.push(...collectFailedLabels(evaluation.results, config.checklist || [], ''));
      }
      setFeedback({ type: 'error', message: evaluation.message, missing });
      return;
    }

    setFeedback(null);
    if (previewMode) {
      setToast('✅ Bản xem trước đạt yêu cầu! Không lưu XP hay tiến độ.');
      return;
    }
    setSubmitting(true);
    try {
      await Promise.resolve(onLessonComplete(payload));
    } catch {
      setSubmitting(false);
    }
  };

  const isProject = phase === 'project';
  const hasProjectGameConfig = projectTemplates.length > 0 || projectRuleKeys.length > 0;
  const debugPhaseTitle = hasProjectGameConfig ? 'Sửa lỗi game' : 'Sửa lỗi câu chuyện';
  const projectTitle = config.project?.title || (hasProjectGameConfig ? 'Game của bé' : 'Dự án truyện 3 cảnh của bé');
  const phaseTitle = isProject ? projectTitle : projectEnabled ? debugPhaseTitle : lesson.title;

  const runtimeSprites = runtime.sprites;
  const minSpritesReached = program.sprites.length <= projectMinSprites;
  const runStatus = runtime.running ? 'running' : runtime.report.stopped ? 'stopped' : 'ready';
  const runStatusLabel =
    runStatus === 'running' ? 'Đang chạy' : runStatus === 'stopped' ? 'Đã dừng' : 'Sẵn sàng';
  const runStatusClass =
    runStatus === 'running'
      ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
      : runStatus === 'stopped'
        ? 'bg-amber-50 border-amber-300 text-amber-800'
        : 'bg-slate-50 border-slate-300 text-slate-700';
  const runStatusDotClass =
    runStatus === 'running'
      ? 'bg-emerald-500 animate-pulse'
      : runStatus === 'stopped'
        ? 'bg-amber-500'
        : 'bg-slate-400';

  return (
    <div className="w-full max-w-6xl mx-auto flex flex-col gap-3 text-left min-w-0" data-testid="stage-story-engine">
      {/* Top navigation bar (single nav bar for play screen) */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-slate-200 p-2 sm:p-3 shadow-xs">
        <button
          type="button"
          onClick={() => {
            try {
              activeRunner.stop();
            } catch {
              // ignore
            }
            onBack();
          }}
          className="min-h-[48px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs sm:text-sm font-black cursor-pointer shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Về danh sách</span>
        </button>

        <div className="min-w-0 flex-1 text-center">
          <h2 className="text-sm sm:text-lg font-black text-slate-900 break-words leading-snug">{lesson.title}</h2>
          <span className="block text-[11px] sm:text-xs font-bold text-indigo-700 break-words leading-snug">
            Bài {lesson.lesson_num}
            {projectEnabled ? ` · ${phaseTitle}` : ''}
            {guestMode ? ' · Chế độ khách (lưu trên thiết bị này)' : ''}
            {previewMode ? ' · Xem trước của quản trị viên' : ''}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleSound}
            aria-label={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            title={soundOn ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className={`min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl border-2 cursor-pointer ${
              soundOn
                ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                : 'bg-slate-100 border-slate-300 text-slate-500'
            }`}
          >
            {soundOn ? <Volume2 className="w-5 h-5" /> : <VolumeX className="w-5 h-5" />}
          </button>
          <PlayFullscreenButton />
        </div>
      </div>

      {/* Objective banner */}
      {(lesson.goal || lesson.title) && (
        <div className="rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-3">
          <p className="text-xs sm:text-sm font-black text-indigo-900 mb-0.5">🎯 Nhiệm vụ của bé</p>
          <p className="text-sm sm:text-base font-bold text-indigo-950 leading-relaxed whitespace-pre-line">
            {lesson.goal || lesson.title}
          </p>
        </div>
      )}

      {/* Project phase tabs */}
      {projectEnabled && (
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => switchPhase('debug')}
            className={`min-h-[48px] px-3.5 rounded-xl border-2 text-sm font-black whitespace-nowrap cursor-pointer transition-colors ${
              phase === 'debug'
                ? 'bg-rose-600 border-rose-700 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            🛠 1. {debugPhaseTitle}
          </button>
          <button
            type="button"
            onClick={() => switchPhase('project')}
            className={`min-h-[48px] px-3.5 rounded-xl border-2 text-sm font-black whitespace-nowrap cursor-pointer transition-colors ${
              phase === 'project'
                ? 'bg-indigo-600 border-indigo-700 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-50'
            }`}
          >
            🎨 2. {projectTitle}
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 min-w-0">
        {/* Left: stage, controls, sprites */}
        <div className="lg:col-span-5 flex flex-col gap-3 min-w-0">
          <StageCanvas
            runtime={runtime}
            config={editorConfig}
            selectedSpriteId={selectedSpriteId}
            dragEnabled={dragMode}
            onSelectSprite={setSelectedSprite}
            onSpriteClick={handleSpriteClick}
            onSpriteMove={handleSpriteMove}
            startMarker={phase === 'project' ? null : startMarker}
          />

          <StageTouchPad onDown={handlePadDown} onUp={handlePadUp} />

          {isProject && (
            <div
              data-testid="project-game-setup"
              className="rounded-2xl border-2 border-indigo-200 bg-indigo-50 p-2.5 flex flex-col gap-2.5 min-w-0"
            >
              <h3 className="text-sm sm:text-base font-black text-indigo-900">🎮 Thiết lập game của bé</h3>

              {config.project?.requireName !== false && (
                <label className="flex flex-col gap-1 min-w-0">
                  <span className="text-xs font-black text-indigo-900">Tên game của bé</span>
                  <input
                    type="text"
                    name="project-name"
                    value={projectMeta.name || ''}
                    maxLength={50}
                    placeholder="Ví dụ: Bắt sao thần tốc"
                    onChange={(e) => updateMeta({ name: e.target.value })}
                    className="min-h-[48px] w-full rounded-xl border-2 border-indigo-300 bg-white px-3 text-base font-bold text-slate-900 focus:border-indigo-500 focus:outline-none"
                  />
                </label>
              )}

              {projectTemplates.length > 0 && (
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-xs font-black text-indigo-900">Chọn mẫu game</span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 min-w-0">
                    {projectTemplates.map((tpl) => {
                      const selected = currentTemplate?.id === tpl.id;
                      const confirming = pendingTemplateId === tpl.id;
                      return (
                        <div key={tpl.id} className="min-w-0 flex flex-col gap-1">
                          <button
                            type="button"
                            aria-pressed={selected}
                            disabled={!tpl.initialProgram}
                            onClick={() => {
                              if (selected) return;
                              if (!currentTemplate) applyProjectTemplate(tpl);
                              else setPendingTemplateId(tpl.id);
                            }}
                            className={`w-full min-h-[48px] rounded-xl border-2 px-2.5 py-2 text-left font-black cursor-pointer active:scale-95 disabled:opacity-40 ${
                              selected
                                ? 'bg-indigo-600 border-indigo-700 text-white'
                                : 'bg-white border-indigo-200 text-indigo-900 hover:bg-indigo-100'
                            }`}
                          >
                            <span className="block text-xs sm:text-sm">
                              {selected ? '✓ ' : ''}
                              {tpl.label}
                            </span>
                            {tpl.description && (
                              <span
                                className={`block text-[11px] font-semibold leading-snug ${
                                  selected ? 'text-indigo-100' : 'text-slate-500'
                                }`}
                              >
                                {tpl.description}
                              </span>
                            )}
                          </button>
                          {confirming && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => applyProjectTemplate(tpl)}
                                className="min-h-[48px] px-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black cursor-pointer"
                              >
                                Đổi sang mẫu này
                              </button>
                              <button
                                type="button"
                                onClick={() => setPendingTemplateId(null)}
                                className="min-h-[48px] px-3 rounded-xl bg-white border-2 border-slate-300 text-slate-700 text-xs font-black cursor-pointer"
                              >
                                Hủy
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {currentTemplate && (
                    <p className="text-[11px] font-semibold text-indigo-800">
                      Đổi mẫu sẽ thay chương trình hiện tại bằng chương trình mẫu mới.
                    </p>
                  )}
                </div>
              )}

              {projectRuleKeys.length > 0 && (
                <div className="flex flex-col gap-1.5 min-w-0">
                  <span className="text-xs font-black text-indigo-900">Quy tắc game của bé</span>
                  <div className="flex flex-col gap-1.5 min-w-0">
                    {projectRuleKeys.map((key) => {
                      const def = projectRuleDefs[key as keyof typeof projectRuleDefs];
                      if (!def) return null;
                      const baseValue = ruleBaseValue(def, currentTemplate, key);
                      const rawRuleValue = projectMeta.rules?.[key as keyof StageRuleMap];
                      const current = Number.isFinite(Number(rawRuleValue))
                        ? roundNumber(Number(rawRuleValue), 2)
                        : roundNumber(baseValue, 2);
                      const step = def.step && def.step > 0 ? def.step : 1;
                      const min = Number.isFinite(Number(def.min)) ? Number(def.min) : current - 100;
                      const max = Number.isFinite(Number(def.max)) ? Number(def.max) : current + 100;
                      const round = (n: number) => roundNumber(n, 2);
                      const formatValue = (n: number) => formatCompactNumber(n, 2);
                      const isCustom = Math.abs(current - baseValue) > 1e-9;
                      return (
                        <div
                          key={key}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-indigo-200 bg-white p-2 min-w-0"
                        >
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-black text-slate-800">{def.label}</div>
                            <div className="text-[11px] font-bold text-slate-500">
                              Mặc định: {formatValue(baseValue)}
                              {def.unit ? ` ${def.unit}` : ''}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Giảm ${def.label}`}
                              disabled={current <= min + 1e-9}
                              onClick={() => updateRuleValue(key, Math.max(min, round(current - step)))}
                              className="min-w-[48px] min-h-[48px] rounded-xl bg-slate-50 border-2 border-slate-300 text-slate-800 text-lg font-black cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              −
                            </button>
                            <span
                              data-rule-key={key}
                              data-rule-value={formatValue(current)}
                              className={`min-w-[72px] text-center text-sm font-black tabular-nums ${
                                isCustom ? 'text-indigo-700' : 'text-slate-700'
                              }`}
                            >
                              {formatValue(current)}
                              {def.unit ? <span className="text-[11px] font-bold ml-0.5">{def.unit}</span> : null}
                              {isCustom ? ' ✨' : ''}
                            </span>
                            <button
                              type="button"
                              aria-label={`Tăng ${def.label}`}
                              disabled={current >= max - 1e-9}
                              onClick={() => updateRuleValue(key, Math.min(max, round(current + step)))}
                              className="min-w-[48px] min-h-[48px] rounded-xl bg-slate-50 border-2 border-slate-300 text-slate-800 text-lg font-black cursor-pointer active:scale-95 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <p className="text-[11px] font-semibold text-indigo-800">
                    Bé đổi quy tắc để game khác với mặc định nhé (dấu ✨ là quy tắc riêng của bé).
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Run controls */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleRun}
              className="min-h-[52px] px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-600 text-white text-sm sm:text-base font-black inline-flex items-center gap-1.5 border-b-4 border-emerald-700 active:translate-y-0.5 cursor-pointer"
              aria-label="Chạy chương trình"
            >
              <Flag className="w-5 h-5" />
              <span>Chạy</span>
            </button>
            <button
              type="button"
              onClick={handleStop}
              disabled={!runtime.running}
              className="min-h-[48px] px-4 rounded-2xl bg-rose-500 hover:bg-rose-600 text-white text-sm sm:text-base font-black inline-flex items-center gap-1.5 border-b-4 border-rose-700 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              aria-label="Dừng chương trình"
            >
              <Square className="w-5 h-5 fill-current" />
              <span>Dừng</span>
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="min-h-[48px] px-3.5 rounded-2xl bg-white hover:bg-slate-100 text-slate-700 text-sm sm:text-base font-black inline-flex items-center gap-1.5 border-2 border-slate-300 active:translate-y-0.5 cursor-pointer"
              aria-label="Đặt lại sân khấu"
            >
              <RotateCcw className="w-5 h-5" />
              <span>Đặt lại</span>
            </button>
            <button
              type="button"
              onClick={() => setDragMode((d) => !d)}
              aria-pressed={dragMode}
              className={`min-h-[48px] px-3 rounded-2xl text-xs sm:text-sm font-black inline-flex items-center gap-1.5 border-2 active:translate-y-0.5 cursor-pointer ${
                dragMode
                  ? 'bg-indigo-600 border-indigo-700 text-white'
                  : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
              title="Bật để kéo nhân vật trên sân khấu"
            >
              {dragMode ? <Check className="w-4 h-4" /> : <Hand className="w-4 h-4" />}
              <span>{dragMode ? 'Đang kéo được ✓' : 'Kéo nhân vật'}</span>
            </button>
            <span
              role="status"
              aria-live="polite"
              data-testid="stage-run-status"
              data-run-status={runStatus}
              className={`min-h-[40px] px-3 rounded-xl border-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-black sm:ml-auto ${runStatusClass}`}
            >
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${runStatusDotClass}`} />
              <span>{runStatusLabel}</span>
            </span>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="min-h-[52px] px-4 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-sm sm:text-base font-black inline-flex items-center gap-1.5 border-b-4 border-orange-700 active:translate-y-0.5 disabled:opacity-60 cursor-pointer"
              aria-label="Nộp bài"
            >
              <Send className="w-5 h-5" />
              <span>{submitting ? 'Đang nộp...' : 'Nộp bài'}</span>
            </button>
          </div>

          {feedback && (
            <div className="rounded-2xl border-2 border-rose-200 bg-rose-50 p-3 text-rose-900">
              <p className="text-sm font-black inline-flex items-start gap-1.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{feedback.message}</span>
              </p>
              {feedback.missing && feedback.missing.length > 0 && (
                <ul className="mt-2 list-disc pl-5 flex flex-col gap-1">
                  {feedback.missing.map((item, idx) => (
                    <li key={idx} className="text-xs sm:text-sm font-bold">
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* Sprite list & project sprite manager */}
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-2.5">
            <div className="flex items-center justify-between gap-2 mb-2">
              <h3 className="text-sm sm:text-base font-black text-slate-800">🎭 Nhân vật</h3>
              {isProject && (
                <button
                  type="button"
                  onClick={() => setShowSpriteLibrary((v) => !v)}
                  disabled={program.sprites.length >= projectMaxSprites}
                  className="min-h-[48px] px-3 rounded-xl bg-indigo-50 hover:bg-indigo-100 border-2 border-indigo-200 text-indigo-800 text-xs sm:text-sm font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                >
                  <Plus className="w-4 h-4" />
                  <span>Thêm nhân vật</span>
                </button>
              )}
            </div>

            {showSpriteLibrary && isProject && (
              <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50 p-2.5 mb-2.5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs sm:text-sm font-black text-indigo-900">
                    Chọn nhân vật ({program.sprites.length}/{projectMaxSprites})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSpriteLibrary(false)}
                    aria-label="Đóng thư viện nhân vật"
                    className="min-w-[48px] min-h-[48px] inline-flex items-center justify-center rounded-xl bg-white border border-indigo-200 text-slate-600 cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {Object.entries(STAGE_CHARACTERS).map(([key, meta]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => addProjectSprite(key)}
                      className="min-h-[64px] rounded-xl bg-white border-2 border-indigo-200 hover:border-indigo-400 p-2 flex flex-col items-center justify-center gap-1 cursor-pointer active:scale-95"
                    >
                      <SpriteGlyph character={key} size={34} />
                      <span className="text-xs font-black text-slate-800">{meta.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {runtimeSprites.map((sprite) => {
                const isSelected = sprite.id === selectedSpriteId;
                return (
                  <div key={sprite.id} className="inline-flex items-stretch">
                    <button
                      type="button"
                      onClick={() => setSelectedSprite(sprite.id)}
                      className={`min-h-[48px] px-2.5 rounded-xl border-2 inline-flex items-center gap-1.5 text-xs sm:text-sm font-black cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-indigo-600 border-indigo-700 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100'
                      }`}
                    >
                      <SpriteGlyph character={sprite.character} size={28} />
                      <span className="max-w-[110px] truncate">{sprite.name || sprite.id}</span>
                    </button>
                    {isProject && (
                      <button
                        type="button"
                        onClick={() => removeProjectSprite(sprite.id)}
                        disabled={minSpritesReached}
                        aria-label={`Xóa nhân vật ${sprite.name || sprite.id}`}
                        title={minSpritesReached ? `Cần ít nhất ${projectMinSprites} nhân vật` : 'Xóa nhân vật khỏi dự án'}
                        className="min-w-[48px] min-h-[48px] ml-1 inline-flex items-center justify-center rounded-xl border-2 border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            {isProject && (
              <p className="text-[11px] sm:text-xs font-semibold text-slate-500 mt-2">
                Dự án cần từ {projectMinSprites} đến {projectMaxSprites} nhân vật. Bé có thể bấm vào nhân vật để chọn rồi sửa kịch bản bên phải.
              </p>
            )}
          </div>

          {/* Project backdrops picker */}
          {isProject && (
            <div className="rounded-2xl border-2 border-violet-200 bg-violet-50 p-2.5">
              <h3 className="text-sm sm:text-base font-black text-violet-900 mb-1.5">🖼 Phông nền của dự án</h3>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(STAGE_BACKDROPS).map(([key, meta]) => {
                  const chosen = (program.backdrops || []).includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => toggleProjectBackdrop(key)}
                      aria-pressed={chosen}
                      className={`min-h-[48px] px-3 rounded-xl border-2 text-xs sm:text-sm font-black cursor-pointer active:scale-95 ${
                        chosen
                          ? 'bg-violet-600 border-violet-700 text-white'
                          : 'bg-white border-violet-200 text-violet-800 hover:bg-violet-100'
                      }`}
                    >
                      {chosen ? '✓ ' : '+ '}
                      {meta.label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="text-xs sm:text-sm font-black text-violet-900">Cảnh mở đầu:</label>
                <select
                  value={program.backdrop || (program.backdrops || [])[0] || config.stage.backdrop || 'forest'}
                  onChange={(e) => setProjectBackdrop(e.target.value)}
                  className="min-h-[48px] rounded-xl border-2 border-violet-300 bg-white px-2 text-base font-bold text-slate-900 focus:border-violet-500 focus:outline-none"
                >
                  {(program.backdrops && program.backdrops.length > 0
                    ? program.backdrops
                    : [config.stage.backdrop || 'forest']
                  ).map((b) => (
                    <option key={b} value={b}>
                      {STAGE_BACKDROPS[b]?.label || b}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={saveProjectNow}
                  className="min-h-[48px] px-3 rounded-xl bg-white hover:bg-violet-100 border-2 border-violet-300 text-violet-800 text-xs sm:text-sm font-black inline-flex items-center gap-1 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>Lưu dự án</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right: palette + script editor */}
        <div className="lg:col-span-7 flex flex-col gap-3 min-w-0">
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-2.5 sm:p-3 min-w-0">
            <StageScriptEditor
              config={editorConfig}
              sprite={editorSprite}
              selectedSpriteId={selectedSpriteId}
              runningBlockIds={runtime.activeBlockIds}
              palette={
                isProject && config.project?.palette && config.project.palette.length > 0
                  ? config.project.palette
                  : editorConfig.palette
              }
              onProgramChange={(updater) => updateProgram(updater)}
              onToast={(message) => setToast(message)}
            />
          </div>

          <p className="text-[11px] sm:text-xs font-semibold text-slate-500">
            {previewMode
              ? '👁 Đây là bản xem trước của quản trị viên: thay đổi không được lưu vào tiến độ hay dự án.'
              : `💾 Bản nháp được tự động lưu ${guestMode ? 'trên trình duyệt này' : 'theo tài khoản của bé'} khi bé đang làm bài.${
                  projectEnabled && phase === 'project'
                    ? ' Bé có thể bấm Lưu dự án để mở lại và chỉnh sửa tiếp.'
                    : ''
                }`}
          </p>
        </div>
      </div>

      {/* Checklist + hints */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <StageGuidancePanel
          goal={null}
          checklist={phaseChecklist}
          results={liveResults}
          hints={hints}
          revealedHints={revealedHints}
          onRevealHint={() => setRevealedHints((n) => Math.min(hints.length, n + 1))}
          xpReward={lesson.xp_reward || 0}
          guestMode={guestMode}
        />
        <div className="rounded-2xl border-2 border-slate-200 bg-white p-3 text-xs sm:text-sm font-semibold text-slate-600 leading-relaxed">
          <h3 className="text-sm sm:text-base font-black text-slate-800 mb-1.5">🎮 Cách chơi</h3>
          <ul className="list-disc pl-5 flex flex-col gap-1">
            <li>Chạm khối trong <b>Bảng khối lệnh</b> để thêm vào kịch bản đang chọn của nhân vật đang chọn.</li>
            <li>Dùng nút ↑ ↓ để đổi thứ tự, nút nhân bản để copy, nút thùng rác để xóa khối. Khối lồng nhau (Nếu / Nếu-không-thì / Lặp đến khi) có nút <b>Thêm khối vào bên trong</b>, <b>Vào trong</b> và <b>Chuyển ra ngoài</b> để đưa khối vào hoặc ra khỏi thân điều kiện.</li>
            <li>Trong khối điều kiện, bé chọn kiểu điều kiện (chạm nhân vật, chạm màu, chạm mép, đang giữ phím hoặc so sánh &gt; &lt; =) và vế trái/vế phải là số, biến, số ngẫu nhiên hoặc phép cộng/trừ.</li>
            <li>Bấm <b>Chạy</b> (cờ xanh) để chạy mọi kịch bản <b>Khi bấm cờ xanh</b> cùng lúc. Nút <b>Dừng</b> dừng ngay mọi kịch bản đang chạy, đồng hồ chờ, âm thanh và bong bóng thoại.</li>
            <li>Giống Scratch, khối <b>Khi bấm vào nhân vật</b> và <b>Khi bấm phím</b> luôn sẵn sàng: bé chạm nhân vật hoặc bấm phím cách/mũi tên bất cứ lúc nào, kể cả khi chưa bấm Chạy. Trạng thái sân khấu hiện ngay cạnh nút Chạy (Sẵn sàng / Đang chạy / Đã dừng).</li>
            <li>Với cảm biến phím, bé <b>giữ</b> phím mũi tên hoặc phím cách để nhân vật di chuyển liên tục; nhả phím thì nhân vật dừng lại. Trên điện thoại, bé dùng nút mũi tên cảm ứng ngay dưới sân khấu.</li>
            <li>Bấm <b>Đặt lại</b> để đưa sân khấu về lúc đầu. Các mục checklist đã đạt vẫn được giữ sau khi Đặt lại, Chạy lại hoặc tải lại trang; khi bé sửa chương trình làm mất điều kiện của mục nào thì mục đó mới mất.</li>
            <li>Bật <b>Kéo nhân vật</b> nếu muốn kéo nhân vật đến vị trí khác trên sân khấu.</li>
          </ul>
        </div>
      </div>

      {toast && (
        <div
          role="status"
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 max-w-[90vw] rounded-2xl bg-slate-900 text-white text-sm font-bold px-4 py-2.5 shadow-xl"
        >
          {toast}
        </div>
      )}
    </div>
  );
};

function debugReportFailed(results: StageChecklistResult[], checklist: any[] | undefined): boolean {
  if (!checklist || checklist.length === 0) return true;
  if (results.length < checklist.length) return true;
  return results.some((r) => !r.passed);
}

function projectReportFailed(results: StageChecklistResult[], checklist: any[] | undefined): boolean {
  if (!checklist || checklist.length === 0) return true;
  if (results.length < checklist.length) return true;
  return results.some((r) => !r.passed);
}

export default StageStoryEngine;

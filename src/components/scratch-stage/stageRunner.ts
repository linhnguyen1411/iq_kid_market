import { StageAudio } from './stageAudio';
import {
  STAGE_BACKDROPS,
  STAGE_KEYS,
  formatStageOperand,
  getBackdropsForConfig,
  getCharacterTheme,
  getColorZonesForConfig,
  getSpriteCharacter,
  getSpriteCostumes,
  getVariablesForConfig,
  isStageCondition,
  isStageEventOp,
  normalizeStageProgram,
  type StageBlock,
  type StageColorZone,
  type StageCondition,
  type StageConfig,
  type StageProgram,
  type StageScript,
  type StageSpriteInit,
  type StageVariableDef,
} from './stageRegistry';

export interface StageTrigger {
  type: 'flag' | 'sprite_click' | 'key' | 'receive' | 'manual';
  spriteId?: string;
  key?: string;
  message?: string;
  fromSpriteId?: string;
  eventId?: string;
}

export interface StageDialogueEntry {
  spriteId: string;
  text: string;
  start: number;
  end: number;
  backdrop: string;
  trigger: StageTrigger;
  kind: 'say' | 'think';
}

export interface StageBroadcastEntry {
  message: string;
  senderSpriteId: string;
  delivered: boolean;
  time: number;
}

export interface StageBackdropChange {
  from: string;
  to: string;
  time: number;
  trigger: StageTrigger;
}

export interface StageVariableEvent {
  name: string;
  kind: 'set' | 'change';
  value: number;
  previous: number;
  delta: number;
  time: number;
  spriteId: string;
  blockId: string;
}

export interface StageVariableVisibilityEntry {
  name: string;
  visible: boolean;
  time: number;
}

export interface StageConditionResult {
  blockId: string;
  spriteId: string;
  condition: StageCondition;
  result: boolean;
  detail: string;
  time: number;
}

export interface StageComputedEntry {
  blockId: string;
  spriteId: string;
  label: string;
  valueText: string;
  time: number;
}

export interface StageKeyHoldSample {
  t: number;
  positions: Record<string, { x: number; y: number }>;
}

export interface StageKeyHoldEntry {
  key: string;
  start: number;
  end: number | null;
  startPositions: Record<string, { x: number; y: number }>;
  samples: StageKeyHoldSample[];
  endPositions: Record<string, { x: number; y: number }>;
  postPositions: Record<string, { x: number; y: number }>;
  insideStage: boolean;
}

export interface StageTouchEpisode {
  a: string;
  b: string;
  start: number;
  end: number;
  backdrop: string;
}

export interface StageSpawnEntry {
  spriteId: string;
  x: number;
  y: number;
  safe: boolean;
  overlapsAvoid: boolean;
  inBounds: boolean;
  avoid: string;
  kind: 'random' | 'fall';
  time: number;
}

export interface StageGlideEntry {
  spriteId: string;
  blockId: string;
  kind: 'glide' | 'fall';
  start: number;
  end: number | null;
  duration: number | null;
  seconds: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
}

export interface StageGotoEntry {
  spriteId: string;
  blockId: string;
  kind: 'goto' | 'glide';
  time: number;
  fromX: number;
  fromY: number;
  x: number;
  y: number;
}

export interface StageBoundsViolation {
  spriteId: string;
  x: number;
  y: number;
  time: number;
}

export interface StageGameEndEntry {
  result: 'win' | 'lose';
  text: string;
  time: number;
  spriteId: string;
  blockId: string;
  variables: Record<string, number>;
}

export interface StageRunReport {
  duration: number;
  broadcasts: StageBroadcastEntry[];
  dialogue: StageDialogueEntry[];
  says: StageDialogueEntry[];
  backdropChanges: StageBackdropChange[];
  backdropTimeline: string[];
  visitedBackdrops: string[];
  sounds: { spriteId: string; sound: string; time: number }[];
  executedBlocks: number;
  stopped: boolean;
  runIndex: number;
  gameResult: 'win' | 'lose' | null;
  controlsLocked: boolean;
  gameEnds: StageGameEndEntry[];
  variableStarts: Record<string, number>;
  variableFinal: Record<string, number>;
  variableEvents: StageVariableEvent[];
  variableVisibility: StageVariableVisibilityEntry[];
  conditionResults: StageConditionResult[];
  computed: StageComputedEntry[];
  keyHolds: StageKeyHoldEntry[];
  touches: StageTouchEpisode[];
  spawns: StageSpawnEntry[];
  glides: StageGlideEntry[];
  gotoEvents: StageGotoEntry[];
  boundsViolations: StageBoundsViolation[];
  finalPositions: Record<string, { x: number; y: number }>;
}

export interface RuntimeSpriteState {
  id: string;
  character: string;
  name: string;
  costume: string;
  costumes: string[];
  x: number;
  y: number;
  direction: number;
  size: number;
  visible: boolean;
  effects: { color: number; ghost: number; brightness: number };
  bubble: { kind: 'say' | 'think'; text: string; until: number } | null;
}

export interface RuntimeVariableState {
  name: string;
  label: string;
  value: number;
  kind: 'number' | 'countdown' | 'countup';
  visible: boolean;
  unit?: string;
}

export interface RuntimeComputedValue {
  blockId: string;
  spriteId: string;
  label: string;
  valueText: string;
  time: number;
}

export interface RuntimeGameState {
  result: 'win' | 'lose' | null;
  message: string;
  endedAt: number | null;
  controlsLocked: boolean;
}

export interface StageRuntimeState {
  backdrop: string;
  backdrops: string[];
  sprites: RuntimeSpriteState[];
  running: boolean;
  activeBlockIds: string[];
  report: StageRunReport;
  runCount: number;
  elapsed: number;
  variables: RuntimeVariableState[];
  computed: RuntimeComputedValue[];
  game: RuntimeGameState;
}

export interface StageRunnerOptions {
  config: StageConfig;
  program: StageProgram;
  audio?: StageAudio;
  onState?: (state: StageRuntimeState) => void;
}

class StopSignal extends Error {
  constructor() {
    super('stage-stop');
  }
}
const STOP_SIGNAL = new StopSignal();

interface TimerEntry {
  clear: () => void;
  reject: (err: any) => void;
}

interface Thread {
  id: number;
  generation: number;
  cancelled: boolean;
  timers: Set<TimerEntry>;
  activeBlocks: Map<string, number>;
}

const MAX_REPORT_ENTRIES = 4000;
const MAX_VARIABLE_EVENTS = 3000;
const MAX_VAR_VISIBILITY = 300;
const MAX_CONDITION_ENTRIES = 300;
const MAX_COMPUTED_ENTRIES = 150;
const MAX_HOLD_ENTRIES = 220;
const MAX_HOLD_SAMPLES = 80;
const MAX_TOUCH_ENTRIES = 1200;
const MAX_SPAWN_ENTRIES = 400;
const MAX_GLIDE_ENTRIES = 400;
const MAX_GOTO_ENTRIES = 800;
const MAX_BOUNDS_ENTRIES = 200;
const MAX_GAME_ENDS = 20;

const X_LIMIT = 240;
const Y_LIMIT = 180;
const DEFAULT_DIRECTION = 90;
const SPRITE_HALF_UNIT = 40;
const FRAME_MS = 16;
const TICK_MS = 50;
const KEY_SAMPLE_MS = 100;
const RELEASE_CHECK_MS = 350;
const BOUNDS_EPS = 0.6;

type Point = { x: number; y: number };

function num(value: any, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function isFiniteNumber(value: any): boolean {
  return value !== null && value !== undefined && value !== '' && Number.isFinite(Number(value));
}

function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

function roundValue(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function normalizeDirection(deg: number): number {
  const mod = deg % 360;
  return mod < 0 ? mod + 360 : mod;
}

function spriteHalf(sprite: { size: number }): number {
  return (SPRITE_HALF_UNIT * clamp(num(sprite.size, 100), 10, 300)) / 100;
}

function cloneTrigger(trigger: StageTrigger): StageTrigger {
  return { ...trigger };
}

function clonePositions(pos: Record<string, Point>): Record<string, Point> {
  const out: Record<string, Point> = {};
  for (const key of Object.keys(pos)) out[key] = { x: pos[key].x, y: pos[key].y };
  return out;
}

function cloneCondition(condition: any): StageCondition {
  try {
    return JSON.parse(JSON.stringify(condition)) as StageCondition;
  } catch {
    return condition as StageCondition;
  }
}

function copyHold(hold: StageKeyHoldEntry): StageKeyHoldEntry {
  return {
    key: hold.key,
    start: hold.start,
    end: hold.end,
    startPositions: clonePositions(hold.startPositions),
    samples: hold.samples.map((s) => ({ t: s.t, positions: clonePositions(s.positions) })),
    endPositions: clonePositions(hold.endPositions),
    postPositions: clonePositions(hold.postPositions),
    insideStage: hold.insideStage,
  };
}

function emptyReport(backdrop: string, runIndex = 0, variableStarts: Record<string, number> = {}): StageRunReport {
  return {
    duration: 0,
    broadcasts: [],
    dialogue: [],
    says: [],
    backdropChanges: [],
    backdropTimeline: backdrop ? [backdrop] : [],
    visitedBackdrops: backdrop ? [backdrop] : [],
    sounds: [],
    executedBlocks: 0,
    stopped: false,
    runIndex,
    gameResult: null,
    controlsLocked: false,
    gameEnds: [],
    variableStarts: { ...variableStarts },
    variableFinal: { ...variableStarts },
    variableEvents: [],
    variableVisibility: [],
    conditionResults: [],
    computed: [],
    keyHolds: [],
    touches: [],
    spawns: [],
    glides: [],
    gotoEvents: [],
    boundsViolations: [],
    finalPositions: {},
  };
}

function copyReport(report: StageRunReport): StageRunReport {
  return {
    duration: report.duration,
    broadcasts: report.broadcasts.map((b) => ({ ...b })),
    dialogue: report.dialogue.map((d) => ({ ...d, trigger: { ...d.trigger } })),
    says: report.says.map((s) => ({ ...s, trigger: { ...s.trigger } })),
    backdropChanges: report.backdropChanges.map((c) => ({ ...c, trigger: { ...c.trigger } })),
    backdropTimeline: [...report.backdropTimeline],
    visitedBackdrops: [...report.visitedBackdrops],
    sounds: report.sounds.map((s) => ({ ...s })),
    executedBlocks: report.executedBlocks,
    stopped: report.stopped,
    runIndex: report.runIndex,
    gameResult: report.gameResult,
    controlsLocked: report.controlsLocked,
    gameEnds: report.gameEnds.map((g) => ({ ...g, variables: { ...g.variables } })),
    variableStarts: { ...report.variableStarts },
    variableFinal: { ...report.variableFinal },
    variableEvents: report.variableEvents.map((e) => ({ ...e })),
    variableVisibility: report.variableVisibility.map((v) => ({ ...v })),
    conditionResults: report.conditionResults.map((c) => ({
      ...c,
      condition: cloneCondition(c.condition),
    })),
    computed: report.computed.map((c) => ({ ...c })),
    keyHolds: report.keyHolds.map(copyHold),
    touches: report.touches.map((t) => ({ ...t })),
    spawns: report.spawns.map((s) => ({ ...s })),
    glides: report.glides.map((g) => ({ ...g })),
    gotoEvents: report.gotoEvents.map((g) => ({ ...g })),
    boundsViolations: report.boundsViolations.map((b) => ({ ...b })),
    finalPositions: clonePositions(report.finalPositions),
  };
}

function firstBlockOp(script: StageScript): string | undefined {
  return script?.blocks?.[0]?.op;
}

function bboxOverlapAt(
  a: { size: number },
  ax: number,
  ay: number,
  b: { x: number; y: number; size: number }
): boolean {
  const ha = spriteHalf(a);
  const hb = spriteHalf(b);
  return Math.abs(ax - b.x) < ha + hb && Math.abs(ay - b.y) < ha + hb;
}

function isSpriteInsideStage(sprite: { x: number; y: number; size: number }, eps = BOUNDS_EPS): boolean {
  const half = spriteHalf(sprite);
  return (
    sprite.x >= -X_LIMIT + half - eps &&
    sprite.x <= X_LIMIT - half + eps &&
    sprite.y >= -Y_LIMIT + half - eps &&
    sprite.y <= Y_LIMIT - half + eps
  );
}

/**
 * Multi-sprite, multi-script parallel runner for stage-story lessons.
 * Each triggered script runs in its own async thread; yields use cancellable timers
 * so Stop can halt every script, wait/say timer and playing sound immediately.
 * Unit 4 extends this shared runtime with continuous key sensors, touch sensors,
 * nested conditions, variables/clocks, expressions and win/lose endings.
 */
export class StageRunner {
  private config: StageConfig;
  private program: StageProgram;
  private audio: StageAudio;
  private onState?: (state: StageRuntimeState) => void;

  private sprites = new Map<string, RuntimeSpriteState>();
  private backdrop = 'forest';
  private backdrops: string[] = ['forest'];

  private threads = new Set<Thread>();
  private threadSeq = 0;
  private eventSeq = 0;
  private nextBackdropEvents = new Set<string>();
  private generation = 0;
  private activeBlockCounts = new Map<string, number>();

  private variables: StageVariableDef[] = [];
  private variableValues = new Map<string, number>();
  private variableVisible = new Map<string, boolean>();
  private computedValues = new Map<string, RuntimeComputedValue>();
  private gameResult: 'win' | 'lose' | null = null;
  private gameMessage = '';
  private gameEndedAt: number | null = null;

  private report: StageRunReport = emptyReport('forest');
  private elapsedBase = 0;
  private clockStartedAt: number | null = null;
  private tickerId: ReturnType<typeof setInterval> | null = null;
  private runCount = 0;
  private disposed = false;

  private pressedKeys = new Set<string>();
  private activeKeyHolds = new Map<string, StageKeyHoldEntry>();
  private pendingReleases: { hold: StageKeyHoldEntry; dueAt: number }[] = [];
  private activeContacts = new Map<string, { a: string; b: string; start: number; backdrop: string }>();
  private lastKeySampleAt = 0;
  private lastBoundsViolationAt = new Map<string, number>();

  constructor(options: StageRunnerOptions) {
    this.config = options.config;
    this.program = normalizeStageProgram(options.program);
    this.audio = options.audio || new StageAudio();
    this.onState = options.onState;
    this.buildRuntime(true);
    this.report = emptyReport(this.backdrop, 0, this.snapshotVariables());
  }

  // ---------- Public API ----------

  getState(): StageRuntimeState {
    const now = this.elapsed();
    const sprites: RuntimeSpriteState[] = Array.from(this.sprites.values()).map((s) => ({
      ...s,
      costumes: [...s.costumes],
      effects: { ...s.effects },
      bubble: s.bubble ? { ...s.bubble } : null,
    }));
    const variables: RuntimeVariableState[] = this.variables.map((v) => ({
      name: v.name,
      label: v.label,
      value: roundValue(this.getVariableValue(v.name, now)),
      kind: v.kind || 'number',
      visible: this.variableVisible.get(v.name) !== false,
      unit: v.unit,
    }));
    const computed: RuntimeComputedValue[] = Array.from(this.computedValues.values())
      .sort((a, b) => a.time - b.time)
      .slice(-6)
      .map((c) => ({ ...c }));
    return {
      backdrop: this.backdrop,
      backdrops: [...this.backdrops],
      sprites,
      running: this.threads.size > 0,
      activeBlockIds: Array.from(this.activeBlockCounts.keys()),
      report: copyReport(this.report),
      runCount: this.runCount,
      elapsed: now,
      variables,
      computed,
      game: {
        result: this.gameResult,
        message: this.gameMessage,
        endedAt: this.gameEndedAt,
        controlsLocked: this.gameResult !== null,
      },
    };
  }

  getReport(): StageRunReport {
    this.report.duration = Math.max(this.report.duration, this.elapsed());
    this.report.variableFinal = this.snapshotVariables();
    this.report.finalPositions = this.snapshotPositions();
    return copyReport(this.report);
  }

  getProgram(): StageProgram {
    return normalizeStageProgram(JSON.parse(JSON.stringify(this.program)));
  }

  isRunning(): boolean {
    return this.threads.size > 0;
  }

  setOnState(callback: ((state: StageRuntimeState) => void) | undefined): void {
    this.onState = callback;
  }

  /** Replace the program (after child edits). Stops current run and restores initial stage. */
  setProgram(program: StageProgram): void {
    if (this.disposed) return;
    this.invalidateAllThreads();
    this.stopTicker();
    this.program = normalizeStageProgram(program);
    this.buildRuntime(true);
    this.report = emptyReport(this.backdrop, this.runCount, this.snapshotVariables());
    this.emit();
  }

  /** Green flag: restart the stage with a fresh telemetry report. */
  run(): void {
    if (this.disposed) return;
    this.invalidateAllThreads();
    this.stopTicker();
    this.clearInputState();
    this.buildRuntime(false);
    this.runCount += 1;
    this.report = emptyReport(this.backdrop, this.runCount, this.snapshotVariables());
    this.elapsedBase = 0;
    this.clockStartedAt = Date.now();
    this.startTicker();
    this.emit();

    const flagEventId = this.nextEventId();
    const flagTargets = this.collectScripts((script) => firstBlockOp(script) === 'event_when_flag_clicked');
    for (const target of flagTargets) {
      this.startThread(target.spriteId, target.script, { type: 'flag', eventId: flagEventId });
    }
    this.emit();
  }

  /** Red octagon: stop all scripts, timers, bubbles and sounds, keep current stage state. */
  stop(): void {
    if (this.disposed) return;
    this.report.duration = Math.max(this.report.duration, this.elapsed());
    this.closeAllInputs();
    this.closeAllContacts();
    this.invalidateAllThreads();
    this.freezeClock();
    this.stopTicker();
    this.report.stopped = true;
    this.report.variableFinal = this.snapshotVariables();
    this.report.finalPositions = this.snapshotPositions();
    this.emit();
  }

  /** Restore the lesson initial state while keeping the child's program. */
  reset(): void {
    if (this.disposed) return;
    this.invalidateAllThreads();
    this.stopTicker();
    this.clearInputState();
    this.buildRuntime(true);
    this.report = emptyReport(this.backdrop, this.runCount, this.snapshotVariables());
    this.emit();
  }

  triggerSpriteClick(spriteId: string): void {
    if (this.disposed) return;
    if (this.gameResult) return;
    if (!this.sprites.has(spriteId)) return;
    this.ensureClock();
    const eventId = this.nextEventId();
    const targets = this.collectScripts(
      (script) => firstBlockOp(script) === 'event_when_sprite_clicked',
      spriteId
    );
    if (targets.length > 0) this.report.stopped = false;
    for (const target of targets) {
      this.startThread(target.spriteId, target.script, {
        type: 'sprite_click',
        spriteId,
        eventId,
      });
    }
    this.emit();
  }

  triggerKey(rawKey: string): void {
    if (this.disposed) return;
    if (this.gameResult) return;
    const key = this.normalizeKey(rawKey);
    if (!key) return;
    this.ensureClock();
    this.startKeyScripts(key, false);
  }

  /** Press and hold a key (keyboard or on-screen D-pad). */
  keyDown(rawKey: string): void {
    if (this.disposed) return;
    if (this.gameResult) return;
    const key = this.normalizeKey(rawKey);
    if (!key) return;
    if (this.pressedKeys.has(key)) return;
    this.pressedKeys.add(key);
    this.ensureClock();
    if (this.report.keyHolds.length < MAX_HOLD_ENTRIES) {
      const hold: StageKeyHoldEntry = {
        key,
        start: this.elapsed(),
        end: null,
        startPositions: this.snapshotPositions(),
        samples: [],
        endPositions: {},
        postPositions: {},
        insideStage: true,
      };
      this.report.keyHolds.push(hold);
      this.activeKeyHolds.set(key, hold);
    }
    this.startKeyScripts(key, false);
    this.emit();
  }

  keyUp(rawKey: string): void {
    if (this.disposed) return;
    const key = this.normalizeKey(rawKey);
    if (!key) return;
    if (!this.pressedKeys.has(key)) return;
    this.pressedKeys.delete(key);
    this.markKeyComputedReleased(key);
    const hold = this.activeKeyHolds.get(key);
    if (hold) {
      hold.end = this.elapsed();
      hold.endPositions = this.snapshotPositions();
      hold.insideStage = this.allSpritesInsideStage();
      this.activeKeyHolds.delete(key);
      this.pendingReleases.push({ hold, dueAt: Date.now() + RELEASE_CHECK_MS });
    }
    this.emit();
  }

  clearHeldKeys(): void {
    if (this.disposed) return;
    if (this.pressedKeys.size === 0 && this.activeKeyHolds.size === 0) return;
    this.closeAllInputs();
    this.emit();
  }

  private normalizeKey(rawKey: string): string | null {
    const key = rawKey === ' ' || rawKey === 'Spacebar' ? 'space' : rawKey;
    if (!STAGE_KEYS[key]) return null;
    return key;
  }

  private startKeyScripts(key: string, ensure = true): void {
    if (ensure) this.ensureClock();
    const eventId = this.nextEventId();
    const targets = this.collectScripts((script) => {
      if (firstBlockOp(script) !== 'event_when_key_pressed') return false;
      const params = script.blocks[0]?.params || {};
      return (params.key || 'space') === key;
    });
    if (targets.length > 0) this.report.stopped = false;
    for (const target of targets) {
      this.startThread(target.spriteId, target.script, { type: 'key', key, eventId });
    }
    this.emit();
  }

  private nextEventId(): string {
    this.eventSeq += 1;
    return `evt_${this.eventSeq}`;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.stopTicker();
    this.invalidateAllThreads();
    this.audio.stopAll();
    this.onState = undefined;
  }

  // ---------- Runtime state ----------

  private buildRuntime(resetNumbers: boolean): void {
    const prevNumbers = resetNumbers ? new Map<string, number>() : new Map(this.variableValues);
    this.nextBackdropEvents.clear();
    const cfgBackdrops = getBackdropsForConfig(this.config);
    const programBackdrops = Array.isArray(this.program.backdrops)
      ? this.program.backdrops.filter((b) => typeof b === 'string' && b)
      : [];

    const backdropList: string[] = [];
    for (const b of [...cfgBackdrops, ...programBackdrops]) {
      if (!backdropList.includes(b)) backdropList.push(b);
    }

    const cfgInitial = this.config?.stage?.backdrop || cfgBackdrops[0] || 'forest';
    const programInitial = this.program.backdrop;
    let initialBackdrop = cfgInitial;
    if (typeof programInitial === 'string' && backdropList.includes(programInitial)) {
      initialBackdrop = programInitial;
    }
    if (!backdropList.length) backdropList.push(initialBackdrop);

    this.backdrops = backdropList;
    this.backdrop = initialBackdrop;

    this.sprites = new Map();
    this.activeBlockCounts = new Map();
    this.elapsedBase = 0;
    this.clockStartedAt = null;
    this.computedValues.clear();
    this.gameResult = null;
    this.gameMessage = '';
    this.gameEndedAt = null;
    this.clearInputState();
    this.activeContacts.clear();
    this.lastBoundsViolationAt.clear();

    this.initVariables(prevNumbers);

    for (const s of this.config?.sprites || []) {
      if (!s || typeof s.id !== 'string' || !s.id) continue;
      const costumes = getSpriteCostumes(s);
      const character = getSpriteCharacter(s);
      this.sprites.set(s.id, {
        id: s.id,
        character,
        name: s.name || s.id,
        costume: s.costume && costumes.includes(s.costume) ? s.costume : costumes[0],
        costumes,
        x: clamp(num(s.x, 0), -X_LIMIT, X_LIMIT),
        y: clamp(num(s.y, 0), -Y_LIMIT, Y_LIMIT),
        direction: normalizeDirection(num(s.direction, DEFAULT_DIRECTION)),
        size: clamp(num(s.size, 100), 10, 300),
        visible: s.visible !== false,
        effects: { color: 0, ghost: 0, brightness: 0 },
        bubble: null,
      });
    }

    // Project mode (and lesson runtime sprites) may carry full initial sprite data.
    for (const ps of this.program.sprites) {
      if (!ps || typeof ps.id !== 'string' || !ps.id) continue;
      const existing = this.sprites.get(ps.id);
      if (existing) {
        if (typeof ps.character === 'string' && ps.character) {
          const character = getSpriteCharacter({ character: ps.character });
          if (character !== existing.character) {
            existing.character = character;
            existing.costumes = ps.costumes && ps.costumes.length ? [...ps.costumes] : getSpriteCostumes({ character } as StageSpriteInit);
            if (!existing.costumes.includes(existing.costume)) existing.costume = existing.costumes[0];
          }
        }
        if (ps.costumes && ps.costumes.length) {
          existing.costumes = [...ps.costumes];
          if (!existing.costumes.includes(existing.costume)) existing.costume = existing.costumes[0];
        }
        if (typeof ps.name === 'string' && ps.name.trim()) existing.name = ps.name;
        if (typeof ps.costume === 'string' && existing.costumes.includes(ps.costume)) {
          existing.costume = ps.costume;
        }
        if (typeof ps.x === 'number') existing.x = clamp(ps.x, -X_LIMIT, X_LIMIT);
        if (typeof ps.y === 'number') existing.y = clamp(ps.y, -Y_LIMIT, Y_LIMIT);
        if (typeof ps.direction === 'number') existing.direction = normalizeDirection(ps.direction);
        if (typeof ps.size === 'number') existing.size = clamp(ps.size, 10, 300);
        if (typeof ps.visible === 'boolean') existing.visible = ps.visible;
      } else {
        const character = getSpriteCharacter({ character: ps.character || 'monkey' });
        const costumes = ps.costumes && ps.costumes.length
          ? [...ps.costumes]
          : getSpriteCostumes({ character } as StageSpriteInit);
        this.sprites.set(ps.id, {
          id: ps.id,
          character,
          name: ps.name || ps.id,
          costume: ps.costume && costumes.includes(ps.costume) ? ps.costume : costumes[0],
          costumes,
          x: clamp(num(ps.x, 0), -X_LIMIT, X_LIMIT),
          y: clamp(num(ps.y, 0), -Y_LIMIT, Y_LIMIT),
          direction: normalizeDirection(num(ps.direction, DEFAULT_DIRECTION)),
          size: clamp(num(ps.size, 100), 10, 300),
          visible: ps.visible !== false,
          effects: { color: 0, ghost: 0, brightness: 0 },
          bubble: null,
        });
      }
    }
  }

  private clampVariableDef(def: StageVariableDef, value: number): number {
    let out = value;
    if (isFiniteNumber(def.min)) out = Math.max(Number(def.min), out);
    if (isFiniteNumber(def.max)) out = Math.min(Number(def.max), out);
    return roundValue(out);
  }

  private initVariables(prevNumbers: Map<string, number>): void {
    const defs = getVariablesForConfig(this.config);
    const seen = new Set<string>();
    this.variables = [];
    const rules = this.program.meta?.rules || {};
    for (const d of defs) {
      if (seen.has(d.name)) continue;
      seen.add(d.name);
      const effective: StageVariableDef = { ...d };
      if (d.name === 'speed' && isFiniteNumber(rules.speed)) effective.initial = Number(rules.speed);
      if ((d.name === 'win_score' || d.name === 'winScore') && isFiniteNumber(rules.winScore)) {
        effective.initial = Number(rules.winScore);
      }
      if (d.name === 'lives' && isFiniteNumber(rules.lives)) effective.initial = Number(rules.lives);
      if (d.name === 'time' && isFiniteNumber(rules.time)) effective.initial = Number(rules.time);
      if ((effective.kind || 'number') === 'number') {
        effective.initial = this.clampVariableDef(effective, effective.initial);
      }
      this.variables.push(effective);
    }
    this.variableValues = new Map();
    this.variableVisible = new Map();
    for (const v of this.variables) {
      const kind = v.kind || 'number';
      if (kind === 'number') {
        const prev = prevNumbers.get(v.name);
        this.variableValues.set(v.name, this.clampVariableDef(v, prev !== undefined ? prev : v.initial));
      }
      this.variableVisible.set(v.name, v.showOnStage !== false);
    }
    // Rule-driven number variables always start each run at the chosen rule value.
    for (const v of this.variables) {
      if ((v.kind || 'number') !== 'number') continue;
      if (v.name === 'speed' && isFiniteNumber(rules.speed)) {
        this.variableValues.set(v.name, this.clampVariableDef(v, Number(rules.speed)));
      }
      if ((v.name === 'win_score' || v.name === 'winScore') && isFiniteNumber(rules.winScore)) {
        this.variableValues.set(v.name, this.clampVariableDef(v, Number(rules.winScore)));
      }
      if (v.name === 'lives' && isFiniteNumber(rules.lives)) {
        this.variableValues.set(v.name, this.clampVariableDef(v, Number(rules.lives)));
      }
    }
  }

  private snapshotVariables(): Record<string, number> {
    const now = this.elapsed();
    const out: Record<string, number> = {};
    for (const v of this.variables) out[v.name] = roundValue(this.getVariableValue(v.name, now));
    return out;
  }

  private getVariableValue(name: string, now = this.elapsed()): number {
    const def = this.variables.find((v) => v.name === name);
    if (!def) return 0;
    const kind = def.kind || 'number';
    if (kind === 'countdown') return Math.max(0, def.initial - now);
    if (kind === 'countup') return def.initial + now;
    const val = this.variableValues.get(name);
    return val !== undefined ? val : def.initial;
  }

  private getColorZones(): StageColorZone[] {
    return getColorZonesForConfig(this.config);
  }

  private elapsed(now = Date.now()): number {
    if (this.clockStartedAt == null) return this.elapsedBase;
    return this.elapsedBase + Math.max(0, (now - this.clockStartedAt) / 1000);
  }

  private ensureClock(): void {
    if (this.clockStartedAt == null) {
      this.clockStartedAt = Date.now();
    }
    this.startTicker();
  }

  private freezeClock(): void {
    if (this.clockStartedAt != null) {
      this.elapsedBase = this.elapsed();
      this.clockStartedAt = null;
    }
  }

  private startTicker(): void {
    if (this.tickerId != null || this.disposed) return;
    this.tickerId = setInterval(() => this.tick(), TICK_MS);
  }

  private stopTicker(): void {
    if (this.tickerId != null) {
      clearInterval(this.tickerId);
      this.tickerId = null;
    }
  }

  private tick(): void {
    if (this.disposed) return;
    const nowMs = Date.now();
    const nowSec = this.elapsed();
    if (this.activeKeyHolds.size > 0 && nowMs - this.lastKeySampleAt >= KEY_SAMPLE_MS) {
      this.lastKeySampleAt = nowMs;
      const positions = this.snapshotPositions();
      for (const hold of this.activeKeyHolds.values()) {
        if (hold.samples.length < MAX_HOLD_SAMPLES) {
          hold.samples.push({ t: nowSec, positions: clonePositions(positions) });
        }
      }
    }
    if (this.pendingReleases.length > 0) {
      const remaining: { hold: StageKeyHoldEntry; dueAt: number }[] = [];
      for (const rel of this.pendingReleases) {
        if (nowMs >= rel.dueAt) {
          rel.hold.postPositions = this.snapshotPositions();
          rel.hold.insideStage = this.allSpritesInsideStage();
        } else {
          remaining.push(rel);
        }
      }
      this.pendingReleases = remaining;
    }
    for (const sprite of this.sprites.values()) {
      if (!sprite.visible) continue;
      if (!isSpriteInsideStage(sprite)) {
        const last = this.lastBoundsViolationAt.get(sprite.id) ?? -1;
        if (nowSec - last > 0.25) {
          this.lastBoundsViolationAt.set(sprite.id, nowSec);
          if (this.report.boundsViolations.length < MAX_BOUNDS_ENTRIES) {
            this.report.boundsViolations.push({
              spriteId: sprite.id,
              x: roundValue(sprite.x),
              y: roundValue(sprite.y),
              time: nowSec,
            });
          }
        }
      }
    }
    if (this.report.finalPositions) {
      this.report.finalPositions = this.snapshotPositions();
    }
    this.emit();
  }

  private emit(): void {
    if (this.disposed) return;
    this.sampleContacts();
    if (!this.onState) return;
    try {
      this.onState(this.getState());
    } catch {
      // listener errors must not break script execution
    }
  }

  // ---------- Input / sensors ----------

  private snapshotPositions(): Record<string, Point> {
    const out: Record<string, Point> = {};
    for (const [id, sprite] of this.sprites.entries()) {
      out[id] = { x: roundValue(sprite.x), y: roundValue(sprite.y) };
    }
    return out;
  }

  private allSpritesInsideStage(): boolean {
    for (const sprite of this.sprites.values()) {
      if (!sprite.visible) continue;
      if (!isSpriteInsideStage(sprite, 1.5)) return false;
    }
    return true;
  }

  private closeAllInputs(): void {
    const now = this.elapsed();
    const positions = this.snapshotPositions();
    const inside = this.allSpritesInsideStage();
    for (const hold of this.activeKeyHolds.values()) {
      if (hold.end == null) hold.end = now;
      if (Object.keys(hold.endPositions).length === 0) hold.endPositions = clonePositions(positions);
      if (Object.keys(hold.postPositions).length === 0) hold.postPositions = clonePositions(positions);
      hold.insideStage = inside;
    }
    this.activeKeyHolds.clear();
    for (const rel of this.pendingReleases) {
      if (Object.keys(rel.hold.postPositions).length === 0) rel.hold.postPositions = clonePositions(positions);
      rel.hold.insideStage = inside;
    }
    this.pendingReleases = [];
    this.pressedKeys.clear();
    this.markKeyComputedReleased();
  }

  private markKeyComputedReleased(key?: string): void {
    const prefix = key ? `giữ ${STAGE_KEYS[key] || key}` : 'giữ ';
    for (const [blockId, entry] of this.computedValues.entries()) {
      if (entry.label !== 'Điều kiện') continue;
      if (!entry.valueText.startsWith(prefix)) continue;
      if (!entry.valueText.endsWith('→ đúng')) continue;
      this.computedValues.set(blockId, {
        ...entry,
        valueText: `${entry.valueText.slice(0, entry.valueText.length - 'đúng'.length)}sai`,
      });
    }
  }

  private clearInputState(): void {
    this.pressedKeys.clear();
    this.activeKeyHolds.clear();
    this.pendingReleases = [];
    this.lastKeySampleAt = 0;
  }

  private bboxesOverlap(a: RuntimeSpriteState, b: RuntimeSpriteState): boolean {
    const ha = spriteHalf(a);
    const hb = spriteHalf(b);
    return Math.abs(a.x - b.x) < ha + hb && Math.abs(a.y - b.y) < ha + hb;
  }

  private spritesOverlap(a: RuntimeSpriteState, b: RuntimeSpriteState): boolean {
    if (!a.visible || !b.visible) return false;
    return this.bboxesOverlap(a, b);
  }

  private spriteTouchesZone(sprite: RuntimeSpriteState, zone: StageColorZone): boolean {
    if (!sprite.visible) return false;
    const half = spriteHalf(sprite);
    const zx = num(zone.x, 0);
    const zy = num(zone.y, 0);
    const zw = Math.abs(num(zone.width, 40));
    const zh = Math.abs(num(zone.height, 40));
    const left = sprite.x - half;
    const right = sprite.x + half;
    const bottom = sprite.y - half;
    const top = sprite.y + half;
    return left < zx + zw / 2 && right > zx - zw / 2 && bottom < zy + zh / 2 && top > zy - zh / 2;
  }

  private spriteTouchesEdge(sprite: RuntimeSpriteState): boolean {
    if (!sprite.visible) return false;
    const half = spriteHalf(sprite);
    return (
      sprite.x - half <= -X_LIMIT + 0.5 ||
      sprite.x + half >= X_LIMIT - 0.5 ||
      sprite.y - half <= -Y_LIMIT + 0.5 ||
      sprite.y + half >= Y_LIMIT - 0.5
    );
  }

  private sampleContacts(): void {
    const now = this.elapsed();
    const ids = Array.from(this.sprites.keys()).sort();
    const seen = new Set<string>();
    for (let i = 0; i < ids.length; i += 1) {
      const a = this.sprites.get(ids[i]);
      if (!a) continue;
      for (let j = i + 1; j < ids.length; j += 1) {
        const b = this.sprites.get(ids[j]);
        if (!b) continue;
        if (!this.spritesOverlap(a, b)) continue;
        const key = `${ids[i]}|${ids[j]}`;
        seen.add(key);
        if (!this.activeContacts.has(key)) {
          this.activeContacts.set(key, { a: ids[i], b: ids[j], start: now, backdrop: this.backdrop });
        }
      }
    }
    for (const [key, ep] of Array.from(this.activeContacts.entries())) {
      if (seen.has(key)) continue;
      this.activeContacts.delete(key);
      if (this.report.touches.length < MAX_TOUCH_ENTRIES) {
        this.report.touches.push({
          a: ep.a,
          b: ep.b,
          start: ep.start,
          end: Math.max(ep.start, now),
          backdrop: ep.backdrop,
        });
      }
    }
  }

  private closeAllContacts(): void {
    const now = this.elapsed();
    for (const ep of this.activeContacts.values()) {
      if (this.report.touches.length < MAX_TOUCH_ENTRIES) {
        this.report.touches.push({
          a: ep.a,
          b: ep.b,
          start: ep.start,
          end: Math.max(ep.start, now),
          backdrop: ep.backdrop,
        });
      }
    }
    this.activeContacts.clear();
  }

  // ---------- Expressions & conditions ----------

  private evalOperand(operand: any, depth = 0): number {
    if (operand === null || operand === undefined || operand === '') return 0;
    if (typeof operand === 'number') return Number.isFinite(operand) ? operand : 0;
    if (typeof operand === 'string') {
      const n = Number(operand);
      return Number.isFinite(n) && operand.trim() !== '' ? n : 0;
    }
    if (depth > 5 || typeof operand !== 'object') return 0;
    switch (operand.kind) {
      case 'number': {
        const n = Number(operand.value);
        return Number.isFinite(n) ? n : 0;
      }
      case 'variable':
        return this.getVariableValue(String(operand.name || ''));
      case 'random': {
        let lo = Number(operand.min);
        let hi = Number(operand.max);
        if (!Number.isFinite(lo)) lo = 0;
        if (!Number.isFinite(hi)) hi = lo;
        if (hi < lo) {
          const tmp = lo;
          lo = hi;
          hi = tmp;
        }
        lo = Math.round(lo);
        hi = Math.round(hi);
        return lo + Math.floor(Math.random() * (hi - lo + 1));
      }
      case 'add':
        return this.evalOperand(operand.left, depth + 1) + this.evalOperand(operand.right, depth + 1);
      case 'sub':
        return this.evalOperand(operand.left, depth + 1) - this.evalOperand(operand.right, depth + 1);
      default:
        return 0;
    }
  }

  private evalNumericParam(
    raw: any,
    fallback: number,
    ctx?: { spriteId: string; blockId: string; label: string }
  ): number {
    if (raw === undefined || raw === null || raw === '') return fallback;
    if (typeof raw === 'object') {
      const val = this.evalOperand(raw);
      if (ctx && raw.kind !== 'number') {
        this.recordComputed(ctx.spriteId, ctx.blockId, ctx.label, `${formatStageOperand(raw, this.config)} = ${fmtNum(val)}`);
      }
      return val;
    }
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  }

  private recordComputed(spriteId: string, blockId: string, label: string, valueText: string): void {
    const entry: RuntimeComputedValue = {
      blockId,
      spriteId,
      label,
      valueText,
      time: this.elapsed(),
    };
    if (this.computedValues.has(blockId)) this.computedValues.delete(blockId);
    this.computedValues.set(blockId, entry);
    while (this.computedValues.size > 12) {
      const first = this.computedValues.keys().next().value;
      if (first === undefined) break;
      this.computedValues.delete(first);
    }
    if (this.report.computed.length < MAX_COMPUTED_ENTRIES) {
      this.report.computed.push({ ...entry });
    }
  }

  private formatOperandWithValue(operand: any, value: number): string {
    if (operand && typeof operand === 'object') {
      if (operand.kind === 'variable' || operand.kind === 'random' || operand.kind === 'add' || operand.kind === 'sub') {
        return `${formatStageOperand(operand, this.config)} (${fmtNum(value)})`;
      }
    }
    return fmtNum(value);
  }

  private evalCondition(
    condition: any,
    spriteId: string,
    blockId: string
  ): { result: boolean; detail: string } {
    if (!condition || typeof condition !== 'object') {
      return { result: false, detail: 'điều kiện trống' };
    }
    const sprite = this.sprites.get(spriteId);
    let result = false;
    let detail = '';
    let showComputed = true;
    switch (condition.kind) {
      case 'key_pressed': {
        const key = String(condition.key || '');
        result = this.pressedKeys.has(key);
        detail = `giữ ${STAGE_KEYS[key] || key}`;
        break;
      }
      case 'touching_sprite': {
        const targetId = String(condition.target || '');
        const target = this.sprites.get(targetId);
        result = !!sprite && !!target && targetId !== spriteId && this.spritesOverlap(sprite, target);
        detail = `chạm ${target?.name || targetId || '?'}`;
        break;
      }
      case 'touching_color': {
        const zoneId = String(condition.color || '');
        const zone = this.getColorZones().find((z) => z.id === zoneId);
        result = !!sprite && !!zone && this.spriteTouchesZone(sprite, zone);
        detail = `chạm màu ${zone?.label || zoneId || '?'}`;
        break;
      }
      case 'touching_edge': {
        result = !!sprite && this.spriteTouchesEdge(sprite);
        detail = 'chạm mép sân khấu';
        break;
      }
      case 'compare': {
        const leftVal = this.evalOperand(condition.left);
        const rightVal = this.evalOperand(condition.right);
        const op = condition.op === 'lt' ? 'lt' : condition.op === 'eq' ? 'eq' : 'gt';
        if (op === 'gt') result = leftVal > rightVal + 1e-9;
        else if (op === 'lt') result = leftVal < rightVal - 1e-9;
        else result = Math.abs(leftVal - rightVal) <= 1e-6;
        const sym = op === 'gt' ? '>' : op === 'lt' ? '<' : '=';
        const lhs = this.formatOperandWithValue(condition.left, leftVal);
        const rhs = this.formatOperandWithValue(condition.right, rightVal);
        detail = `${lhs} ${sym} ${rhs}`;
        break;
      }
      default:
        result = false;
        detail = '?';
        showComputed = false;
        break;
    }
    if (showComputed) {
      this.recordComputed(spriteId, blockId, 'Điều kiện', `${detail} → ${result ? 'đúng' : 'sai'}`);
    }
    if (this.report.conditionResults.length < MAX_CONDITION_ENTRIES) {
      this.report.conditionResults.push({
        blockId,
        spriteId,
        condition: cloneCondition(condition),
        result,
        detail,
        time: this.elapsed(),
      });
    }
    return { result, detail };
  }

  // ---------- Threads and cancellation ----------

  private invalidateAllThreads(): void {
    this.generation += 1;
    const current = Array.from(this.threads);
    this.threads.clear();
    for (const thread of current) {
      thread.cancelled = true;
      for (const timer of Array.from(thread.timers)) {
        try {
          timer.clear();
          timer.reject(STOP_SIGNAL);
        } catch {
          // ignore
        }
      }
      thread.timers.clear();
      thread.activeBlocks.clear();
    }
    this.activeBlockCounts.clear();
    this.audio.stopAll();
    for (const sprite of this.sprites.values()) {
      sprite.bubble = null;
    }
  }

  private startThread(spriteId: string, script: StageScript, trigger: StageTrigger): void {
    const thread: Thread = {
      id: ++this.threadSeq,
      generation: this.generation,
      cancelled: false,
      timers: new Set(),
      activeBlocks: new Map(),
    };
    this.threads.add(thread);

    const blocks = Array.isArray(script.blocks) ? script.blocks : [];
    const run = async () => {
      try {
        await this.execBlocks(blocks, spriteId, thread, trigger);
      } catch (err) {
        if (err !== STOP_SIGNAL) {
          // keep runtime alive even if a malformed block throws
        }
      } finally {
        this.finishThread(thread);
      }
    };
    run();
  }

  private finishThread(thread: Thread): void {
    for (const timer of Array.from(thread.timers)) {
      try {
        timer.clear();
      } catch {
        // ignore
      }
    }
    thread.timers.clear();
    for (const [blockId, count] of thread.activeBlocks.entries()) {
      const next = (this.activeBlockCounts.get(blockId) || 0) - count;
      if (next > 0) this.activeBlockCounts.set(blockId, next);
      else this.activeBlockCounts.delete(blockId);
    }
    thread.activeBlocks.clear();

    if (thread.generation !== this.generation) return;
    this.threads.delete(thread);
    this.report.duration = Math.max(this.report.duration, this.elapsed());
    this.emit();
  }

  private checkCancelled(thread: Thread): void {
    if (thread.cancelled || thread.generation !== this.generation) {
      throw STOP_SIGNAL;
    }
  }

  private sleep(ms: number, thread: Thread): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (thread.cancelled || thread.generation !== this.generation) {
        reject(STOP_SIGNAL);
        return;
      }
      const entry: TimerEntry = {
        clear: () => {
          clearTimeout(timerId);
        },
        reject,
      };
      const timerId = setTimeout(() => {
        thread.timers.delete(entry);
        resolve();
      }, Math.max(0, ms));
      thread.timers.add(entry);
    });
  }

  private animate(
    ms: number,
    onFrame: (progress: number) => void,
    thread: Thread
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (thread.cancelled || thread.generation !== this.generation) {
        reject(STOP_SIGNAL);
        return;
      }
      const startTime = Date.now();
      const duration = Math.max(0, ms);
      let timerId: ReturnType<typeof setTimeout> | null = null;
      let cleared = false;
      const entry: TimerEntry = {
        clear: () => {
          cleared = true;
          if (timerId !== null) clearTimeout(timerId);
        },
        reject,
      };
      thread.timers.add(entry);

      const tick = () => {
        if (cleared || thread.cancelled || thread.generation !== this.generation) return;
        const progress = duration <= 0 ? 1 : Math.min(1, (Date.now() - startTime) / duration);
        try {
          onFrame(progress);
        } catch {
          // ignore frame errors
        }
        if (progress >= 1) {
          thread.timers.delete(entry);
          resolve();
        } else {
          timerId = setTimeout(tick, 16);
        }
      };
      tick();
    });
  }

  // ---------- Script collection ----------

  private collectScripts(
    predicate: (script: StageScript) => boolean,
    onlySpriteId?: string
  ): { spriteId: string; script: StageScript }[] {
    const result: { spriteId: string; script: StageScript }[] = [];
    for (const sprite of this.program.sprites) {
      if (onlySpriteId && sprite.id !== onlySpriteId) continue;
      if (!this.sprites.has(sprite.id)) continue;
      for (const script of sprite.scripts || []) {
        if (script && predicate(script)) {
          result.push({ spriteId: sprite.id, script });
        }
      }
    }
    return result;
  }

  // ---------- Random safe spawn ----------

  private overlapsOtherAt(
    sprite: RuntimeSpriteState,
    x: number,
    y: number,
    other: RuntimeSpriteState,
    margin: number
  ): boolean {
    const ha = spriteHalf(sprite) + margin;
    const hb = spriteHalf(other);
    return Math.abs(x - other.x) < ha + hb && Math.abs(y - other.y) < ha + hb;
  }

  private spawnOverlapsAny(
    sprite: RuntimeSpriteState,
    x: number,
    y: number,
    margin: number
  ): boolean {
    for (const other of this.sprites.values()) {
      if (other.id === sprite.id) continue;
      if (other.visible === false) continue;
      if (this.overlapsOtherAt(sprite, x, y, other, margin)) return true;
    }
    return false;
  }

  private spawnMinClearance(sprite: RuntimeSpriteState, x: number, y: number): number {
    let minD = Infinity;
    for (const other of this.sprites.values()) {
      if (other.id === sprite.id) continue;
      if (other.visible === false) continue;
      minD = Math.min(minD, Math.hypot(x - other.x, y - other.y));
    }
    return minD;
  }

  private pickSafeSpawn(
    sprite: RuntimeSpriteState,
    avoidId: string
  ): { x: number; y: number; safe: boolean; overlapsAvoid: boolean } {
    const half = spriteHalf(sprite);
    const maxX = Math.max(0, X_LIMIT - half);
    const maxY = Math.max(0, Y_LIMIT - half);
    const avoid = avoidId && avoidId !== sprite.id ? this.sprites.get(avoidId) : null;
    const randX = () => (Math.random() * 2 - 1) * maxX;
    const randY = () => (Math.random() * 2 - 1) * maxY;
    for (let i = 0; i < 160; i += 1) {
      const x = randX();
      const y = randY();
      if (!this.spawnOverlapsAny(sprite, x, y, 4)) {
        const overlaps = avoid && avoid.visible !== false
          ? this.overlapsOtherAt(sprite, x, y, avoid, 0)
          : false;
        return { x, y, safe: true, overlapsAvoid: overlaps };
      }
    }
    const grid: { x: number; y: number; clearance: number }[] = [];
    const cols = maxX > 0 ? 17 : 1;
    const rows = maxY > 0 ? 13 : 1;
    for (let gx = 0; gx < cols; gx += 1) {
      const x = cols > 1 ? -maxX + (2 * maxX * gx) / (cols - 1) : 0;
      for (let gy = 0; gy < rows; gy += 1) {
        const y = rows > 1 ? -maxY + (2 * maxY * gy) / (rows - 1) : 0;
        if (this.spawnOverlapsAny(sprite, x, y, 0)) continue;
        grid.push({ x, y, clearance: this.spawnMinClearance(sprite, x, y) });
      }
    }
    if (grid.length > 0) {
      grid.sort((a, b) => b.clearance - a.clearance);
      const x = grid[0].x;
      const y = grid[0].y;
      const overlaps = avoid && avoid.visible !== false
        ? this.overlapsOtherAt(sprite, x, y, avoid, 0)
        : false;
      return { x, y, safe: !overlaps, overlapsAvoid: overlaps };
    }
    const candidates = [
      { x: -maxX, y: -maxY },
      { x: maxX, y: -maxY },
      { x: -maxX, y: maxY },
      { x: maxX, y: maxY },
    ];
    let best = candidates[0];
    let bestClear = -1;
    for (const c of candidates) {
      const d = this.spawnMinClearance(sprite, c.x, c.y);
      if (d > bestClear) {
        bestClear = d;
        best = c;
      }
    }
    const overlaps = avoid && avoid.visible !== false
      ? this.overlapsOtherAt(sprite, best.x, best.y, avoid, 0)
      : false;
    const safe =
      !this.spawnOverlapsAny(sprite, best.x, best.y, 0) &&
      isSpriteInsideStage({ x: best.x, y: best.y, size: sprite.size });
    return { x: best.x, y: best.y, safe, overlapsAvoid: overlaps };
  }

  private pickFallX(sprite: RuntimeSpriteState, avoidId: string, topY: number): number {
    const half = spriteHalf(sprite);
    const maxX = Math.max(0, X_LIMIT - half);
    for (let i = 0; i < 160; i += 1) {
      const x = (Math.random() * 2 - 1) * maxX;
      if (!this.spawnOverlapsAny(sprite, x, topY, 4)) return x;
    }
    const grid: { x: number; clearance: number }[] = [];
    const cols = maxX > 0 ? 17 : 1;
    for (let i = 0; i < cols; i += 1) {
      const x = cols > 1 ? -maxX + (2 * maxX * i) / (cols - 1) : 0;
      if (this.spawnOverlapsAny(sprite, x, topY, 0)) continue;
      grid.push({ x, clearance: this.spawnMinClearance(sprite, x, topY) });
    }
    if (grid.length > 0) {
      grid.sort((a, b) => b.clearance - a.clearance);
      return grid[0].x;
    }
    const avoid = avoidId && avoidId !== sprite.id ? this.sprites.get(avoidId) : null;
    if (avoid && avoid.x !== 0) return avoid.x > 0 ? -maxX : maxX;
    return (Math.random() * 2 - 1) * maxX;
  }

  // ---------- Block execution ----------

  private enterBlock(blockId: string, thread: Thread): void {
    if (!blockId) return;
    this.activeBlockCounts.set(blockId, (this.activeBlockCounts.get(blockId) || 0) + 1);
    thread.activeBlocks.set(blockId, (thread.activeBlocks.get(blockId) || 0) + 1);
    this.emit();
  }

  private leaveBlock(blockId: string, thread: Thread): void {
    if (!blockId) return;
    const next = (this.activeBlockCounts.get(blockId) || 0) - 1;
    if (next > 0) this.activeBlockCounts.set(blockId, next);
    else this.activeBlockCounts.delete(blockId);

    const threadNext = (thread.activeBlocks.get(blockId) || 0) - 1;
    if (threadNext > 0) thread.activeBlocks.set(blockId, threadNext);
    else thread.activeBlocks.delete(blockId);
    this.emit();
  }

  private async execBlocks(
    blocks: StageBlock[],
    spriteId: string,
    thread: Thread,
    trigger: StageTrigger
  ): Promise<void> {
    for (const block of blocks || []) {
      this.checkCancelled(thread);
      if (!block || typeof block !== 'object') continue;
      await this.execBlock(block, spriteId, thread, trigger);
    }
  }

  private async execBlock(
    block: StageBlock,
    spriteId: string,
    thread: Thread,
    trigger: StageTrigger
  ): Promise<void> {
    const op = block.op;
    const params = block.params || {};
    const sprite = this.sprites.get(spriteId);

    if (!op || !sprite) return;
    if (isStageEventOp(op)) {
      // Event header blocks are markers; they do not execute actions.
      return;
    }

    this.enterBlock(block.id, thread);
    try {
      switch (op) {
        case 'event_broadcast': {
          this.handleBroadcast(spriteId, String(params.message ?? '').trim());
          break;
        }
        case 'motion_move_steps': {
          const steps = clamp(
            this.evalNumericParam(params.steps, 0, { spriteId, blockId: block.id, label: 'Số bước' }),
            -1000,
            1000
          );
          const rad = (sprite.direction * Math.PI) / 180;
          sprite.x = clamp(sprite.x + steps * Math.sin(rad), -X_LIMIT, X_LIMIT);
          sprite.y = clamp(sprite.y + steps * Math.cos(rad), -Y_LIMIT, Y_LIMIT);
          this.emit();
          break;
        }
        case 'motion_move_xy': {
          const dx = clamp(
            this.evalNumericParam(params.dx, 0, { spriteId, blockId: block.id, label: 'x thêm' }),
            -1000,
            1000
          );
          const dy = clamp(
            this.evalNumericParam(params.dy, 0, { spriteId, blockId: block.id, label: 'y thêm' }),
            -1000,
            1000
          );
          const half = spriteHalf(sprite);
          sprite.x = clamp(sprite.x + dx, -X_LIMIT + half, X_LIMIT - half);
          sprite.y = clamp(sprite.y + dy, -Y_LIMIT + half, Y_LIMIT - half);
          this.emit();
          break;
        }
        case 'motion_turn_right': {
          sprite.direction = normalizeDirection(sprite.direction + clamp(num(params.degrees, 0), -720, 720));
          this.emit();
          break;
        }
        case 'motion_turn_left': {
          sprite.direction = normalizeDirection(sprite.direction - clamp(num(params.degrees, 0), -720, 720));
          this.emit();
          break;
        }
        case 'motion_goto_xy': {
          const fromX = sprite.x;
          const fromY = sprite.y;
          const nx = clamp(
            this.evalNumericParam(params.x, fromX, { spriteId, blockId: block.id, label: 'x' }),
            -X_LIMIT,
            X_LIMIT
          );
          const ny = clamp(
            this.evalNumericParam(params.y, fromY, { spriteId, blockId: block.id, label: 'y' }),
            -Y_LIMIT,
            Y_LIMIT
          );
          sprite.x = nx;
          sprite.y = ny;
          if (this.report.gotoEvents.length < MAX_GOTO_ENTRIES) {
            this.report.gotoEvents.push({
              spriteId,
              blockId: block.id,
              kind: 'goto',
              time: this.elapsed(),
              fromX,
              fromY,
              x: nx,
              y: ny,
            });
          }
          this.emit();
          break;
        }
        case 'motion_glide_to_xy': {
          const fromX = sprite.x;
          const fromY = sprite.y;
          const toX = clamp(
            this.evalNumericParam(params.x, fromX, { spriteId, blockId: block.id, label: 'x' }),
            -X_LIMIT,
            X_LIMIT
          );
          const toY = clamp(
            this.evalNumericParam(params.y, fromY, { spriteId, blockId: block.id, label: 'y' }),
            -Y_LIMIT,
            Y_LIMIT
          );
          const seconds = clamp(
            this.evalNumericParam(params.seconds, 1, { spriteId, blockId: block.id, label: 'trong giây' }),
            0.1,
            30
          );
          const glide: StageGlideEntry = {
            spriteId,
            blockId: block.id,
            kind: 'glide',
            start: this.elapsed(),
            end: null,
            duration: null,
            seconds,
            fromX,
            fromY,
            toX,
            toY,
          };
          if (this.report.glides.length < MAX_GLIDE_ENTRIES) this.report.glides.push(glide);
          await this.animate(
            seconds * 1000,
            (progress) => {
              sprite.x = fromX + (toX - fromX) * progress;
              sprite.y = fromY + (toY - fromY) * progress;
              this.emit();
            },
            thread
          );
          glide.end = this.elapsed();
          glide.duration = Math.max(0, glide.end - glide.start);
          if (this.report.gotoEvents.length < MAX_GOTO_ENTRIES) {
            this.report.gotoEvents.push({
              spriteId,
              blockId: block.id,
              kind: 'glide',
              time: glide.end,
              fromX,
              fromY,
              x: toX,
              y: toY,
            });
          }
          this.emit();
          break;
        }
        case 'motion_change_x': {
          const delta = clamp(
            this.evalNumericParam(params.delta, 0, { spriteId, blockId: block.id, label: 'một lượng' }),
            -480,
            480
          );
          sprite.x = clamp(sprite.x + delta, -X_LIMIT, X_LIMIT);
          this.emit();
          break;
        }
        case 'motion_change_y': {
          const delta = clamp(
            this.evalNumericParam(params.delta, 0, { spriteId, blockId: block.id, label: 'một lượng' }),
            -480,
            480
          );
          sprite.y = clamp(sprite.y + delta, -Y_LIMIT, Y_LIMIT);
          this.emit();
          break;
        }
        case 'motion_goto_random': {
          const avoidId = String(params.avoid || '');
          const pos = this.pickSafeSpawn(sprite, avoidId);
          const fromX = sprite.x;
          const fromY = sprite.y;
          sprite.x = pos.x;
          sprite.y = pos.y;
          if (this.report.spawns.length < MAX_SPAWN_ENTRIES) {
            this.report.spawns.push({
              spriteId,
              x: roundValue(pos.x),
              y: roundValue(pos.y),
              safe: pos.safe,
              overlapsAvoid: pos.overlapsAvoid,
              inBounds: isSpriteInsideStage(sprite),
              avoid: avoidId,
              kind: 'random',
              time: this.elapsed(),
            });
          }
          if (this.report.gotoEvents.length < MAX_GOTO_ENTRIES) {
            this.report.gotoEvents.push({
              spriteId,
              blockId: block.id,
              kind: 'goto',
              time: this.elapsed(),
              fromX,
              fromY,
              x: pos.x,
              y: pos.y,
            });
          }
          this.emit();
          break;
        }
        case 'motion_fall_random': {
          const seconds = clamp(
            this.evalNumericParam(params.seconds, 1.5, { spriteId, blockId: block.id, label: 'trong giây' }),
            0.5,
            30
          );
          const avoidId = String(params.avoid || '');
          const half = spriteHalf(sprite);
          const topY = Y_LIMIT - half;
          const bottomY = -Y_LIMIT + half;
          const x = this.pickFallX(sprite, avoidId, topY);
          const fromX = sprite.x;
          const fromY = sprite.y;
          sprite.x = x;
          sprite.y = topY;
          const avoid = avoidId && avoidId !== spriteId ? this.sprites.get(avoidId) : null;
          const overlapsAvoid = avoid ? bboxOverlapAt(sprite, x, topY, avoid) : false;
          const overlapsAny = this.spawnOverlapsAny(sprite, x, topY, 0);
          const inBounds = isSpriteInsideStage(sprite);
          if (this.report.spawns.length < MAX_SPAWN_ENTRIES) {
            this.report.spawns.push({
              spriteId,
              x: roundValue(x),
              y: roundValue(topY),
              safe: !overlapsAny && inBounds,
              overlapsAvoid,
              inBounds,
              avoid: avoidId,
              kind: 'fall',
              time: this.elapsed(),
            });
          }
          const glide: StageGlideEntry = {
            spriteId,
            blockId: block.id,
            kind: 'fall',
            start: this.elapsed(),
            end: null,
            duration: null,
            seconds,
            fromX: x,
            fromY: topY,
            toX: x,
            toY: bottomY,
          };
          if (this.report.glides.length < MAX_GLIDE_ENTRIES) this.report.glides.push(glide);
          this.emit();
          await this.animate(
            seconds * 1000,
            (progress) => {
              sprite.x = x;
              sprite.y = topY + (bottomY - topY) * progress;
              this.emit();
            },
            thread
          );
          glide.end = this.elapsed();
          glide.duration = Math.max(0, glide.end - glide.start);
          if (this.report.gotoEvents.length < MAX_GOTO_ENTRIES) {
            this.report.gotoEvents.push({
              spriteId,
              blockId: block.id,
              kind: 'glide',
              time: glide.end,
              fromX,
              fromY,
              x,
              y: bottomY,
            });
          }
          this.emit();
          break;
        }
        case 'looks_say_for':
        case 'looks_think_for': {
          const kind: 'say' | 'think' = op === 'looks_think_for' ? 'think' : 'say';
          const text = String(params.text ?? '').slice(0, 60);
          const seconds = clamp(num(params.seconds, 2), 0.1, 30);
          const start = this.elapsed();
          const end = start + seconds;
          const backdrop = this.backdrop;
          if (this.report.dialogue.length < MAX_REPORT_ENTRIES) {
            this.report.dialogue.push({
              spriteId,
              text,
              start,
              end,
              backdrop,
              trigger: cloneTrigger(trigger),
              kind,
            });
            this.report.says.push({
              spriteId,
              text,
              start,
              end,
              backdrop,
              trigger: cloneTrigger(trigger),
              kind,
            });
          }
          const bubble = { kind, text, until: Date.now() + seconds * 1000 };
          sprite.bubble = bubble;
          this.emit();
          try {
            await this.sleep(seconds * 1000, thread);
          } finally {
            if (sprite.bubble === bubble) {
              sprite.bubble = null;
              this.emit();
            }
          }
          break;
        }
        case 'looks_switch_costume': {
          const costume = String(params.costume ?? '');
          if (costume && sprite.costumes.includes(costume)) {
            sprite.costume = costume;
            this.emit();
          }
          break;
        }
        case 'looks_switch_backdrop': {
          const nextBackdrop = String(params.backdrop ?? '');
          this.changeBackdrop(nextBackdrop, trigger);
          break;
        }
        case 'looks_next_backdrop': {
          if (this.backdrops.length <= 1) break;
          if (trigger.eventId) {
            if (this.nextBackdropEvents.has(trigger.eventId)) break;
            this.nextBackdropEvents.add(trigger.eventId);
          }
          const idx = this.backdrops.indexOf(this.backdrop);
          const nextBackdrop = this.backdrops[(idx + 1) % this.backdrops.length];
          this.changeBackdrop(nextBackdrop, trigger);
          break;
        }
        case 'looks_show': {
          sprite.visible = true;
          this.emit();
          break;
        }
        case 'looks_hide': {
          sprite.visible = false;
          this.emit();
          break;
        }
        case 'looks_change_size': {
          sprite.size = clamp(sprite.size + clamp(num(params.delta, 0), -95, 500), 10, 300);
          this.emit();
          break;
        }
        case 'looks_change_effect': {
          const effect = String(params.effect || 'color');
          const delta = clamp(num(params.value, 0), -100, 100);
          if (effect === 'ghost') {
            sprite.effects.ghost = clamp(sprite.effects.ghost + delta, 0, 100);
          } else if (effect === 'brightness') {
            sprite.effects.brightness = clamp(sprite.effects.brightness + delta, -100, 100);
          } else if (effect === 'color') {
            sprite.effects.color = clamp(sprite.effects.color + delta, -100, 100);
          }
          this.emit();
          break;
        }
        case 'sound_play': {
          const sound = String(params.sound || '');
          if (sound) {
            this.audio.play(sound);
            if (this.report.sounds.length < MAX_REPORT_ENTRIES) {
              this.report.sounds.push({ spriteId, sound, time: this.elapsed() });
            }
          }
          break;
        }
        case 'control_wait': {
          const seconds = clamp(
            this.evalNumericParam(params.seconds, 0, { spriteId, blockId: block.id, label: 'Chờ' }),
            0,
            60
          );
          this.emit();
          await this.sleep(seconds * 1000, thread);
          break;
        }
        case 'control_repeat': {
          const timesRaw = this.evalNumericParam(params.times, 1, {
            spriteId,
            blockId: block.id,
            label: 'Số lần',
          });
          const times = Math.max(1, Math.min(1000, Math.trunc(timesRaw)));
          const children = Array.isArray(block.children) ? block.children : [];
          for (let i = 0; i < times; i += 1) {
            this.checkCancelled(thread);
            await this.execBlocks(children, spriteId, thread, trigger);
            if (children.length === 0) await this.sleep(FRAME_MS, thread);
          }
          break;
        }
        case 'control_forever': {
          const children = Array.isArray(block.children) ? block.children : [];
          while (!thread.cancelled && thread.generation === this.generation) {
            await this.execBlocks(children, spriteId, thread, trigger);
            await this.sleep(FRAME_MS, thread);
          }
          break;
        }
        case 'control_if': {
          const condition = params.condition;
          if (!isStageCondition(condition)) break;
          const { result } = this.evalCondition(condition, spriteId, block.id);
          if (result) {
            const children = Array.isArray(block.children) ? block.children : [];
            await this.execBlocks(children, spriteId, thread, trigger);
          }
          this.emit();
          break;
        }
        case 'control_if_else': {
          const condition = params.condition;
          if (!isStageCondition(condition)) break;
          const { result } = this.evalCondition(condition, spriteId, block.id);
          const branch = result
            ? Array.isArray(block.children)
              ? block.children
              : []
            : Array.isArray(block.elseChildren)
              ? block.elseChildren
              : [];
          await this.execBlocks(branch, spriteId, thread, trigger);
          this.emit();
          break;
        }
        case 'control_repeat_until': {
          const condition = params.condition;
          if (!isStageCondition(condition)) break;
          const children = Array.isArray(block.children) ? block.children : [];
          let guard = 0;
          while (!thread.cancelled && thread.generation === this.generation) {
            const { result } = this.evalCondition(condition, spriteId, block.id);
            if (result) break;
            await this.execBlocks(children, spriteId, thread, trigger);
            await this.sleep(FRAME_MS, thread);
            guard += 1;
            if (guard > 1000000) break;
          }
          this.emit();
          break;
        }
        case 'control_end_game': {
          const result: 'win' | 'lose' = params.result === 'lose' ? 'lose' : 'win';
          const rawText = typeof params.text === 'string' ? params.text.trim() : '';
          const text = rawText.slice(0, 60) || (result === 'win' ? 'Bé giỏi lắm!' : 'Thử lại nhé!');
          this.endGame(spriteId, result, text, block.id);
          break;
        }
        case 'control_stop_all': {
          this.stop();
          break;
        }
        case 'data_set_var': {
          const name = String(params.variable || '');
          const def = this.variables.find((v) => v.name === name);
          if (!def || (def.kind || 'number') !== 'number') break;
          const previous = this.getVariableValue(name);
          const value = this.clampVariableDef(
            def,
            this.evalNumericParam(params.value, 0, {
              spriteId,
              blockId: block.id,
              label: def.label || name,
            })
          );
          this.variableValues.set(name, value);
          if (this.report.variableEvents.length < MAX_VARIABLE_EVENTS) {
            this.report.variableEvents.push({
              name,
              kind: 'set',
              value,
              previous,
              delta: value - previous,
              time: this.elapsed(),
              spriteId,
              blockId: block.id,
            });
          }
          this.emit();
          break;
        }
        case 'data_change_var': {
          const name = String(params.variable || '');
          const def = this.variables.find((v) => v.name === name);
          if (!def || (def.kind || 'number') !== 'number') break;
          const delta = roundValue(
            this.evalNumericParam(params.delta, 1, {
              spriteId,
              blockId: block.id,
              label: def.label || name,
            })
          );
          const previous = this.getVariableValue(name);
          const value = this.clampVariableDef(def, previous + delta);
          const appliedDelta = roundValue(value - previous);
          this.variableValues.set(name, value);
          if (this.report.variableEvents.length < MAX_VARIABLE_EVENTS) {
            this.report.variableEvents.push({
              name,
              kind: 'change',
              value,
              previous,
              delta: appliedDelta,
              time: this.elapsed(),
              spriteId,
              blockId: block.id,
            });
          }
          this.emit();
          break;
        }
        case 'data_show_var':
        case 'data_hide_var': {
          const name = String(params.variable || '');
          if (!this.variables.some((v) => v.name === name)) break;
          const visible = op === 'data_show_var';
          this.variableVisible.set(name, visible);
          if (this.report.variableVisibility.length < MAX_VAR_VISIBILITY) {
            this.report.variableVisibility.push({ name, visible, time: this.elapsed() });
          }
          this.emit();
          break;
        }
        default:
          // Unimplemented ops are no-ops at runtime.
          break;
      }
    } finally {
      this.leaveBlock(block.id, thread);
      if (this.report.executedBlocks < 1000000) this.report.executedBlocks += 1;
    }
  }

  private endGame(spriteId: string, result: 'win' | 'lose', text: string, blockId: string): void {
    if (this.gameResult) return;
    const time = this.elapsed();
    this.invalidateAllThreads();
    this.closeAllInputs();
    this.closeAllContacts();
    this.freezeClock();
    this.stopTicker();
    this.gameResult = result;
    this.gameMessage = text;
    this.gameEndedAt = time;
    const vars = this.snapshotVariables();
    this.report.gameResult = result;
    this.report.controlsLocked = true;
    if (this.report.gameEnds.length < MAX_GAME_ENDS) {
      this.report.gameEnds.push({
        result,
        text,
        time,
        spriteId,
        blockId,
        variables: vars,
      });
    }
    if (text && this.report.dialogue.length < MAX_REPORT_ENTRIES) {
      const sayEntry: StageDialogueEntry = {
        spriteId,
        text,
        start: time,
        end: time,
        backdrop: this.backdrop,
        trigger: { type: 'manual' },
        kind: 'say',
      };
      this.report.dialogue.push(sayEntry);
      this.report.says.push({ ...sayEntry, trigger: { ...sayEntry.trigger } });
    }
    const endingSprite = this.sprites.get(spriteId);
    if (endingSprite && text) {
      endingSprite.bubble = { kind: 'say', text, until: Number.MAX_SAFE_INTEGER };
    }
    this.report.variableFinal = vars;
    this.report.finalPositions = this.snapshotPositions();
    this.emit();
  }

  private changeBackdrop(nextBackdrop: string, trigger: StageTrigger): void {
    if (!nextBackdrop || !STAGE_BACKDROPS[nextBackdrop] || nextBackdrop === this.backdrop) return;
    const from = this.backdrop;
    const time = this.elapsed();
    this.backdrop = nextBackdrop;
    if (this.report.backdropChanges.length < MAX_REPORT_ENTRIES) {
      this.report.backdropChanges.push({
        from,
        to: nextBackdrop,
        time,
        trigger: cloneTrigger(trigger),
      });
      this.report.backdropTimeline.push(nextBackdrop);
      if (!this.report.visitedBackdrops.includes(nextBackdrop)) {
        this.report.visitedBackdrops.push(nextBackdrop);
      }
    }
    this.emit();
  }

  private handleBroadcast(senderSpriteId: string, message: string): void {
    if (!message) return;
    const receivers = this.collectScripts((script) => {
      if (firstBlockOp(script) !== 'event_when_receive') return false;
      const params = script.blocks[0]?.params || {};
      return String(params.message ?? '').trim() === message;
    });
    const delivered = receivers.length > 0;
    if (this.report.broadcasts.length < MAX_REPORT_ENTRIES) {
      this.report.broadcasts.push({
        message,
        senderSpriteId,
        delivered,
        time: this.elapsed(),
      });
    }
    const eventId = this.nextEventId();
    for (const target of receivers) {
      this.startThread(target.spriteId, target.script, {
        type: 'receive',
        message,
        fromSpriteId: senderSpriteId,
        eventId,
      });
    }
    this.emit();
  }
}

function fmtNum(value: number): string {
  const n = Number.isFinite(value) ? value : 0;
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export { getCharacterTheme };

import {
  STAGE_BLOCK_DEFS,
  STAGE_EVENT_OPS,
  STAGE_KEYS,
  type StageBlock,
  type StageChecklistItem,
  type StageConfig,
  type StageProgram,
  type StageProgramSprite,
  type StageScript,
} from './stageRegistry';
import type { StageRunReport } from './stageRunner';

export interface StageChecklistResult {
  id: string;
  passed: boolean;
  detail?: string;
}

interface StageSubmissionPayload {
  program?: StageProgram;
  runReport?: StageRunReport | Record<string, any>;
  runReports?: (StageRunReport | Record<string, any>)[];
  debug?: {
    program?: StageProgram;
    runReport?: StageRunReport | Record<string, any>;
    runReports?: (StageRunReport | Record<string, any>)[];
  };
  project?: {
    program?: StageProgram;
    runReport?: StageRunReport | Record<string, any>;
    runReports?: (StageRunReport | Record<string, any>)[];
  };
}

const CONTROL_CONDITION_OPS = ['control_if', 'control_if_else', 'control_repeat_until'];
const KNOWN_RULE_DEFAULTS: Record<string, number> = {
  speed: 1.5,
  winScore: 5,
  lives: 3,
  time: 30,
};

function programSprites(program: any): StageProgramSprite[] {
  if (!program || !Array.isArray(program.sprites)) return [];
  return program.sprites.filter((s: any) => s && typeof s === 'object');
}

function scriptsOf(sprite: StageProgramSprite): StageScript[] {
  return Array.isArray(sprite.scripts) ? sprite.scripts.filter((s) => s && typeof s === 'object') : [];
}

function* iterBlocks(blocks: any): Generator<StageBlock> {
  if (!Array.isArray(blocks)) return;
  for (const block of blocks) {
    if (!block || typeof block !== 'object') continue;
    yield block;
    yield* iterBlocks(block.children);
    yield* iterBlocks(block.elseChildren);
  }
}

function spriteAllBlocks(sprite: StageProgramSprite): StageBlock[] {
  const result: StageBlock[] = [];
  for (const script of scriptsOf(sprite)) {
    result.push(...Array.from(iterBlocks(script.blocks)));
  }
  return result;
}

function programSpritesList(program: any): StageProgramSprite[] {
  return programSprites(program);
}

function programBlocks(program: any): StageBlock[] {
  const result: StageBlock[] = [];
  for (const sprite of programSpritesList(program)) {
    result.push(...spriteAllBlocks(sprite));
  }
  return result;
}

function firstBlock(script: StageScript): StageBlock | null {
  if (!script || !Array.isArray(script.blocks) || script.blocks.length === 0) return null;
  const b = script.blocks[0];
  return b && typeof b === 'object' ? b : null;
}

function firstBlockOp(script: StageScript): string | undefined {
  return firstBlock(script)?.op;
}

function matchedReceivers(program: any): { sender: StageProgramSprite; receiver: StageProgramSprite; script: StageScript; message: string }[] {
  const sprites = programSpritesList(program);
  const matches: { sender: StageProgramSprite; receiver: StageProgramSprite; script: StageScript; message: string }[] = [];
  for (const sender of sprites) {
    for (const block of spriteAllBlocks(sender)) {
      if (block.op !== 'event_broadcast') continue;
      const message = (block.params || {}).message;
      if (typeof message !== 'string' || !message.trim()) continue;
      for (const receiver of sprites) {
        if (receiver.id === sender.id) continue;
        for (const script of scriptsOf(receiver)) {
          const event = firstBlock(script);
          if (!event || event.op !== 'event_when_receive') continue;
          if ((event.params || {}).message === message) {
            matches.push({ sender, receiver, script, message });
          }
        }
      }
    }
  }
  return matches;
}

function reportList(report: any, key: string): any[] {
  if (!report || !Array.isArray(report[key])) return [];
  return report[key].filter((item: any) => item && typeof item === 'object');
}

function triggerType(item: any): string {
  const trigger = item?.trigger;
  return trigger && typeof trigger === 'object' ? trigger.type : '';
}

function intOr(value: any, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.trunc(n) || fallback;
}

function numOr(value: any, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback;
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function asNum(value: any): number | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'object') {
    if (value.kind === 'number' && Number.isFinite(Number(value.value))) return Number(value.value);
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function configSprites(config: StageConfig | undefined | null): any[] {
  return config && Array.isArray((config as any).sprites) ? (config as any).sprites : [];
}

function defaultSpriteId(config: StageConfig | undefined | null, program: any): string {
  const init = configSprites(config);
  if (init.some((s) => s && s.id === 'monkey')) return 'monkey';
  if (init.length && init[0] && typeof init[0].id === 'string') return init[0].id;
  return programSpritesList(program)[0]?.id || '';
}

function operandRefsVariable(op: any, name: string): boolean {
  if (!op || typeof op !== 'object' || !name) return false;
  if (op.kind === 'variable') return String(op.name || '') === name;
  if (op.kind === 'add' || op.kind === 'sub') {
    return operandRefsVariable(op.left, name) || operandRefsVariable(op.right, name);
  }
  return false;
}

function conditionRefsVariable(cond: any, name: string): boolean {
  if (!cond || typeof cond !== 'object') return false;
  if (cond.kind === 'compare') {
    return operandRefsVariable(cond.left, name) || operandRefsVariable(cond.right, name);
  }
  return false;
}

function operandMatchesLiteral(op: any, expected: number): boolean {
  if (typeof op === 'number') return Math.abs(op - expected) < 1e-9;
  if (typeof op === 'string' && op.trim() !== '') {
    const n = Number(op);
    return Number.isFinite(n) && Math.abs(n - expected) < 1e-9;
  }
  if (op && typeof op === 'object' && op.kind === 'number') {
    return Math.abs(Number(op.value) - expected) < 1e-9;
  }
  return false;
}

function conditionMatches(cond: any, params: Record<string, any>): boolean {
  if (!cond || typeof cond !== 'object') return false;
  if (params.kind && cond.kind !== params.kind) return false;
  if (params.key && cond.key !== params.key) return false;
  if (params.target && cond.target !== params.target) return false;
  if (params.color && cond.color !== params.color) return false;
  if (params.op && cond.op !== params.op) return false;
  if (params.variable) {
    if (cond.kind !== 'compare') return false;
    if (!operandRefsVariable(cond.left, String(params.variable)) && !operandRefsVariable(cond.right, String(params.variable))) {
      return false;
    }
  }
  const expected = asNum(params.value);
  if (expected !== null) {
    if (!operandMatchesLiteral(cond.left, expected) && !operandMatchesLiteral(cond.right, expected)) return false;
  }
  return true;
}

function touchPairMatches(ep: any, sprite: string, target: string): boolean {
  const a = String(ep.a || '');
  const b = String(ep.b || '');
  if (sprite && target) return (a === sprite && b === target) || (a === target && b === sprite);
  if (target) return a === target || b === target;
  if (sprite) return a === sprite || b === sprite;
  return true;
}

function matchingTouches(report: any, sprite: string, target: string): any[] {
  return reportList(report, 'touches')
    .filter((ep) => touchPairMatches(ep, sprite, target))
    .slice()
    .sort((a, b) => Number(a.start || 0) - Number(b.start || 0));
}

function buildConditionOk(cond: any): boolean {
  return !!cond && typeof cond === 'object' && typeof cond.kind === 'string';
}

function checkConditionChecklist(
  params: Record<string, any>,
  sprites: StageProgramSprite[]
): boolean {
  const blockOps =
    Array.isArray(params.block_ops) && params.block_ops.length
      ? new Set<string>(params.block_ops)
      : new Set<string>(CONTROL_CONDITION_OPS);
  const minCount = intOr(params.min, 1);
  const keys = Array.isArray(params.keys)
    ? params.keys.filter((k: any) => typeof k === 'string' && k)
    : [];
  const scope = params.sprite ? sprites.filter((s) => s.id === params.sprite) : sprites;
  if (keys.length > 0) {
    const found = new Set<string>();
    for (const sp of scope) {
      for (const b of spriteAllBlocks(sp)) {
        if (!blockOps.has(b.op)) continue;
        const cond = (b.params || {}).condition;
        if (!cond || typeof cond !== 'object' || cond.kind !== 'key_pressed') continue;
        if (typeof cond.key === 'string' && cond.key) found.add(cond.key);
      }
    }
    return keys.every((k: string) => found.has(k));
  }
  let count = 0;
  for (const sp of scope) {
    for (const b of spriteAllBlocks(sp)) {
      if (!blockOps.has(b.op)) continue;
      if (conditionMatches((b.params || {}).condition, params)) count += 1;
    }
  }
  return count >= minCount;
}

function conditionKeysMissingDetail(
  params: Record<string, any>,
  sprites: StageProgramSprite[]
): string | null {
  const keys = Array.isArray(params.keys)
    ? params.keys.filter((k: any) => typeof k === 'string' && k)
    : [];
  if (keys.length === 0) return null;
  const blockOps =
    Array.isArray(params.block_ops) && params.block_ops.length
      ? new Set<string>(params.block_ops)
      : new Set<string>(CONTROL_CONDITION_OPS);
  const scope = params.sprite ? sprites.filter((s) => s.id === params.sprite) : sprites;
  const found = new Set<string>();
  for (const sp of scope) {
    for (const b of spriteAllBlocks(sp)) {
      if (!blockOps.has(b.op)) continue;
      const cond = (b.params || {}).condition;
      if (!cond || typeof cond !== 'object' || cond.kind !== 'key_pressed') continue;
      if (typeof cond.key === 'string' && cond.key) found.add(cond.key);
    }
  }
  const missing = keys.filter((k: string) => !found.has(k));
  if (missing.length === 0) return null;
  return `thiếu ${missing.map((k: string) => STAGE_KEYS[k] || k).join(', ')}`;
}

function hasTouchConditionForPair(program: any, sprite: string, target: string): boolean {
  if (!target) return true;
  for (const b of programBlocks(program)) {
    if (!CONTROL_CONDITION_OPS.includes(b.op)) continue;
    const cond = (b.params || {}).condition;
    if (!cond || typeof cond !== 'object' || cond.kind !== 'touching_sprite') continue;
    if (cond.target === target || (sprite && cond.target === sprite)) return true;
  }
  return false;
}

function hasVariableChangeBlock(program: any, variable: string, expectedDelta: number | null): boolean {
  if (!variable) return false;
  for (const b of programBlocks(program)) {
    if (b.op !== 'data_change_var') continue;
    const p = b.params || {};
    if (String(p.variable || '') !== variable) continue;
    if (expectedDelta === null) return true;
    if (operandMatchesLiteral(p.delta, expectedDelta)) return true;
    if (p.delta && typeof p.delta === 'object' && p.delta.kind !== 'number') return true;
  }
  return false;
}

function checkVariableInitialized(
  params: Record<string, any>,
  sprites: StageProgramSprite[],
  report: any
): boolean {
  const variable = String(params.variable || 'score');
  const expected = numOr(params.value, 0);
  let staticOk = false;
  for (const sp of sprites) {
    for (const script of scriptsOf(sp)) {
      if (firstBlockOp(script) !== 'event_when_flag_clicked') continue;
      const blocks = Array.isArray(script.blocks) ? script.blocks : [];
      for (let i = 1; i < blocks.length; i += 1) {
        const b = blocks[i];
        if (!b || b.op !== 'data_set_var') continue;
        const p = b.params || {};
        if (String(p.variable || '') !== variable) continue;
        if (operandMatchesLiteral(p.value, expected)) staticOk = true;
      }
    }
  }
  if (!staticOk) return false;
  if (!report || typeof report !== 'object') return false;
  const events = reportList(report, 'variableEvents')
    .filter((e) => e.name === variable)
    .slice()
    .sort((a, b) => Number(a.time || 0) - Number(b.time || 0));
  if (events.length === 0) return false;
  const first = events[0];
  if (first.kind !== 'set') return false;
  if (Math.abs(Number(first.value) - expected) > 1e-6) return false;
  return Number(first.time) <= 1.5;
}

function checkVarOncePerTouch(
  params: Record<string, any>,
  program: any,
  report: any
): boolean {
  const variable = String(params.variable || '');
  if (!variable) return false;
  const sprite = typeof params.sprite === 'string' ? params.sprite : '';
  const target = typeof params.target === 'string' ? params.target : '';
  const maxPer = Math.max(1, intOr(params.max_per_touch, 1));
  const minTouches = Math.max(1, intOr(params.min_touches, 1));
  const expectedDelta = asNum(params.expected_delta);
  if (!hasVariableChangeBlock(program, variable, expectedDelta)) return false;
  if (target && !hasTouchConditionForPair(program, sprite, target)) return false;
  const episodes = matchingTouches(report, sprite, target);
  if (episodes.length < minTouches) return false;
  const changes = reportList(report, 'variableEvents').filter(
    (e) => e.name === variable && e.kind === 'change'
  );
  let goodEpisodes = 0;
  for (const ep of episodes) {
    const start = Number(ep.start || 0);
    const end = Number(ep.end ?? start);
    const inEp = changes.filter((e) => {
      const t = Number(e.time);
      return Number.isFinite(t) && t >= start - 0.12 && t <= end + 0.12;
    });
    if (inEp.length > maxPer) return false;
    if (inEp.length > 0) {
      const sum = inEp.reduce((acc, e) => acc + Number(e.delta || 0), 0);
      if (expectedDelta !== null && Math.abs(sum - expectedDelta) > 1e-6) return false;
      goodEpisodes += 1;
    }
  }
  return goodEpisodes >= minTouches;
}

function checkScoreMatchesTouches(
  params: Record<string, any>,
  program: any,
  report: any
): boolean {
  const variable = String(params.variable || 'score');
  const sprite = typeof params.sprite === 'string' ? params.sprite : '';
  const target = typeof params.target === 'string' ? params.target : '';
  const expected = numOr(params.expected_delta, 1);
  const minTouches = Math.max(1, intOr(params.min_touches, 1));
  const maxPer = Math.max(1, intOr(params.max_per_touch, 1));
  if (!hasVariableChangeBlock(program, variable, expected)) return false;
  if (target && !hasTouchConditionForPair(program, sprite, target)) return false;
  if (!report || typeof report !== 'object') return false;
  const episodes = matchingTouches(report, sprite, target);
  if (episodes.length < minTouches) return false;
  const allEvents = reportList(report, 'variableEvents').filter((e) => e.name === variable);
  const changes = allEvents.filter((e) => e.kind === 'change');
  if (changes.length === 0) return false;

  const buckets: any[][] = episodes.map(() => []);
  for (const e of changes) {
    const t = Number(e.time);
    if (!Number.isFinite(t)) return false;
    const idx = episodes.findIndex((ep) => {
      const start = Number(ep.start || 0);
      const end = Number(ep.end ?? start);
      return t >= start - 0.12 && t <= end + 0.12;
    });
    if (idx < 0) return false;
    buckets[idx].push(e);
  }

  let touchedEpisodes = 0;
  for (const bucket of buckets) {
    if (bucket.length > maxPer) return false;
    if (bucket.length > 0) {
      if (bucket.length !== 1) return false;
      if (Math.abs(Number(bucket[0].delta) - expected) > 1e-6) return false;
      touchedEpisodes += 1;
    }
  }
  if (touchedEpisodes < minTouches) return false;

  const sets = allEvents
    .filter((e) => e.kind === 'set')
    .slice()
    .sort((a, b) => Number(a.time || 0) - Number(b.time || 0));
  const firstChangeTime = Math.min(...changes.map((c) => Number(c.time || 0)));
  let base = numOr(report?.variableStarts?.[variable], 0);
  const setsBefore = sets.filter((s) => Number(s.time || 0) <= firstChangeTime);
  if (setsBefore.length > 0) base = Number(setsBefore[setsBefore.length - 1].value);
  else if (sets.length > 0) base = Number(sets[0].value);

  const totalDelta = changes.reduce((acc, c) => acc + Number(c.delta || 0), 0);
  const finalVal = numOr(report?.variableFinal?.[variable], base + totalDelta);
  if (Math.abs(finalVal - (base + totalDelta)) > 1e-6) return false;
  if (Math.abs(finalVal - (base + touchedEpisodes * expected)) > 1e-6) return false;
  return true;
}

function checkReturnsToStart(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): boolean {
  const sprites = programSpritesList(program);
  const sprite = typeof params.sprite === 'string' && params.sprite
    ? params.sprite
    : defaultSpriteId(config, program);
  const initList = configSprites(config).filter((s) => s && typeof s.id === 'string' && s.id !== sprite);
  const target = typeof params.target === 'string' && params.target
    ? params.target
    : initList[0]?.id || sprites.find((s) => s.id !== sprite)?.id || '';
  if (!sprite || !target || sprite === target) return false;
  let hasTouchCondition = false;
  for (const b of programBlocks(program)) {
    if (!CONTROL_CONDITION_OPS.includes(b.op)) continue;
    const cond = (b.params || {}).condition;
    if (cond && cond.kind === 'touching_sprite' && cond.target === target) hasTouchCondition = true;
  }
  if (!hasTouchCondition) return false;

  const initSprite = configSprites(config).find((s) => s && s.id === sprite);
  const progSprite = sprites.find((s) => s.id === sprite);
  const startX = asNum(params.start_x) ?? asNum(initSprite?.x) ?? asNum(progSprite?.x) ?? 0;
  const startY = asNum(params.start_y) ?? asNum(initSprite?.y) ?? asNum(progSprite?.y) ?? 0;
  const tol = Math.max(8, numOr(params.tolerance, 25));
  const minCount = Math.max(1, intOr(params.min, 1));
  const episodes = matchingTouches(report, sprite, target);
  if (episodes.length === 0) return false;
  const gotos = reportList(report, 'gotoEvents').filter(
    (g) =>
      g.spriteId === sprite &&
      (g.kind === 'goto' || g.kind === 'glide') &&
      Math.abs(Number(g.x) - startX) <= tol &&
      Math.abs(Number(g.y) - startY) <= tol
  );
  let returns = 0;
  for (const ep of episodes) {
    const start = Number(ep.start || 0);
    const end = Number(ep.end ?? start);
    if (gotos.some((g) => Number(g.time) >= start - 0.15 && Number(g.time) <= end + 1.2)) {
      returns += 1;
    }
  }
  return returns >= minCount;
}

function checkGameEnd(params: Record<string, any>, allBlocks: StageBlock[], report: any): boolean {
  const result = params.result === 'win' || params.result === 'lose' ? params.result : '';
  const text = typeof params.text === 'string' ? params.text.trim().toLowerCase() : '';
  const minCount = Math.max(1, intOr(params.min, 1));
  const blocks = allBlocks.filter((b) => {
    if (b.op !== 'control_end_game') return false;
    const p = b.params || {};
    if (result && p.result !== result) return false;
    if (text && !String(p.text || '').toLowerCase().includes(text)) return false;
    return true;
  });
  if (blocks.length < minCount) return false;
  if (!report || typeof report !== 'object') return false;
  if (!report.gameResult) return false;
  if (report.controlsLocked !== true) return false;
  if (result && report.gameResult !== result) return false;
  const ends = reportList(report, 'gameEnds');
  if (ends.length === 0) return false;
  if (text && !ends.some((g) => String(g.text || '').toLowerCase().includes(text))) return false;
  return true;
}

function checkGameEndRules(params: Record<string, any>, allBlocks: StageBlock[], report: any): boolean {
  const winVar = String(params.win_variable || 'score');
  const winValue = numOr(params.win_value, 5);
  const loseVar = String(params.lose_variable || 'lives');
  const loseValue = numOr(params.lose_value, 0);
  const endBlocks = allBlocks.filter((b) => b.op === 'control_end_game');
  const hasWin = endBlocks.some((b) => (b.params || {}).result === 'win');
  const hasLose = endBlocks.some((b) => (b.params || {}).result === 'lose');
  if (!hasWin || !hasLose) return false;
  const conditions = allBlocks
    .filter((b) => CONTROL_CONDITION_OPS.includes(b.op))
    .map((b) => (b.params || {}).condition)
    .filter(buildConditionOk);
  const hasWinCond = conditions.some(
    (c) => c.kind === 'compare' && (operandRefsVariable(c.left, winVar) || operandRefsVariable(c.right, winVar))
  );
  const hasLoseCond = conditions.some(
    (c) => c.kind === 'compare' && (operandRefsVariable(c.left, loseVar) || operandRefsVariable(c.right, loseVar))
  );
  if (!hasWinCond || !hasLoseCond) return false;
  if (!report || typeof report !== 'object' || !report.gameResult || report.controlsLocked !== true) return false;
  const ends = reportList(report, 'gameEnds');
  const last = ends[ends.length - 1];
  if (!last) return false;
  const vars = last.variables && typeof last.variables === 'object' ? last.variables : {};
  if (last.result === 'win') {
    const v = Number(vars[winVar]);
    return Number.isFinite(v) && v >= winValue - 1e-6;
  }
  if (last.result === 'lose') {
    const v = Number(vars[loseVar]);
    return Number.isFinite(v) && v <= loseValue + 1e-6;
  }
  return false;
}

function checkClockTimeUp(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  allBlocks: StageBlock[],
  report: any
): boolean {
  const variable = String(params.variable || 'time');
  const tolerance = Math.max(0.2, numOr(params.tolerance, 1.5));
  const vars = config && Array.isArray((config as any).variables) ? ((config as any).variables as any[]) : [];
  const def = vars.find((v) => v && v.name === variable);
  if (!def || (def.kind || 'number') !== 'countdown') return false;
  const initial = Number(def.initial);
  if (!Number.isFinite(initial) || initial < 1) return false;
  const loopOk = allBlocks.some(
    (b) => b.op === 'control_repeat_until' && conditionRefsVariable((b.params || {}).condition, variable)
  );
  const endOk = allBlocks.some((b) => b.op === 'control_end_game');
  if (!loopOk || !endOk) return false;
  if (!report || typeof report !== 'object') return false;
  if (report.controlsLocked !== true) return false;
  const ends = reportList(report, 'gameEnds');
  if (ends.length === 0) return false;
  const last = ends[ends.length - 1];
  const at = Number(last.time);
  if (!Number.isFinite(at)) return false;
  if (at < initial - tolerance || at > initial + tolerance) return false;
  const snap = last.variables && typeof last.variables === 'object' ? last.variables : {};
  const timeLeft = Number(snap[variable]);
  if (!Number.isFinite(timeLeft) || timeLeft > tolerance) return false;
  return true;
}

function checkSpeedIncreases(
  params: Record<string, any>,
  sprites: StageProgramSprite[],
  allBlocks: StageBlock[],
  report: any
): boolean {
  const sprite = typeof params.sprite === 'string' ? params.sprite : '';
  const kind = typeof params.kind === 'string' && params.kind ? params.kind : 'fall';
  const minFalls = Math.max(2, intOr(params.min_falls, 4));
  const ratio = Math.max(0.1, numOr(params.ratio, 0.85));
  let staticOk = false;
  for (const sp of sprites) {
    if (sprite && sp.id !== sprite) continue;
    for (const b of spriteAllBlocks(sp)) {
      if (b.op !== 'motion_fall_random' && b.op !== 'motion_glide_to_xy') continue;
      const sec = (b.params || {}).seconds;
      if (!sec || typeof sec !== 'object') continue;
      if (sec.kind === 'variable') {
        const name = String(sec.name || '');
        const changed = allBlocks.some(
          (x) =>
            (x.op === 'data_change_var' || x.op === 'data_set_var') &&
            String((x.params || {}).variable || '') === name
        );
        if (changed) staticOk = true;
      } else if (sec.kind === 'add' || sec.kind === 'sub' || sec.kind === 'random') {
        staticOk = true;
      }
    }
  }
  if (!staticOk) return false;
  const glides = reportList(report, 'glides')
    .filter(
      (g) =>
        (!sprite || g.spriteId === sprite) &&
        (kind === 'any' || g.kind === kind) &&
        typeof g.duration === 'number' &&
        Number.isFinite(g.duration) &&
        g.duration > 0
    )
    .slice()
    .sort((a, b) => Number(a.start || 0) - Number(b.start || 0));
  if (glides.length < minFalls) return false;
  const half = Math.floor(glides.length / 2);
  const first = glides.slice(0, half);
  const second = glides.slice(glides.length - half);
  const avg = (arr: any[]) => arr.reduce((acc, g) => acc + Number(g.duration), 0) / arr.length;
  const firstAvg = avg(first);
  const secondAvg = avg(second);
  if (firstAvg <= 0) return false;
  return secondAvg <= firstAvg * ratio;
}

function keyAxisProgress(key: string, dx: number, dy: number): number {
  if (key === 'ArrowLeft') return -dx;
  if (key === 'ArrowRight') return dx;
  if (key === 'ArrowUp') return dy;
  if (key === 'ArrowDown') return -dy;
  return 0;
}

function positionOf(map: any, spriteId: string): { x: number; y: number } | null {
  if (!map || typeof map !== 'object') return null;
  const p = map[spriteId];
  if (!p || typeof p !== 'object') return null;
  const x = Number(p.x);
  const y = Number(p.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

function checkKeyContinuousMove(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): boolean {
  const sprite = typeof params.sprite === 'string' && params.sprite
    ? params.sprite
    : defaultSpriteId(config, program);
  if (!sprite) return false;
  const keys =
    Array.isArray(params.keys) && params.keys.length
      ? params.keys.filter((k: any) => typeof k === 'string')
      : ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
  if (keys.length === 0) return false;
  for (const key of keys) {
    const hasKeyCondition = programBlocks(program).some((b) => {
      if (!CONTROL_CONDITION_OPS.includes(b.op)) return false;
      const cond = (b.params || {}).condition;
      return !!cond && typeof cond === 'object' && cond.kind === 'key_pressed' && cond.key === key;
    });
    if (!hasKeyCondition) return false;
  }
  const hasMotion = programBlocks(program).some((b) =>
    [
      'motion_move_xy',
      'motion_move_steps',
      'motion_goto_xy',
      'motion_glide_to_xy',
      'motion_goto_random',
      'motion_fall_random',
      'motion_change_x',
      'motion_change_y',
    ].includes(b.op)
  );
  if (!hasMotion) return false;
  const minDistance = Math.max(1, numOr(params.min_distance, 8));
  const stopTolerance = Math.max(0, numOr(params.stop_tolerance, 25));
  const holds = reportList(report, 'keyHolds');
  for (const key of keys) {
    const keyHolds = holds.filter((h) => h.key === key);
    let satisfied = false;
    for (const h of keyHolds) {
      const start = positionOf(h.startPositions, sprite);
      const end = positionOf(h.endPositions, sprite);
      if (!start || !end) continue;
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const progress = keyAxisProgress(key, dx, dy);
      if (progress < minDistance) continue;
      const offAxis = key === 'ArrowLeft' || key === 'ArrowRight' ? Math.abs(dy) : Math.abs(dx);
      if (offAxis > progress) continue;
      if (h.insideStage === false) continue;

      const samples = Array.isArray(h.samples) ? h.samples : [];
      const sampleProgress = samples
        .map((s: any) => {
          const p = positionOf(s.positions, sprite);
          return p ? keyAxisProgress(key, p.x - start.x, p.y - start.y) : null;
        })
        .filter((n: any): n is number => n !== null);
      const holdEnd = h.end === null || h.end === undefined ? h.start : h.end;
      const duration = Math.max(0, Number(holdEnd) - Number(h.start || 0));
      if (duration >= 0.3) {
        if (sampleProgress.length < 2) continue;
        const minSample = Math.min(...sampleProgress);
        const maxSample = Math.max(...sampleProgress);
        if (maxSample < minDistance * 0.35) continue;
        if (maxSample - minSample < minDistance * 0.25) continue;
        if (maxSample > progress + Math.max(4, progress * 0.2)) continue;
      }

      const postMap = h.postPositions;
      const hasPost = postMap && typeof postMap === 'object' && Object.keys(postMap).length > 0;
      if (hasPost && h.end !== null && h.end !== undefined) {
        const post = positionOf(postMap, sprite);
        if (!post) continue;
        const drift = Math.hypot(post.x - end.x, post.y - end.y);
        if (drift > stopTolerance) continue;
      }
      satisfied = true;
      break;
    }
    if (!satisfied) return false;
  }
  return true;
}

function checkSpriteInsideStage(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): boolean {
  const sprites = programSpritesList(program);
  const spriteParam = typeof params.sprite === 'string' && params.sprite
    ? params.sprite
    : defaultSpriteId(config, program);
  const ids = spriteParam === '*' ? sprites.map((s) => s.id) : [spriteParam];
  if (ids.length === 0 || ids.some((id) => !id)) return false;
  const hasMotion = programBlocks(program).some((b) =>
    [
      'motion_move_xy',
      'motion_move_steps',
      'motion_goto_xy',
      'motion_glide_to_xy',
      'motion_goto_random',
      'motion_fall_random',
      'motion_change_x',
      'motion_change_y',
    ].includes(b.op)
  );
  if (!hasMotion) return false;
  if (!report || typeof report !== 'object') return false;
  const violations = reportList(report, 'boundsViolations');
  const finals =
    report.finalPositions && typeof report.finalPositions === 'object' ? report.finalPositions : {};
  for (const id of ids) {
    if (violations.some((v) => v.spriteId === id)) return false;
    const pos = positionOf(finals, id);
    if (!pos) return false;
    const progSprite = sprites.find((s) => s.id === id);
    const initSprite = configSprites(config).find((s) => s && s.id === id);
    const size = asNum(progSprite?.size) ?? asNum(initSprite?.size) ?? 100;
    const clampedSize = Math.min(300, Math.max(10, size));
    const half = (40 * clampedSize) / 100;
    if (
      pos.x < -240 + half - 1.5 ||
      pos.x > 240 - half + 1.5 ||
      pos.y < -180 + half - 1.5 ||
      pos.y > 180 - half + 1.5
    ) {
      return false;
    }
  }
  return true;
}

function checkRandomSafeSpawn(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): boolean {
  const sprite = typeof params.sprite === 'string' && params.sprite
    ? params.sprite
    : defaultSpriteId(config, program);
  const avoid = typeof params.avoid === 'string' ? params.avoid : '';
  const minCount = Math.max(1, intOr(params.min, 2));
  const distinctMin = Math.max(1, intOr(params.distinct_min, Math.min(2, minCount)));
  if (!sprite) return false;
  const sprites = programSpritesList(program);
  const owner = sprites.find((s) => s.id === sprite);
  if (!owner) return false;
  const staticOk = spriteAllBlocks(owner).some((b) => {
    if (b.op !== 'motion_goto_random' && b.op !== 'motion_fall_random') return false;
    if (avoid && String((b.params || {}).avoid || '') !== avoid) return false;
    return true;
  });
  if (!staticOk) return false;
  const spawns = reportList(report, 'spawns').filter(
    (s) => s.spriteId === sprite && (!avoid || s.avoid === avoid)
  );
  if (spawns.length < minCount) return false;
  if (!spawns.every((s) => s.safe === true && s.inBounds === true && s.overlapsAvoid === false)) {
    return false;
  }
  const points = new Set(
    spawns.map((s) => `${Math.round(Number(s.x) || 0)}|${Math.round(Number(s.y) || 0)}`)
  );
  return points.size >= distinctMin;
}

function checkProjectGameRules(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  program: any
): boolean {
  const projectCfg: any = (config as any)?.project || {};
  const meta: any = program && typeof program === 'object' ? (program as any).meta || {} : {};
  const requireName = params.require_name !== false && projectCfg.requireName !== false;
  const name = typeof meta.name === 'string' ? meta.name.trim() : '';
  if (requireName && !name) return false;

  const templates = Array.isArray(projectCfg.templates)
    ? projectCfg.templates.filter((t: any) => t && typeof t.id === 'string')
    : [];
  let selectedTemplate: any = null;
  if (templates.length > 0) {
    if (typeof meta.templateId !== 'string' || !meta.templateId) return false;
    selectedTemplate = templates.find((t: any) => t.id === meta.templateId) || null;
    if (!selectedTemplate) return false;
  }

  const ruleDefs: any = projectCfg.rules && typeof projectCfg.rules === 'object' ? projectCfg.rules : {};
  const ruleKeys = Object.keys(ruleDefs).length > 0 ? Object.keys(ruleDefs) : Object.keys(KNOWN_RULE_DEFAULTS);
  const templateRules =
    selectedTemplate?.initialProgram?.meta?.rules &&
    typeof selectedTemplate.initialProgram.meta.rules === 'object'
      ? selectedTemplate.initialProgram.meta.rules
      : {};
  const metaRules = meta.rules && typeof meta.rules === 'object' ? meta.rules : {};
  let customCount = 0;
  for (const key of ruleKeys) {
    const defn = ruleDefs[key];
    let baseValue = Number.isFinite(Number(defn?.default))
      ? Number(defn.default)
      : KNOWN_RULE_DEFAULTS[key] ?? 0;
    if (templateRules[key] !== undefined && Number.isFinite(Number(templateRules[key]))) {
      baseValue = Number(templateRules[key]);
    }
    const raw = metaRules[key];
    const chosen =
      raw !== undefined && raw !== null && raw !== '' && Number.isFinite(Number(raw))
        ? Number(raw)
        : baseValue;
    const lo = Number.isFinite(Number(defn?.min)) ? Number(defn.min) : -1e9;
    const hi = Number.isFinite(Number(defn?.max)) ? Number(defn.max) : 1e9;
    if (chosen < lo - 1e-9 || chosen > hi + 1e-9) return false;
    if (Math.abs(chosen - baseValue) > 1e-9) customCount += 1;
  }
  const minCustom = Math.max(0, intOr(params.min_custom_rules, projectCfg.minCustomRules ?? 2));
  return customCount >= minCustom;
}

function checkProjectHasGameLogic(
  params: Record<string, any>,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): boolean {
  const configuredVars = (
    config && Array.isArray((config as any).variables) ? ((config as any).variables as any[]) : []
  )
    .map((v) => (v && typeof v.name === 'string' ? v.name : ''))
    .filter(Boolean) as string[];
  const preferred =
    Array.isArray(params.variables) && params.variables.length
      ? params.variables.filter((v: any) => typeof v === 'string')
      : ['score', 'lives'];
  let candidates = preferred.filter((n: string) => configuredVars.length === 0 || configuredVars.includes(n));
  if (candidates.length === 0 && configuredVars.length > 0) candidates = configuredVars;
  const candidateSet = new Set(candidates);
  if (candidateSet.size === 0) return false;
  const allBlocks = programBlocks(program);
  const usesVar = allBlocks.some(
    (b) =>
      (b.op === 'data_set_var' || b.op === 'data_change_var') &&
      candidateSet.has(String((b.params || {}).variable || ''))
  );
  if (!usesVar) return false;
  const conditions = allBlocks.filter((b) => {
    if (!CONTROL_CONDITION_OPS.includes(b.op)) return false;
    return buildConditionOk((b.params || {}).condition);
  });
  const minConds = Math.max(1, intOr(params.min_conditions, 1));
  if (conditions.length < minConds) return false;
  if (!allBlocks.some((b) => b.op === 'control_end_game')) return false;
  if (!report || typeof report !== 'object') return false;
  if (!report.gameResult || report.controlsLocked !== true) return false;
  return true;
}

const DEFAULT_DIALOGUE_LINES = new Set(['xin chào!', 'xin chào', 'hmm...', 'hmm']);

export function checkStageChecklistItem(
  item: StageChecklistItem,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): boolean {
  const params = item.params || {};
  const sprites = programSpritesList(program);
  const allBlocks = programBlocks(program);
  switch (item.type) {
    case 'sprites_with_event': {
      const event = params.event;
      const minSprites = intOr(params.min_sprites, 1);
      const count = sprites.filter((s) =>
        scriptsOf(s).some((sc) => firstBlockOp(sc) === event)
      ).length;
      return count >= minSprites;
    }
    case 'sprites_with_block': {
      const op = params.op;
      const minSprites = intOr(params.min_sprites, 1);
      const count = sprites.filter((s) => spriteAllBlocks(s).some((b) => b.op === op)).length;
      return count >= minSprites;
    }
    case 'has_block': {
      const op = params.op;
      const minCount = intOr(params.min, 1);
      return allBlocks.filter((b) => b.op === op).length >= minCount;
    }
    case 'has_any_block': {
      const ops = new Set<string>(Array.isArray(params.ops) ? params.ops : []);
      const minCount = intOr(params.min, 1);
      return allBlocks.filter((b) => ops.has(b.op)).length >= minCount;
    }
    case 'matched_receiver': {
      const minCount = intOr(params.min, 1);
      return matchedReceivers(program).length >= minCount;
    }
    case 'receiver_responds': {
      const actionOps = new Set<string>(Array.isArray(params.action_ops) ? params.action_ops : []);
      const sayOp = params.say_op || 'looks_say_for';
      const minCount = intOr(params.min, 1);
      const receiverIds = new Set<string>();
      for (const match of matchedReceivers(program)) {
        const blocks = spriteAllBlocks(match.receiver);
        const hasAction = blocks.some((b) => actionOps.has(b.op));
        const hasSay = blocks.some((b) => b.op === sayOp);
        if (hasAction && hasSay) receiverIds.add(String(match.receiver.id));
      }
      return receiverIds.size >= minCount;
    }
    case 'broadcast_paired': {
      const minCount = intOr(params.min, 1);
      const sends = allBlocks.filter((b) => b.op === 'event_broadcast');
      if (sends.length < minCount) return false;
      for (const block of sends) {
        const message = (block.params || {}).message;
        if (typeof message !== 'string' || !message.trim()) return false;
        let matched = false;
        for (const sender of sprites) {
          if (!spriteAllBlocks(sender).some((b) => b === block)) continue;
          for (const receiver of sprites) {
            if (receiver.id === sender.id) continue;
            for (const script of scriptsOf(receiver)) {
              const event = firstBlock(script);
              if (
                event &&
                event.op === 'event_when_receive' &&
                (event.params || {}).message === message
              ) {
                matched = true;
                break;
              }
            }
            if (matched) break;
          }
          break;
        }
        if (!matched) return false;
      }
      const delivered = reportList(report, 'broadcasts').filter((b) => b.delivered === true).length;
      return delivered >= minCount;
    }
    case 'alternating_dialogue': {
      if (!report || typeof report !== 'object') return false;
      const turns = intOr(params.turns, 1);
      const minSprites = intOr(params.min_sprites, 2);
      const entries: { spriteId: string; start: number; end: number }[] = [];
      for (const d of reportList(report, 'dialogue')) {
        const spriteId = d.spriteId;
        const start = d.start;
        let end = d.end;
        if (typeof spriteId !== 'string' || typeof start !== 'number') continue;
        if (typeof end !== 'number' || end < start) end = start;
        entries.push({ spriteId, start, end });
      }
      entries.sort((a, b) => a.start - b.start);
      if (entries.length < turns) return false;
      if (new Set(entries.map((e) => e.spriteId)).size < minSprites) return false;
      for (let i = 1; i < entries.length; i += 1) {
        if (entries[i - 1].spriteId === entries[i].spriteId) return false;
      }
      const tolerance = 0.08;
      for (let i = 0; i < entries.length; i += 1) {
        for (let j = i + 1; j < entries.length; j += 1) {
          const a = entries[i];
          const b = entries[j];
          if (a.spriteId === b.spriteId) continue;
          if (a.start < b.end - tolerance && b.start < a.end - tolerance) return false;
        }
      }
      return true;
    }
    case 'backdrop_changes': {
      const minCount = intOr(params.min, 1);
      return reportList(report, 'backdropChanges').length >= minCount;
    }
    case 'say_in_distinct_backdrops': {
      const minCount = intOr(params.min, 1);
      let says = reportList(report, 'says');
      if (says.length === 0) says = reportList(report, 'dialogue');
      const backdrops = new Set(
        says
          .map((s) => s.backdrop)
          .filter((b) => typeof b === 'string' && b)
      );
      return backdrops.size >= minCount;
    }
    case 'key_backdrop_changes': {
      const key = params.key;
      const minCount = intOr(params.min, 1);
      let count = 0;
      for (const change of reportList(report, 'backdropChanges')) {
        const trigger = change.trigger;
        if (trigger && trigger.type === 'key' && trigger.key === key) count += 1;
      }
      return count >= minCount;
    }
    case 'sprite_click_dialogue': {
      const minCount = intOr(params.min, 1);
      const speakers = new Set<string>();
      for (const d of reportList(report, 'dialogue')) {
        const trigger = d.trigger;
        if (
          trigger &&
          trigger.type === 'sprite_click' &&
          trigger.spriteId === d.spriteId
        ) {
          speakers.add(String(d.spriteId));
        }
      }
      return speakers.size >= minCount;
    }
    case 'distinct_backdrops': {
      const minCount = intOr(params.min, 1);
      let timeline = report?.backdropTimeline;
      if (!Array.isArray(timeline)) timeline = report?.visitedBackdrops;
      const values = new Set((Array.isArray(timeline) ? timeline : []).filter((b: any) => typeof b === 'string'));
      return values.size >= minCount;
    }
    case 'backdrop_sequence': {
      const sequence = Array.isArray(params.sequence)
        ? params.sequence.filter((b: any) => typeof b === 'string')
        : [];
      if (sequence.length === 0 || !report || typeof report !== 'object') return false;
      let timeline = report.backdropTimeline;
      if (!Array.isArray(timeline)) timeline = report.visitedBackdrops;
      if (!Array.isArray(timeline)) return false;
      let idx = 0;
      for (const backdrop of timeline) {
        if (idx < sequence.length && backdrop === sequence[idx]) idx += 1;
      }
      return idx === sequence.length;
    }
    case 'sprites_count': {
      const minCount = intOr(params.min, 1);
      const maxCount = params.max;
      const count = sprites.length;
      if (count < minCount) return false;
      if (typeof maxCount === 'number' && count > maxCount) return false;
      return true;
    }
    case 'project_backdrops': {
      const minCount = intOr(params.min, 1);
      const raw = program && Array.isArray(program.backdrops) ? program.backdrops : [];
      const values = new Set(raw.filter((b: any) => typeof b === 'string'));
      return values.size >= minCount;
    }
    case 'dialogue_lines': {
      const minCount = intOr(params.min, 1);
      const lines = new Set<string>();
      for (const block of allBlocks) {
        if (block.op === 'looks_say_for' || block.op === 'looks_think_for') {
          const text = (block.params || {}).text;
          if (typeof text === 'string') {
            const normalized = text.trim().replace(/\s+/g, ' ').toLowerCase();
            if (normalized && !DEFAULT_DIALOGUE_LINES.has(normalized)) lines.add(normalized);
          }
        }
      }
      return lines.size >= minCount;
    }
    case 'has_condition':
      return checkConditionChecklist(params, sprites);
    case 'variable_initialized':
      return checkVariableInitialized(params, sprites, report);
    case 'var_once_per_touch':
      return checkVarOncePerTouch(params, program, report);
    case 'score_matches_touches':
      return checkScoreMatchesTouches(params, program, report);
    case 'returns_to_start_after_touch':
      return checkReturnsToStart(params, config, program, report);
    case 'game_end':
      return checkGameEnd(params, allBlocks, report);
    case 'game_end_rules':
      return checkGameEndRules(params, allBlocks, report);
    case 'clock_time_up':
      return checkClockTimeUp(params, config, allBlocks, report);
    case 'speed_increases':
      return checkSpeedIncreases(params, sprites, allBlocks, report);
    case 'key_continuous_move':
      return checkKeyContinuousMove(params, config, program, report);
    case 'sprite_inside_stage':
      return checkSpriteInsideStage(params, config, program, report);
    case 'random_safe_spawn':
      return checkRandomSafeSpawn(params, config, program, report);
    case 'project_game_rules':
      return checkProjectGameRules(params, config, program);
    case 'project_has_game_logic':
      return checkProjectHasGameLogic(params, config, program, report);
    default:
      return false;
  }
}

function checklistFailureDetail(
  item: StageChecklistItem,
  program: any
): string | undefined {
  if (item.type === 'has_condition') {
    const params = item.params || {};
    const detail = conditionKeysMissingDetail(params, programSpritesList(program));
    if (detail) return detail;
  }
  return undefined;
}

export function evaluateStageChecklistWithReports(
  items: StageChecklistItem[] | undefined | null,
  config: StageConfig | undefined | null,
  program: any,
  reports: any[]
): StageChecklistResult[] {
  const reportList_ = (reports || []).filter((r) => r && typeof r === 'object');
  const results: StageChecklistResult[] = [];
  for (const item of items || []) {
    if (!item || typeof item !== 'object') continue;
    let passed: boolean;
    if (reportList_.length === 0) {
      passed = checkStageChecklistItem(item, config, program, undefined);
    } else {
      passed = reportList_.some((r) => checkStageChecklistItem(item, config, program, r));
    }
    const result: StageChecklistResult = { id: item.id, passed };
    if (!passed) {
      const detail = checklistFailureDetail(item, program);
      if (detail) result.detail = detail;
    }
    results.push(result);
  }
  return results;
}

export function evaluateStageChecklist(
  items: StageChecklistItem[] | undefined | null,
  config: StageConfig | undefined | null,
  program: any,
  report: any
): StageChecklistResult[] {
  return evaluateStageChecklistWithReports(
    items,
    config,
    program,
    report && typeof report === 'object' ? [report] : []
  );
}

export function programUsesPalette(program: any, palette: string[]): boolean {
  if (!Array.isArray(palette) || palette.length === 0) return true;
  const allowed = new Set(palette);
  return programBlocks(program).every((b) => allowed.has(b.op));
}

export function programUsesImplementedBlocks(program: any, palette?: string[]): boolean {
  const allowed = Array.isArray(palette) && palette.length > 0 ? new Set(palette) : null;
  return programBlocks(program).every((b) => {
    const defn = STAGE_BLOCK_DEFS[b.op];
    if (!defn || !defn.implemented) return false;
    if (allowed && !allowed.has(b.op)) return false;
    return true;
  });
}

export interface StageSubmissionEvaluation {
  isCorrect: boolean;
  results: StageChecklistResult[];
  message: string;
  mode: 'lesson' | 'project';
}

function collectPartReports(part: any): any[] {
  const out: any[] = [];
  if (!part || typeof part !== 'object') return out;
  if (Array.isArray(part.runReports)) {
    for (const report of part.runReports) {
      if (report && typeof report === 'object' && !out.includes(report)) out.push(report);
    }
  }
  if (part.runReport && typeof part.runReport === 'object' && !out.includes(part.runReport)) {
    out.push(part.runReport);
  }
  return out;
}

/** Client-side pre-check mirroring backend stage_evaluator (final grading is server-side). */
export function evaluateStageSubmission(
  config: StageConfig,
  payload: StageSubmissionPayload
): StageSubmissionEvaluation {
  const palette = Array.isArray(config.palette) ? config.palette : [];
  const projectCfg = config.project;
  if (projectCfg && projectCfg.enabled) {
    const debugPart = payload.debug || {};
    const projectPart = payload.project || {};
    const debugProgram = debugPart.program;
    const projectProgram = projectPart.program;
    if (!debugProgram || !projectProgram || !Array.isArray(debugProgram.sprites) || !Array.isArray(projectProgram.sprites)) {
      return {
        isCorrect: false,
        results: [],
        mode: 'project',
        message: 'Bé cần hoàn thành phần gỡ lỗi rồi làm dự án của bé trước khi nộp bài nhé!',
      };
    }
    if (!programUsesPalette(debugProgram, palette)) {
      return {
        isCorrect: false,
        results: [],
        mode: 'project',
        message: 'Chương trình có khối không nằm trong bảng khối của bài.',
      };
    }
    if (!programUsesImplementedBlocks(projectProgram, projectCfg.palette)) {
      return {
        isCorrect: false,
        results: [],
        mode: 'project',
        message: 'Dự án có khối không hợp lệ hoặc chưa được hỗ trợ.',
      };
    }
    const debugResults = evaluateStageChecklistWithReports(
      config.checklist,
      config,
      debugProgram,
      collectPartReports(debugPart)
    );
    const projectResults = evaluateStageChecklistWithReports(
      projectCfg.checklist,
      config,
      projectProgram,
      collectPartReports(projectPart)
    );
    const results = [...debugResults, ...projectResults];
    const isCorrect = results.length > 0 && results.every((r) => r.passed);
    return {
      isCorrect,
      results,
      mode: 'project',
      message: isCorrect
        ? 'Tuyệt vời! Bé đã sửa xong lỗi và hoàn thành dự án của bé!'
        : 'Bài chưa đạt đủ các mục cần có. Bé hãy chạy thử và kiểm tra lại checklist nhé!',
    };
  }

  const program = payload.program;
  if (!program || !Array.isArray(program.sprites)) {
    return {
      isCorrect: false,
      results: [],
      mode: 'lesson',
      message: 'Chưa có chương trình để chấm. Bé hãy xếp khối và bấm Chạy nhé!',
    };
  }
  if (!programUsesPalette(program, palette)) {
    return {
      isCorrect: false,
      results: [],
      mode: 'lesson',
      message: 'Chương trình có khối không nằm trong bảng khối của bài.',
    };
  }
  const results = evaluateStageChecklistWithReports(
    config.checklist,
    config,
    program,
    collectPartReports(payload)
  );
  const isCorrect = results.length > 0 && results.every((r) => r.passed);
  return {
    isCorrect,
    results,
    mode: 'lesson',
    message: isCorrect
      ? 'Tuyệt vời! Bé đã hoàn thành đủ các mục của bài.'
      : 'Chưa đủ checklist hoàn thành. Bé hãy chạy thử chương trình và làm thêm các mục còn thiếu nhé!',
  };
}

export { STAGE_EVENT_OPS };

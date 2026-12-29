import {
  STAGE_BLOCK_DEFS,
  STAGE_KEYS,
  getColorZonesForConfig,
  getParamOptions,
  isStageEventOp,
  validateStageSpeech,
  type StageBlock,
  type StageConfig,
  type StageProgram,
  type StageSpriteInit,
} from './stageRegistry';

export interface StageParamIssue {
  spriteId: string;
  scriptId: string;
  blockId: string;
  message: string;
}

function validateOperand(
  operand: any,
  config: StageConfig | null | undefined,
  label: string,
  depth = 0
): string[] {
  if (depth > 5) return [`${label} lồng quá nhiều lớp`];
  if (operand === null || operand === undefined) return [`${label} chưa có giá trị`];
  if (typeof operand === 'number') {
    return Number.isFinite(operand) ? [] : [`${label} phải là số`];
  }
  if (typeof operand === 'string') {
    if (operand.trim() === '' || !Number.isFinite(Number(operand))) return [`${label} phải là số`];
    return [];
  }
  if (typeof operand !== 'object') return [`${label} không hợp lệ`];
  const vars = Array.isArray(config?.variables) ? config?.variables || [] : [];
  switch (operand.kind) {
    case 'number': {
      const n = Number(operand.value);
      if (!Number.isFinite(n)) return [`${label} phải là số`];
      if (Math.abs(n) > 100000 + 1e-6) return [`${label} quá lớn`];
      return [];
    }
    case 'variable':
      if (!operand.name || !vars.some((v) => v && v.name === operand.name)) {
        return [`${label}: biến "${operand.name || ''}" chưa có trong bài`];
      }
      return [];
    case 'random': {
      const lo = Number(operand.min);
      const hi = Number(operand.max);
      if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
        return [`${label}: số ngẫu nhiên cần "từ" và "đến" là số`];
      }
      const issues: string[] = [];
      if (lo > hi) issues.push(`${label}: số ngẫu nhiên "từ" phải nhỏ hơn hoặc bằng "đến"`);
      if (lo < -1000 || hi > 1000) issues.push(`${label}: số ngẫu nhiên phải từ -1000 đến 1000`);
      return issues;
    }
    case 'add':
    case 'sub':
      return [
        ...validateOperand(operand.left, config, label, depth + 1),
        ...validateOperand(operand.right, config, label, depth + 1),
      ];
    default:
      return [`${label} không hợp lệ`];
  }
}

function validateCondition(
  condition: any,
  config: StageConfig | null | undefined
): string[] {
  if (!condition || typeof condition !== 'object') return ['Điều kiện chưa được chọn'];
  switch (condition.kind) {
    case 'key_pressed':
      return STAGE_KEYS[condition.key] ? [] : ['Điều kiện: phím chưa hợp lệ'];
    case 'touching_sprite': {
      const sprites = config?.sprites || [];
      if (!condition.target || !sprites.some((s) => s && s.id === condition.target)) {
        return ['Điều kiện: nhân vật cần chạm không tồn tại'];
      }
      return [];
    }
    case 'touching_color': {
      const zones = getColorZonesForConfig(config);
      if (!condition.color || !zones.some((z) => z.id === condition.color)) {
        return ['Điều kiện: vùng màu cần chạm không tồn tại'];
      }
      return [];
    }
    case 'touching_edge':
      return [];
    case 'compare': {
      const issues: string[] = [];
      if (!['gt', 'lt', 'eq'].includes(condition.op)) {
        issues.push('Điều kiện: phép so sánh không hợp lệ');
      }
      issues.push(...validateOperand(condition.left, config, 'Điều kiện: vế trái'));
      issues.push(...validateOperand(condition.right, config, 'Điều kiện: vế phải'));
      return issues;
    }
    default:
      return ['Điều kiện không hợp lệ'];
  }
}

function validateNumberish(
  p: { name: string; label: string; min?: number; max?: number; allowExpression?: boolean },
  value: any,
  config: StageConfig | null | undefined
): string[] {
  if (p.allowExpression && value && typeof value === 'object') {
    return validateOperand(value, config, p.label);
  }
  const n = Number(value);
  if (value === null || value === undefined || value === '' || !Number.isFinite(n)) {
    return [`${p.label} phải là số`];
  }
  const issues: string[] = [];
  if (p.min !== undefined && n < p.min - 1e-6) issues.push(`${p.label} nhỏ nhất là ${p.min}`);
  if (p.max !== undefined && n > p.max + 1e-6) issues.push(`${p.label} lớn nhất là ${p.max}`);
  return issues;
}

export function validateStageBlockParams(
  block: StageBlock,
  config: StageConfig | null | undefined,
  sprite: StageSpriteInit | null | undefined
): string[] {
  const def = STAGE_BLOCK_DEFS[block.op];
  if (!def) return ['Khối không hợp lệ'];
  const params = block.params || {};
  const issues: string[] = [];

  for (const p of def.params) {
    const value = params[p.name];
    if (p.type === 'text') {
      if (block.op === 'looks_say_for' || block.op === 'looks_think_for' || block.op === 'control_end_game') {
        const err = validateStageSpeech(value);
        if (err) issues.push(err);
      } else if (p.name === 'message') {
        if (typeof value !== 'string' || !value.trim() || value.trim().length > 30) {
          issues.push('Tên tin phải từ 1 đến 30 ký tự');
        }
      } else if (p.maxLength && (typeof value !== 'string' || value.length > p.maxLength)) {
        issues.push(`${p.label} tối đa ${p.maxLength} ký tự`);
      }
    } else if (p.type === 'number') {
      issues.push(...validateNumberish(p, value, config));
    } else if (p.type === 'value') {
      if (value && typeof value === 'object') {
        issues.push(...validateOperand(value, config, p.label));
      } else {
        issues.push(...validateNumberish(p, value, config));
      }
    } else if (p.type === 'condition') {
      issues.push(...validateCondition(value, config));
    } else if (p.type === 'select') {
      const options = getParamOptions(p, config, sprite || undefined);
      if (p.list === 'variables' && options.length === 0) {
        issues.push(`${p.label}: bài chưa có biến nào`);
      } else if (options.length > 0 && !options.some((o) => o.value === value)) {
        issues.push(`${p.label} không hợp lệ`);
      }
    }
  }
  return issues;
}

function walkBlockIssues(
  blocks: StageBlock[] | undefined,
  spriteId: string,
  scriptId: string,
  config: StageConfig | null | undefined,
  sprite: StageSpriteInit | null | undefined,
  out: StageParamIssue[],
  depth: number
): void {
  const list = Array.isArray(blocks) ? blocks : [];
  list.forEach((block, index) => {
    if (!block || typeof block !== 'object') return;
    if (isStageEventOp(block.op)) {
      if (depth > 0) {
        out.push({
          spriteId,
          scriptId,
          blockId: block.id,
          message: 'Khối sự kiện chỉ được đặt ở đầu kịch bản, không lồng vào trong',
        });
      } else if (index > 0) {
        out.push({
          spriteId,
          scriptId,
          blockId: block.id,
          message: 'Mỗi kịch bản chỉ có một khối sự kiện ở đầu',
        });
      }
      return;
    }
    if (depth === 0 && index === 0) {
      out.push({
        spriteId,
        scriptId,
        blockId: block.id,
        message: 'Kịch bản phải bắt đầu bằng một khối sự kiện (Khi bấm...)',
      });
    }
    const messages = validateStageBlockParams(block, config, sprite);
    for (const message of messages) {
      out.push({ spriteId, scriptId, blockId: block.id, message });
    }
    walkBlockIssues(block.children, spriteId, scriptId, config, sprite, out, depth + 1);
    walkBlockIssues(block.elseChildren, spriteId, scriptId, config, sprite, out, depth + 1);
  });
}

export function collectStageProgramIssues(
  program: StageProgram | null | undefined,
  config: StageConfig | null | undefined
): StageParamIssue[] {
  const issues: StageParamIssue[] = [];
  if (!program || !Array.isArray(program.sprites)) return issues;
  for (const sprite of program.sprites) {
    if (!sprite) continue;
    const spriteLike: StageSpriteInit = {
      id: sprite.id,
      character: sprite.character || 'monkey',
      name: sprite.name || sprite.id,
      costumes: sprite.costumes,
      costume: sprite.costume,
    };
    for (const script of sprite.scripts || []) {
      if (!script) continue;
      walkBlockIssues(script.blocks, sprite.id, script.id, config, spriteLike, issues, 0);
    }
  }
  return issues;
}

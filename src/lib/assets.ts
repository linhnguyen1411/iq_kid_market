/**
 * src/lib/assets.ts
 *
 * Official Asset Registry & Character State Mapper for IQKids Scratch.
 * Backed directly by @ngochoinct/ui-builder (23 official Mascot poses).
 * Strict rules:
 * 1. Pixel-perfect rendering: image-rendering: pixelated.
 * 2. 23 Mascot WebP poses: cheer, run, back, celebrate, cry, think, idea, laptop, etc.
 * 3. Direction & movement mapping:
 *    - UP: 'back' pose (rear view)
 *    - DOWN / RIGHT: 'run' pose (or 'cheer' in idle)
 *    - LEFT: 'run' pose with scaleX(-1) flip
 *    - COLLISION / ERROR: 'cry' pose
 *    - CELEBRATE: 'celebrate' pose
 *    - HINT / IDEA: 'idea' pose
 */

import { MascotPose } from '@ngochoinct/ui-builder/react';

export type CharacterAction = 'walk-right' | 'walk-left' | 'walk-down' | 'walk-up' | 'celebrate';
export type CharacterDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type CharacterState = 'IDLE' | 'WALK' | 'CELEBRATE' | 'COLLISION' | 'THINK';

export interface CharacterFrame {
  id: string;
  category: 'mascot';
  action: CharacterAction;
  pose: MascotPose;
  url: string;
  width: number;
  height: number;
}

export const ANIMATION_FPS = 8;
export const FRAME_DURATION_MS = 1000 / ANIMATION_FPS; // 125ms
export const BOUNDING_BOX_WIDTH = 64;
export const BOUNDING_BOX_HEIGHT = 68;

/**
 * Base scale factor: fits neatly into the 32x32 px tile world
 * 64px * 0.9 ≈ 58px height (~1.8 tiles tall, standard RPG sprite proportions)
 */
export const CHARACTER_BASE_SCALE = 0.9;

// Base path for static web-served mascot assets
const ASSET_BASE_URL = '/assets/mascot';

/**
 * Convert Scratch angle (0=Up, 90=Right, 180=Down, 270=Left) to Direction enum
 */
export function degreesToDirection(deg: number): CharacterDirection {
  const norm = ((deg % 360) + 360) % 360;
  if (norm >= 45 && norm < 135) return 'RIGHT';
  if (norm >= 135 && norm < 225) return 'DOWN';
  if (norm >= 225 && norm < 315) return 'LEFT';
  return 'UP';
}

/**
 * Convert Direction to walk action key
 */
export function directionToWalkAction(dir: CharacterDirection): CharacterAction {
  switch (dir) {
    case 'UP':
      return 'walk-up';
    case 'DOWN':
      return 'walk-down';
    case 'LEFT':
      return 'walk-left';
    case 'RIGHT':
      return 'walk-right';
  }
}

/**
 * Map character runtime state to official @ngochoinct/ui-builder Mascot pose
 */
export function getMascotPoseForCharacter(
  state: CharacterState,
  direction: CharacterDirection,
  bubbleType?: 'say' | 'think' | 'error' | 'warning' | null
): MascotPose {
  if (bubbleType === 'error') return 'cry';
  if (bubbleType === 'warning') return 'surprise';
  if (bubbleType === 'think') return 'think';

  if (state === 'CELEBRATE') return 'celebrate';
  if (state === 'COLLISION') return 'cry';
  if (state === 'THINK') return 'think';

  if (state === 'WALK') {
    if (direction === 'UP') return 'back';
    return 'run';
  }

  // IDLE
  if (direction === 'UP') return 'back';
  return 'cheer';
}

/**
 * Legacy compatibility helper: retrieve character frame pointing to guaranteed official assets
 */
export function getCharacterFrame(
  _character: string = 'monkey',
  action: CharacterAction,
  _frameIndex: number = 0
): CharacterFrame {
  let pose: MascotPose = 'cheer';
  if (action === 'celebrate') pose = 'celebrate';
  else if (action === 'walk-up') pose = 'back';
  else if (action === 'walk-left' || action === 'walk-right' || action === 'walk-down') pose = 'run';

  return {
    id: pose,
    category: 'mascot',
    action,
    pose,
    url: `${ASSET_BASE_URL}/${pose}.webp`,
    width: 64,
    height: 64,
  };
}

export function getTotalFrameCount(): number {
  return 23;
}

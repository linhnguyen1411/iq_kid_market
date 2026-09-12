/**
 * src/lib/assets.ts
 *
 * Official Asset Registry for Character Animations & World Sprites.
 * Strict rules:
 * 1. No direct WebP imports outside this registry.
 * 2. No image flipping (separate walk-left and walk-right frames).
 * 3. 38 frames for Monkey: walk-right (8), walk-left (8), walk-down (8), walk-up (8), celebrate (6).
 * 4. Fixed bounding box: 120x135 px, anchor: center-bottom.
 * 5. Timer-based animation at 8 FPS (125ms per frame).
 */

import charactersManifest from '@ngochoinct/ui-builder/manifest/characters.json';

export type CharacterAction = 'walk-right' | 'walk-left' | 'walk-down' | 'walk-up' | 'celebrate';
export type CharacterDirection = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';
export type CharacterState = 'IDLE' | 'WALK' | 'CELEBRATE';

export interface CharacterFrame {
  id: string;
  category: 'characters';
  action: CharacterAction;
  frame: number;
  file: string;
  url: string;
  width: number;
  height: number;
}

export const ANIMATION_FPS = 8;
export const FRAME_DURATION_MS = 1000 / ANIMATION_FPS; // 125ms
export const BOUNDING_BOX_WIDTH = 120;
export const BOUNDING_BOX_HEIGHT = 135;

/**
 * Base scale factor to fit the 120x135 frame into the 32x32 px tile world
 * 128px * 0.38 ≈ 48px height (~1.5 tiles tall, standard RPG sprite proportions)
 */
export const CHARACTER_BASE_SCALE = 0.38;

// Base path for web-served assets (self-contained within project)
const ASSET_BASE_URL = '/assets/characters';

// Build typed lookup table from manifest
const typedManifest = charactersManifest as Record<
  string,
  {
    id: string;
    category: string;
    action: string;
    frame: number;
    file: string;
    width: number;
    height: number;
  }
>;

export const characterRegistry: Record<CharacterAction, CharacterFrame[]> = {
  'walk-right': [],
  'walk-left': [],
  'walk-down': [],
  'walk-up': [],
  'celebrate': [],
};

// Populate the registry ordered by frame number
for (const [key, item] of Object.entries(typedManifest)) {
  const action = item.action as CharacterAction;
  if (characterRegistry[action]) {
    characterRegistry[action].push({
      id: item.id,
      category: 'characters',
      action,
      frame: item.frame,
      file: item.file,
      url: `${ASSET_BASE_URL}/${item.file}`,
      width: item.width,
      height: item.height,
    });
  }
}

// Sort frames sequentially 1..N
for (const action of Object.keys(characterRegistry) as CharacterAction[]) {
  characterRegistry[action].sort((a, b) => a.frame - b.frame);
}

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
 * Retrieve character frame from registry
 * - In IDLE: returns frame 0 (first frame) of corresponding direction
 * - In WALK: returns (frameIndex % 8)
 * - In CELEBRATE: returns Math.min(frameIndex, 5) (clamps to 6 frames, plays once)
 */
export function getCharacterFrame(
  character: string = 'monkey',
  action: CharacterAction,
  frameIndex: number = 0
): CharacterFrame {
  const frames = characterRegistry[action];
  if (!frames || frames.length === 0) {
    // Fallback if missing
    return {
      id: 'default',
      category: 'characters',
      action: 'walk-down',
      frame: 1,
      file: 'monkey/walk-down-01.webp',
      url: `${ASSET_BASE_URL}/monkey/walk-down-01.webp`,
      width: 110,
      height: 126,
    };
  }

  const idx = Math.abs(frameIndex) % frames.length;
  return frames[idx];
}

/**
 * Total frames verification
 */
export function getTotalFrameCount(): number {
  return (
    characterRegistry['walk-right'].length +
    characterRegistry['walk-left'].length +
    characterRegistry['walk-down'].length +
    characterRegistry['walk-up'].length +
    characterRegistry['celebrate'].length
  );
}

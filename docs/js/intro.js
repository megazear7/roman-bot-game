import M from './asset-manifest.js';
import { LEVELS, W, screenAt } from './screens.js';

export const INTRO_GEAR_X = 279;
export const INTRO_BACKGROUND_SCREEN = {
  ...screenAt(LEVELS.rome, 2),
  background: M.backgrounds['rome-3'],
};
export const INTRO_IMPACT_X = 190;

// The street at the foot of the painted steps runs across the whole scene.
const GROUND_Y = INTRO_BACKGROUND_SCREEN.solids.at(-1).top;
const WALK_SPEED = 185;
const HERO_START_X = W / 2 - 136;

const SCENE = [
  { phase: 'family', seconds: 1.15, reduced: 0.9 },
  { phase: 'approach', seconds: 1.55, reduced: 1.2 },
  { phase: 'fall', seconds: 0.48, reduced: 0.45 },
  { phase: 'abduction', seconds: 4.75, reduced: 2.4 },
  { phase: 'rise', seconds: 0.72, reduced: 0.55 },
];
export const INTRO_FADE = 0.45;

export function createIntro(story) {
  return { x: HERO_START_X, y: GROUND_Y, dir: 1, phase: SCENE[0].phase, elapsed: 0, progress: 0, story };
}

export function introSceneVisible(intro) {
  return !!intro && intro.phase !== 'arrival';
}

export function introAllowsMovement(intro) {
  return intro.phase === 'gear' || intro.phase === 'exit';
}

export function updateIntro(intro, dt, moveX, reducedMotion) {
  intro.elapsed += dt;
  const scene = SCENE.findIndex(({ phase }) => phase === intro.phase);
  if (scene >= 0) {
    const duration = reducedMotion ? SCENE[scene].reduced : SCENE[scene].seconds;
    intro.progress = Math.min(1, intro.progress + dt / duration);
    if (intro.phase === 'approach') {
      const travel = reducedMotion ? 1 : intro.progress;
      intro.x = HERO_START_X + (INTRO_IMPACT_X - HERO_START_X) * travel;
    }
    if (intro.progress === 1) {
      intro.phase = SCENE[scene + 1]?.phase ?? 'story';
      intro.elapsed = intro.progress = 0;
      if (intro.phase === 'story') return 'story';
    }
  } else if (introAllowsMovement(intro)) {
    intro.walking = Math.abs(moveX) > .05;
    intro.x = Math.max(0, intro.x + moveX * WALK_SPEED * dt);
    if (moveX) intro.dir = Math.sign(moveX);
    if (intro.phase === 'gear' && Math.abs(intro.x - INTRO_GEAR_X) <= 24) {
      intro.phase = 'exit';
      intro.elapsed = 0;
    }
    if (intro.phase === 'exit' && intro.x >= W) {
      intro.phase = 'depart';
      intro.elapsed = 0;
    }
  } else if (intro.phase === 'depart') {
    if (reducedMotion || intro.elapsed >= INTRO_FADE) {
      intro.phase = 'arrival';
      intro.elapsed = 0;
    } else {
      intro.x += WALK_SPEED * dt;
    }
  } else if (intro.phase === 'arrival' && (reducedMotion || intro.elapsed >= INTRO_FADE)) {
    return 'done';
  }
}

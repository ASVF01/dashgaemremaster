export const LESSON_DURATION = 2.5;
export const TUTORIAL_LESSONS = [
  { x: 0, title: 'THIS IS YOU', body: 'Move with {left} / {right}. Keep heading right!', action: 'right', target: 'player' },
  { x: 900, title: 'UP YOU GO', body: 'Hold {jump} to jump higher. Climb those ledges!', action: 'jump', target: 'ledge', tx: 1160, ty: 1630 },
  { x: 2180, title: 'KEEP YOUR HEAD DOWN', body: 'Hold {slide} on the ground to slide under here.', action: 'slide', target: 'ledge', tx: 2520, ty: 1280 },
  { x: 3220, title: 'HEADS, NOT SIDES', body: 'Jump with {jump}, then land on their head to stomp.', action: 'jump', target: 'enemy', tx: 3520, ty: 1225 },
  { x: 4220, title: 'SEND IT BACK', body: 'Press {parry} just as a shot hits you. Parry it back!', action: 'parry', target: 'enemy', tx: 4700, ty: 1115 },
  { x: 5280, title: 'TAKE THE PLUNGE', body: 'Hold {slide} in the air to dive straight down.', action: 'slide', target: 'player' },
  { x: 6280, title: 'GOTTA GO FAST', body: 'Build speed, then hold {dash} to burst forward.', action: 'dash', target: 'player' },
  { x: 7580, title: 'MIX IT UP', body: 'Jump, slide, parry, dash. You know the drill now.', action: 'dash', target: 'player' },
  { x: 8640, title: 'THERE IT IS', body: 'Climb the last steps and reach that flag!', action: 'jump', target: 'flag', tx: 9050, ty: 1120 },
] as const;
export function lessonAt(x: number, seen: ReadonlySet<number>): number {
  // Skip older zones crossed at high speed; never queue stale offscreen lessons.
  for (let i = TUTORIAL_LESSONS.length - 1; i >= 0; i--) {
    if (x >= TUTORIAL_LESSONS[i].x && !seen.has(i)) return i;
  }
  return -1;
}
export function lessonBeat(elapsed: number) {
  if (elapsed >= LESSON_DURATION) return { scale: 1, mix: 0, iris: 0, done: true };
  const close = Math.min(1, Math.max(0, elapsed / .3));
  const open = Math.min(1, Math.max(0, (elapsed - 2.1) / .4));
  return { scale: elapsed < .3 ? 1 - close : elapsed < 2.1 ? 0 : open,
    mix: close * (1 - open), iris: close * (1 - open), done: elapsed >= LESSON_DURATION };
}

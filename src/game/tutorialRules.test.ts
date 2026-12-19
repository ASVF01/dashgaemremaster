import { describe, expect, it } from 'vitest';
import { lessonAt, lessonBeat, TUTORIAL_LESSONS } from './tutorialRules';
import { buildLevel } from './level';
describe('tutorial cinematic rules', () => {
  it('slows then fully freezes and resumes automatically at 2.5 seconds', () => {
    expect(lessonBeat(0).scale).toBe(1);
    expect(lessonBeat(.15).scale).toBeCloseTo(.5);
    expect(lessonBeat(.3).scale).toBe(0);
    expect(lessonBeat(2).scale).toBe(0);
    expect(lessonBeat(2.3).scale).toBeCloseTo(.5);
    expect(lessonBeat(2.5)).toMatchObject({ scale: 1, mix: 0, done: true });
  });
  it('runs once per zone per attempt and again on a new run', () => {
    const seen = new Set<number>();
    expect(lessonAt(0, seen)).toBe(0);
    seen.add(0); expect(lessonAt(100, seen)).toBe(-1);
    expect(lessonAt(900, seen)).toBe(1);
    expect(lessonAt(0, new Set())).toBe(0);
  });
  it('has a genuinely elevated route with jumpable consecutive steps', () => {
    const level = buildLevel('tutorial');
    expect(level.height).toBeGreaterThan(720);
    expect(level.spawn.y - level.goal.y).toBeGreaterThan(500);
    const steps = level.platforms.filter(p => p.x >= 1100 && p.x <= 2000);
    expect(steps.length).toBeGreaterThanOrEqual(5);
    for (let i = 1; i < steps.length; i++) expect(Math.abs(steps[i].y - steps[i-1].y)).toBeLessThanOrEqual(120);
    expect(TUTORIAL_LESSONS).toHaveLength(9);
  });
});

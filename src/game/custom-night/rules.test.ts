import { describe, expect, it } from 'vitest';
import { clampAggression, initialAggression, portraitTier, usesEcho, musicGains } from './rules';
describe('Custom Night setup rules', () => {
  it('starts every threat inactive', () => expect(Object.values(initialAggression()).every(n => n === 0)).toBe(true));
  it('allows only aggression 0 to 35', () => { expect(clampAggression(-1)).toBe(0); expect(clampAggression(36)).toBe(35); expect(clampAggression(21)).toBe(21); });
  it('uses neutral portraits from 6 through 15', () => { expect(portraitTier(5)).toBe(1); expect(portraitTier(6)).toBe(2); expect(portraitTier(9)).toBe(2); expect(portraitTier(15)).toBe(2); });
  it('switches remaining portrait stages at 0, 16 and 21', () => { expect(portraitTier(0)).toBe(0); expect(portraitTier(1)).toBe(1); expect(portraitTier(16)).toBe(3); expect(portraitTier(20)).toBe(3); expect(portraitTier(21)).toBe(4); expect(portraitTier(35)).toBe(4); });
  it('selects echo when any threat reaches 21 and normal when all return to 20', () => { const levels = initialAggression(); levels.louie = 20; expect(usesEcho(levels)).toBe(false); levels.louie = 21; expect(usesEcho(levels)).toBe(true); levels.louie = 20; expect(usesEcho(levels)).toBe(false); });
  it('makes exactly one stem audible and honors mute and volume', () => { expect(musicGains(false, false, 1)).toEqual([.5, 0]); expect(musicGains(true, false, 1)).toEqual([0, .5]); expect(musicGains(true, true, 1)).toEqual([0, 0]); expect(musicGains(false, false, .4)).toEqual([.2, 0]); });
});

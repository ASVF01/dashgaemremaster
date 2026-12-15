import { describe, expect, it } from 'vitest';
import { anydroidPortraits, billyPortraits, mataPortraits, nicolePortraits, placeholderPortraits, portraitsFor } from './portraits';

describe('Custom Night portraits', () => {
  it('uses each main threat’s supplied five-stage artwork', () => {
    expect(portraitsFor('nicole')).toBe(nicolePortraits);
    expect(portraitsFor('kid')).toBe(billyPortraits);
    expect(portraitsFor('anb')).toBe(anydroidPortraits);
    expect(portraitsFor('mata')).toBe(mataPortraits);
    for (const portraits of [nicolePortraits, billyPortraits, anydroidPortraits, mataPortraits]) {
      expect(portraits).toHaveLength(5);
      expect(new Set(portraits).size).toBe(5);
    }
  });

  it('keeps placeholders on characters without supplied portraits', () => {
    expect(portraitsFor('jane')).toBe(placeholderPortraits);
    expect(portraitsFor('louie')).toBe(placeholderPortraits);
  });
});

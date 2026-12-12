import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useMenuMusic } from './useMenuMusic';
vi.mock('@/game/bgm', () => ({ isBgmMuted: () => false, subscribeBgmMuted: () => () => {} }));
vi.mock('@/game/settings', () => ({ useSettings: () => [{ bgmVolume: .8 }] }));
afterEach(() => vi.unstubAllGlobals());
it('starts both stems together, switches only gains, and releases both on exit', async () => {
  const sources: any[] = [], gains: any[] = [];
  const close = vi.fn(async () => {});
  let decoded = 0;
  class Context {
    currentTime = 10; destination = {}; close = close; resume = vi.fn(async () => {});
    createGain() { const g = { gain: { value: 0, setValueAtTime: vi.fn(function(value: number) { this.value = value; }) }, connect: vi.fn(), disconnect: vi.fn() }; gains.push(g); return g; }
    decodeAudioData = vi.fn(async () => ({ duration: decoded++ === 0 ? 88 : 88.2 }));
    createBufferSource() { const s = { buffer: null, loop: false, loopStart: 0, loopEnd: 0, start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() }; sources.push(s); return s; }
  }
  vi.stubGlobal('AudioContext', Context);
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })));
  const { result, rerender, unmount } = renderHook(({ echo }) => useMenuMusic(echo), { initialProps: { echo: false } });
  await waitFor(() => expect(result.current).toBe('ready'));
  expect(sources).toHaveLength(2);
  sources.forEach(s => { expect(s.start).toHaveBeenCalledWith(10.06); expect(s.loop).toBe(true); expect(s.loopEnd).toBe(88); });
  expect(gains.map(g => g.gain.value)).toEqual([.4, 0]);
  act(() => rerender({ echo: true }));
  expect(gains.map(g => g.gain.value)).toEqual([0, .4]);
  sources.forEach(s => expect(s.start).toHaveBeenCalledOnce());
  unmount();
  sources.forEach(s => { expect(s.stop).toHaveBeenCalledOnce(); expect(s.disconnect).toHaveBeenCalledOnce(); });
  expect(close).toHaveBeenCalledOnce();
});

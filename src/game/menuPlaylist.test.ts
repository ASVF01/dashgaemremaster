import { describe, expect, it, vi } from 'vitest';
import { MENU_PLAYLIST, MenuRotation, shuffleMenuTracks } from './menuPlaylist';

function fixture(decodeOverride?: (src: string) => Promise<AudioBuffer>) {
  const sources: any[] = [];
  const context = {
    currentTime: 10,
    createBufferSource: () => {
      const source = { connect: vi.fn(), disconnect: vi.fn(), start: vi.fn(), stop: vi.fn(), onended: null };
      sources.push(source);
      return source;
    },
    createGain: () => ({ connect: vi.fn(), disconnect: vi.fn(), gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() } }),
  } as unknown as AudioContext;
  const decode = vi.fn(decodeOverride ?? (async (src: string) => ({ duration: src === 'map1' ? 8 : 5 } as AudioBuffer)));
  const rotation = new MenuRotation(context, {} as AudioNode, [{ src: 'map1' }, { src: 'map2' }, { src: 'other' }], decode, () => 0);
  return { rotation, decode, sources, context };
}

describe('main menu playlist', () => {
  it('starts with Map 1 and includes all five supplied OSTs', () => {
    expect(MENU_PLAYLIST.map(t => t.id)).toEqual(['map1', 'map2', 'dream-needles', 'star-vanisher-menu', 'shadows-evening', 'map5-menu']);
    expect(new Set(MENU_PLAYLIST.map(t => t.src)).size).toBe(6);
  });
  it('shuffles the whole pool without immediate repeats across bags', () => {
    const first = shuffleMenuTracks(6, 1, () => 0);
    const second = shuffleMenuTracks(6, first.at(-1)!, () => 0.9);
    expect([...first].sort()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(first[0]).not.toBe(1);
    expect(second[0]).not.toBe(first.at(-1));
    expect(second).not.toEqual(first);
  });
  it('plays each track exactly twice and pre-arms the next at the same boundary', async () => {
    const { rotation, sources, decode, context } = fixture();
    rotation.start();
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(decode.mock.calls[0][0]).toBe('map1');
    expect(sources[0].loop).toBe(true);
    expect(sources[0].stop).toHaveBeenCalledWith(26.02);
    expect(sources[1].start).toHaveBeenCalledWith(26.02);
    expect(sources[1].stop.mock.calls[0][0]).toBeCloseTo(36.02);
    Object.defineProperty(context, 'currentTime', { value: 26.02, writable: true });
    sources[0].onended();
    await vi.waitFor(() => expect(sources).toHaveLength(3));
    expect(sources[2].start.mock.calls[0][0]).toBeCloseTo(36.02);
    expect(sources[0].disconnect).toHaveBeenCalled();
    rotation.stop();
  });
  it('does not restart on repeated menu starts', async () => {
    const { rotation, sources, decode } = fixture();
    rotation.start();
    rotation.start();
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(decode.mock.calls.filter(([src]) => src === 'map1')).toHaveLength(1);
    rotation.stop();
  });
  it('stops both audible and queued sources and never rearms on exit', async () => {
    const { rotation, sources, context } = fixture();
    rotation.start();
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    rotation.stop();
    for (const source of sources) {
      expect(source.stop).toHaveBeenLastCalledWith(context.currentTime);
      expect(source.disconnect).toHaveBeenCalled();
      source.onended();
    }
    expect(sources).toHaveLength(2);
  });
  it('cannot start a late download after exit', async () => {
    let resolve!: (buffer: AudioBuffer) => void;
    const { rotation, sources } = fixture(() => new Promise(r => { resolve = r; }));
    rotation.start();
    rotation.stop();
    resolve({ duration: 8 } as AudioBuffer);
    await Promise.resolve();
    await Promise.resolve();
    expect(sources).toHaveLength(0);
  });
  it('recovers if the following download finishes after its predecessor ends', async () => {
    let finish!: (buffer: AudioBuffer) => void;
    let calls = 0;
    const { rotation, sources, context } = fixture(async () => {
      if (++calls === 2) return new Promise(r => { finish = r; });
      return { duration: 8 } as AudioBuffer;
    });
    rotation.start();
    await vi.waitFor(() => expect(calls).toBe(2));
    Object.defineProperty(context, 'currentTime', { value: 30, writable: true });
    sources[0].onended();
    finish({ duration: 8 } as AudioBuffer);
    await vi.waitFor(() => expect(sources).toHaveLength(3));
    expect(sources[2].start.mock.calls[0][0]).toBeCloseTo(46.02);
    rotation.stop();
  });
  it('skips an unavailable uploaded track and keeps playing', async () => {
    const { rotation, sources, decode } = fixture(async src => {
      if (src === 'map2') throw new Error('unavailable');
      return { duration: 8 } as AudioBuffer;
    });
    rotation.start();
    await vi.waitFor(() => expect(sources).toHaveLength(2));
    expect(decode.mock.calls.map(([src]) => src)).toEqual(['map1', 'map2', 'other']);
    rotation.stop();
  });
});
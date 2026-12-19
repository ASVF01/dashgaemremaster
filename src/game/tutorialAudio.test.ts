import { describe, expect, it, vi } from 'vitest';
import { TutorialAudio } from './tutorialAudio';
describe('synchronized tutorial music', () => {
  it('starts both stems on one clock, switches gains without restart and stops both', () => {
    const sources: any[] = [], gains: any[] = [];
    const context = { currentTime: 8, createBufferSource: () => {
      const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn(), disconnect: vi.fn() };
      sources.push(source); return source;
    }, createGain: () => {
      const gain = { gain: { value: 0, setTargetAtTime: vi.fn() }, connect: vi.fn(), disconnect: vi.fn() };
      gains.push(gain); return gain;
    } } as unknown as AudioContext;
    const audio = new TutorialAudio(context, {} as GainNode, [{ duration: 65 }, { duration: 65.2 }] as AudioBuffer[]);
    expect(sources[0].start).toHaveBeenCalledWith(8.03);
    expect(sources[1].start).toHaveBeenCalledWith(8.03);
    expect(sources.map(s => s.loopEnd)).toEqual([65, 65]);
    audio.mix(1);
    expect(gains[0].gain.setTargetAtTime).toHaveBeenLastCalledWith(0, 8, .025);
    expect(gains[1].gain.setTargetAtTime).toHaveBeenLastCalledWith(1, 8, .025);
    audio.mix(0);
    expect(sources[0].start).toHaveBeenCalledTimes(1);
    expect(sources[1].start).toHaveBeenCalledTimes(1);
    audio.stop();
    for (const source of sources) expect(source.stop).toHaveBeenCalledOnce();
  });
});
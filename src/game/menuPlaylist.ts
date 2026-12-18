import map1 from '@/assets/audio/bgm_map1.mp3';
import map2 from '@/assets/audio/menu-map2.mp3.asset.json';
import needles from '@/assets/audio/dream-on-needles.mp3.asset.json';
import star from '@/assets/audio/star-vanisher-menu.mp3.asset.json';
import shadow from '@/assets/audio/shadows-evening.mp3.asset.json';
import map5 from '@/assets/audio/menu-map5.mp3.asset.json';

export const MENU_PLAYLIST = [
  { id: 'map1', title: 'Map 1', src: map1 },
  { id: 'map2', title: 'Map 2', src: map2.url },
  { id: 'dream-needles', title: 'Dream On Needles (Flyyy! Hero)', src: needles.url },
  { id: 'star-vanisher-menu', title: 'Star Vanisher...!!', src: star.url },
  { id: 'shadows-evening', title: "Shadow's Evening (Flyyy! Hero)", src: shadow.url },
  { id: 'map5-menu', title: 'Map 5 (menu mix)', src: map5.url },
];

// Shuffle bags play every track before repeating; Map 1 leads the first bag.
export function shuffleMenuTracks(count: number, previous: number, random = Math.random): number[] {
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (order.length > 1 && order[0] === previous) [order[0], order[1]] = [order[1], order[0]];
  return order;
}

type Scheduled = { source: AudioBufferSourceNode; gain: GainNode; end: number };

// Native loop + audio-clock stop gives exactly two complete plays, even in a hidden tab.
// The following track is decoded and scheduled while the current track is playing.
export class MenuRotation {
  private stopped = false;
  private started = false;
  private order: number[];
  private previous = 0;
  private sources = new Set<Scheduled>();

  constructor(
    private context: AudioContext,
    private destination: AudioNode,
    private tracks: readonly { src: string }[],
    private decode: (src: string) => Promise<AudioBuffer>,
    private random = Math.random,
  ) {
    this.order = shuffleMenuTracks(tracks.length, 0, random).filter(i => i !== 0);
  }

  start() {
    if (this.started || this.stopped || !this.tracks.length) return;
    this.started = true;
    void this.schedule(0, this.context.currentTime + 0.02).then(first => {
      if (first) void this.prepareNext(first.end);
    }).catch(() => this.stop());
  }

  private nextIndex() {
    if (!this.order.length) this.order = shuffleMenuTracks(this.tracks.length, this.previous, this.random);
    const index = this.order.shift()!;
    this.previous = index;
    return index;
  }

  private async prepareNext(when: number) {
    // Skip an unavailable file without letting one bad download kill the playlist.
    for (let attempt = 0; attempt < this.tracks.length && !this.stopped; attempt++) {
      try {
        const scheduled = await this.schedule(this.nextIndex(), when);
        // A slow download may finish after its predecessor has already ended.
        if (scheduled && this.sources.size === 1) void this.prepareNext(scheduled.end);
        return;
      } catch { /* try another track */ }
    }
  }

  private async schedule(index: number, when: number): Promise<Scheduled | null> {
    const buffer = await this.decode(this.tracks[index].src);
    if (this.stopped) return null;
    const start = Math.max(when, this.context.currentTime + 0.02);
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = buffer;
    source.loop = true;
    source.loopStart = 0;
    source.loopEnd = buffer.duration;
    source.connect(gain);
    gain.connect(this.destination);
    const scheduled = { source, gain, end: start + buffer.duration * 2 };
    this.sources.add(scheduled);
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      this.sources.delete(scheduled);
      // The next track is already armed. Prepare the one AFTER it now.
      if (!this.stopped) {
        const next = [...this.sources].find(s => s.end > scheduled.end);
        if (next) void this.prepareNext(next.end);
      }
    };
    source.start(start);
    source.stop(scheduled.end);
    return scheduled;
  }

  stop(fade = 0) {
    this.stopped = true;
    for (const { source, gain } of this.sources) {
      source.onended = () => { source.disconnect(); gain.disconnect(); };
      const now = this.context.currentTime;
      if (fade > 0) {
        gain.gain.setValueAtTime(gain.gain.value, now);
        gain.gain.linearRampToValueAtTime(0, now + fade);
      }
      try { source.stop(now + fade); } catch { /* already ended */ }
      if (!fade) { source.disconnect(); gain.disconnect(); }
    }
    this.sources.clear();
  }
}
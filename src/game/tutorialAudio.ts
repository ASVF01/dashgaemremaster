/** Both sources live on the shared BGM context/master, so mute and pause apply to both. */
export class TutorialAudio {
  sources: AudioBufferSourceNode[] = [];
  gains: GainNode[] = [];
  constructor(private context: AudioContext, master: GainNode, buffers: AudioBuffer[]) {
    const start = context.currentTime + .03;
    const end = Math.min(...buffers.map(b => b.duration));
    buffers.forEach((buffer, i) => {
      const source = context.createBufferSource(); const gain = context.createGain();
      source.buffer = buffer; source.loop = true; source.loopStart = 0; source.loopEnd = end;
      gain.gain.value = i === 0 ? 1 : 0;
      source.connect(gain); gain.connect(master); source.start(start);
      this.sources.push(source); this.gains.push(gain);
    });
  }
  mix(value: number) {
    const v = this.gains.length === 1 ? 0 : Math.max(0, Math.min(1, value));
    this.gains.forEach((gain, i) => gain.gain.setTargetAtTime(i === 0 ? 1-v : v, this.context.currentTime, .025));
  }
  stop() {
    this.sources.forEach(s => { try { s.stop(); } catch { /* already stopped */ } s.disconnect(); });
    this.gains.forEach(g => g.disconnect());
  }
}

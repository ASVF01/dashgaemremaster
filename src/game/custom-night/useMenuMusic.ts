import { useEffect, useRef, useState } from 'react';
import { isBgmMuted, subscribeBgmMuted } from '@/game/bgm';
import { useSettings } from '@/game/settings';
import normalTrack from '@/assets/custom-night/bgm_series_boss_map.mp3.asset.json';
import echoTrack from '@/assets/custom-night/seriesbossmapbutitecho.m4a.asset.json';
import { musicGains } from './rules';

export function useMenuMusic(echo: boolean) {
  const [settings] = useSettings();
  const live = useRef({ echo, volume: settings.bgmVolume });
  live.current = { echo, volume: settings.bgmVolume };
  const syncRef = useRef<(() => void) | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  useEffect(() => {
    const context = new AudioContext();
    const gains = [context.createGain(), context.createGain()];
    gains.forEach(g => g.connect(context.destination));
    const sources: AudioBufferSourceNode[] = [];
    let disposed = false;
    const abort = new AbortController();
    const sync = () => {
      const values = musicGains(live.current.echo, isBgmMuted(), live.current.volume);
      gains.forEach((g, i) => g.gain.setValueAtTime(values[i], context.currentTime));
    };
    syncRef.current = sync; sync();
    const resume = () => { if (!disposed) void context.resume().catch(() => {}); };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
    resume();
    const unsubscribe = subscribeBgmMuted(sync);
    void Promise.all([normalTrack, echoTrack].map(async track => {
      const response = await fetch(track.url, { signal: abort.signal });
      if (!response.ok) throw new Error('Menu music unavailable');
      return context.decodeAudioData(await response.arrayBuffer());
    })).then(buffers => {
      if (disposed) return;
      // Same loop interval: discard the echo export's extra tail, not its musical tempo.
      const loopEnd = Math.min(...buffers.map(b => b.duration));
      const start = context.currentTime + 0.06;
      buffers.forEach((buffer, i) => {
        const source = context.createBufferSource();
        source.buffer = buffer; source.loop = true; source.loopStart = 0; source.loopEnd = loopEnd;
        source.connect(gains[i]); sources.push(source); source.start(start);
      });
      setStatus('ready'); resume();
    }).catch(() => { if (!disposed) setStatus('error'); });
    return () => {
      disposed = true; abort.abort(); unsubscribe(); syncRef.current = null;
      window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume);
      sources.forEach(s => { s.stop(); s.disconnect(); }); gains.forEach(g => g.disconnect());
      void context.close().catch(() => {});
    };
  }, []);
  useEffect(() => { syncRef.current?.(); }, [echo, settings.bgmVolume]);
  return status;
}

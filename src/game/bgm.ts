// Background music with seamless WebAudio crossfade looping.
// Decodes each track to an AudioBuffer once, then schedules overlapping
// source nodes with an equal-power crossfade at the loop point so there's
// no click/gap on loop.
import bgmJustRunBro from "@/assets/audio/bgm_just_run_bro_ts.wav";
import { MENU_PLAYLIST, MenuRotation } from '@/game/menuPlaylist';
import bgmChampionPlay from "@/assets/audio/bgm_champion_play.mp3";
import bgmChampionDuel2 from "@/assets/audio/bgm_champion_duel2.mp3";
import bgmChaseWind from "@/assets/audio/Flying_Lights_of_the_Wind.ogg";
import { TutorialAudio } from "./tutorialAudio";
import tutorialSpotlight from "@/assets/audio/tutorial-spotlight.m4a.asset.json";
import bgmTutorial from "@/assets/audio/bgm_tutorial.mp3";
import bgmStarman from "@/assets/audio/bgm_starman.mp3";
import bgmMarathonStarman from "@/assets/audio/bgm_marathon_starman.mp3";
import bgmSomSom from "@/assets/audio/a_lil_som_som.mp3";
import bgmMap1 from "@/assets/audio/bgm_map1.mp3";
import bgmBlackKnife from "@/assets/audio/black_knife.mp3";
import bgmChaseIntro from "@/assets/audio/BP.ogg";
import bgmMayhemAsset from "@/assets/audio/Level_Select_2.ogg.asset.json";
import bgmInsomniaBluesAsset from "@/assets/audio/insomnia-blues.ogg.asset.json";
import bgmLoudVisitorAsset from "@/assets/audio/loud-visitor.mp3.asset.json";
import bgmEvilYouAsset from "@/assets/evil-chase/yorick_resting_place.mp3.asset.json";
import type { LevelId } from "@/game/level";

const bgmMayhem = bgmMayhemAsset.url;
const bgmMayhemMain = bgmInsomniaBluesAsset.url;

// Tutorial keeps its own original track. Champion play is the default for
// the rest, with chase getting the duel theme and just-run-bro its vibes.
const TRACKS: Partial<Record<LevelId, string>> = {
  tutorial: bgmTutorial,
  "scribble-1": bgmChampionPlay,
  "scribble-2": bgmChampionPlay,
  "scribble-3": bgmChampionPlay,
  "speed-test": bgmMap1,
  chase: bgmChaseWind,
  "just-run-bro": bgmJustRunBro,
  "evil-you": bgmEvilYouAsset.url,
  "roaring-knight": bgmBlackKnife,
  heartbreaker: bgmBlackKnife,
  // Post-boss act: Loud Visitor.
  "aftermath-1": bgmLoudVisitorAsset.url,
  "aftermath-2": bgmLoudVisitorAsset.url,
  "aftermath-3": bgmLoudVisitorAsset.url,
};

// Per-track loudness boosts (multiplied on top of the normal envelope).
const TRACK_GAIN: Partial<Record<string, number>> = {
  [bgmChaseWind]: 1.4,
};

// Crossfade length in seconds for the seamless LOOP point inside one track.
// Short enough to be inaudible, long enough to mask the loop seam.
const CROSSFADE = 0.12;
// Longer crossfade used when switching BETWEEN different tracks (level
// transitions). Long enough to feel musical, short enough to feel snappy.
const TRACK_FADE = 0.35;

// INVBOI cheat tracks get a darker, slower mix: speed -15%, pitch -25%,
// plus a heavy low-pass so it sounds like it's playing through a wall.
// playbackRate handles the speed; detune adds the remaining pitch drop.
// This treatment is MAYHEM-only — normal platformer levels keep the
// original INVBOI mix.
const INVBOI_TRACKS = new Set([bgmStarman, bgmMarathonStarman, bgmSomSom]);
const INVBOI_RATE = 0.85;
const INVBOI_DETUNE = -216; // cents; 0.85 * 2^(-216/1200) ≈ 0.75 (pitch -25%)
const INVBOI_MUFFLE = 420; // Hz low-pass cutoff — super muffled
let mayhemMix = false;
// Called by the app shell when entering/leaving MAYHEM so the INVBOI
// treatment only applies there.
export function setMayhemMix(v: boolean) { mayhemMix = v; }

let ctx: AudioContext | null = null;
let masterGain: GainNode | null = null;
let lowpass: BiquadFilterNode | null = null;
let muted = false;
let volume = 0.35;
// Multiplier applied on top of `volume` when the level has ended (duck).
let endDuck = 1;

const bufferCache = new Map<string, AudioBuffer>();
const decodingCache = new Map<string, Promise<AudioBuffer>>();

// State of the currently-playing track
type Playing = {
  src: string;
  buffer: AudioBuffer;
  // The currently-audible source and its envelope gain
  source: AudioBufferSourceNode;
  gain: GainNode;
  // The next scheduled source for the crossfade (created ahead of time)
  nextSource: AudioBufferSourceNode | null;
  nextGain: GainNode | null;
  // ctx.currentTime at which the current source started playing (in track time = 0)
  startedAt: number;
  // The next scheduled loop boundary (ctx.currentTime when next source begins)
  nextLoopAt: number;
  rafId: number | null;
  stopped: boolean;
  // playbackRate/detune applied to the source (used to sync visual timers)
  rate: number;
  detune: number;
  // Per-track loudness multiplier (kept across loop re-arms)
  gainScale: number;
};

let playing: Playing | null = null;
let playRequestId = 0;
let menuRotation: MenuRotation | null = null;
let tutorialAudio: TutorialAudio | null = null;
let tutorialRequested = false;
let tutorialMix = 0;
export function setTutorialMix(value: number) { tutorialMix = value; tutorialAudio?.mix(value); }

function stopMenuRotation(fade = 0) {
  menuRotation?.stop(fade);
  menuRotation = null;
}

// THE CHASE keeps its main track when INVBOI activates. The INVBOI theme is
// mixed underneath as a deliberately quiet, bit-crushed secondary layer.
let chaseInvboiLayer: { source: AudioBufferSourceNode; gain: GainNode; startedAt: number; rate: number } | null = null;
let crushedStarmanBuffer: AudioBuffer | null = null;

function stopChaseInvboiLayer() {
  const layer = chaseInvboiLayer;
  chaseInvboiLayer = null;
  if (!layer) return;
  try { layer.source.stop(); } catch { /* already stopped */ }
}

function bitCrushBuffer(c: AudioContext, input: AudioBuffer, bits = 6, holdSamples = 5) {
  if (crushedStarmanBuffer) return crushedStarmanBuffer;
  const output = c.createBuffer(input.numberOfChannels, input.length, input.sampleRate);
  const levels = 2 ** (bits - 1);
  for (let channel = 0; channel < input.numberOfChannels; channel++) {
    const source = input.getChannelData(channel);
    const target = output.getChannelData(channel);
    let held = 0;
    for (let i = 0; i < source.length; i++) {
      if (i % holdSamples === 0) held = Math.round(source[i] * levels) / levels;
      target[i] = held;
    }
  }
  crushedStarmanBuffer = output;
  return output;
}

// "Open" lowpass cutoff — effectively bypasses filtering.
const LP_OPEN = 20000;
// Cutoff used when the level ends — ~50% perceived openness.
const LP_END = 480;

function ac(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    masterGain = ctx.createGain();
    masterGain.gain.value = muted ? 0 : volume * endDuck;
    lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = LP_OPEN;
    lowpass.Q.value = 0.7;
    masterGain.connect(lowpass);
    lowpass.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

async function loadBuffer(src: string): Promise<AudioBuffer> {
  const cached = bufferCache.get(src);
  if (cached) return cached;
  const inflight = decodingCache.get(src);
  if (inflight) return inflight;
  const c = ac();
  if (!c) throw new Error("no AudioContext");
  const p = (async () => {
    const res = await fetch(src);
    const arr = await res.arrayBuffer();
    const buf = await c.decodeAudioData(arr);
    bufferCache.set(src, buf);
    return buf;
  })();
  decodingCache.set(src, p);
  p.then(() => decodingCache.delete(src), () => decodingCache.delete(src));
  return p;
}

// Schedule a source to start at `when` (ctx time), playing `buffer` from offset 0,
// fading in over CROSSFADE. Returns the source + its gain node.
function scheduleSource(
  c: AudioContext,
  buffer: AudioBuffer,
  when: number,
  fadeIn: boolean,
  rate = 1,
  detune = 0,
  muffleHz = 0,
  gainScale = 1,
) {
  const src = c.createBufferSource();
  src.buffer = buffer;
  // Use the native sample-accurate loop for in-track repeats — no crossfade,
  // no volume dip at the seam. Track-to-track transitions still crossfade.
  src.loop = true;
  src.playbackRate.setValueAtTime(rate, when);
  src.detune.setValueAtTime(detune, when);
  const g = c.createGain();
  if (fadeIn) {
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(gainScale, when + CROSSFADE);
  } else {
    g.gain.setValueAtTime(gainScale, when);
  }
  if (muffleHz > 0) {
    const lp = c.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(muffleHz, when);
    lp.Q.value = 0.7;
    src.connect(lp).connect(g);
  } else {
    src.connect(g);
  }
  g.connect(masterGain!);
  src.start(when);
  return { src, g };
}

// Schedule the crossfade-out for the currently playing source, ending at `endAt`.
function scheduleFadeOut(g: GainNode, endAt: number, from = 1) {
  // Hold full volume until the crossfade window starts, then ramp to 0
  // by the time the next source has fully faded in.
  const startFade = endAt - CROSSFADE;
  g.gain.cancelScheduledValues(startFade);
  g.gain.setValueAtTime(from, startFade);
  g.gain.linearRampToValueAtTime(0.0001, endAt);
}

// Loop scheduler: keep one "next" source pre-armed so the crossfade is
// sample-accurate. Re-arm whenever the current "next" becomes the active one.
function armNextLoop(c: AudioContext) {
  if (!playing) return;
  const { buffer, gain, startedAt } = playing;
  const dur = buffer.duration;
  // Loop boundary time on the ctx clock = when this iteration ends.
  const loopBoundary = startedAt + dur;
  // Start the next source CROSSFADE seconds before the boundary so they overlap.
  const nextStart = loopBoundary - CROSSFADE;

  // Schedule the next source (fade in) and the current source's fade out
  const next = scheduleSource(c, buffer, nextStart, true, 1, 0, 0, playing.gainScale);
  scheduleFadeOut(gain, loopBoundary, playing.gainScale);

  playing.nextSource = next.src;
  playing.nextGain = next.g;
  playing.nextLoopAt = nextStart;

  // When the boundary passes, promote `next` to current and re-arm.
  const promoteAt = loopBoundary; // both sources are audible until here
  const tick = () => {
    if (!playing || playing.stopped) return;
    const now = c.currentTime;
    if (now >= promoteAt) {
      // Stop the old source slightly after the fade ends to free it.
      try { playing.source.stop(now + 0.05); } catch { /* already stopped */ }
      playing.source = playing.nextSource!;
      playing.gain = playing.nextGain!;
      playing.nextSource = null;
      playing.nextGain = null;
      // The new "current" source started at nextStart (= loopBoundary - CROSSFADE),
      // but its track-time-zero is `nextStart` on the ctx clock.
      playing.startedAt = nextStart;
      armNextLoop(c);
      return;
    }
    playing.rafId = requestAnimationFrame(tick);
  };
  playing.rafId = requestAnimationFrame(tick);
}

// Crossfade the currently-playing track out over `dur` seconds, starting at
// `startAt` (ctx time). The source is stopped just after the fade ends.
function fadeOutCurrent(c: AudioContext, dur: number, startAt: number) {
  if (!playing) return;
  const p = playing;
  playing = null;
  p.stopped = true;
  if (p.rafId != null) cancelAnimationFrame(p.rafId);
  try {
    p.gain.gain.cancelScheduledValues(startAt);
    p.gain.gain.setValueAtTime(p.gain.gain.value, startAt);
    p.gain.gain.linearRampToValueAtTime(0.0001, startAt + dur);
  } catch { /* noop */ }
  if (p.nextGain) {
    try {
      p.nextGain.gain.cancelScheduledValues(startAt);
      p.nextGain.gain.setValueAtTime(0.0001, startAt);
    } catch { /* noop */ }
  }
  try { p.source.stop(startAt + dur + 0.05); } catch { /* noop */ }
  try { p.nextSource?.stop(startAt + 0.05); } catch { /* noop */ }
}

function playSrc(src: string, restart = false) {
  tutorialAudio?.stop(); tutorialAudio = null; tutorialRequested = false;
  stopMenuRotation();
  // Already playing this track? leave it alone.
  if (!restart && playing && playing.src === src && !playing.stopped) {
    resetLevelEndFx();
    return;
  }
  const requestId = ++playRequestId;
  stopChaseInvboiLayer();
  resetLevelEndFx();
  const c = ac();
  if (!c) return;

  // INVBOI tracks that aren't decoded yet: progressively slow the song that
  // is currently playing (tape wind-down) until the INVBOI theme takes over.
  if (INVBOI_TRACKS.has(src) && !bufferCache.has(src) && playing && !playing.stopped && playing.src !== src) {
    try {
      const now = c.currentTime;
      for (const s of [playing.source, playing.nextSource]) {
        if (!s) continue;
        const pr = s.playbackRate;
        pr.cancelScheduledValues(now);
        pr.setValueAtTime(pr.value, now);
        pr.linearRampToValueAtTime(Math.max(0.2, pr.value * 0.25), now + 4);
      }
    } catch { /* noop */ }
  }

  loadBuffer(src).then((buffer) => {
    if (requestId !== playRequestId || !c || !masterGain) return;
    const hadPrevious = !!playing;
    const fadeDur = hadPrevious ? TRACK_FADE : 0;
    // Start the new track immediately; if there was a previous track,
    // fade IN over TRACK_FADE while the old one fades OUT (equal-power-ish).
    const startAt = c.currentTime + 0.02;
    if (hadPrevious) fadeOutCurrent(c, fadeDur, startAt);
    // INVBOI cheat tracks: slower and lower-pitched (MAYHEM mode only).
    const invboi = mayhemMix && INVBOI_TRACKS.has(src);
    const rate = invboi ? INVBOI_RATE : 1;
    const detune = invboi ? INVBOI_DETUNE : 0;
    const muffle = invboi ? INVBOI_MUFFLE : 0;
    const gainScale = TRACK_GAIN[src] ?? 1;
    const first = scheduleSource(c, buffer, startAt, hadPrevious, rate, detune, muffle, gainScale);
    // If we're crossfading in, stretch the fade-in to match TRACK_FADE
    if (hadPrevious) {
      first.g.gain.cancelScheduledValues(startAt);
      first.g.gain.setValueAtTime(0.0001, startAt);
      first.g.gain.linearRampToValueAtTime(gainScale, startAt + fadeDur);
    }
    // "just run bro" intro: start the track slowed down, then ramp back up
    // to original speed over 0.5s for a tape-spinning-up effect.
    if (src === bgmJustRunBro) {
      try {
        const pr = first.src.playbackRate;
        pr.cancelScheduledValues(startAt);
        pr.setValueAtTime(0.5, startAt);
        pr.linearRampToValueAtTime(1.0, startAt + 0.5);
      } catch { /* noop */ }
    }
    playing = {
      src,
      buffer,
      source: first.src,
      gain: first.g,
      nextSource: null,
      nextGain: null,
      startedAt: startAt,
      nextLoopAt: 0,
      rafId: null,
      stopped: false,
      rate,
      detune,
      gainScale,
    };
    // Native loop is on the source itself; no scheduler needed.
  }).catch(() => { /* decode failed; stay silent */ });
}

export function playBgmFor(levelId: LevelId, restart = false) {
  if (levelId === "tutorial") {
    resetLevelEndFx();
    if (tutorialRequested && !restart) return;
    stopBgm(); tutorialRequested = true;
    const request = playRequestId;
    const c = ac();
    if (!c) return;
    Promise.all([loadBuffer(bgmTutorial), loadBuffer(tutorialSpotlight.url).catch(() => null)]).then(([normal, alternate]) => {
      if (request !== playRequestId || !masterGain) return;
      tutorialAudio = new TutorialAudio(c, masterGain, alternate ? [normal, alternate] : [normal]);
      tutorialAudio.mix(alternate ? tutorialMix : 0);
    }).catch(() => { tutorialRequested = false; });
    return;
  }
  const src = TRACKS[levelId];
  if (!src) {
    stopBgm();
    return;
  }
  // Pre-warm decode so the crossfade has the buffer ready.
  loadBuffer(src).catch(() => { /* ignore */ });
  playSrc(src, restart);
}

// Pre-decode a track's buffer without playing it. Use to warm the cache
// before a level transition so the crossfade starts instantly.
export function preloadBgmFor(levelId: LevelId): Promise<void> {
  const src = TRACKS[levelId];
  if (!src) return Promise.resolve();
  ac(); // ensure ctx exists for decoding
  if (levelId === "tutorial") return Promise.all([loadBuffer(src), loadBuffer(tutorialSpotlight.url).catch(() => null)]).then(() => undefined).catch(() => undefined);
  return loadBuffer(src).then(() => undefined).catch(() => undefined);
}

// True if the given level uses the same shared track that's already playing,
// so we should keep the music going instead of restarting on transition.
export function isSameTrackAs(levelId: LevelId): boolean {
  const src = TRACKS[levelId];
  if (!src) return false;
  return !!playing && !playing.stopped && playing.src === src;
}

export function playMenuBgm() {
  if (menuRotation) return;
  stopBgm();
  resetLevelEndFx();
  const c = ac();
  if (!c || !masterGain) return;
  menuRotation = new MenuRotation(c, masterGain, MENU_PLAYLIST, loadBuffer);
  menuRotation.start();
}

// THE CHASE tutorial popup theme ("BP") — plays while the intro card is up,
// then RUN!! hands off to the real chase track.

export function playChaseIntroBgm() {
  loadBuffer(bgmChaseIntro).catch(() => { /* ignore */ });
  // Hard cut: kill whatever is playing instantly, then start BP with no
  // crossfade — the tutorial card snaps the music over.
  stopBgm();
  const c = ac();
  if (!c || !masterGain) return;
  const requestId = ++playRequestId;
  loadBuffer(bgmChaseIntro).then((buf) => {
    if (requestId !== playRequestId || !masterGain) return;
    const source = c.createBufferSource();
    source.buffer = buf;
    source.loop = true;
    const g = c.createGain();
    g.gain.value = 1.3; // a little louder than default
    source.connect(g);
    g.connect(masterGain);
    source.start();
    // Register as the current track so stopBgm()/playSrc() can kill it.
    playing = {
      src: bgmChaseIntro,
      buffer: buf,
      source,
      gain: g,
      nextSource: null,
      nextGain: null,
      startedAt: c.currentTime,
      nextLoopAt: 0,
      rafId: null,
      stopped: false,
      rate: 1,
      detune: 0,
      gainScale: 1,
    };
  }).catch(() => { /* ignore */ });
}

export function playMayhemBgm(fadeMs = 1200) {
  loadBuffer(bgmMayhem).catch(() => { /* ignore */ });
  playSrc(bgmMayhem);
  const c = ac();
  if (!c || !masterGain || !lowpass) return;
  const now = c.currentTime;
  const target = muted ? 0 : volume * endDuck;
  masterGain.gain.cancelScheduledValues(now);
  masterGain.gain.setValueAtTime(0.0001, now);
  masterGain.gain.linearRampToValueAtTime(target, now + fadeMs / 1000);
  lowpass.frequency.cancelScheduledValues(now);
  lowpass.frequency.setValueAtTime(300, now);
  lowpass.frequency.linearRampToValueAtTime(900, now + fadeMs / 1000);
}

// MAYHEM main floor theme — "Insomnia Blues". Plays clean (no muffle),
// crossfading out of whatever was playing before.
export function playMayhemMainBgm() {
  loadBuffer(bgmMayhemMain).catch(() => { /* ignore */ });
  playSrc(bgmMayhemMain);
}

// Like playMenuBgm but ramps the master gain from 0 → target over `fadeMs`.
// Used for the intro card so the music swells in as the card fades out.
export function playMenuBgmFadeIn(fadeMs = 800) {
  if (menuRotation) return;
  playMenuBgm();
  const c = ac();
  if (!c || !masterGain) return;
  const now = c.currentTime;
  const target = muted ? 0 : volume * endDuck;
  try {
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(0.0001, now);
    masterGain.gain.linearRampToValueAtTime(target, now + fadeMs / 1000);
  } catch { /* noop */ }
}

// Play the Starman cheat track (replaces whatever is playing with a crossfade).
// Returns a promise resolving to the ctx-time when the track actually began
// playing (or null if audio is unavailable). Callers can use this to sync
// visuals to a specific timestamp inside the song.
let starmanStartCtxTime: number | null = null;
export function playStarmanBgm() {
  ac();
  loadBuffer(bgmStarman).catch(() => { /* ignore */ });
  starmanStartCtxTime = null;
  playSrc(bgmStarman, true);
  // poll briefly until playSrc has set up `playing`
  const c = ac();
  if (c) {
    const start = performance.now();
    const tick = () => {
      if (playing && playing.src === bgmStarman && !playing.stopped) {
        starmanStartCtxTime = playing.startedAt;
        return;
      }
      if (performance.now() - start > 4000) return;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}

// Chase-only INVBOI mix: the chase song remains the primary BGM while a
// genuinely quieter crushed version of INVBOI plays beneath it.
export function playChaseStarmanLayer() {
  const c = ac();
  if (!c || !masterGain) return;
  stopChaseInvboiLayer();
  loadBuffer(bgmStarman).then((buffer) => {
    if (!masterGain || chaseInvboiLayer) return;
    const startAt = c.currentTime + 0.01;
    const source = c.createBufferSource();
    source.buffer = bitCrushBuffer(c, buffer);
    source.loop = true;
    const slightMuffle = c.createBiquadFilter();
    slightMuffle.type = "lowpass";
    slightMuffle.frequency.setValueAtTime(8200, startAt);
    slightMuffle.Q.value = 0.35;
    const gain = c.createGain();
    // Below the chase track but clearly audible.
    gain.gain.setValueAtTime(0.55, startAt);
    source.connect(slightMuffle).connect(gain).connect(masterGain);
    source.start(startAt);
    chaseInvboiLayer = { source, gain, startedAt: startAt, rate: 1 };
    starmanStartCtxTime = startAt;
  }).catch(() => { /* stay with chase music only */ });
}

/** Stop the chase-only INVBOI mix so a finished transformation can't leave it under the level. */
export function stopStarmanLayer() {
  stopChaseInvboiLayer();
}

// Seconds elapsed since the Starman track started playing, or null if it
// isn't currently playing. Also returns elapsed for the marathon variant
// so the starman cinematic timing keeps working in CELESTIAL MARATHON.
export function getStarmanElapsed(): number | null {
  const c = ac();
  if (!c) return null;
  if (chaseInvboiLayer) return (c.currentTime - chaseInvboiLayer.startedAt) * chaseInvboiLayer.rate;
  if (!playing || playing.stopped) return null;
  const r = playing.rate || 1;
  if (playing.src === bgmStarman) {
    if (starmanStartCtxTime == null) return null;
    return (c.currentTime - starmanStartCtxTime) * r;
  }
  if (playing.src === bgmMarathonStarman) {
    if (marathonStartCtxTime == null) return null;
    return (c.currentTime - marathonStartCtxTime) * r;
  }
  return null;
}

// Marathon-only starman track (CELESTIAL MARATHON). Uses a different mp3
// so the marathon has its own iconic theme distinct from invboi pickups.
let marathonStartCtxTime: number | null = null;
export function playMarathonBgm() {
  ac();
  loadBuffer(bgmMarathonStarman).catch(() => { /* ignore */ });
  marathonStartCtxTime = null;
  playSrc(bgmMarathonStarman, true);
  const c = ac();
  if (c) {
    const start = performance.now();
    const tick = () => {
      if (playing && playing.src === bgmMarathonStarman && !playing.stopped) {
        marathonStartCtxTime = playing.startedAt;
        return;
      }
      if (performance.now() - start > 4000) return;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
// True if the marathon BGM is what's currently playing. Used by GameCanvas
// to avoid restarting BGM when invboi is "re-applied" mid-marathon.
export function isMarathonBgmPlaying(): boolean {
  return !!playing && !playing.stopped && playing.src === bgmMarathonStarman;
}

// "A lil som som" — invboi cheat track variant played only on just-run-bro.
let somSomStartCtxTime: number | null = null;
export function playSomSomBgm() {
  ac();
  loadBuffer(bgmSomSom).catch(() => { /* ignore */ });
  somSomStartCtxTime = null;
  playSrc(bgmSomSom, true);
  const c = ac();
  if (c) {
    const start = performance.now();
    const tick = () => {
      if (playing && playing.src === bgmSomSom && !playing.stopped) {
        somSomStartCtxTime = playing.startedAt;
        return;
      }
      if (performance.now() - start > 4000) return;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}
export function getSomSomElapsed(): number | null {
  const c = ac();
  if (!c || !playing || playing.src !== bgmSomSom || playing.stopped) return null;
  if (somSomStartCtxTime == null) return null;
  return (c.currentTime - somSomStartCtxTime) * (playing.rate || 1);
}

export function stopBgm(fade = 0) {
  playRequestId++;
  tutorialAudio?.stop(); tutorialAudio = null; tutorialRequested = false; tutorialMix = 0;
  stopMenuRotation(fade);
  stopChaseInvboiLayer();
  if (!playing) return;
  const c = ac();
  if (fade > 0 && c) {
    fadeOutCurrent(c, fade, c.currentTime + 0.01);
    return;
  }
  const p = playing;
  playing = null;
  p.stopped = true;
  if (p.rafId != null) cancelAnimationFrame(p.rafId);
  try { p.source.stop(); } catch { /* noop */ }
  try { p.nextSource?.stop(); } catch { /* noop */ }
}

export function pauseBgm() {
  // WebAudio AudioContext.suspend pauses all scheduling cleanly.
  if (ctx && ctx.state === "running") ctx.suspend().catch(() => {});
}

export function resumeBgm() {
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
}

const _muteListeners = new Set<(m: boolean) => void>();
export function subscribeBgmMuted(fn: (m: boolean) => void): () => void {
  _muteListeners.add(fn);
  return () => { _muteListeners.delete(fn); };
}

export function setBgmMuted(v: boolean) {
  muted = v;
  if (masterGain) masterGain.gain.value = muted ? 0 : volume * endDuck;
  try {
    if (typeof window !== "undefined") localStorage.setItem("bgmMuted", v ? "1" : "0");
  } catch { /* ignore */ }
  _muteListeners.forEach((fn) => { try { fn(v); } catch { /* noop */ } });
}

export function isBgmMuted() { return muted; }

export function initBgmMutedFromStorage() {
  try {
    if (typeof window === "undefined") return;
    const v = localStorage.getItem("bgmMuted");
    if (v === "1") setBgmMuted(true);
  } catch { /* ignore */ }
}

export function setBgmVolume(v: number) {
  volume = Math.max(0, Math.min(1, v));
  if (masterGain && !muted) masterGain.gain.value = volume * endDuck;
}

// Called when the player completes (or otherwise ends) the level.
// Ducks volume slightly and closes the lowpass to ~50% to give the BGM a
// muffled "behind a wall" vibe while end-of-level UI plays.
export function bgmLevelEnd() {
  endDuck = 0.4;
  const c = ac();
  const now = c ? c.currentTime : 0;
  if (masterGain && c) {
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : volume * endDuck, now + 0.4);
  } else if (masterGain) {
    masterGain.gain.value = muted ? 0 : volume * endDuck;
  }
  if (lowpass && c) {
    lowpass.frequency.cancelScheduledValues(now);
    lowpass.frequency.setValueAtTime(lowpass.frequency.value, now);
    lowpass.frequency.linearRampToValueAtTime(LP_END, now + 0.4);
  } else if (lowpass) {
    lowpass.frequency.value = LP_END;
  }
}

function resetLevelEndFx() {
  endDuck = 1;
  if (masterGain) {
    const c = ac();
    if (c) masterGain.gain.cancelScheduledValues(c.currentTime);
    masterGain.gain.value = muted ? 0 : volume * endDuck;
  }
  if (lowpass) {
    const c = ac();
    if (c) lowpass.frequency.cancelScheduledValues(c.currentTime);
    lowpass.frequency.value = LP_OPEN;
  }
}

// Public: smoothly undo the level-end duck/lowpass without touching the
// currently-playing track. Used by CELESTIAL MARATHON sub-level transitions
// so the music doesn't stay muffled after each sub-level finishes.
export function resetBgmLevelEndFx(rampSec = 0.25) {
  endDuck = 1;
  const c = ac();
  if (!c) {
    if (masterGain) masterGain.gain.value = muted ? 0 : volume;
    if (lowpass) lowpass.frequency.value = LP_OPEN;
    return;
  }
  const now = c.currentTime;
  if (masterGain) {
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : volume, now + rampSec);
  }
  if (lowpass) {
    lowpass.frequency.cancelScheduledValues(now);
    lowpass.frequency.setValueAtTime(lowpass.frequency.value, now);
    lowpass.frequency.linearRampToValueAtTime(LP_OPEN, now + rampSec);
  }
}


// Old Timer SSJ theme: replaces the INVBOI track, started at the transformation snap.
import ssjThemeA from "@/assets/saiyan/ssj_theme.mp3.asset.json";
export function playSsjBgm() {
  ac();
  playSrc(ssjThemeA.url, true);
}

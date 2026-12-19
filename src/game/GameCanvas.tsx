import { lessonAt, lessonBeat, TUTORIAL_LESSONS } from "./tutorialRules";
import { keyLabel } from "./keybinds";
import { drawSaiyanAura, usesSaiyanAura } from "./saiyanAura";
import { ssjPhase, ssjZoom, ssjShakeX, ssjExpired, SSJ_CHARGE, SSJ_DURATION } from "./ssjRules";
import { ssjAudio } from "./ssjAudio";
import { useEffect, useRef, useState } from "react";
import {
  GRAVITY, MOVE_ACCEL, MAX_SPEED, FRICTION, JUMP_VEL,
  SLIDE_BOOST, SLIDE_FRICTION, PARRY_WINDOW, PARRY_COOLDOWN,
  DASH_IMPULSE, DASH_BONUS, DASH_DURATION, DASH_COOLDOWN,
  PLAYER_W, PLAYER_H, SLIDE_H,
  MACH_THRESHOLDS, MACH_COLORS, MACH_LABELS,
  type Particle, type Projectile, type Enemy,
} from "@/game/constants";
import { buildLevel, type Level, type LevelId } from "@/game/level";
import { sketchLine, sketchRect, sketchCircle, jaggedBolt, INK } from "@/game/draw";
import { drawOldTimer } from "@/game/oldTimerDraw";
import { canChomp, chompPhase, CHOMP_COOLDOWN, CHOMP_LUNGE_SPEED, CHOMP_REACH } from "@/game/oldTimerRules";
import { isPressed, matchesAction, getLiveBinds } from "@/game/keybinds";
import { sfx, unlockAudio, setCelestialMode, setThunderMode, setMetalMode, setWoodMode, setGrassMode } from "@/game/sfx";
import { collectHeart } from "@/game/secretHearts";

import { setTutorialMix, playBgmFor, stopBgm, pauseBgm, resumeBgm, bgmLevelEnd, playStarmanBgm, playChaseStarmanLayer, stopStarmanLayer, getStarmanElapsed, playSomSomBgm, playSsjBgm, getSomSomElapsed } from "@/game/bgm";
import weSfxUrl from "@/assets/audio/impact_aura_charge.ogg";
import { getSettings } from "@/game/settings";
import { gameplayZoom, clampCamera } from "@/game/viewportRules";
import { slideDustFrame, slideDustAnchor, slideDustSpread } from "@/game/slideDustRules";
import { getSprite, type SpriteState } from "@/game/sprites";
import { createEvilChase, stepEvilChase, pressBox, beginEscape, canFinishEvilChase, cloneTouchesPlayer, parryClone, CHASE_SPEED_MULTIPLIER, type EvilChaseState, type RoutePoint } from "@/game/evilChaseRules";
import { createHeartBoss, stepHeartBoss, type HeartBoss } from "@/game/heartBoss/heartBossRules";
import { drawHeartBoss, drawHeartBackdrop, drawHeartHud } from "@/game/heartBoss/heartBossDraw";
import { EvilChaseAudio } from "@/game/evilChaseAudio";
import { drawEvilClone, drawEvilBoxes, drawEvilExit, drawEvilAtmosphere, drawEvilHallway, evilPalette } from "@/game/evilChaseDraw";
import { getSelectedCharacter } from "@/game/character";
import spookUrl from "@/assets/sprites/spook.png";
import spookHurtUrl from "@/assets/sprites/spook_hurt.png";
import roaringKnightUrl from "@/assets/roaring_knight.png";
import roaringKnightVulnUrl from "@/assets/roaring_knight_vulnerable.png";
import roaringKnightHurtUrl from "@/assets/sprites/boss_knight_hurt.png";
import bossBgUrl from "@/assets/boss_bg.gif";
import bossBgSheetUrl from "@/assets/boss_bg_sheet.webp";
import bossParryFlashUrl from "@/assets/boss_parry_flash.png";
import sugarcoatSfxUrl from "@/assets/sugarcoat.mp3";
import chaserHitUrl from "@/assets/chase/chaser-hit.png";
import chaserHitInvboiUrl from "@/assets/chase/chaser-hit-invboi.png";
import knightIdleUrl from "@/assets/sprites/knight/idle.png";
import knightRoaringUrl from "@/assets/sprites/knight/roaring.png";
import knightSwordAppearUrl from "@/assets/sprites/knight/sword_appear.png";
import knightEquipSwordUrl from "@/assets/sprites/knight/equip_sword.png";
import knightRoarWindupAsset from "@/assets/sprites/knight/roar-windup.png.asset.json";
import receptionistAsset from "@/assets/mayhem/The_Receptionist.png.asset.json";
import receptionistFullAsset from "@/assets/mayhem/receptionist/The_Receptionist_Full.png.asset.json";
import receptionistWave1Asset from "@/assets/mayhem/The_Receptionist_Wave_1.png.asset.json";
import receptionistWave2Asset from "@/assets/mayhem/The_Receptionist_Wave_2.png.asset.json";
import dustKick2Asset from "@/assets/effects/dust-kick-2.png.asset.json";
import dustKick0Asset from "@/assets/effects/dust-kick-0.png.asset.json";
import dustJumpAsset from "@/assets/effects/dust-jump.png.asset.json";

import dustSlide1Asset from "@/assets/effects/dust-slide-1.png.asset.json";
import dustSlide4Asset from "@/assets/effects/dust-slide-4.png.asset.json";
import dustSlide3Asset from "@/assets/effects/dust-slide-3.png.asset.json";
import dustSlide2Asset from "@/assets/effects/dust-slide-2.png.asset.json";

const dustSlideImgs = new Map([dustSlide1Asset, dustSlide4Asset, dustSlide3Asset, dustSlide2Asset].map((asset, i) => {
  const img = new Image(); img.src = asset.url;
  return [[1, 4, 3, 2][i], img] as const;
}));
const dustKickImgs = [new Image(), new Image()];
dustKickImgs[0].src = dustKick0Asset.url;
dustKickImgs[1].src = dustKick2Asset.url;
const dustJumpImg = new Image(); dustJumpImg.src = dustJumpAsset.url;

// The supplied kick/jump dust artwork is black-on-transparent, which reads as
// soft grey on the paper levels but vanishes into the dark chase/MAYHEM/boss
// backdrops. For those scenes we stamp the same pixels in light grey (alpha
// and shape untouched) via a lazily built offscreen variant.
const lightDustCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function lightDustVariant(img: HTMLImageElement): HTMLCanvasElement | null {
  if (!img.complete || img.naturalWidth === 0) return null;
  let c = lightDustCache.get(img);
  if (!c) {
    c = document.createElement("canvas");
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext("2d");
    if (!g) return null;
    g.drawImage(img, 0, 0);
    g.globalCompositeOperation = "source-in";
    g.fillStyle = "#d8d8d8";
    g.fillRect(0, 0, c.width, c.height);
    lightDustCache.set(img, c);
  }
  return c;
}
const bossParryFlashImg = new Image(); bossParryFlashImg.src = bossParryFlashUrl;
let sugarcoatAudio: HTMLAudioElement | null = null;
function playSugarcoat() {
  try {
    if (!sugarcoatAudio) { sugarcoatAudio = new Audio(sugarcoatSfxUrl); sugarcoatAudio.volume = 0.8; }
    sugarcoatAudio.currentTime = 0;
    void sugarcoatAudio.play();
  } catch {}
}

type Keys = Record<string, boolean>;

const RAINBOW_BUCKETS = 18;
const tintCache = new Map<string, HTMLCanvasElement>();
const darkTintCache = new Map<string, HTMLCanvasElement>();
const starCache = new Map<string, HTMLCanvasElement>();

// "Man of spook" — chaser sprite + its hurt variant. Eagerly loaded so the
// first frame after spawn already has a sprite ready. A red-tinted silhouette
// is cached on first use for the trail ghosts.
const spookImg = new Image(); spookImg.src = spookUrl;
const spookHurtImg = new Image(); spookHurtImg.src = spookHurtUrl;
const chaserHitImg = new Image(); chaserHitImg.src = chaserHitUrl;
const chaserHitInvboiImg = new Image(); chaserHitInvboiImg.src = chaserHitInvboiUrl;
let spookRedTint: HTMLCanvasElement | null = null;
function getSpookRedTint(): HTMLCanvasElement | null {
  if (!spookImg.complete || !spookImg.naturalWidth) return null;
  if (spookRedTint) return spookRedTint;
  const off = document.createElement("canvas");
  off.width = spookImg.naturalWidth;
  off.height = spookImg.naturalHeight;
  const octx = off.getContext("2d")!;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(spookImg, 0, 0);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = "#f5234c";
  octx.fillRect(0, 0, off.width, off.height);
  spookRedTint = off;
  return off;
}

// Roaring Knight boss sprite. Drawn in screen-space (top-right, hovers).
const knightImg = new Image(); knightImg.src = roaringKnightUrl;
const knightVulnImg = new Image(); knightVulnImg.src = roaringKnightVulnUrl;
const knightHurtImg = new Image(); knightHurtImg.src = roaringKnightHurtUrl;
const knightIdleStrip = new Image(); knightIdleStrip.src = knightIdleUrl;
const knightRoaringStrip = new Image(); knightRoaringStrip.src = knightRoaringUrl;
const knightSwordAppearStrip = new Image(); knightSwordAppearStrip.src = knightSwordAppearUrl;
const knightEquipSwordStrip = new Image(); knightEquipSwordStrip.src = knightEquipSwordUrl;
const knightRoarWindupImg = new Image(); knightRoarWindupImg.src = knightRoarWindupAsset.url;
const receptionistImg = new Image(); receptionistImg.src = receptionistAsset.url;
const receptionistFullImg = new Image(); receptionistFullImg.src = receptionistFullAsset.url;
const receptionistWave1Img = new Image(); receptionistWave1Img.src = receptionistWave1Asset.url;
const receptionistWave2Img = new Image(); receptionistWave2Img.src = receptionistWave2Asset.url;
const bossBgImg = new Image(); bossBgImg.src = bossBgUrl;
// Animated boss bg: 31 frames, 6 cols × 6 rows, each 320×180.
const bossBgSheet = new Image(); bossBgSheet.src = bossBgSheetUrl;
const BOSS_BG_FRAMES = 31;
const BOSS_BG_COLS = 6;
const BOSS_BG_FW = 320;
const BOSS_BG_FH = 180;
const BOSS_BG_FPS = 18;
const KNIGHT_DRAW_H = 180; // rendered height in screen pixels (sprite is square-ish)
const KNIGHT_INTRO_PAN_END = 1.25;
const KNIGHT_INTRO_ROAR_START = KNIGHT_INTRO_PAN_END + 1.895;
const KNIGHT_INTRO_ROAR_END = KNIGHT_INTRO_ROAR_START + 3;
const KNIGHT_INTRO_APPEAR_END = KNIGHT_INTRO_ROAR_END + 1.0;
const KNIGHT_INTRO_EQUIP_END = KNIGHT_INTRO_APPEAR_END + 3.5;
const KNIGHT_INTRO_SWING_END = KNIGHT_INTRO_EQUIP_END + 1.0;
// cut 2 lands as the blade strikes down into ready stance, partway through the swing
const KNIGHT_INTRO_CUT_AT = KNIGHT_INTRO_EQUIP_END + 0.42;
const KNIGHT_INTRO_END = KNIGHT_INTRO_SWING_END + 0.3;

function makeBoss() {
  return {
    hp: 5,
    maxHp: 5,
    screenX: 0, screenY: 0,
    worldX: 1280, worldY: 250,
    phase: "intro" as "intro" | "combat",
    introT: 0,
    drawPowerStarted: false,
    roarStarted: false,
    swordFallStarted: false,
    swordCutStarted: false,
    musicStarted: false,
    hoverPhase: 0,
    attackTimer: 2.0,         // grace period before first slash
    attacksRemaining: 3,      // slashes per burst
    worn: 0,                  // vulnerable window
    wornWorldX: 0,            // pinned world X while staggered (un-sticks from camera)
    wornAnchored: false,
    hitFlash: 0,
    hurtT: 0,
    shakeT: 0,
    afterTimer: 0,
    // afterimages drift right in screen-space and ignore world camera
    afterimages: [] as { sx: number; sy: number; vx: number; life: number; maxLife: number; flipped: boolean }[],
    // warnings: spinning red lines that re-aim toward player while spinning,
    // then lock in their final angle and fire a white slash.
    warnings: [] as { t: number; dur: number; fired: boolean; angle: number; len: number }[],
    // slashes: re-aimed every frame from boss origin toward player while alive
    slashes: [] as { angle: number; len: number; t: number; dur: number; hit: boolean }[],
    defeated: false,
    defeatT: 0,
    retreatX: 0,
    retreatY: 0,
    retreatVx: 0,
    retreatVy: 0,
  };
}

// Darker cyan used by SOM SOM (invboi-in-just-run-bro). Single hue, lower lightness.
const DARK_CYAN = "#0fb5cf";
const DARK_CYAN_SOFT = "#1199b0";

function hueBucket(hue: number) {
  return ((Math.round(hue / (360 / RAINBOW_BUCKETS)) % RAINBOW_BUCKETS) + RAINBOW_BUCKETS) % RAINBOW_BUCKETS;
}

function bucketHue(bucket: number) {
  return Math.round((bucket / RAINBOW_BUCKETS) * 360);
}

function getTintedSprite(sprite: HTMLImageElement, hue: number): HTMLCanvasElement {
  const bucket = hueBucket(hue);
  const key = `${sprite.currentSrc || sprite.src}|${bucket}`;
  const cached = tintCache.get(key);
  if (cached) return cached;
  const off = document.createElement("canvas");
  off.width = sprite.width;
  off.height = sprite.height;
  const octx = off.getContext("2d")!;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(sprite, 0, 0);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = `hsl(${bucketHue(bucket)}, 95%, 60%)`;
  octx.fillRect(0, 0, off.width, off.height);
  octx.globalCompositeOperation = "source-over";
  if (tintCache.size > 96) tintCache.clear();
  tintCache.set(key, off);
  return off;
}

// Darker variant used for SOM SOM cyan. Lower lightness, slightly less saturated.
function getDarkCyanTintedSprite(sprite: HTMLImageElement): HTMLCanvasElement {
  const key = sprite.currentSrc || sprite.src;
  const cached = darkTintCache.get(key);
  if (cached) return cached;
  const off = document.createElement("canvas");
  off.width = sprite.width;
  off.height = sprite.height;
  const octx = off.getContext("2d")!;
  octx.imageSmoothingEnabled = false;
  octx.drawImage(sprite, 0, 0);
  octx.globalCompositeOperation = "source-in";
  octx.fillStyle = "hsl(190, 85%, 42%)";
  octx.fillRect(0, 0, off.width, off.height);
  octx.globalCompositeOperation = "source-over";
  if (darkTintCache.size > 64) darkTintCache.clear();
  darkTintCache.set(key, off);
  return off;
}

function getRainStar(size: number, hue: number): HTMLCanvasElement {
  const sizeBucket = Math.max(4, Math.min(9, Math.round(size)));
  const bucket = hueBucket(hue);
  const key = `${sizeBucket}|${bucket}`;
  const cached = starCache.get(key);
  if (cached) return cached;
  const pad = 3;
  const outer = sizeBucket;
  const inner = outer * 0.45;
  const off = document.createElement("canvas");
  off.width = off.height = (outer + pad) * 2;
  const octx = off.getContext("2d")!;
  octx.translate(off.width / 2, off.height / 2);
  octx.fillStyle = `hsl(${bucketHue(bucket)}, 95%, 60%)`;
  octx.strokeStyle = "rgba(255,255,255,0.72)";
  octx.lineWidth = 1;
  octx.beginPath();
  octx.moveTo(0, -outer);
  octx.lineTo(inner * 0.5878, -inner * 0.809);
  octx.lineTo(outer * 0.9511, -outer * 0.309);
  octx.lineTo(inner * 0.9511, inner * 0.309);
  octx.lineTo(outer * 0.5878, outer * 0.809);
  octx.lineTo(0, inner);
  octx.lineTo(-outer * 0.5878, outer * 0.809);
  octx.lineTo(-inner * 0.9511, inner * 0.309);
  octx.lineTo(-outer * 0.9511, -outer * 0.309);
  octx.lineTo(-inner * 0.5878, -inner * 0.809);
  octx.closePath();
  octx.fill();
  octx.stroke();
  starCache.set(key, off);
  return off;
}

interface Player {
  x: number; y: number; vx: number; vy: number;
  w: number; h: number;
  facing: 1 | -1;
  onGround: boolean;
  sliding: boolean;
  diving: boolean;
  dashTime: number; // remaining seconds of active dash
  dashCooldown: number;
  dashVx: number;   // locked velocity during current dash
  dashVy: number;
  parrying: number; // remaining seconds of parry active window
  parryCooldown: number;
  invuln: number;
  hp: number;
  hitFlash: number;
  hurtTimer: number; // seconds remaining of post-hit "hurt" pose + red afterimages
  hurtAfterTimer: number; // throttle for spawning red afterimages
  squash: number; // 0..1 transient (landing — wide & short)
  stretch: number; // 0..1 transient (falling/dive — tall & thin)
  hStretch: number; // 0..1 transient (dash — wide & slightly short)
  smearTimer: number;
  dashAirJumpUsed: boolean; // one bonus mid-air jump available while dashing
  jumpWasHeld: boolean;     // for rising-edge jump detection
  alive: boolean;
  superDashing: boolean;
  superDashTime: number; // seconds the hold has been active
  starman: boolean; // "invboi" cheat — rainbow + star sparkles + custom BGM
  somSom: boolean; // invboi while in just-run-bro — cyan variant
  starTimer: number; // timer for emitting star particles
  beamTime: number; // remaining seconds the beam pose is held
  beamCooldown: number; // small fire-rate cap on beams (legacy, kept for compat)
  beamGrounded: boolean; // whether the beam was fired from ground (pose select)
  laserActive: boolean; // held-laser attack (invboi vs boss only)
  laserFloatBudget: number; // seconds of float remaining (max 10)
  laserDir: 1 | -1; // direction the laser is pointed
  laserDamageTick: number; // accumulator for periodic boss damage
  laserWasHeld: boolean; // edge-detect for re-arming float per press
  // THE ALTERNATE — charged punch. `punchCharge` counts up seconds while
  // KeyB is held (-1 when idle). Auto-fires at 3s. `punchFireT` is the
  // active-lunge window after the punch is thrown.
  punchCharge: number;
  punchFireT: number;
  punchHit: boolean; // set true once a punch has connected this swing
  punchTapFire: boolean; // release-fire path uses a shorter lunge
  punchHeldFire: boolean; // fire came from full-charge (held) — big lunge, long hitbox
  ssjT: number; // Old Timer SSJ transformation elapsed seconds, -1 none
  ssjHold: number; // seconds the transformed state has been held, -1 none
  chompT: number; // Old Timer Feral Chomp elapsed seconds, -1 idle
  chompCd: number;

}

interface Afterimage {
  x: number; y: number; w: number; h: number;
  facing: 1 | -1;
  sliding: boolean;
  diving: boolean;
  state: SpriteState;
  frame: number;        // animation frame index captured at spawn (mach-scaled)
  life: number; maxLife: number;
  color: string;
  rainbowHue?: number;
  tintColor?: string; // solid tint applied over sprite (e.g., red hurt trail)
  alphaBoost?: number; // optional alpha multiplier (defaults to 1)
}

interface GameRefs {
  level: Level;
  evilChase: EvilChaseState | null;
  heart: HeartBoss | null;
  player: Player;
  projectiles: Projectile[];
  particles: Particle[];
  slideDustTime: number;
  activeSlideDust: { x: number; y: number; facing: number; elapsed: number } | null;
  slideDustTails: { x: number; y: number; facing: number; elapsed: number; life: number }[];
  footstepDust: { x: number; y: number; facing: number; life: number; maxLife: number; kind?: "kick" | "jump" }[];
  afterimages: Afterimage[];
  afterTimer: number;
  chaserTrail: { x: number; y: number; w: number; h: number; life: number; maxLife: number }[];
  chaserTrailTimer: number;
  chaserHitFlash: number;
  chaserHitWasInvboi: boolean;
  receptionistWaveStart: number | null;
  cameraX: number;
  cameraY: number;
  cameraZoom: number;
  shake: number;
  freezeFrames: number;
  /** Seconds remaining of post-death FX playback (particles keep moving). */
  deathFxT: number;
  /** When true the player sprite + its afterimages are not drawn (post-death). */
  hidePlayer: boolean;
  freezeTime: number; // hard hitstop in seconds (skips update entirely)
  bossExplosions: { x: number; y: number; t: number; dur: number }[];
  time: number;
  combo: number;
  comboTimer: number;
  score: number;
  bestMach: number;
  glitch: number;
  superDashBurst: { x: number; y: number; t: number; facing: 1 | -1 } | null;
  superDashFxTimer: number;
  superDashLineTimer: number;
  startedAt: number;
  finished: boolean;
  finishTime: number;
  walkTimer: number;
  skidDustTimer: number;
  skidSfxTimer: number;
  isSkidding: boolean;
  rainStars: { x: number; y: number; vy: number; size: number; phase: number; hue: number }[];
  // Floating "invboi star" pickup spawned by pressing E. Touching it turns
  // the player into invboi (same as typing the cheat code).
  heartFound?: boolean;
  invboiPickup: {
    x: number; y: number; t: number; bobPhase: number;
    // spawn anim: brief flash/scale-up + horizontal streak trail.
    spawnT: number;          // seconds since spawn (0 → SPAWN_DUR)
    spawnFromX: number;      // origin X of the streak (player edge)
    facing: 1 | -1;
  } | null;
  // SOM SOM lightning: spawned occasionally over the OLED-black backdrop.
  lightningCooldown: number;
  lightningBolts: { x: number; t: number; life: number; segs: { x: number; y: number }[]; flash: number }[];
  // SOM SOM "32.65" event: white fade, fast cloud, optimized rain.
  somSomStorm: boolean;
  somSomStormFlash: number; // seconds since flash trigger
  somSomCloudX: number | null;
  somSomSlowCloudX: number; // grey cloud drift during postImpact (pre-storm)
  somSomRain: Float32Array | null; // packed [x, y, speed, len] * N
  heartbeatTimer: number;
  // Roaring Knight boss state (only present in the boss level).
  boss: Boss | null;
  // Player beams (invboi vs boss only).
  beams: { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; hit: boolean }[];
  bossParryFlash: number;
  // THE ALTERNATE punch — screen zoom multiplier centered on the player.
  // 1 = no zoom; grows to ~1.4 during the aim window then snaps back.
  punchZoom: number;
}

// Boss is rendered in screen-space (top-right). World-space slashes attack the player.
interface Boss {
  hp: number;
  maxHp: number;
  // Screen-space anchor (camera-locked). Drawn at this position.
  screenX: number;
  screenY: number;
  worldX: number;
  worldY: number;
  phase: "intro" | "combat";
  introT: number;
  drawPowerStarted: boolean;
  roarStarted: boolean;
  swordFallStarted: boolean;
  swordCutStarted: boolean;
  musicStarted: boolean;
  hoverPhase: number;
  // attack cycle
  attackTimer: number; // counts down to next attack burst
  attacksRemaining: number; // attacks left in current burst before "worn out"
  worn: number; // seconds remaining of "worn out" / vulnerable window
  wornWorldX: number; // pinned world X while staggered (un-sticks from camera)
  wornAnchored: boolean;
  hitFlash: number; // 0..1 white flash overlay on the sprite
  hurtT: number; // seconds remaining showing the "hurt" sprite + red flash on damage
  shakeT: number; // residual shake time (own little wiggle on hit)
  // afterimages (screen-space, ignore camera) — drift right via vx
  afterTimer: number;
  afterimages: { sx: number; sy: number; vx: number; life: number; maxLife: number; flipped: boolean }[];
  // warnings: spinning red lines that re-aim while spinning, then fire a slash
  warnings: { t: number; dur: number; fired: boolean; angle: number; len: number }[];
  // slashes: re-aimed every frame from boss origin toward player
  slashes: { angle: number; len: number; t: number; dur: number; hit: boolean }[];
  defeated: boolean;
  defeatT: number;
  retreatX: number; // accumulated retreat offset (screen-space, +x = away to the right)
  retreatY: number; // accumulated retreat offset (negative = up)
  retreatVx: number;
  retreatVy: number;
}

interface Props {
  fullscreen?: boolean;
  onHud: (hud: HudState) => void;
  onFinish: (timeMs: number, score: number) => void;
  onDeath: () => void;
  /** Fired once when the player collects the pre-placed invboi star (meet-invboi level). */
  onInvboiPickup?: () => void;
  /** Fired when the player presses the interact key next to a level NPC. */
  onNpcInteract?: (id: string) => void;
  /** Incremented when the receptionist should play her post-conversation wave. */
  receptionistWaveKey?: number;
  onBossIntroComplete?: () => void;
  /** When true, touching the goal does nothing (e.g. locked MAYHEM elevator). */
  goalLocked?: boolean;
  paused: boolean;
  /** When true, do not pause the BGM even if the game is paused (e.g. win/death overlays). */
  keepAudio?: boolean;
  /** Marathon mode: start the player already as invboi without restarting BGM/cinematic. */
  startAsInvboi?: boolean;
  resetKey: number;
  levelId?: LevelId;
}

export interface HudState {
  hp: number;
  mach: number;
  speed: number;
  score: number;
  combo: number;
  progress: number;
  timeMs: number;
  parryReady: boolean;
  parryCooldown: number;
  dashCooldown: number;
  dashCooldownMax: number;
  playerScreenX: number;
  playerScreenY: number;
  starman?: boolean;
  somSom?: boolean;
}

/** Closest level NPC the player is standing next to, if any. */
function nearbyNpc(r: GameRefs) {
  if (!r.level.npcs) return undefined;
  const pcx = r.player.x + r.player.w / 2;
  const pcy = r.player.y + r.player.h / 2;
  let best: { id: string; d: number } | undefined;
  for (const n of r.level.npcs) {
    const d = Math.hypot(pcx - (n.x + n.w / 2), pcy - (n.y + n.h / 2));
    if (d < 110 && (!best || d < best.d)) best = { id: n.id, d };
  }
  return best;
}



export default function GameCanvas({ onHud, onFinish, onDeath, onInvboiPickup, onNpcInteract, onBossIntroComplete, receptionistWaveKey = 0, goalLocked = false, paused, keepAudio = false, startAsInvboi = false, fullscreen = false, resetKey, levelId = "scribble-1" }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const tutorialRef = useRef({ seen: new Set<number>(), active: -1, elapsed: 0 });
  const [tutorialLabel, setTutorialLabel] = useState(-1);
  const deathTimeoutRef = useRef<number | null>(null);
  const refs = useRef<GameRefs | null>(null);
  const keysRef = useRef<Keys>({});
  const evilAudioRef = useRef<EvilChaseAudio | null>(null);
  const evilBgmHeldRef = useRef(false);
  const pausedRef = useRef(paused);
  const ssjActiveRef = useRef(false);
  pausedRef.current = paused;
  const levelIdRef = useRef<LevelId>(levelId);
  levelIdRef.current = levelId;
  const onInvboiPickupRef = useRef<(() => void) | undefined>(onInvboiPickup);
  onInvboiPickupRef.current = onInvboiPickup;
  const onNpcInteractRef = useRef<((id: string) => void) | undefined>(onNpcInteract);
  onNpcInteractRef.current = onNpcInteract;
  const onBossIntroCompleteRef = useRef<(() => void) | undefined>(onBossIntroComplete);
  onBossIntroCompleteRef.current = onBossIntroComplete;
  const goalLockedRef = useRef(goalLocked);
  goalLockedRef.current = goalLocked;
  // True while CELESTIAL MARATHON is running. Used to keep the marathon
  // BGM playing across sub-level transitions (e.g. don't stopBgm after
  // just-run-bro because the boss level needs the same track to continue).
  const marathonRef = useRef<boolean>(startAsInvboi);
  marathonRef.current = startAsInvboi;
  // `w`/`h` are the LOGICAL render size (canvas internal pixels = world view).
  // `dw`/`dh` are the CSS DISPLAY size — for small screens we keep a fixed
  // generous logical view and scale the canvas down with CSS so phone/iPad
  // players can actually see a meaningful chunk of the level.
  const [size, setSize] = useState({ w: 1200, h: 600, dw: 1200, dh: 600 });
  // True on touch devices or narrow viewports — when true, the camera
  // centers the player instead of using the offset-follow with lookahead,
  // so phone/tablet players never lose the player off the edge of the view.
  const isMobileViewRef = useRef(false);

  // resize — adapt to small screens (phones / tablets) as well as desktop.
  useEffect(() => {
    const update = () => {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (fullscreen) {
        // Fill every edge without stretching world geometry. Small screens
        // retain a generous logical view using one uniform scale factor.
        const worldScale = levelIdRef.current.startsWith("mayhem")
          ? 1
          : Math.max(1, 1200 / vw, 600 / vh);
        setSize({ w: Math.round(vw * worldScale), h: Math.round(vh * worldScale), dw: vw, dh: vh });
        isMobileViewRef.current = navigator.maxTouchPoints > 0 || window.matchMedia("(pointer: coarse)").matches || vw < 1100 || vh < 560;
        return;
      }
      // MAYHEM takes over the whole screen — no header reserve, no size cap.
      const mayhemFull = (levelIdRef.current ?? "").startsWith("mayhem");
      const headerReserve = mayhemFull ? 0 : vw < 640 ? 44 : vw < 900 ? 60 : 96;
      const bottomPad = mayhemFull ? 0 : vw < 900 ? 8 : 16;
      const reserve = headerReserve + bottomPad;
      const availW = Math.max(240, vw - (mayhemFull ? 0 : 8));
      const availH = Math.max(160, vh - reserve);

      // On small viewports, lock the logical render size to a fixed 1200x600
      // "world view" and CSS-scale to fit. On larger viewports, render at
      // native resolution for crispness. MAYHEM fills the entire viewport.
      let logicalW: number;
      let logicalH: number;
      if (mayhemFull) {
        logicalW = Math.min(availW, 1920);
        logicalH = Math.min(availH, 1080);
      } else if (availW < 1100 || availH < 560) {
        logicalW = 1200;
        logicalH = 600;
      } else {
        logicalW = Math.min(availW, 1400);
        logicalH = Math.min(availH, 720);
      }
      const scale = Math.min(availW / logicalW, availH / logicalH, 1);
      const dw = Math.max(160, Math.round(logicalW * scale));
      const dh = Math.max(120, Math.round(logicalH * scale));
      setSize({ w: logicalW, h: logicalH, dw, dh });
      const coarse = typeof window !== "undefined" && (
        "ontouchstart" in window ||
        (navigator.maxTouchPoints ?? 0) > 0 ||
        window.matchMedia("(pointer: coarse)").matches
      );
      isMobileViewRef.current = coarse || vw < 1100 || vh < 560;
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, [levelId, fullscreen]);

  // init / reset
  useEffect(() => {
    tutorialRef.current = { seen: new Set<number>(), active: -1, elapsed: 0 };
    setTutorialLabel(-1);
    const level = buildLevel(levelId, { marathon: startAsInvboi });
    refs.current = {
      level,
      heart: levelId === "heartbreaker" ? createHeartBoss() : null,
      evilChase: level.objectiveBoxes ? createEvilChase(level.spawn, level.objectiveBoxes) : null,
      player: {
        x: level.spawn.x, y: level.spawn.y,
        vx: 0, vy: 0,
        w: PLAYER_W, h: PLAYER_H,
        facing: 1,
        onGround: false,
        sliding: false,
        diving: false,
        dashTime: 0,
        dashCooldown: 0,
        dashVx: 0, dashVy: 0,
        parrying: 0,
        parryCooldown: 0,
        invuln: 0,
        hp: getSelectedCharacter() === "x3mode" ? 1 : 3,
        hitFlash: 0,
        hurtTimer: 0,
        hurtAfterTimer: 0,
        squash: 0, stretch: 0, hStretch: 0, smearTimer: 0,
        dashAirJumpUsed: false,
        jumpWasHeld: false,
        alive: true,
        superDashing: false,
        superDashTime: 0,
        starman: false,
        somSom: false,
        starTimer: 0,
        beamTime: 0,
        beamCooldown: 0,
        beamGrounded: true,
        laserActive: false,
        laserFloatBudget: 10,
        laserDir: 1,
        laserDamageTick: 0,
        laserWasHeld: false,
        punchCharge: -1,
        punchFireT: 0,
        punchHit: false,
        punchTapFire: false,
        punchHeldFire: false,
        chompT: -1,
        ssjT: -1,
        ssjHold: -1,
        chompCd: 0,

      },
      projectiles: [],
      particles: [],
      slideDustTime: 0,
      activeSlideDust: null,
      slideDustTails: [],
      footstepDust: [],
      afterimages: [],
      afterTimer: 0,
      chaserTrail: [],
      chaserTrailTimer: 0,
      chaserHitFlash: 0,
      chaserHitWasInvboi: false,
      receptionistWaveStart: null,
      cameraX: 0,
      cameraY: levelId === "tutorial" ? clampCamera(level.spawn.y - size.h / gameplayZoom(size.h, false) * 0.6, level.height, size.h / gameplayZoom(size.h, false), 0.6) : 0,
      cameraZoom: levelId === "tutorial" ? gameplayZoom(size.h, false) : 1,
      shake: 0,
      freezeFrames: 0,
      deathFxT: 0,
      hidePlayer: false,
      freezeTime: 0,
      bossExplosions: [],
      time: 0,
      combo: 0,
      comboTimer: 0,
      score: 0,
      bestMach: 0,
      glitch: 0,
      superDashBurst: null,
      superDashFxTimer: 0,
      superDashLineTimer: 0,
      startedAt: performance.now(),
      finished: false,
      finishTime: 0,
      walkTimer: 0,
      skidDustTimer: 0,
      skidSfxTimer: 0,
      isSkidding: false,
      rainStars: [],
      invboiPickup: null,
      lightningCooldown: 0,
      lightningBolts: [],
      somSomStorm: false,
      somSomStormFlash: -1,
      somSomCloudX: null,
      somSomSlowCloudX: 0,
      somSomRain: null,
      heartbeatTimer: 0,
      boss: levelId === "roaring-knight" ? makeBoss() : null,
      beams: [],
      bossParryFlash: 0,
      punchZoom: 1,
    };
    const isMayhemOutside = levelId === "mayhem-outside";
    // MAYHEM hotel interiors use industrial movement sounds; the outdoor
    // approach shares THE CHASE's grass foley instead.
    // Hotel interiors are wooden; metal mode stays available but unused.
    setMetalMode(false);
    setWoodMode(levelId === "mayhem-main" || levelId === "mayhem-floor-1" || levelId === "mayhem-floor-2");
    setGrassMode(levelId === "chase" || isMayhemOutside);
    // Pre-place the invboi star if this level configures one (e.g. meet-invboi).
    if (level.invboiStart) {
      refs.current.invboiPickup = {
        x: level.invboiStart.x,
        y: level.invboiStart.y,
        t: 0,
        bobPhase: 0,
        // Skip the spawn streak — it's been here all along.
        spawnT: 999,
        spawnFromX: level.invboiStart.x,
        facing: level.invboiStart.facing,
      };
    }
    // Any reset/level change cancels the starman shimmer too.
    sfx.shineStop(); sfx.rainStop(); sfx.windStop(); sfx.slideStop(); sfx.laserStop(); ssjAudio.stop();
    if (isMayhemOutside) {
      sfx.rainStart();
      sfx.windStart();
    }
    if (startAsInvboi) {
      // Marathon mode: stay invboi across level transitions. Don't reset
      // celestial mode and don't restart BGM — Index keeps the starman
      // track playing across sub-levels so the rain/cinematic doesn't replay.
      const pl = refs.current.player;
      pl.starman = true;
      pl.somSom = false;
      pl.invuln = 9999;
      pl.starTimer = 0;
      setCelestialMode(true, { replaceDefaults: true });
      setThunderMode(false);
      sfx.shineStart();
    } else {
      setCelestialMode(false);
      setThunderMode(false);
    }
    if (levelId === "roaring-knight") sfx.preloadBossRoar();
  }, [resetKey, levelId, startAsInvboi]);

  useEffect(() => {
    if (levelId !== "evil-you") return;
    const audio = new EvilChaseAudio(getSelectedCharacter() === "oldtimer" ? "slasher" : "bff");
    evilAudioRef.current = audio;
    evilBgmHeldRef.current = false;
    return () => { audio.dispose(); evilAudioRef.current = null; };
  }, [levelId, resetKey]);

  // BGM: stop on unmount only. The parent (Index) decides which track to
  // play based on the current screen (menu vs playing) so we don't race
  // with the menu music here. Restart on retry is also driven by the
  // parent via screen/levelId/resetKey transitions.
  useEffect(() => {
    return () => { stopBgm(); ssjAudio.stop(); sfx.shineStop(); sfx.rainStop(); sfx.windStop(); sfx.slideStop(); sfx.laserStop(); setCelestialMode(false); setThunderMode(false); setMetalMode(false); setWoodMode(false); setGrassMode(false); };
  }, []);

  // BGM: pause/resume with the game's pause state — but keep playing when
  // an overlay (win/death) wants the music to continue in the background.
  useEffect(() => {
    if (paused && !keepAudio) pauseBgm(); else if (!evilBgmHeldRef.current) resumeBgm();
  }, [paused, keepAudio]);

  // keys
  useEffect(() => {
    let cheatBuf = "";
    // Shared activation: turn the player into invboi. Used by both the
    // "invboi" cheat code and by walking into the invboi-star pickup.
    const activateInvboi = () => {
      const r = refs.current;
      if (!r || !r.player.alive || r.finished || r.player.starman) return;
      r.player.starman = true;
      r.player.starTimer = 0;
      const inJrb = levelIdRef.current === "just-run-bro";
      r.player.somSom = inJrb;
      r.player.invuln = Math.max(r.player.invuln, 9999);
      unlockAudio();
      if (inJrb) playSomSomBgm();
      else if (levelIdRef.current === "chase") playChaseStarmanLayer();
      else if (levelIdRef.current !== "evil-you" && !usesSaiyanAura(getSelectedCharacter())) playStarmanBgm();
      sfx.shineStart();
      setCelestialMode(true, { replaceDefaults: !inJrb });
      setThunderMode(inJrb);
      burst(r, r.player.x + r.player.w / 2, r.player.y + r.player.h / 2, inJrb ? "#22e2ff" : "#ffd11a", 24, 380);
      if (!inJrb && usesSaiyanAura(getSelectedCharacter())) { r.player.ssjT = 0; r.player.ssjHold = 0; ssjAudio.charge(); }
    };
    const down = (e: KeyboardEvent) => {
      keysRef.current[e.code] = true;
      if (pausedRef.current || (levelIdRef.current === "tutorial" && tutorialRef.current.active >= 0)) {
        if (matchesAction(e.code, "jump") || matchesAction(e.code, "slide")) e.preventDefault();
        return;
      }
      if (e.code === "KeyR" && refs.current?.evilChase) {
        e.preventDefault();
        const r = refs.current;
        if (!e.repeat && !pausedRef.current && r.player.alive && !r.finished && r.evilChase && pressBox(r.evilChase, r.player)) {
          sfx.menuClick();
          r.score += 100;
        }
        return;
      }
      if (refs.current?.boss?.phase === "intro") {
        e.preventDefault();
        keysRef.current[e.code] = false;
        return;
      }
      // cheat code: type "invboi" to enter starman mode
      if (e.key && e.key.length === 1 && /[a-zA-Z]/.test(e.key)) {
        cheatBuf = (cheatBuf + e.key.toLowerCase()).slice(-12);
        if (cheatBuf.endsWith("invboi")) {
          activateInvboi();
          cheatBuf = "";
        }
      }
      // Press E next to a level NPC to talk to them. Takes priority over the
      // invboi-star spawn below (MAYHEM levels are the only ones with NPCs).
      if (e.code === "KeyE" && refs.current) {
        const r = refs.current;
        const near = nearbyNpc(r);
        if (near && r.player.alive && !r.finished) {
          onNpcInteractRef.current?.(near.id);
          return;
        }
      }
      // Press E to spawn an invboi-star pickup in front of the player.
      // Touching it activates invboi mode (same as the cheat code).
      if (e.code === "KeyE" && refs.current) {
        const r = refs.current;
        if (r.player.alive && !r.finished && !r.player.starman && !r.invboiPickup) {
          const p = r.player;
          // Spawn ~80px in front of the player at chest height.
          const ahead = 80 * p.facing;
          const fromX = p.x + p.w / 2 + 6 * p.facing; // streak origin: player edge
          r.invboiPickup = {
            x: p.x + p.w / 2 + ahead,
            y: p.y + p.h * 0.4,
            t: 0,
            bobPhase: Math.random() * Math.PI * 2,
            spawnT: 0,
            spawnFromX: fromX,
            facing: p.facing,
          };
          unlockAudio();
          // whoosh: short pitched sweep + airy noise burst
          sfx.spawnWhoosh();
          // little burst at the spawn point
          const sx0 = p.x + p.w / 2 + ahead;
          const sy0 = p.y + p.h * 0.4;
          burst(r, sx0, sy0, "#fff5a3", 12, 240);
          // Sketchy stick-figure sparkle particles — small "star" particles
          // (rendered as sketchy stars by the existing particle renderer)
          // plus a few ink-dark shards for hand-drawn texture.
          for (let i = 0; i < 10; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 80 + Math.random() * 200;
            spawnParticle(r, {
              x: sx0 + (Math.random() - 0.5) * 14,
              y: sy0 + (Math.random() - 0.5) * 14,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 60,
              color: Math.random() < 0.5 ? "#ffd11a" : "#fff5a3",
              size: 3 + Math.random() * 3,
              life: 0.45 + Math.random() * 0.35,
              kind: "star",
              angle: Math.random() * Math.PI,
            });
          }
          for (let i = 0; i < 6; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 60 + Math.random() * 160;
            spawnParticle(r, {
              x: sx0, y: sy0,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp - 40,
              color: "#1a1a1a",
              size: 1.5 + Math.random() * 1.5,
              life: 0.30 + Math.random() * 0.25,
              kind: "shard",
              angle: Math.random() * Math.PI,
            });
          }
        }
      }
      if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
        e.preventDefault();
      }
      // parry — bound action
      if (matchesAction(e.code, "parry") && refs.current) {
        unlockAudio();
        const r = refs.current;
        if (r.player.parryCooldown <= 0 && r.player.parrying <= 0) {
          const isAlt = getSelectedCharacter() === "x3mode";
          const win = Math.max(0.05, PARRY_WINDOW - (isAlt ? 0.1 : 0));
          r.player.parrying = win;
          // Boss fights: shorter cooldown so the player can keep up with the
          // knight's quick attacks, but still long enough that you can't just
          // mash the button — must be a deliberate retry after the active
          // window closes.
          const cd = r.boss ? win + 0.18 : PARRY_COOLDOWN + win;
          r.player.parryCooldown = cd;
          // i-frames for the entire parry active window so you can't get hit while parrying
          if (r.player.invuln < win) r.player.invuln = win;
          sfx.parryStart();
        }
      }
      // dash — bound action. Direction comes from currently held movement
      // keys (8-way). If nothing is held, dash horizontally in facing dir.
      // Pressing dash + jump together performs a "dash jump".
      if (matchesAction(e.code, "dash") && refs.current) {
        unlockAudio();
        const r = refs.current;
        const p = r.player;
        // INVBOI vs BOSS: replace dash with a HELD LASER attack.
        if (p.starman && r.boss && !r.boss.defeated && p.alive) {
          if (!p.laserActive && !e.repeat) {
            p.laserActive = true;
            p.laserDir = p.facing;
            p.laserDamageTick = 0;
            p.beamTime = 0.2; // pose hint
            p.beamGrounded = p.onGround;
            unlockAudio();
            sfx.laserStart();
            r.shake = Math.max(r.shake, 0.25);
          }
          return;
        }
        // SUPER DASH (just-run-bro only): hold dash for increasing speed.
        // No cooldown, no normal dash sfx — just a single whoosh on press.
        if (levelIdRef.current === "just-run-bro") {
          if (!p.superDashing && p.alive && !e.repeat) {
            p.superDashing = true;
            p.superDashTime = 0;
            p.hStretch = 1;
            sfx.superDash();
            // dedicated super-dash burst VFX (~0.18s)
            r.superDashBurst = {
              x: p.x + p.w / 2,
              y: p.y + p.h / 2,
              t: 0,
              facing: p.facing,
            };
            r.shake = Math.max(r.shake, 0.7);
            r.freezeFrames = Math.max(r.freezeFrames, 3);
            r.glitch = Math.max(r.glitch, 0.4);
          }
          return;
        }
        // Invboi: shorter cooldown + must finish most of the active dash
        // before re-igniting (prevents single-frame spam, still feels fast).
        const canDash = p.starman
          ? (p.dashCooldown <= DASH_COOLDOWN * 0.55 && p.dashTime <= DASH_DURATION * 0.35)
          : (p.dashCooldown <= 0 && p.dashTime <= 0);
        if (canDash && p.alive) {
          const k = keysRef.current;
          const b = getLiveBinds();
          let dx = 0, dy = 0;
          if (isPressed(k, "left",  b)) dx -= 1;
          if (isPressed(k, "right", b)) dx += 1;
          const jumpAlso = isPressed(k, "jump", b);
          const downHeld = isPressed(k, "slide", b);
          if (jumpAlso) dy -= 1;
          if (downHeld) dy += 1;
          igniteDash(r, p, dx, dy, jumpAlso);
        }
      }
      // OLD TIMER — Feral Chomp (KeyB).
      if (e.code === "KeyB" && refs.current && !e.repeat && getSelectedCharacter() === "oldtimer") {
        const p = refs.current.player;
        if (canChomp(p.alive, p.chompT, p.chompCd)) {
          unlockAudio();
          p.chompT = 0;
          p.chompCd = CHOMP_COOLDOWN;
        }
      }
      // THE ALTERNATE — charged punch (KeyB). Hold to charge; auto-fires
      // at 3s. Released early = cancel. Only usable by x3mode.
      if (e.code === "KeyB" && refs.current && !e.repeat) {
        const r = refs.current;
        const p = r.player;
        if (getSelectedCharacter() === "x3mode" && p.alive && p.punchCharge < 0 && p.punchFireT <= 0) {
          unlockAudio();
          p.punchCharge = 0;
          p.punchHit = false;
        }
      }
    };
    const up = (e: KeyboardEvent) => {
      keysRef.current[e.code] = false;
      // release super dash
      if (matchesAction(e.code, "dash") && refs.current) {
        const p = refs.current.player;
        if (p.superDashing) {
          p.superDashing = false;
          p.superDashTime = 0;
        }
        if (p.laserActive) {
          p.laserActive = false;
          sfx.laserStop();
        }
      }
      // KeyB release — cancel charge if not fully charged.
      if (e.code === "KeyB" && refs.current) {
        const p = refs.current.player;
        if (p.punchCharge >= 0 && p.punchCharge < 3) {
          // Tap-fire: release early triggers a shorter lunge punch.
          p.punchTapFire = true;
          p.punchCharge = 3;
        }
      }
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);

  // main loop
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastHud = 0;
    let lastPausedRender = 0;

    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const r = refs.current;
      const c = canvasRef.current;
      if (!r || !c) return;
      const realDt = Math.min(0.033, (t - last) / 1000);
      let dt = realDt;
      const tutorial = tutorialRef.current;
      if (levelIdRef.current === "tutorial" && !marathonRef.current && !paused && !r.finished && r.player.alive) {
        if (tutorial.active < 0) {
          const next = lessonAt(r.player.x, tutorial.seen);
          if (next >= 0) {
            for (let i = 0; i <= next; i++) tutorial.seen.add(i);
            tutorial.active = next; tutorial.elapsed = 0; setTutorialLabel(next);
          }
        }
        if (tutorial.active >= 0) {
          tutorial.elapsed += realDt;
          const beat = lessonBeat(tutorial.elapsed);
          dt *= beat.scale;
          // Lesson time is not counted as active run time.
          r.startedAt += (realDt - dt) * 1000;
          setTutorialMix(beat.mix);
          if (beat.done) { tutorial.active = -1; setTutorialLabel(-1); setTutorialMix(0); }
        }
      }
      c.dataset.tutorialPhase = tutorial.active < 0 ? "running" : dt === 0 ? "frozen" : "transition";
      last = t;
      // The chase OST stays silent until the player steps inside the outer
      // radius; the band latch keeps it alive until they fully escape.
      const chaseHeard = (r.evilChase?.band ?? 0) > 0;
      // The level song steps aside while any radius music is playing.
      if (r.evilChase && chaseHeard !== evilBgmHeldRef.current) {
        evilBgmHeldRef.current = chaseHeard;
        if (chaseHeard) pauseBgm(); else if (!paused) resumeBgm();
      }
      evilAudioRef.current?.setActive(!paused && !r.finished && r.player.alive && chaseHeard);
      evilAudioRef.current?.setBand(r.evilChase?.band ?? 0);
      sfx.characterPowered(r.player.starman);
      if (!paused && !r.finished && r.player.alive) {
        if (r.freezeTime > 0) {
          r.freezeTime = Math.max(0, r.freezeTime - dt);
          // Still tick boss explosion VFX during freeze for snappy visual.
          for (const ex of r.bossExplosions) ex.t += dt;
        } else {
          // The entrance is a cutscene: physics may settle the player onto the
          // floor, but keyboard/touch movement cannot interrupt the camera pan.
          if (dt > 0) update(r, dt, r.boss?.phase === "intro" || tutorial.active >= 0 ? {} : keysRef.current);
        }
      }
      sfx.stoneScrape(r.player.onGround, r.player.vx, r.player.sliding, !paused && !r.finished && r.player.alive && r.freezeTime <= 0 && tutorial.active < 0 && r.boss?.phase !== "intro");
      if (!paused && !r.player.alive && r.deathFxT > 0) {
        // Player is dead but the death FX is still playing: keep particles,
        // camera shake and the freeze counter ticking so the explosion animates.
        r.deathFxT = Math.max(0, r.deathFxT - dt);
        if (r.freezeFrames > 0) r.freezeFrames--;
        if (r.shake > 0) r.shake = Math.max(0, r.shake - dt * 3);
        for (const pa of r.particles) {
          pa.life -= dt;
          pa.vy += 600 * dt * (pa.kind === "smear" ? 0 : 1);
          pa.x += pa.vx * dt;
          pa.y += pa.vy * dt;
          if (pa.angle !== undefined) pa.angle += dt * 8;
        }
        r.particles = r.particles.filter((x) => x.life > 0);
      }
      if (paused && t - lastPausedRender < 250) return;
      if (paused) lastPausedRender = t;
      render(c, r, size.w, size.h);
      if (tutorial.active >= 0 && r.player.alive && !r.finished) {
        const ctx = c.getContext("2d");
        if (ctx) {
          const lesson = TUTORIAL_LESSONS[tutorial.active];
          const target = lesson as { tx?: number; ty?: number };
          const px = (r.player.x + r.player.w/2 - Math.floor(r.cameraX)) * r.cameraZoom;
          const py = (r.player.y + r.player.h/2 - Math.floor(r.cameraY)) * r.cameraZoom;
          let x = target.tx === undefined ? px : (target.tx - Math.floor(r.cameraX)) * r.cameraZoom;
          let y = target.ty === undefined ? py : (target.ty - Math.floor(r.cameraY)) * r.cameraZoom;
          // If a fast approach leaves the target outside view, highlight the player instead.
          if (x < 40 || x > size.w-40 || y < 40 || y > size.h-40) { x = px; y = py; }
          const iris = lessonBeat(tutorial.elapsed).iris;
          const radius = 85 + Math.hypot(size.w, size.h) * (1-iris);
          ctx.save(); ctx.setTransform(1,0,0,1,0,0);
          ctx.beginPath(); ctx.rect(0,0,size.w,size.h); ctx.arc(x,y,radius,0,Math.PI*2,true);
          ctx.fillStyle = "rgba(10,8,13,0.88)"; ctx.fill("evenodd");
          ctx.strokeStyle = "#f5234c"; ctx.lineWidth = 4;
          ctx.beginPath();
          for(let i=0;i<=70;i++) { const angle=i/70*Math.PI*2; const rr=radius+Math.sin(i*2.7)*2; const xx=x+Math.cos(angle)*rr, yy=y+Math.sin(angle)*rr; if(i===0)ctx.moveTo(xx,yy);else ctx.lineTo(xx,yy); }
          ctx.closePath(); ctx.stroke(); ctx.restore();
        }
      }

      // HUD
      if (t - lastHud >= 100 || r.finished || !r.player.alive) {
        lastHud = t;
        const speed = Math.abs(r.player.vx);
        const mach = machTier(speed);
        onHud({
          hp: r.player.hp,
          mach,
          speed,
          score: r.score,
          combo: r.combo,
          progress: Math.min(1, r.player.x / r.level.width),
          timeMs: r.boss?.phase === "intro" ? 0 : r.finished ? r.finishTime : performance.now() - r.startedAt,
          parryReady: r.player.starman ? true : r.player.parryCooldown <= 0,
          parryCooldown: r.player.starman ? 0 : Math.max(0, r.player.parryCooldown),
          dashCooldown: r.player.starman ? 0 : Math.max(0, r.player.dashCooldown),
          dashCooldownMax: DASH_COOLDOWN,
          // Zoom is anchored on the player sprite, so the player's own
          // on-screen position is just their offset from the camera.
          playerScreenX: (r.player.x + r.player.w * 0.5 - r.cameraX) * (size.dw / size.w),
          playerScreenY: (r.player.y + r.player.h * 0.5 - r.cameraY) * (size.dh / size.h),
          starman: r.player.starman,
          somSom: r.player.somSom,
        });
      }

      if (!r.player.alive && !r.finished) {
        r.finished = true;
        r.finishTime = performance.now() - r.startedAt;
        const isAlt = getSelectedCharacter() === "x3mode";
        if (isAlt) {
          // Big red particle explosion with moving debris + glass shatter stinger.
          const cx = r.player.x + r.player.w / 2;
          const cy = r.player.y + r.player.h / 2;
          for (let i = 0; i < 60; i++) {
            const a = Math.random() * Math.PI * 2;
            const spd = 260 + Math.random() * 640;
            spawnParticle(r, {
              x: cx, y: cy,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd - 120,
              color: Math.random() < 0.5 ? "#ff2a3a" : "#f5234c",
              size: 3 + Math.random() * 5,
              life: 0.7 + Math.random() * 0.6,
              kind: "shard",
            });
          }
          for (let i = 0; i < 24; i++) {
            const a = Math.random() * Math.PI * 2;
            spawnParticle(r, {
              x: cx, y: cy,
              vx: Math.cos(a) * (120 + Math.random() * 320),
              vy: Math.sin(a) * (120 + Math.random() * 320),
              color: "#ff7a8a",
              size: 6 + Math.random() * 6,
              life: 0.5 + Math.random() * 0.4,
              kind: "smear",
            });
          }
          r.shake = Math.max(r.shake, 1.2);
          r.freezeFrames = Math.max(r.freezeFrames, 8);
          r.deathFxT = 1.5;
          // The body is gone — hide the sprite and wipe its afterimage trail.
          r.hidePlayer = true;
          r.afterimages = [];
          sfx.glassShatter();
        }
        sfx.die();
        if (isAlt) {
          // Let the explosion FX fully play out, then a 0.2s beat before the death screen.
          deathTimeoutRef.current = window.setTimeout(() => onDeath(), 1500);
        } else {
          onDeath();
        }
      }
      if (r.finished && r.player.alive && r.finishTime === 0) {
        // shouldn't happen; finish handled in update
      }
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      sfx.stoneScrapeStop();
      if (deathTimeoutRef.current !== null) {
        clearTimeout(deathTimeoutRef.current);
        deathTimeoutRef.current = null;
      }
    };
  }, [size.w, size.h, paused, onHud, onDeath, onFinish]);

  useEffect(() => {
    const r = refs.current;
    if (r && receptionistWaveKey > 0) r.receptionistWaveStart = r.time;
  }, [receptionistWaveKey]);

  return (
    <div className="relative mx-auto" style={{ width: size.dw, height: size.dh }}>
      <canvas
        ref={canvasRef}
        aria-label="Platformer gameplay"
        width={size.w}
        height={size.h}
        className={fullscreen ? "block bg-paper" : "block scribble-border bg-paper"}
        style={{ width: size.dw, height: size.dh, imageRendering: "pixelated" }}
      />
      {levelId === "tutorial" && !startAsInvboi && tutorialLabel >= 0 && !paused && (
        <div role="status" data-testid="tutorial-lesson" className="pointer-events-none absolute inset-x-0 top-[18%] text-center px-5 text-white">
          <div className="font-marker text-3xl sm:text-5xl -rotate-2" style={{ textShadow: "3px 3px 0 #000" }}>{TUTORIAL_LESSONS[tutorialLabel].title}</div>
          <div className="font-scribble text-xl sm:text-3xl mt-4" style={{ textShadow: "2px 2px 0 #000" }}>{TUTORIAL_LESSONS[tutorialLabel].body.replace(/\{(left|right|jump|slide|parry|dash)\}/g, (_, action) => keyLabel(getLiveBinds()[action][0]))}</div>
          {getSelectedCharacter() === "x3mode" && <div className="font-scribble text-lg mt-2">The Alternate: one hit shatters you. Tap B to jab; hold B for a charged punch.</div>}
          <div className="font-marker text-sm mt-5">RESUMES AUTOMATICALLY · ESC TO EXIT</div>
        </div>
      )}
    </div>
  );

  // ----- helpers in closure -----
  function machTier(speed: number) {
    let tier = 0;
    for (let i = MACH_THRESHOLDS.length - 1; i >= 0; i--) {
      if (speed >= MACH_THRESHOLDS[i]) { tier = i; break; }
    }
    return tier;
  }

  function spawnParticle(r: GameRefs, p: Partial<Particle> & { x: number; y: number }) {
    r.particles.push({
      x: p.x, y: p.y,
      vx: p.vx ?? 0, vy: p.vy ?? 0,
      life: p.life ?? 0.4, maxLife: p.life ?? 0.4,
      color: p.color ?? "#141414",
      size: p.size ?? 3,
      kind: p.kind ?? "spark",
      angle: p.angle ?? 0,
    });
  }

  function burst(r: GameRefs, x: number, y: number, color: string, n = 14, speed = 280) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      spawnParticle(r, {
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
        color, size: 2 + Math.random() * 3,
        life: 0.35 + Math.random() * 0.3,
        kind: Math.random() < 0.4 ? "shard" : "spark",
        angle: Math.random() * Math.PI,
      });
    }
  }

  // Big celebratory boss-explosion: layered ring + colorful debris + freeze.
  // cx/cy are world coords for the particle bursts; the ring VFX is drawn
  // at the boss's live screen position so it tracks him as he retreats.
  function triggerBossDefeat(r: GameRefs, cx: number, cy: number) {
    const boss = r.boss;
    if (!boss) return;
    boss.defeated = true;
    boss.defeatT = 0;
    boss.retreatX = 0;
    boss.retreatY = 0;
    boss.retreatVx = 220;
    boss.retreatVy = -160;
    r.freezeTime = Math.max(r.freezeTime, 1.5);
    r.shake = Math.max(r.shake, 1.2);
    r.bossExplosions.push({ x: 0, y: 0, t: 0, dur: 1.2 }); // x/y unused; ring tracks boss
    burst(r, cx, cy, "#ffffff", 50, 540);
    burst(r, cx, cy, "#fff34a", 40, 460);
    burst(r, cx, cy, "#ff7a1a", 36, 420);
    burst(r, cx, cy, "#f5234c", 30, 380);
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 200 + Math.random() * 360;
      spawnParticle(r, {
        x: cx, y: cy,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120,
        color: i % 2 ? "#ffffff" : "#fff34a",
        size: 5 + Math.random() * 4,
        life: 0.7 + Math.random() * 0.5,
        kind: "shard",
        angle: Math.random() * Math.PI,
      });
    }
    }
  function igniteDash(r: GameRefs, p: Player, dx: number, dy: number, jumpAlso: boolean) {
    if (dx === 0 && dy === 0) dx = p.facing;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len, ny = dy / len;
    const along = p.vx * nx + p.vy * ny;
    // THE ALTERNATE — dash goes farther.
    const distMul = getSelectedCharacter() === "x3mode" ? 1.4 : 1;
    const newAlong = Math.max(along, 0) + (DASH_IMPULSE + DASH_BONUS) * distMul;
    p.vx += (newAlong - along) * nx;
    p.vy += (newAlong - along) * ny;
    if (jumpAlso && p.onGround) {
      p.vy = Math.min(p.vy, -JUMP_VEL);
      p.onGround = false;
      p.squash = 1;
      sfx.jump();
    }
    sfx.dash();
    p.dashTime = DASH_DURATION;
    p.dashCooldown = DASH_COOLDOWN;
    p.dashVx = nx; p.dashVy = ny;
    p.dashAirJumpUsed = false;
    p.facing = dx >= 0 ? 1 : -1;
    p.hStretch = 1;
    if (p.invuln < DASH_DURATION) p.invuln = DASH_DURATION;
    burst(r, p.x + p.w / 2, p.y + p.h / 2, "#22e2ff", 14, 320);

    const cxp = p.x + p.w / 2;
    const cyp = p.y + p.h / 2;
    for (let i = 0; i < 10; i++) {
      const back = 10 + i * 6;
      const jitter = (Math.random() - 0.5) * 14;
      spawnParticle(r, {
        x: cxp - nx * back + (-ny) * jitter,
        y: cyp - ny * back + (nx) * jitter,
        vx: -nx * (220 + Math.random() * 160),
        vy: -ny * (220 + Math.random() * 160),
        color: "#22e2ff",
        size: 3 + Math.random() * 2,
        life: 0.18 + Math.random() * 0.12,
        kind: "smear",
        angle: Math.atan2(ny, nx),
      });
    }
    const ghostFrame = Math.floor(r.time * 14);
    for (let i = 1; i <= 4; i++) {
      const back = i * 14;
      r.afterimages.push({
        x: p.x - nx * back,
        y: p.y - ny * back,
        w: p.w, h: p.h,
        facing: p.facing,
        sliding: false,
        diving: false,
        state: "dash",
        frame: ghostFrame,
        life: 0.22 - i * 0.02,
        maxLife: 0.22,
        color: "#22e2ff",
      });
    }
    sfx.parryStart();
    sfx.mach();
  }

  function fireBeam(r: GameRefs, p: Player) {
    const speed = 1600;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h * 0.4;
    const vx = p.facing * speed;
    r.beams.push({
      x: cx + p.facing * 18,
      y: cy,
      vx,
      vy: 0,
      life: 0,
      maxLife: 0.6,
      hit: false,
    });
    p.beamTime = 0.18;
    p.beamGrounded = p.onGround;
    p.beamCooldown = 0.22;
    burst(r, cx + p.facing * 22, cy, "#ffe34a", 6, 220);
    sfx.dash();
    r.shake = Math.max(r.shake, 0.18);
  }

  /**
   * Power Old Timer's transformation down: the aura, i-frames and cheat BGM
   * all go, the power-off cue plays, and the level's own track comes back.
   */
  function endSsjTransform(r: GameRefs) {
    const p = r.player;
    p.starman = false;
    p.somSom = false;
    p.ssjT = -1;
    p.ssjHold = -1;
    p.invuln = 0;
    p.laserActive = false;
    p.beamTime = 0;
    r.punchZoom = 1;
    ssjActiveRef.current = false;
    ssjAudio.powerOff();
    sfx.shineStop();
    setCelestialMode(false);
    setThunderMode(false);
    burst(r, p.x + p.w / 2, p.y + p.h / 2, "#ffd84a", 18, 300);
    // The cheat track replaced the level's music (except in the clone chase,
    // which never played it, and marathon, which owns its own starman mix).
    if (marathonRef.current) return;
    if (levelId === "chase") stopStarmanLayer();
    else playBgmFor(levelId, true);
  }

  function update(r: GameRefs, dt: number, keys: Keys) {
    r.time += dt;
    const p = r.player;
    const onGround = p.onGround;
    const isAlt = getSelectedCharacter() === "x3mode";

    // starman cheat: keep i-frames topped up. Stars are drawn around the
    // player in render() (blinking in place) instead of spawning particles.
    if (p.starman) {
      p.invuln = Math.max(p.invuln, 1);
      // dash cools down faster (but not instant) so it's chainable, not spammy
      if (p.dashCooldown > 0) p.dashCooldown = Math.max(0, p.dashCooldown - dt * 2.5);
      p.parryCooldown = 0;
    }

    // ============ OLD TIMER — Feral Chomp ============
    if (p.chompCd > 0) p.chompCd -= dt;
    if (p.chompT >= 0) {
      const before = chompPhase(p.chompT);
      p.chompT += dt;
      const ph = chompPhase(p.chompT);
      if (ph === "windup") {
        p.vx *= Math.max(0, 1 - dt * 10);
      } else if (ph === "lunge") {
        if (before === "windup") {
          sfx.dash();
          r.shake = Math.max(r.shake, 0.35);
          p.hStretch = 0.8;
        }
        p.vx = p.facing * Math.max(Math.abs(p.vx), CHOMP_LUNGE_SPEED);
        p.invuln = Math.max(p.invuln, 0.08);
        const hx = p.facing > 0 ? p.x + p.w : p.x - CHOMP_REACH;
        for (const e of r.level.enemies) {
          if (!e.alive) continue;
          if (rectOverlap(hx, p.y - 8, CHOMP_REACH, p.h + 16, e.x, e.y, e.w, e.h)) {
            e.hitFlash = 0.3;
            if (e.kind === "chaser") { e.vx = p.facing * 1200; e.stunTimer = 1.5; }
            else {
              e.alive = false;
              r.combo += 1;
              r.comboTimer = 2.5;
              r.score += 250 * Math.max(1, r.combo);
            }
            sfx.enemyKill();
            r.freezeFrames = Math.max(r.freezeFrames, 4);
            burst(r, e.x + e.w / 2, e.y + e.h / 2, INK, 14, 420);
          }
        }
      } else if (ph === "chew" && before === "lunge") {
        burst(r, p.x + p.w / 2 + p.facing * 24, p.y + 14, INK, 6, 220);
      } else if (ph === "none") {
        p.chompT = -1;
      }
    }

    // ============ THE ALTERNATE — charged punch ============
    // Ease the punch zoom back toward its target every frame.
    if (p.ssjT >= 0) {
      const before = p.ssjT;
      p.ssjT += dt;
      if (before < SSJ_CHARGE && p.ssjT >= SSJ_CHARGE) { ssjAudio.burst(); if (levelIdRef.current !== "evil-you" && levelIdRef.current !== "chase") playSsjBgm(); }
      if (ssjPhase(p.ssjT) === "charge") { p.vx = 0; if (p.vy < 0) p.vy = 0; }
      r.punchZoom = ssjZoom(p.ssjT);
      if (ssjPhase(p.ssjT) === "done") { p.ssjT = -1; r.punchZoom = 1; }
    }
    if (p.ssjT < 0 && !p.starman && ssjActiveRef.current) { ssjActiveRef.current = false; ssjAudio.powerOff(); }
    if (p.starman && usesSaiyanAura(getSelectedCharacter()) && !p.somSom) ssjActiveRef.current = true;
    // The transformation holds for SSJ_DURATION seconds, then powers itself
    // down: aura gone, i-frames gone, power-off cue.
    if (p.ssjHold >= 0) {
      p.ssjHold += dt;
      if (ssjExpired(p.ssjHold)) endSsjTransform(r);
    }
    if (p.ssjT < 0) {
      let target = 1;
      if (p.punchCharge >= 2 && p.punchCharge < 2.7) target = 1.4;
      r.punchZoom += (target - r.punchZoom) * Math.min(1, dt * 6);
      if (Math.abs(r.punchZoom - target) < 0.005) r.punchZoom = target;
    }
    if (p.punchCharge >= 0 && p.alive) {
      // Freeze horizontal drift so he plants his feet.
      p.vx *= Math.max(0, 1 - dt * 8);
      p.punchCharge += dt;
      // Charge line particles — rate grows with charge phase.
      const rate = p.punchCharge < 1 ? 12 : p.punchCharge < 2 ? 28 : 50;
      const chance = rate * dt;
      const emit = Math.floor(chance) + (Math.random() < (chance % 1) ? 1 : 0);
      for (let i = 0; i < emit; i++) {
        const ang = Math.random() * Math.PI * 2;
        const rad = 24 + Math.random() * 16;
        const ox = Math.cos(ang) * rad;
        const oy = Math.sin(ang) * rad * 1.2;
        spawnParticle(r, {
          x: p.x + p.w / 2 + ox,
          y: p.y + p.h / 2 + oy,
          vx: -ox * (2 + p.punchCharge),
          vy: -oy * (2 + p.punchCharge),
          color: "#ff6a7a",
          size: 2 + Math.random() * 2,
          life: 0.18 + Math.random() * 0.1,
          kind: "smear",
          angle: ang,
        });
      }
      // Sec 2+: rumble the camera.
      if (p.punchCharge >= 1) r.shake = Math.max(r.shake, 0.25);
      if (p.punchCharge >= 2) r.shake = Math.max(r.shake, 0.4);
      // Sec 3 (aim window) — invincible.
      if (p.punchCharge >= 2) p.invuln = Math.max(p.invuln, 0.2);
      // Auto-fire at 3s.
      if (p.punchCharge >= 3) {
        // FIRE!
        const tap = p.punchTapFire;
        p.punchTapFire = false;
        p.punchCharge = -1;
        p.punchFireT = tap ? 0.22 : 0.79;
        p.invuln = Math.max(p.invuln, tap ? 0.15 : 0.85);
        r.punchZoom = 1; // snap back
        // Lunge forward — tap is a mid jab, full charge is a huge lunge.
        p.vx = p.facing * (tap ? 900 : 2200);
        p.hStretch = 1;
        p.punchHit = false;
        p.punchHeldFire = !tap;
        r.shake = Math.max(r.shake, 0.9);
        r.freezeFrames = Math.max(r.freezeFrames, 5);
        sfx.dash();
        burst(r, p.x + p.w / 2 + p.facing * 60, p.y + p.h / 2, "#ff2a3a", 22, 500);
      }
    }
    // Fire follow-through — dust behind + light-red action lines + continuous hitbox.
    if (p.punchFireT > 0) {
      p.punchFireT -= dt;
      p.invuln = Math.max(p.invuln, 0.1);
      const held = p.punchHeldFire;
      if (p.punchFireT <= 0) p.punchHeldFire = false;
      const reach = held ? 220 : 90;
      const hx = p.facing > 0 ? p.x + p.w : p.x - reach;
      const hy = p.y - 12;
      const hw = reach;
      const hh = p.h + 24;
      for (const e of r.level.enemies) {
        if (!e.alive) continue;
        if ((e.stunTimer ?? 0) > 0) continue; // already punched this swing
        if (rectOverlap(hx, hy, hw, hh, e.x, e.y, e.w, e.h)) {
          p.punchHit = true;
          e.vx = p.facing * (held ? 2200 : 1400);
          e.stunTimer = 2;
          e.hitFlash = 0.3;
          if (e.kind !== "chaser") {
            e.alive = false;
            r.combo += 1;
            r.comboTimer = 2.5;
            r.score += 300 * Math.max(1, r.combo);
            sfx.enemyKill();
          }
          for (let i = 0; i < 12; i++) {
            spawnParticle(r, {
              x: e.x + e.w / 2,
              y: e.y + e.h / 2,
              vx: p.facing * (500 + Math.random() * 600),
              vy: -200 - Math.random() * 300,
              color: "#f5234c",
              size: 3 + Math.random() * 3,
              life: 0.4 + Math.random() * 0.3,
              kind: "shard",
            });
          }
        }
      }
      const back = -p.facing;
      // Ground dust plumes
      for (let i = 0; i < 3; i++) {
        spawnParticle(r, {
          x: p.x + p.w / 2 + back * (10 + Math.random() * 40),
          y: p.y + p.h - Math.random() * 8,
          vx: back * (120 + Math.random() * 220),
          vy: -80 - Math.random() * 120,
          color: "#c8beaa",
          size: 4 + Math.random() * 4,
          life: 0.4 + Math.random() * 0.3,
          kind: "smear",
        });
      }
      // Light-red action lines streaking behind
      for (let i = 0; i < 4; i++) {
        const oy = (Math.random() - 0.5) * p.h * 1.2;
        spawnParticle(r, {
          x: p.x + p.w / 2,
          y: p.y + p.h / 2 + oy,
          vx: back * (600 + Math.random() * 400),
          vy: 0,
          color: "#ff7a8a",
          size: 2 + Math.random() * 2,
          life: 0.18 + Math.random() * 0.12,
          kind: "smear",
          angle: 0,
        });
      }
    }
    // ============ END punch ============


    // input (bound).
    const b = getLiveBinds();
    const left = isPressed(keys, "left", b);
    const right = isPressed(keys, "right", b);
    const jumpHeld = isPressed(keys, "jump", b);
    const slideHeld = isPressed(keys, "slide", b);

    // horizontal accel
    let dir = 0;
    if (left) dir -= 1;
    if (right) dir += 1;
    if (dir !== 0) p.facing = dir > 0 ? 1 : -1;

    const speedMul = (p.starman ? 1.5 : (isAlt ? 1.15 : 1)) * (r.evilChase?.band === 4 ? CHASE_SPEED_MULTIPLIER : 1);
    if (dir !== 0) {
      p.vx += dir * MOVE_ACCEL * speedMul * dt;
    } else {
      // friction (more if not sliding)
      const fr = p.sliding ? SLIDE_FRICTION : FRICTION;
      const sign = Math.sign(p.vx);
      const mag = Math.max(0, Math.abs(p.vx) - fr * dt);
      p.vx = sign * mag;
    }

    // slide (ground) / dive (air) — both on the slide button
    if (slideHeld && onGround && !p.sliding && Math.abs(p.vx) > 120) {
      p.sliding = true;
      p.h = SLIDE_H;
      p.y += PLAYER_H - SLIDE_H;
      // boost in facing dir
      p.vx += p.facing * SLIDE_BOOST;
      r.slideDustTime = 0;
      sfx.slide();
      sfx.slideStart();
    }
    // dive — pressed while airborne
    if (slideHeld && !onGround && !p.diving) {
      p.diving = true;
      p.vx += p.facing * 260;
      p.vy = Math.max(p.vy + 200, 520);
      p.stretch = 1;
      spawnParticle(r, { x: p.x + p.w / 2, y: p.y, vx: -p.facing * 120, vy: -60, color: INK, life: 0.35, size: 3, kind: "smear" });
      sfx.slide();
    }
    if (!slideHeld && p.sliding) {
      // try to stand
      const above = !collidesAt(r, p.x, p.y - (PLAYER_H - SLIDE_H), p.w, PLAYER_H);
      if (above) {
        p.y -= PLAYER_H - SLIDE_H;
        p.h = PLAYER_H;
        p.sliding = false;
        r.slideDustTime = 0;
        sfx.slideEnd();
      }
    }
    // Keep slide audio; artwork follows the player on its own animation clock.
    if (p.sliding && p.alive) {
      const intensity = Math.max(0, Math.min(1, (Math.abs(p.vx) - 120) / 700));
      sfx.slideIntensity(intensity);
      r.slideDustTime += dt;
    } else {
      r.slideDustTime = 0;
      sfx.slideStop();
    }

    // jump (also cancels dive when grounded — handled by jump flow naturally)
    const jumpJustPressed = jumpHeld && !p.jumpWasHeld;
    const settings = getSettings();
    const jumpBlockedBySlide = settings.noJumpWhileSliding && p.sliding;
    if (jumpHeld && onGround && !jumpBlockedBySlide) {
      p.vy = -JUMP_VEL;
      p.onGround = false;
      p.squash = 1;
      p.diving = false;
      // Jump dust replaces the old ring puff — world-anchored artwork at the feet.
      r.footstepDust.push({
        x: p.x + p.w / 2,
        y: p.y + p.h + 2,
        facing: p.facing,
        life: 0.3,
        maxLife: 0.3,
        kind: "jump",
      });
      sfx.jump();
    } else if (jumpJustPressed && !onGround && p.dashTime > 0 && !p.dashAirJumpUsed) {
      // mid-air dash-jump: lets the player leap while a dash is active
      p.vy = -JUMP_VEL;
      p.dashAirJumpUsed = true;
      p.diving = false;
      p.squash = 1;
      spawnParticle(r, { x: p.x + p.w / 2, y: p.y + p.h, color: "#22e2ff", vy: -40, life: 0.3, size: 4, kind: "ring" });
      sfx.jump();
    }
    // refill once we touch the ground
    if (onGround) p.dashAirJumpUsed = false;
    p.jumpWasHeld = jumpHeld;
    // variable jump
    if (!jumpHeld && p.vy < -300) p.vy = -300;

    // speed cap (dash impulse can briefly exceed it; we let momentum carry).
    // Super-dash hold (just-run-bro) bypasses the cap entirely.
    if (!p.superDashing) {
      const speedCap = (MAX_SPEED + (p.sliding ? 120 : 0) + (p.dashTime > 0 ? 600 : 0)) * speedMul;
      if (Math.abs(p.vx) > speedCap) p.vx = Math.sign(p.vx) * speedCap;
    }

    // gravity — always on; dash no longer freezes vertical motion
    p.vy += GRAVITY * dt;
    if (p.vy > 1400) p.vy = 1400;

    // dash visual / i-frame window timer (velocity is no longer locked)
    if (p.dashTime > 0) p.dashTime -= dt;
    if (p.dashCooldown > 0) p.dashCooldown -= dt;
    if (p.beamTime > 0) p.beamTime -= dt;
    if (p.beamCooldown > 0) p.beamCooldown -= dt;

    // SUPER DASH (just-run-bro): hold dash to ramp up speed in facing dir.
    if (p.superDashing && p.alive) {
      const prevSdt = p.superDashTime;
      p.superDashTime += dt;
      // When the SUPER DAZH animation kicks in (>=5s), play the WE sting once.
      if (prevSdt < 5 && p.superDashTime >= 5) {
        try {
          const a = new Audio(weSfxUrl);
          a.volume = 0.7;
          a.play().catch(() => {});
        } catch { /* noop */ }
      }
      // Nerfed: gentler accel and a hard top-speed ceiling so it caps out.
      const t = Math.min(p.superDashTime, 12);
      const accel = 500 + t * 160; // ~500 -> ~2420 px/s^2 over 12s
      p.vx += p.facing * accel * dt;
      // hard cap on super dash top speed
      const SUPER_DASH_CAP = 5300;
      if (Math.abs(p.vx) > SUPER_DASH_CAP) p.vx = Math.sign(p.vx) * SUPER_DASH_CAP;
      // gentle continuous horizontal stretch while ramping
      if (p.hStretch < 0.5) p.hStretch = 0.5;
      if (p.invuln < 0.05) p.invuln = 0.05;

      // SUPER DAZH animation FX (only after the ramp threshold)
      if (p.superDashTime >= 5) {
        // vertical cyan speed lines streaking upward past the player
        r.superDashLineTimer -= dt;
        if (r.superDashLineTimer <= 0) {
          r.superDashLineTimer = 0.012;
          const lines = 2;
          for (let i = 0; i < lines; i++) {
            const lx = p.x + p.w / 2 + (Math.random() - 0.5) * (p.w * 2.2);
            const ly = p.y + p.h + 6 + Math.random() * 18;
            const len = 22 + Math.random() * 30;
            const lineCol = p.somSom
              ? (Math.random() < 0.25 ? "#9be8f5" : DARK_CYAN)
              : (Math.random() < 0.25 ? "#ffffff" : "#22e2ff");
            spawnParticle(r, {
              x: lx, y: ly,
              vx: 0,
              vy: -(520 + Math.random() * 380),
              color: lineCol,
              size: len / 2,
              life: 0.22 + Math.random() * 0.12,
              kind: "smear",
            });
          }
        }
      } else {
        r.superDashLineTimer = 0;
      }
      r.superDashFxTimer = 0;
    } else {
      r.superDashFxTimer = 0;
      r.superDashLineTimer = 0;
    }

    // parry timers
    if (p.parrying > 0) p.parrying -= dt;
    if (p.parryCooldown > 0) p.parryCooldown -= dt;
    if (r.bossParryFlash > 0) r.bossParryFlash -= dt;
    if (p.invuln > 0) p.invuln -= dt;
    if (p.hitFlash > 0) p.hitFlash -= dt;
    // critical-hp heartbeat: faint, fast lub-dub when hp is 1
    if (p.alive && p.hp === 1 && getSettings().lowHpHeartbeat) {
      r.heartbeatTimer -= dt;
      if (r.heartbeatTimer <= 0) {
        sfx.heartbeat();
        r.heartbeatTimer = 0.55; // a bit fast, ~110 bpm
      }
    } else {
      r.heartbeatTimer = 0;
    }
    // hurt window: leave red afterimages behind for ~0.5s after a hit
    if (p.hurtTimer > 0) {
      p.hurtTimer -= dt;
      p.hurtAfterTimer -= dt;
      if (p.hurtAfterTimer <= 0) {
        p.hurtAfterTimer = 0.04;
        const life = 0.01;
        r.afterimages.push({
          x: p.x, y: p.y, w: p.w, h: p.h,
          facing: p.facing,
          sliding: false,
          diving: false,
          state: "hurt",
          frame: 0,
          life, maxLife: life,
          color: "#f5234c",
          tintColor: "#f5234c",
          alphaBoost: 1.1,
        });
        if (r.afterimages.length > 40) r.afterimages.splice(0, r.afterimages.length - 40);
      }
    }
    if (p.squash > 0) p.squash = Math.max(0, p.squash - dt * 4);
    // While airborne and falling, stretch the sprite vertically based on
    // downward speed. Drives the squash&stretch render below; gives a juicy
    // "diving raindrop" silhouette before landing. Other systems (jump,
    // ramp boosts) still spike `stretch` to 1 and we just take the max so
    // those moments aren't dampened by this passive driver.
    if (!p.onGround && p.vy > 60) {
      const fallStretch = Math.min(1, (p.vy - 60) / 700);
      if (fallStretch > p.stretch) p.stretch = fallStretch;
      else p.stretch = Math.max(0, p.stretch - dt * 4);
    } else if (p.stretch > 0) {
      p.stretch = Math.max(0, p.stretch - dt * 4);
    }
    if (p.hStretch > 0) p.hStretch = Math.max(0, p.hStretch - dt * 4);
    if (p.smearTimer > 0) p.smearTimer -= dt;
    if (r.superDashBurst) {
      r.superDashBurst.t += dt;
      if (r.superDashBurst.t >= 0.18) r.superDashBurst = null;
    }

    // move + collide axis-separated
    moveAxis(r, "x", p.vx * dt);
    moveAxis(r, "y", p.vy * dt);

    // out of world death
    if (p.y > r.level.height + 200) {
      p.alive = false;
    }

    // mach particles
    const speed = Math.abs(p.vx);
    const mach = machTier(speed);
    if (mach > r.bestMach) { r.bestMach = mach; if (mach >= 1) sfx.mach(); }

    // afterimages — spawn when fast, diving, or dashing
    r.afterTimer -= dt;
    if ((mach >= 1 || p.diving || p.dashTime > 0) && r.afterTimer <= 0 && !(p.starman && !p.somSom && usesSaiyanAura(getSelectedCharacter()))) {
      const superDazh = p.superDashing && p.superDashTime >= 5;
      r.afterTimer = p.starman ? 0.10 : superDazh ? 0.075 : (p.dashTime > 0 ? 0.045 : Math.max(0.065, 0.12 - mach * 0.01));
      const life = p.starman ? 0.20 : (p.dashTime > 0 ? 0.16 : 0.14);
      const rainbowHue = p.starman
        ? (p.somSom ? 190 : Math.floor(r.time * 90) % 360)
        : superDazh ? 190 : undefined;
      const aiState: SpriteState =
        p.dashTime > 0 ? "dash" :
        p.diving ? "dive" :
        p.sliding ? "slide" :
        !p.onGround ? (p.vy > 0 ? "fall" : "jump") :
        (p.superDashing && p.superDashTime >= 5) ? "superDash" :
        Math.abs(p.vx) > 60 ? (mach >= 2 ? "runFast" : "run") :
        "idle";
      // capture the same mach-scaled animation frame the player render uses,
      // so the afterimage trail stays in lock-step with the live sprite.
      const aiFps = aiState === "superDash" ? 8 : 12 + mach * 3;
      const aiFrame = Math.floor(r.time * aiFps);
      r.afterimages.push({
        x: p.x, y: p.y, w: p.w, h: p.h,
        facing: p.facing,
        sliding: p.sliding,
        diving: p.diving,
        state: aiState,
        frame: aiFrame,
        life, maxLife: life,
        color: p.starman
          ? "rainbow"
          : superDazh ? "#22e2ff"
          : p.dashTime > 0 ? "#22e2ff" : p.diving ? "#ffd11a" : MACH_COLORS[Math.max(1, mach)],
        rainbowHue,
      });
      const maxAfterimages = 6;
      if (r.afterimages.length > maxAfterimages) r.afterimages.splice(0, r.afterimages.length - maxAfterimages);
    }
    for (const ai of r.afterimages) ai.life -= dt;
    r.afterimages = r.afterimages.filter((a) => a.life > 0);
    for (const ct of r.chaserTrail) ct.life -= dt;
    r.chaserTrail = r.chaserTrail.filter((c) => c.life > 0);
    if (r.chaserHitFlash > 0) r.chaserHitFlash = Math.max(0, r.chaserHitFlash - dt);

    // Footstep artwork stays where the foot hit the ground, independent of the player.
    for (const dust of r.footstepDust) dust.life -= dt;
    r.footstepDust = r.footstepDust.filter((dust) => dust.life > 0);

    for (const tail of r.slideDustTails) tail.life -= dt;
    r.slideDustTails = r.slideDustTails.filter((tail) => tail.life > 0);
    if (p.alive && p.sliding && p.onGround && Math.abs(p.vx) > 20) {
      r.activeSlideDust = {
        ...slideDustAnchor(p.x, p.y, p.w, p.h, p.facing),
        facing: p.facing, elapsed: r.slideDustTime,
      };
    } else if (r.activeSlideDust) {
      r.slideDustTails.push({ ...r.activeSlideDust, life: 0.28 });
      r.activeSlideDust = null;
    }

    // ----- Skid dust + walking SFX -----
    const speedAbs = Math.abs(p.vx);
    const moveSign = Math.sign(p.vx);
    const inputOpposing = dir !== 0 && moveSign !== 0 && dir !== moveSign;
    const decelerating = (dir === 0 || inputOpposing) && speedAbs > 80;
    const isSkidding = p.onGround && !p.sliding && decelerating;
    r.isSkidding = p.onGround && !p.sliding && inputOpposing && speedAbs > 120;

    if (isSkidding) {
      // dust particle puffs from the trailing foot
      r.skidDustTimer -= dt;
      if (r.skidDustTimer <= 0) {
        r.skidDustTimer = 0.025;
        const intensity = Math.min(1, speedAbs / 500) * (inputOpposing ? 1.4 : 1);
        const puffs = 1 + Math.floor(intensity * 2);
        for (let i = 0; i < puffs; i++) {
          const px = p.x + p.w / 2 - moveSign * (p.w * 0.45 + Math.random() * 6);
          const py = p.y + p.h - 2 - Math.random() * 4;
          spawnParticle(r, {
            x: px, y: py,
            vx: -moveSign * (40 + Math.random() * 80) + (Math.random() - 0.5) * 30,
            vy: -30 - Math.random() * 60,
            color: "#bdbdbd",
            size: 3 + Math.random() * 3,
            life: 0.3 + Math.random() * 0.25,
            kind: "ring",
          });
        }
      }
      // skid sfx (throttled)
      r.skidSfxTimer -= dt;
      if (r.skidSfxTimer <= 0 && speedAbs > 180) {
        r.skidSfxTimer = 0.18;
        sfx.skid();
      }
    } else {
      r.skidDustTimer = 0;
      r.skidSfxTimer = 0;
    }

    // Footsteps — on ground, moving with input, not sliding/skidding.
    // Walks at low speed, runs (faster cadence + punchier sfx) at mach >= 1.
    const isMoving = p.onGround && !p.sliding && dir !== 0 && !inputOpposing && speedAbs > 60;
    if (isMoving) {
      const running = mach >= 1;
      const stepInterval = running
        ? Math.max(0.09, 0.22 - speedAbs * 0.00018)
        : Math.max(0.18, 0.5 - speedAbs * 0.0006);
      r.walkTimer -= dt;
      if (r.walkTimer <= 0) {
        r.walkTimer = stepInterval;
        if (running) sfx.run(); else sfx.step();
        r.footstepDust.push({
          x: p.x + p.w / 2 - moveSign * (p.w / 2 + 20),
          y: p.y + p.h + 2,
          facing: moveSign,
          life: 0.26,
          maxLife: 0.26,
          kind: "kick",
        });
      }
    } else if (!p.onGround) {
      r.walkTimer = 0;
    }

    // Sparse afterimages and footstep dust provide ordinary movement feedback.

    // combo decay
    if (r.comboTimer > 0) {
      r.comboTimer -= dt;
      if (r.comboTimer <= 0) r.combo = 0;
    }
    if (r.shake > 0) r.shake = Math.max(0, r.shake - dt * 3);
    if (r.glitch > 0) r.glitch = Math.max(0, r.glitch - dt * 4);

    if (r.heart && p.alive && !r.finished) {
      const hb = r.heart;
      const res = stepHeartBoss(hb, dt, p, p.parrying > 0);
      if (res.parried) parrySuccess(r, res.parried.x, res.parried.y);
      if (res.bossHit) { r.shake = Math.max(r.shake, 0.5); burst(r, hb.x, hb.y, "#ff3d8b", 26, 420); sfx.hit(); }
      if (res.playerHit && p.invuln <= 0 && !p.starman) damage(r, res.playerHit.x, res.playerHit.y);
      if (hb.defeated && hb.defeatT > 2) r.level.goal = { x: p.x, y: p.y, w: p.w, h: p.h };
    }
    if (r.evilChase) {
      if (r.level.escapeEntrance && beginEscape(r.evilChase, p, r.level.escapeEntrance)) sfx.dash();
      const pose: RoutePoint["pose"] = p.dashTime > 0 ? "dash" : p.diving ? "dive" : p.sliding ? "slide" : !p.onGround ? (p.vy > 0 ? "fall" : "jump") : Math.abs(p.vx) > 60 ? "runFast" : "idle";
      stepEvilChase(r.evilChase, { x: p.x, y: p.y, facing: p.facing, pose }, r.time, dt, r.level.platforms, MAX_SPEED * (isAlt ? 1.15 : 1));
      if (cloneTouchesPlayer(r.evilChase, p) && p.parrying > 0) {
        parryClone(r.evilChase);
        parrySuccess(r, r.evilChase.x + PLAYER_W / 2, r.evilChase.y + PLAYER_H / 2);
      } else if (cloneTouchesPlayer(r.evilChase, p)) {
        p.hp = 0; p.alive = false;
        evilAudioRef.current?.setActive(false);
      }
    }
    

    // enemies update
    for (const e of r.level.enemies) {
      if (!e.alive) continue;
      if (e.hitFlash && e.hitFlash > 0) e.hitFlash -= dt;
      if (e.kind === "grunt") {
        e.x += e.vx * dt;
        // simple ledge / wall turn
        const ahead = collidesAt(r, e.x + (e.vx > 0 ? e.w : -2), e.y, 2, e.h);
        const groundAhead = collidesAt(r, e.x + (e.vx > 0 ? e.w + 2 : -4), e.y + e.h + 2, 2, 4);
        if (ahead || !groundAhead) e.vx = -e.vx;
      } else if (e.kind === "shooter") {
        e.shootTimer = (e.shootTimer ?? 1.2) - dt;
        if (e.shootTimer <= 0) {
          e.shootTimer = 1.4 + Math.random() * 0.6;
          const dx = p.x - e.x;
          const dy = p.y - e.y;
          const len = Math.hypot(dx, dy) || 1;
          const sp = 380;
          r.projectiles.push({
            x: e.x + e.w / 2, y: e.y + e.h / 2,
            vx: (dx / len) * sp, vy: (dy / len) * sp - 30,
            r: 7, alive: true, danger: true,
          });
          sfx.shoot();
        }
      } else if (e.kind === "chaser") {
        // Pursue faster as the run goes on; distance-based catch-up keeps the
        // threat close without replacing the continuous time ramp.
        const stunned = (e.stunTimer ?? 0) > 0;
        if (stunned) {
          e.stunTimer = (e.stunTimer ?? 0) - dt;
          // ride out knockback velocity then settle
          e.x += e.vx * dt;
          e.vx *= 1 - Math.min(1, dt * 2.5);
        } else {
          const ramp = Math.min(360, r.time * 7.5);
          const base = (e.baseSpeed ?? 360) + ramp;
          const gap = (p.x) - (e.x + e.w);
          // if player pulls ahead, accelerate up to +60% to catch up
          const catchup = Math.max(1, Math.min(1.6, gap / 600));
          e.vx = base * catchup;
          e.x += e.vx * dt;
        }
        e.y = (r.level.height - 80) - e.h; // pin to ground

        // red trail ghosts behind the chaser (0.3s lifetime)
        r.chaserTrailTimer -= dt;
        if (r.chaserTrailTimer <= 0) {
          r.chaserTrailTimer = 0.035;
          r.chaserTrail.push({
            x: e.x, y: e.y, w: e.w, h: e.h,
            life: 0.3, maxLife: 0.3,
          });
          if (r.chaserTrail.length > 24) r.chaserTrail.splice(0, r.chaserTrail.length - 24);
        }
      }

      // enemy vs player
      if (rectOverlap(p.x, p.y, p.w, p.h, e.x, e.y, e.w, e.h)) {
        // INVBOI (starman) obliterates ordinary enemies on touch. The chaser
        // is immune and still resolves its normal contact jumpscare below.
        if (p.starman && e.kind !== "chaser") {
          e.alive = false;
          r.combo += 1;
          r.comboTimer = 2.5;
          r.score += 250 * Math.max(1, r.combo);
          // rainbow-ish burst — pick a random hue per call so it varies.
          const hue = Math.floor(Math.random() * 360);
          burst(r, e.x + e.w / 2, e.y + e.h / 2, `hsl(${hue} 95% 60%)`, 22, 360);
          r.shake = Math.max(r.shake, 0.5);
          sfx.enemyKill();
          continue;
        }
        if (e.kind === "chaser") {
          // Chaser is unkillable — only parry pushes it back.
          if (p.parrying > 0) {
            // shove it backwards a long way + stun
            e.vx = -1400;
            e.stunTimer = 0.9;
            parrySuccess(r, e.x + e.w / 2, e.y + e.h / 2);
            e.hitFlash = 0.2;
          } else if (p.starman || p.invuln <= 0) {
            damage(r, e.x + e.w / 2, e.y + e.h / 2, false);
            // The hit separates both characters instead of letting the chaser
            // sit inside the player's hurtbox for the whole i-frame window.
            e.vx = -1150;
            e.stunTimer = 0.42;
            p.vx = Math.max(p.vx, 620);
            p.vy = Math.min(p.vy, -260);
            r.chaserHitWasInvboi = p.starman;
            r.chaserHitFlash = 0.42;
            r.shake = Math.max(r.shake, 1);
            sfx.chaserHit();
          }
        } else if (p.vy > 80 && p.y + p.h - 20 < e.y) {
          // stomp
          e.alive = false;
          p.vy = -520;
          r.combo += 1;
          r.comboTimer = 2.5;
          r.score += 100 * Math.max(1, r.combo);
          burst(r, e.x + e.w / 2, e.y + e.h / 2, "#f5234c", 14);
          r.shake = 0.4;
          sfx.enemyKill();
        } else if (p.parrying > 0) {
          parrySuccess(r, e.x + e.w / 2, e.y + e.h / 2);
          e.alive = false;
        } else if (p.sliding && Math.abs(p.vx) > 350) {
          e.alive = false;
          burst(r, e.x + e.w / 2, e.y + e.h / 2, "#ff7a1a", 18);
          r.combo += 1;
          r.comboTimer = 2.5;
          r.score += 150 * Math.max(1, r.combo);
          r.shake = 0.5;
          sfx.enemyKill();
        } else if (p.invuln <= 0) {
          damage(r, e.x + e.w / 2, e.y + e.h / 2);
        }
      }
    }

    // boss
    if (r.boss) updateBoss(r, dt, size.w);

    // HELD LASER (invboi vs boss only)
    {
      const pl = r.player;
      // Auto-cancel if boss gone/defeated, player dead, or out of float budget mid-air.
      if (pl.laserActive && (!r.boss || r.boss.defeated || !pl.alive)) {
        pl.laserActive = false;
        sfx.laserStop();
      }
      if (pl.laserActive) {
        // Continuous screen shake while the beam is active.
        r.shake = Math.max(r.shake, 0.22);
        // Track facing changes from movement input.
        if (pl.vx > 30) pl.laserDir = 1;
        else if (pl.vx < -30) pl.laserDir = -1;
        else pl.laserDir = pl.facing;

        // Float: drain budget, near-zero gravity, allow hovering up via jump.
        if (pl.laserFloatBudget > 0) {
          pl.laserFloatBudget = Math.max(0, pl.laserFloatBudget - dt);
          // Cancel most of gravity that was added this frame and apply gentle hover.
          pl.vy -= GRAVITY * dt; // negate gravity
          pl.vy += 80 * dt;      // very soft drift
          // Vertical control: jump = up, slide = down
          const bnd = getLiveBinds();
          const jumpHeldNow = isPressed(keysRef.current, "jump", bnd);
          const downHeldNow = isPressed(keysRef.current, "slide", bnd);
          if (jumpHeldNow) pl.vy = Math.max(pl.vy - 1600 * dt, -380);
          if (downHeldNow) pl.vy = Math.min(pl.vy + 1600 * dt, 380);
          // Soft vertical clamp so floating feels stable
          if (pl.vy > 380) pl.vy = 380;
          if (pl.vy < -380) pl.vy = -380;
        } else {
          // Out of float — laser stays on but gravity returns; if you land, fine.
        }

        // Beam damage tick to boss (raycast horizontally from player center).
        if (r.boss && !r.boss.defeated) {
          pl.laserDamageTick -= dt;
          if (pl.laserDamageTick <= 0) {
            const boss = r.boss;
            const { drawW, drawH } = bossScreenAnchor(r, boss, size.w);
            const bx = r.cameraX + boss.screenX - drawW * 0.35;
            const by = boss.screenY - drawH * 0.4;
            const bw = drawW * 0.7;
            const bh = drawH * 0.8;
            const ly = pl.y + pl.h * 0.4;
            const lx0 = pl.x + pl.w / 2;
            const dir = pl.laserDir;
            // horizontal ray check: ly within boss vertical span and boss is in firing direction
            const hits = ly >= by && ly <= by + bh &&
              ((dir > 0 && bx + bw >= lx0) || (dir < 0 && bx <= lx0));
            if (hits) {
              boss.hp -= 1;
              boss.hitFlash = 1;
              boss.hurtT = 1.2;
              boss.shakeT = 0.3;
              boss.worn = 0;
              boss.attacksRemaining = 3;
              boss.attackTimer = 1.4;
              r.shake = Math.max(r.shake, 0.45);
              r.freezeFrames = Math.max(r.freezeFrames, 3);
              r.score += 250;
              const hx = dir > 0 ? bx : bx + bw;
              burst(r, hx, ly, "#fff34a", 18, 320);
              sfx.bossHurt();
              if (boss.hp <= 0) {
                triggerBossDefeat(r, bx + bw / 2, by + bh / 2);
                sfx.bossDefeat();
                pl.laserActive = false;
                sfx.laserStop();
              }
            }
            pl.laserDamageTick = 0.18;
          }
        }
        // Keep pose hint alive
        pl.beamTime = Math.max(pl.beamTime, 0.1);
        pl.beamGrounded = pl.onGround;
      } else {
        // Regen float budget while not firing (slowly when airborne, fast when grounded).
        const regen = pl.onGround ? 6 : 1.5;
        pl.laserFloatBudget = Math.min(10, pl.laserFloatBudget + regen * dt);
      }
    }

    // projectiles
    for (const pr of r.projectiles) {
      if (!pr.alive) continue;
      if (!pr.danger) {
        // homing toward nearest enemy
        let best: Enemy | null = null;
        let bestD = Infinity;
        for (const e of r.level.enemies) {
          if (!e.alive) continue;
          const dx = (e.x + e.w / 2) - pr.x;
          const dy = (e.y + e.h / 2) - pr.y;
          const d = dx * dx + dy * dy;
          if (d < bestD) { bestD = d; best = e; }
        }
        if (best) {
          const dx = (best.x + best.w / 2) - pr.x;
          const dy = (best.y + best.h / 2) - pr.y;
          const len = Math.hypot(dx, dy) || 1;
          const homeSpeed = 620;
          // smoothly steer
          pr.vx += ((dx / len) * homeSpeed - pr.vx) * Math.min(1, dt * 8);
          pr.vy += ((dy / len) * homeSpeed - pr.vy) * Math.min(1, dt * 8);
        } else {
          // no gravity drift for homing shots
          pr.vy *= 1 - Math.min(1, dt * 2);
        }
      } else {
        pr.vy += GRAVITY * 0.25 * dt;
      }
      pr.x += pr.vx * dt;
      pr.y += pr.vy * dt;
      if (pr.x < r.cameraX - 400 || pr.x > r.cameraX + size.w + 400 || pr.y > r.level.height) pr.alive = false;
      // hit player
      if (pr.danger && rectOverlap(p.x, p.y, p.w, p.h, pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2)) {
        if (p.parrying > 0) {
          // reflect — will home next frame
          pr.vx *= -1; pr.vy = -260; pr.danger = false; pr.r = 9;
          parrySuccess(r, pr.x, pr.y);
        } else if (p.invuln <= 0) {
          pr.alive = false;
          damage(r, pr.x, pr.y);
        }
      }
      // reflected projectile kills enemies
      if (!pr.danger) {
        for (const e of r.level.enemies) {
          if (!e.alive) continue;
          if (rectOverlap(e.x, e.y, e.w, e.h, pr.x - pr.r, pr.y - pr.r, pr.r * 2, pr.r * 2)) {
            e.alive = false;
            pr.alive = false;
            burst(r, e.x + e.w / 2, e.y + e.h / 2, "#b14cff", 14);
            r.combo += 1;
            r.comboTimer = 2.5;
            r.score += 200 * Math.max(1, r.combo);
            r.shake = 0.4;
            sfx.enemyKill();
            break;
          }
        }
      }
    }
    r.projectiles = r.projectiles.filter((x) => x.alive);

    // hazards
    for (const h of r.level.hazards) {
      if (rectOverlap(p.x, p.y, p.w, p.h, h.x, h.y, h.w, h.h)) {
        // starman cheat: completely ignore hazards (no damage, no knockback)
        if (p.starman) continue;
        if (p.parrying > 0) {
          // PARRY ANYTHING — block the hazard without changing player momentum.
          const cx = h.x + h.w / 2;
          const cy = h.y + h.h / 2;
          parrySuccess(r, cx, cy);
        } else if (p.invuln <= 0) {
          // Knock player up and back AWAY from hazard so they don't fall
          // into the pit the spike is guarding.
          const cx = h.x + h.w / 2;
          const awayX = (p.x + p.w / 2) < cx ? -1 : 1;
          damage(r, p.x + p.w / 2, p.y + p.h);
          p.vx = awayX * 360;
          p.vy = -560;
          // lift the player above the spike so they don't immediately re-overlap
          p.y = h.y - p.h - 2;
        }
      }
    }

    // pickups
    for (const pk of r.level.pickups) {
      if (pk.collected) continue;
      if (rectOverlap(p.x, p.y, p.w, p.h, pk.x - 10, pk.y - 10, 20, 20)) {
        pk.collected = true;
        r.score += 25;
        burst(r, pk.x, pk.y, "#ffd11a", 8, 180);
        sfx.pickup();
      }
    }

    // secret heart (unlocks THE HEARTBREAKER)
    const sh = r.level.secretHeart;
    if (sh && !r.heartFound && rectOverlap(p.x, p.y, p.w, p.h, sh.x - 14, sh.y - 14, 28, 28)) {
      r.heartFound = true;
      collectHeart(levelIdRef.current);
      burst(r, sh.x, sh.y, "#ff4f9a", 16, 260);
      sfx.pickup();
    }

    // invboi-star pickup (spawned by pressing E). Bobs in place; touching
    // the player turns them into invboi (same as the cheat code).
    if (r.invboiPickup) {
      const pkS = r.invboiPickup;
      pkS.t += dt;
      pkS.spawnT += dt;
      // In meet-invboi: once the player walks past the star, the star
      // chases them down at absurd speed so they can't avoid the intro.
      if (levelIdRef.current === "meet-invboi") {
        const pcx = p.x + p.w / 2;
        const pcy = p.y + p.h / 2;
        const dx = pcx - pkS.x;
        const dy = pcy - pkS.y;
        const past = pcx > pkS.x + 40; // player walked beyond it
        if (past) {
          const dist = Math.hypot(dx, dy) || 1;
          // Snap towards the player at very high speed (px/sec).
          const SPEED = 2400;
          const step = SPEED * dt;
          if (dist <= step) { pkS.x = pcx; pkS.y = pcy; }
          else { pkS.x += (dx / dist) * step; pkS.y += (dy / dist) * step; }
        }
      }
      const drawY = pkS.y + Math.sin(pkS.bobPhase + pkS.t * 3.2) * 6;
      const HALF = 18;
      if (rectOverlap(p.x, p.y, p.w, p.h, pkS.x - HALF, drawY - HALF, HALF * 2, HALF * 2)
          && p.alive && !r.finished && !p.starman) {
        r.invboiPickup = null;
        p.starman = true;
        p.starTimer = 0;
        const inJrb = levelIdRef.current === "just-run-bro";
        p.somSom = inJrb;
        p.invuln = Math.max(p.invuln, 9999);
        unlockAudio();
        if (inJrb) playSomSomBgm();
        else if (levelIdRef.current === "chase") playChaseStarmanLayer();
        else if (levelIdRef.current !== "evil-you" && !usesSaiyanAura(getSelectedCharacter())) playStarmanBgm();
        sfx.shineStart();
        setCelestialMode(true, { replaceDefaults: !inJrb });
        setThunderMode(inJrb);
        burst(r, p.x + p.w / 2, p.y + p.h / 2, inJrb ? "#22e2ff" : "#ffd11a", 24, 380);
        // Fire the parent callback (used by meet-invboi to pop the intro overlay).
        if (!inJrb && usesSaiyanAura(getSelectedCharacter())) { p.ssjT = 0; p.ssjHold = 0; ssjAudio.charge(); }
        if (levelIdRef.current === "meet-invboi") onInvboiPickupRef.current?.();
      }
    }

    // particles
    for (const pa of r.particles) {
      pa.life -= dt;
      pa.vy += 600 * dt * (pa.kind === "smear" ? 0 : 1);
      pa.x += pa.vx * dt;
      pa.y += pa.vy * dt;
      if (pa.angle !== undefined) pa.angle += dt * 8;
    }
    r.particles = r.particles.filter((x) => x.life > 0);

    // goal
    const g = r.level.goal;
    if (p.alive && !goalLockedRef.current && (!r.evilChase || canFinishEvilChase(r.evilChase)) && rectOverlap(p.x, p.y, p.w, p.h, g.x, g.y, g.w, g.h)) {
      r.finished = true;
      r.finishTime = performance.now() - r.startedAt;
      r.score += Math.max(0, 5000 - Math.floor(r.finishTime / 10));
      r.shake = Math.max(r.shake, 0.7);
      // trigger white flash overlay
      const host = canvasRef.current?.parentElement;
      if (host) {
        const flash = document.createElement("div");
        flash.className = "absolute inset-0 pointer-events-none bg-white";
        flash.style.animation = "winFlash 0.3s ease-out forwards";
        host.appendChild(flash);
        setTimeout(() => flash.remove(), 350);
      }
      // For "just-run-bro" we hand off straight to the cutscene MP4 — skip
      // the win sfx/fanfare so the video starts immediately and clean.
      // BUT: in CELESTIAL MARATHON there's no cutscene; we chain straight
      // to the next sub-level, so keep the marathon BGM playing.
      if (levelId !== "just-run-bro") {
        sfx.win();
        // Duck + lowpass the BGM under the WIN overlay (still audible).
        bgmLevelEnd();
      } else if (marathonRef.current) {
        // Marathon: don't kill the track — Index handles the transition.
      } else {
        stopBgm();
      }
      onFinish(r.finishTime, r.score);
    }

    // Camera follow: zoomed-in, player-centered, with a little drift.
    // `cameraX`/`cameraY` now describe the CENTER of the viewport in world
    // space (well, the top-left of the unzoomed 1:1 frame), and the render
    // scales around the screen center so the player stays in the middle.
    const mayhemCamera = levelIdRef.current.startsWith("mayhem");
    const ZOOM_TARGET = gameplayZoom(size.h, mayhemCamera);
    r.cameraZoom = mayhemCamera
      ? r.cameraZoom + (ZOOM_TARGET - r.cameraZoom) * Math.min(1, dt * 2.5)
      : ZOOM_TARGET;
    const z = r.cameraZoom;
    const halfVisW = size.w / (z * 2);
    const halfVisH = size.h / (z * 2);
    const playerCenterX = p.x + p.w / 2;
    const playerCenterY = p.y + p.h / 2;

    if (levelIdRef.current === "roaring-knight" || levelIdRef.current === "heartbreaker") {
      // Semi-static arena camera: centered on the arena, nudged slightly toward the player.
      const visW = size.w / z, visH = size.h / z;
      const centerCam = (r.level.width - visW) / 2;
      const combatCam = centerCam + (playerCenterX - r.level.width / 2) * 0.15;
      let targetCam = combatCam;
      let cameraRate = 3;
      if (r.boss?.phase === "intro") {
        const introT = r.boss.introT;
        const playerCam = Math.max(0, playerCenterX - visW * 0.5);
        const knightCam = Math.max(0, Math.min(r.level.width - visW, r.boss.worldX - visW * 0.68));
        if (introT < 0.3) targetCam = playerCam;
        else if (introT < KNIGHT_INTRO_PAN_END) {
          const k = (introT - 0.3) / (KNIGHT_INTRO_PAN_END - 0.3);
          const eased = k * k * (3 - 2 * k);
          targetCam = playerCam + (knightCam - playerCam) * eased;
        } else if (introT < KNIGHT_INTRO_EQUIP_END) targetCam = knightCam;
        else {
          const k = Math.min(1, (introT - KNIGHT_INTRO_EQUIP_END) / (KNIGHT_INTRO_END - KNIGHT_INTRO_EQUIP_END));
          const eased = k * k * (3 - 2 * k);
          targetCam = knightCam + (combatCam - knightCam) * eased;
        }
        cameraRate = 8;
      }
      r.cameraX += (targetCam - r.cameraX) * Math.min(1, dt * cameraRate);
      const minX = Math.min(0, centerCam), maxX = Math.max(r.level.width - visW, centerCam);
      if (r.cameraX < minX) r.cameraX = minX;
      if (r.cameraX > maxX) r.cameraX = maxX;
      const targetCamY = Math.max(0, r.level.height - visH) + (playerCenterY - r.level.height * 0.7) * 0.08;
      r.cameraY += (targetCamY - r.cameraY) * Math.min(1, dt * 3);
      const maxCamY = Math.max(0, r.level.height - visH);
      if (r.cameraY < 0) r.cameraY = 0;
      if (r.cameraY > maxCamY) r.cameraY = maxCamY;
    } else if (levelIdRef.current === "just-run-bro") {
      const speedNow = Math.abs(p.vx);
      const shift = 80;
      const targetCam = playerCenterX - halfVisW + shift + p.facing * 40 + p.vx * 0.06;
      const lerp = p.superDashing ? 1 : Math.min(1, dt * (4 + speedNow * 0.015));
      r.cameraX += (targetCam - r.cameraX) * lerp;
      const maxCamX = Math.max(0, r.level.width - size.w / z);
      if (r.cameraX < 0) r.cameraX = 0;
      if (r.cameraX > maxCamX) r.cameraX = maxCamX;
      const targetCamY = playerCenterY - halfVisH * 1.1;
      r.cameraY += (targetCamY - r.cameraY) * Math.min(1, dt * 4);
      const maxCamY = Math.max(0, r.level.height - size.h / z);
      if (r.cameraY < 0) r.cameraY = 0;
      if (r.cameraY > maxCamY) r.cameraY = maxCamY;
    } else if (isMobileViewRef.current) {
      const targetCam = playerCenterX - (mayhemCamera ? size.w * 0.5 : halfVisW) + p.facing * 30;
      r.cameraX += (targetCam - r.cameraX) * Math.min(1, dt * 5);
      const maxCamX = Math.max(0, r.level.width - size.w / z);
      if (r.cameraX < 0) r.cameraX = 0;
      if (r.cameraX > maxCamX) r.cameraX = maxCamX;
      const targetCamY = playerCenterY - (mayhemCamera ? size.h * 0.55 : halfVisH * 1.1);
      r.cameraY += (targetCamY - r.cameraY) * Math.min(1, dt * 4);
      const maxCamY = Math.max(0, r.level.height - size.h / z);
      if (r.cameraY < 0) r.cameraY = 0;
      if (r.cameraY > maxCamY) r.cameraY = maxCamY;
    } else {
      const targetCam = playerCenterX - (mayhemCamera ? size.w * 0.5 : halfVisW) + p.facing * 80 + p.vx * 0.12;
      r.cameraX += (targetCam - r.cameraX) * Math.min(1, dt * 4);
      const maxCamX = Math.max(0, r.level.width - size.w / z);
      if (r.cameraX < 0) r.cameraX = 0;
      if (r.cameraX > maxCamX) r.cameraX = maxCamX;
      const targetCamY = playerCenterY - (mayhemCamera ? size.h * 0.55 : halfVisH * 1.1) + p.vy * 0.08;
      r.cameraY += (targetCamY - r.cameraY) * Math.min(1, dt * 4);
      const maxCamY = Math.max(0, r.level.height - size.h / z);
      if (r.cameraY < 0) r.cameraY = 0;
      if (r.cameraY > maxCamY) r.cameraY = maxCamY;
    }
    if (!mayhemCamera) {
      r.cameraX = clampCamera(r.cameraX, r.level.width, size.w / z);
      // Lowered camera window on tall views: less empty sky shows, and the
      // ground rendering fills whatever hangs below the level bottom.
      r.cameraY = clampCamera(r.cameraY, r.level.height, size.h / z, 0.6);
    }
  }

  function damage(r: GameRefs, x: number, y: number, playHitSound = true) {
    const p = r.player;
    p.hp -= 1;
    p.invuln = 1.0;
    p.hitFlash = 0.5;
    p.hurtTimer = 0.5;
    p.hurtAfterTimer = 0;
    // knockback: shove away from the hit point, with a small upward pop
    const dir = (p.x + p.w / 2) < x ? -1 : 1;
    const kbX = 360;
    p.vx = dir * kbX;
    p.vy = -420;
    // cancel slide/dash so the knockback actually reads
    p.sliding = false;
    p.diving = false;
    p.dashTime = 0;
    r.combo = 0;
    r.shake = 0.6;
    r.glitch = 0.5;
    burst(r, x, y, "#f5234c", 18, 240);
    if (playHitSound) sfx.hit();
    if (p.hp <= 0) {
      // third/final hit — layer the impactful 3s stinger on top of the normal hit
      sfx.fatalHit();
      p.alive = false;
    }
  }

  function parrySuccess(r: GameRefs, x: number, y: number) {
    // Anti-spam: while the 2.5s parry i-frames are still ticking, ignore
    // further successful-parry triggers entirely (no sound, no boost, no fx).
    // We piggyback on `invuln` since a successful parry sets it to 2.5s.
    if (r.player.invuln > 2.0) return;
    r.combo += 2;
    r.comboTimer = 3;
    r.score += 250 * Math.max(1, r.combo);
    r.shake = 0.7;
    r.glitch = 0.7;
    // No freeze-frames here — they cause a perceptible "stop then go" hitch
    // mid-parry. Keep the action smooth so the player flies right through.
    // 2.5s i-frames per successful parry. Also park the parry on cooldown
    // for the same duration so the active window can't re-fire mid-iframes.
    r.player.invuln = Math.max(r.player.invuln, 2.5);
    r.player.parrying = 0;
    r.player.parryCooldown = r.boss ? 0.25 : 2.5;
    sfx.parryHit();
    if (r.boss) {
      r.bossParryFlash = 0.3;
      playSugarcoat();
    }
    // Preserve the player's existing momentum on a successful parry — no
    // upward pop, no forward shove, no backward knock. Just keep going.
    // (vx and vy are intentionally left untouched here.)
    burst(r, x, y, "#fff34a", 22, 380);
    burst(r, x, y, "#22e2ff", 14, 320);
  }

  function moveAxis(r: GameRefs, axis: "x" | "y", delta: number) {
    const p = r.player;
    if (axis === "x") {
      p.x += delta;
      // collide
      for (const pl of r.level.platforms) {
        if (rectOverlap(p.x, p.y, p.w, p.h, pl.x, pl.y, pl.w, pl.h)) {
          if (delta > 0) p.x = pl.x - p.w;
          else if (delta < 0) p.x = pl.x + pl.w;
          p.vx = 0;
        }
      }
      // world bounds
      if (p.x < 0) { p.x = 0; p.vx = 0; }
      if (p.x + p.w > r.level.width) { p.x = r.level.width - p.w; p.vx = 0; }
    } else {
      p.y += delta;
      let landed = false;
      for (const pl of r.level.platforms) {
        if (rectOverlap(p.x, p.y, p.w, p.h, pl.x, pl.y, pl.w, pl.h)) {
          if (delta > 0) {
            p.y = pl.y - p.h;
            if (!p.onGround && p.vy > 200) { p.squash = 1; sfx.land(); }
            // dive impact — convert to slide, shake, sparks
            if (p.diving) {
              sfx.diveImpact();
              p.diving = false;
              r.shake = Math.max(r.shake, 0.55);
              burst(r, p.x + p.w / 2, pl.y, "#ffd11a", 12, 280);
              if (!p.sliding) {
                p.sliding = true;
                p.h = SLIDE_H;
                p.y = pl.y - p.h;
                p.vx += p.facing * SLIDE_BOOST;
                // Start the attached dust animation with the landing slide.
                r.slideDustTime = 0;
                sfx.slide();
                sfx.slideStart();
              }
              sfx.land();
            }
            p.vy = 0;
            landed = true;
          } else if (delta < 0) {
            p.y = pl.y + pl.h;
            p.vy = 0;
          }
        }
      }
      p.onGround = landed;
    }
  }

  function collidesAt(r: GameRefs, x: number, y: number, w: number, h: number) {
    for (const pl of r.level.platforms) {
      if (rectOverlap(x, y, w, h, pl.x, pl.y, pl.w, pl.h)) return true;
    }
    return false;
  }

  function rectOverlap(ax: number, ay: number, aw: number, ah: number, bx: number, by: number, bw: number, bh: number) {
    return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
  }

  // ----- render -----
  function render(c: HTMLCanvasElement, r: GameRefs, w: number, h: number) {
    const ctx = c.getContext("2d")!;
    ctx.save();
    // starman cinematic kicks in at 3.20s into the cheat track
    const isSomSom = r.player.somSom;
    const starElapsed = r.player.starman
      ? (isSomSom ? (getSomSomElapsed() ?? 0) : (getStarmanElapsed() ?? 0))
      : 0;
    const starmanFx = r.player.starman && !isSomSom && starElapsed >= 3.20;

    // SOM SOM cinematic (just-run-bro invboi):
    //  0..5s   normal paper background
    //  5..6s   white-out screen
    //  6s+     cyan impact flash → OLED-black background + small camera shake
    const somSomActive = r.player.starman && isSomSom;
    const whiteOut = somSomActive && starElapsed >= 5 && starElapsed < 6
      ? Math.min(1, (starElapsed - 5) / 0.25)
      : 0;
    const postImpact = somSomActive && starElapsed >= 6;
    // 0.45s cyan impact flash right after t=6
    const impactFlash = postImpact ? Math.max(0, 1 - (starElapsed - 6) / 0.45) : 0;

    // smooth fade-in of the black backdrop
    const bgT = starmanFx ? Math.min(1, (starElapsed - 3.20) / 0.6) : 0;
    const isBossLevel = levelIdRef.current === "roaring-knight";
    const isMayhemLevel = levelIdRef.current.startsWith("mayhem");
    const isChaseLevel = levelIdRef.current === "chase" || levelIdRef.current === "evil-you";
    // paper bg (or black during starman fx, OLED black post-impact for som som,
    // the boss-level cyan-flame backdrop, or MAYHEM's pitch-black industrial night)
    if (isBossLevel) {
      // Solid black under the bg image.
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      // Animated cyan-flame: cycle frames from the sprite sheet.
      const sheetReady = bossBgSheet.complete && bossBgSheet.naturalWidth;
      const fallback = bossBgImg.complete && bossBgImg.naturalWidth;
      if (sheetReady || fallback) {
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const srcW = sheetReady ? BOSS_BG_FW : bossBgImg.naturalWidth;
        const srcH = sheetReady ? BOSS_BG_FH : bossBgImg.naturalHeight;
        // cover-fit
        const ir = srcW / srcH;
        const sr = w / h;
        let dw = w, dh = h;
        if (ir > sr) { dh = h; dw = h * ir; } else { dw = w; dh = w / ir; }
        const dx = (w - dw) / 2;
        const dy = (h - dh) / 2;
        ctx.globalAlpha = 0.95;
        if (sheetReady) {
          const frame = Math.floor(r.time * BOSS_BG_FPS) % BOSS_BG_FRAMES;
          const col = frame % BOSS_BG_COLS;
          const row = Math.floor(frame / BOSS_BG_COLS);
          ctx.drawImage(
            bossBgSheet,
            col * BOSS_BG_FW, row * BOSS_BG_FH, BOSS_BG_FW, BOSS_BG_FH,
            dx, dy, dw, dh
          );
        } else {
          ctx.drawImage(bossBgImg, dx, dy, dw, dh);
        }
        ctx.restore();
      }
    } else if (isMayhemLevel) {
      const isOutside = levelIdRef.current === "mayhem-outside";
      // The approach opens beneath a heavy grey sky; hotel interiors remain dark.
      ctx.fillStyle = isOutside ? "#1b2228" : "#000";
      ctx.fillRect(0, 0, w, h);
      const haze = ctx.createLinearGradient(0, 0, 0, h);
      haze.addColorStop(0, isOutside ? "rgba(8,12,16,0.62)" : "rgba(8,10,14,0.2)");
      haze.addColorStop(0.62, isOutside ? "rgba(42,50,56,0.72)" : "rgba(15,18,23,0.58)");
      haze.addColorStop(1, isOutside ? "rgba(18,25,28,0.92)" : "rgba(0,0,0,0.9)");
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, w, h);
      if (!isOutside) {
        const pulse = 0.35 + Math.sin(r.time * 1.7) * 0.12;
        const glow = ctx.createRadialGradient(w * 0.82, h * 0.28, 20, w * 0.82, h * 0.28, w * 0.5);
        glow.addColorStop(0, `rgba(110,18,24,${pulse * 0.28})`);
        glow.addColorStop(0.4, `rgba(50,10,14,${pulse * 0.16})`);
        glow.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = glow;
        ctx.fillRect(0, 0, w, h);
      }
    } else if (r.evilChase?.phase === "escape" && !postImpact) {
      ctx.fillStyle = evilPalette().ink;
      ctx.fillRect(0, 0, w, h);
    } else if (isChaseLevel && !postImpact) {
      const forestSky = ctx.createLinearGradient(0, 0, 0, h);
      forestSky.addColorStop(0, "#111b18");
      forestSky.addColorStop(0.58, "#263c2d");
      forestSky.addColorStop(1, "#66724b");
      ctx.fillStyle = forestSky;
      ctx.fillRect(0, 0, w, h);
      const moonGlow = ctx.createRadialGradient(w * 0.78, h * 0.18, 8, w * 0.78, h * 0.18, h * 0.42);
      moonGlow.addColorStop(0, "rgba(221,229,188,0.26)");
      moonGlow.addColorStop(1, "rgba(221,229,188,0)");
      ctx.fillStyle = moonGlow;
      ctx.fillRect(0, 0, w, h);
    } else {
      if (postImpact) {
        ctx.fillStyle = "#000";
      } else {
        ctx.fillStyle = "#f0ead6";
      }
      ctx.fillRect(0, 0, w, h);
    }

    // INVBOI: dim the level's own backdrop instead of swapping to black.
    if (bgT > 0 && !postImpact && !isBossLevel && !isMayhemLevel) {
      ctx.fillStyle = `rgba(0,0,0,${0.5 * bgT})`;
      ctx.fillRect(0, 0, w, h);
    }

    // SOM SOM: small persistent shake after the impact (light, ongoing)
    if (postImpact) {
      r.shake = Math.max(r.shake, 0.12);
    }
    // SOM SOM: punchy shake kick on the impact frame itself
    if (somSomActive && starElapsed >= 6 && starElapsed < 6.05 && r.shake < 0.5) {
      r.shake = 0.5;
    }

    // SOM SOM: lightning bolts over the OLED-black background.
    // Random chance every cycle: 10s, 5s, or 1s wait between strikes.
    if (postImpact) {
      // Slow-drifting grey clouds during the post-impact lull (before the
      // 32.5s storm kicks in). Same look as storm clouds, gentler speed.
      if (!r.somSomStorm) {
        const dtR = 0.0166;
        r.somSomSlowCloudX += 220 * dtR;
        const cx = r.somSomSlowCloudX;
        const bandH = Math.max(110, h * 0.22);
        ctx.save();
        const grad = ctx.createLinearGradient(0, 0, 0, bandH);
        grad.addColorStop(0, "rgba(90,98,110,0.95)");
        grad.addColorStop(0.7, "rgba(120,128,138,0.85)");
        grad.addColorStop(1, "rgba(120,128,138,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, bandH);
        ctx.fillStyle = "rgba(80,88,100,0.9)";
        const puffY = bandH * 0.78;
        const STRIDE = 280;
        const offset = ((cx % STRIDE) + STRIDE) % STRIDE;
        const tiles = Math.ceil(w / STRIDE) + 2;
        for (let i = -1; i < tiles; i++) {
          const px = i * STRIDE + offset;
          ctx.beginPath();
          ctx.ellipse(px,        puffY,        160, 52, 0, 0, Math.PI * 2);
          ctx.ellipse(px + 110,  puffY - 26,  110, 44, 0, 0, Math.PI * 2);
          ctx.ellipse(px - 90,   puffY - 14,   95, 38, 0, 0, Math.PI * 2);
          ctx.ellipse(px + 60,   puffY + 22,  130, 40, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = "rgba(60,68,80,0.25)";
        for (let i = 0; i < 6; i++) {
          const sy = (i / 6) * bandH + (offset * 0.05) % (bandH / 6);
          ctx.fillRect(0, sy, w, 2);
        }
        ctx.restore();
      }

      r.lightningCooldown -= 0.0166;
      if (r.lightningCooldown <= 0) {
        const roll = Math.random();
        // Storm makes lightning much more frequent: ~0.3s / 1s / 2.5s
        // Calm post-impact (no storm yet): 1s / 5s / 10s
        const wait = r.somSomStorm
          ? (roll < 0.5 ? 0.3 : roll < 0.85 ? 1 : 2.5)
          : (roll < 0.34 ? 1 : roll < 0.67 ? 5 : 10);
        r.lightningCooldown = wait;
        const bx = 40 + Math.random() * (w - 80);
        const segs: { x: number; y: number }[] = [];
        let cy = -8;
        let cx = bx;
        while (cy < h * (0.55 + Math.random() * 0.4)) {
          segs.push({ x: cx, y: cy });
          cy += 18 + Math.random() * 28;
          cx += (Math.random() - 0.5) * 36;
        }
        segs.push({ x: cx, y: cy });
        r.lightningBolts.push({ x: bx, t: 0, life: 0.45, segs, flash: 1 });
        sfx.thunder();
      }
      for (let i = r.lightningBolts.length - 1; i >= 0; i--) {
        const b = r.lightningBolts[i];
        b.t += 0.0166;
        b.flash = Math.max(0, 1 - b.t / b.life);
        if (b.t >= b.life) r.lightningBolts.splice(i, 1);
      }
      if (r.lightningBolts.length) {
        ctx.save();
        for (const b of r.lightningBolts) {
          const a = b.flash;
          if (a > 0.6) {
            ctx.fillStyle = `rgba(15,181,207,${(a - 0.6) * 0.35})`;
            ctx.fillRect(0, 0, w, h);
          }
          ctx.strokeStyle = `rgba(155,232,245,${0.55 * a})`;
          ctx.lineWidth = 6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(b.segs[0].x, b.segs[0].y);
          for (let s = 1; s < b.segs.length; s++) ctx.lineTo(b.segs[s].x, b.segs[s].y);
          ctx.stroke();
          ctx.strokeStyle = `rgba(15,181,207,${0.95 * a})`;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(b.segs[0].x, b.segs[0].y);
          for (let s = 1; s < b.segs.length; s++) ctx.lineTo(b.segs[s].x, b.segs[s].y);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else if (r.lightningBolts.length || r.lightningCooldown !== 0) {
      r.lightningBolts.length = 0;
      r.lightningCooldown = 0;
    }

    // SOM SOM "32.50" event: white fade-out flash + fast grey cloud + optimized rain.
    const STORM_T = 32.50;
    if (somSomActive && starElapsed >= STORM_T && !r.somSomStorm) {
      r.somSomStorm = true;
      r.somSomStormFlash = 0;
      r.somSomCloudX = -260;
      const N = 220;
      const buf = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        buf[i * 4 + 0] = Math.random() * w;
        buf[i * 4 + 1] = Math.random() * h - h;
        buf[i * 4 + 2] = 900 + Math.random() * 600;
        buf[i * 4 + 3] = 10 + Math.random() * 10;
      }
      r.somSomRain = buf;
      sfx.rainStart();
    } else if (!somSomActive && r.somSomStorm) {
      r.somSomStorm = false;
      r.somSomStormFlash = -1;
      r.somSomCloudX = null;
      r.somSomRain = null;
      sfx.rainStop();
    }

    if (r.somSomStorm) {
      const dtR = 0.0166;
      if (r.somSomStormFlash >= 0) {
        r.somSomStormFlash += dtR;
        const f = r.somSomStormFlash;
        let alpha = 0;
        if (f < 0.12) alpha = f / 0.12;
        else if (f < 0.9) alpha = 1 - (f - 0.12) / 0.78;
        if (alpha > 0) {
          ctx.save();
          ctx.fillStyle = `rgba(255,255,255,${alpha})`;
          ctx.fillRect(0, 0, w, h);
          ctx.restore();
        } else {
          r.somSomStormFlash = -1;
        }
      }

      if (r.somSomCloudX !== null) {
        r.somSomCloudX += 1400 * dtR;
        const cx = r.somSomCloudX;
        const bandH = Math.max(110, h * 0.22); // chunky band across the top
        ctx.save();
        // base cloud band covering the entire top of the screen
        const grad = ctx.createLinearGradient(0, 0, 0, bandH);
        grad.addColorStop(0, "rgba(90,98,110,0.95)");
        grad.addColorStop(0.7, "rgba(120,128,138,0.85)");
        grad.addColorStop(1, "rgba(120,128,138,0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, bandH);

        // big rolling puffs riding the band — tiled across the full width
        // with a fixed stride and modulo-wrapped offset for a seamless loop.
        ctx.fillStyle = "rgba(80,88,100,0.9)";
        const puffY = bandH * 0.78;
        const STRIDE = 280; // < puff visual width so clusters overlap (no gaps)
        const offset = ((cx % STRIDE) + STRIDE) % STRIDE;
        const tiles = Math.ceil(w / STRIDE) + 2;
        for (let i = -1; i < tiles; i++) {
          const px = i * STRIDE + offset;
          ctx.beginPath();
          ctx.ellipse(px,        puffY,        160, 52, 0, 0, Math.PI * 2);
          ctx.ellipse(px + 110,  puffY - 26,  110, 44, 0, 0, Math.PI * 2);
          ctx.ellipse(px - 90,   puffY - 14,   95, 38, 0, 0, Math.PI * 2);
          ctx.ellipse(px + 60,   puffY + 22,  130, 40, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // motion smear streaks across the whole band
        ctx.fillStyle = "rgba(60,68,80,0.35)";
        for (let i = 0; i < 6; i++) {
          const sy = (i / 6) * bandH + (offset * 0.05) % (bandH / 6);
          ctx.fillRect(0, sy, w, 2);
        }
        ctx.restore();
      }

      const rain = r.somSomRain;
      if (rain) {
        const len = rain.length / 4;
        ctx.save();
        ctx.strokeStyle = "rgba(170,200,220,0.55)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let i = 0; i < len; i++) {
          const o = i * 4;
          rain[o + 1] += rain[o + 2] * dtR;
          if (rain[o + 1] > h) {
            rain[o + 1] = -10;
            rain[o + 0] = Math.random() * w;
          }
          const x = rain[o];
          const y = rain[o + 1];
          const l = rain[o + 3];
          ctx.moveTo(x, y);
          ctx.lineTo(x - 2, y + l);
        }
        ctx.stroke();
        ctx.restore();
      }
    }
    // starman: rainbow stars rain down (BACKGROUND layer, behind level assets)
    // (suppressed for SOM SOM variant — no rain, no rainbow)
    //
    // Continuous density curve d(t) ∈ [0,1] — smoothstep ease-in then HOLDS
    // at full strength forever (never tapers). Capacity is kept modest so
    // the screen stays readable.
    //
    //   t < RAIN_START          → d = 0   (no rain yet)
    //   RAIN_START .. +RAMP_UP  → 0 → 1   (smoothstep ease-in)
    //   after that              → 1       (steady eternal downpour)
    const RAIN_START = 6.15;
    const RAMP_UP = 0.5;          // matches the white flash duration
    const smoothstep = (a: number, b: number, x: number) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    let density = 0;
    if (starmanFx && starElapsed >= RAIN_START) {
      const e = starElapsed - RAIN_START;
      density = e < RAMP_UP ? smoothstep(0, RAMP_UP, e) : 1;
    }

    // Capacity & spawn rate both scale off the same curve — no jumps.
    // Lower peak cap so the eternal downpour never floods the screen.
    const maxStarsHi = Math.min(180, Math.max(110, Math.floor((w * h) / 7200)));
    const maxStarsLo = Math.min(60,  Math.max(30,  Math.floor((w * h) / 18000)));
    const maxRainStars = Math.round(maxStarsLo + (maxStarsHi - maxStarsLo) * density);
    // Visual alpha follows the same curve so existing in-flight stars also
    // fade in/out smoothly (no abrupt pop).
    const fadeIn = density;

    // MAYHEM-only: slow floaty star fall. Normal levels keep the brisk
    // classic star rain.
    const floaty = levelIdRef.current.startsWith("mayhem");

    if (false && density > 0 && r.rainStars.length < maxRainStars) {
      // Stratified column spawning, but DETERMINISTIC per frame: rotate
      // through every column at least once before repeating, so no column
      // is ever starved within a frame. Guarantees gap-free coverage.
      const COL_W = 36;
      const cols = Math.max(8, Math.floor(w / COL_W));
      const colStep = w / cols;
      // Spawn rate also interpolates continuously across the curve.
      const spawnRate = 0.6 + density * 13.4; // 0.6 (drizzle) → 14 (peak)
      let toSpawn = spawnRate;
      // Random column offset per frame avoids a visible vertical "march".
      const colOffset = Math.floor(Math.random() * cols);
      let colIdx = 0;
      while (toSpawn > 0 && r.rainStars.length < maxRainStars) {
        if (toSpawn < 1 && Math.random() >= toSpawn) break;
        const col = (colOffset + colIdx) % cols;
        colIdx++;
        const x = (col + Math.random()) * colStep;
        // Fall speed also interpolates with density. MAYHEM keeps it slow
        // and floaty (stars drift down like snow); other levels rain fast.
        const vyBase = floaty ? 34 + density * 66 : 130 + density * 170;
        const vyJit  = floaty ? 18 + density * 42 : 60 + density * 90;
        r.rainStars.push({
          x,
          y: -10 - Math.random() * 80,
          vy: vyBase + Math.random() * vyJit,
          size: 4 + Math.random() * 4,
          phase: Math.random() * Math.PI * 2,
          hue: Math.random() * 360,
        });
        toSpawn -= 1;
      }
    }
    if (r.rainStars.length) {
      const dtFrame = 1 / 60;
      const t = r.time;
      const stars = r.rainStars;
      let write = 0;
      ctx.imageSmoothingEnabled = false;
      // Cap brightness a touch so the eternal downpour reads softer —
      // stars never fully fade out, just sit a little dimmer.
      const STAR_BRIGHTNESS = 0.95;
      const visAlpha = fadeIn * STAR_BRIGHTNESS;
      const prevAlpha = ctx.globalAlpha;
      ctx.globalAlpha = prevAlpha * visAlpha;
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        // Floaty drift (MAYHEM only): gentle vertical bob layered on the
        // slow fall, plus a wide lazy horizontal sway so they feel weightless.
        s.y += s.vy * dtFrame + (floaty ? Math.sin(s.phase * 1.7 + t * 0.8) * 0.45 : 0);
        if (!starmanFx || s.y >= h + 28) continue;
        if (floaty) s.x += Math.sin(s.phase + t * 0.6) * 0.95;
        const img = getRainStar(s.size, s.hue + t * 80);
        const half = img.width / 2;
        ctx.drawImage(img, s.x - half, s.y - half);
        stars[write++] = s;
      }
      stars.length = write;
      ctx.globalAlpha = prevAlpha;
    }

    // shake (scaled by user setting)
    const shakeMul = getSettings().reduceShake ? 0.25 : 1;
    const evilShake = r.evilChase ? (r.evilChase.band === 4 ? 0.14 : 0) + (r.evilChase.sightShake > 0 ? 0.22 * r.evilChase.sightShake / 0.5 : 0) : 0;
    const shakeX = (Math.random() - 0.5) * (r.shake + evilShake) * 16 * shakeMul;
    const shakeY = (Math.random() - 0.5) * (r.shake + evilShake) * 16 * shakeMul;
    ctx.translate(shakeX, shakeY);

    // glitch background flashes
    if (r.glitch > 0) {
      ctx.fillStyle = `rgba(34,226,255,${0.18 * r.glitch})`;
      ctx.fillRect(0, Math.random() * h, w, 8);
      ctx.fillStyle = `rgba(245,35,76,${0.18 * r.glitch})`;
      ctx.fillRect(0, Math.random() * h, w, 6);
    }

    const camX = Math.floor(r.cameraX);
    const camY = Math.floor(r.cameraY);
    const z = r.cameraZoom;
    // Base camera zoom: scale around the PLAYER SPRITE's on-screen position
    // so the world pushes in on the player themselves, not the screen center.
    const mayhemCamera = levelIdRef.current.startsWith("mayhem");
    const anchorX = mayhemCamera ? r.player.x + r.player.w / 2 - camX : 0;
    const anchorY = mayhemCamera ? r.player.y + r.player.h / 2 - camY : 0;
    ctx.translate(anchorX, anchorY);
    ctx.scale(z, z);
    ctx.translate(-anchorX, -anchorY);
    // THE ALTERNATE punch zoom — scale the whole world around the player's
    // on-screen position while charging the aim. With the base zoom anchored
    // on the player, their screen position stays put at (anchorX, anchorY).
    if (r.punchZoom !== 1) {
      const punchX = r.player.x + r.player.w / 2 - camX;
      const punchY = r.player.y + r.player.h / 2 - camY;
      ctx.translate(punchX, punchY);
      ctx.scale(r.punchZoom, r.punchZoom);
      ctx.translate(-punchX, -punchY);
    }
    ctx.translate(-camX, -camY);

    // distant scribbled clouds / scenery — MAYHEM hotel levels use bespoke interiors
    if (isMayhemLevel) drawMayhemScenery(ctx, camX, w, r.level.height, r.time);
    else if (r.heart) drawHeartBackdrop(ctx, camX, w / z, r.level.height, r.time);
    else if (r.evilChase?.phase === "escape") drawEvilHallway(ctx, camX, w / z, r.level.height);
    else if (isChaseLevel) drawChaseScenery(ctx, camX, w, r.level.height, r.time);
    else drawScenery(ctx, camX, w, r.level.height);

    // platforms
    const bossPlatforms = levelIdRef.current === "roaring-knight";
    // A lowered camera can look past the level bottom: ground platforms reach
    // down to the screen edge so below-level space never shows as void.
    const groundExtend = isMayhemLevel || bossPlatforms
      ? 0
      : Math.max(0, camY + h / z - r.level.height);
    for (const pl of r.level.platforms) {
      if (pl.x + pl.w < camX - 40 || pl.x > camX + w + 40) continue;
      const isGround = pl.kind === "ground";
      const groundDepth = isGround && pl.y + pl.h >= r.level.height ? groundExtend : 0;
      const visX = Math.max(pl.x, camX - 40);
      const visR = Math.min(pl.x + pl.w, camX + w + 40);
      const visW = visR - visX;
      const mayhemHotel = levelIdRef.current === "mayhem-main" || levelIdRef.current === "mayhem-floor-1" || levelIdRef.current === "mayhem-floor-2";
      const mayhemOutside = levelIdRef.current === "mayhem-outside";
      const fill = isMayhemLevel
        ? mayhemHotel
          ? (isGround ? "#2e2118" : "#4d3625")
          : mayhemOutside
            ? (isGround ? "#283a26" : "#34383b")
            : (isGround ? "#15191f" : "#20262e")
        : bossPlatforms ? "#000000"
        : r.evilChase ? (isGround ? evilPalette().ground : evilPalette().platform)
        : levelIdRef.current === "chase" ? (isGround ? "#26351f" : "#49331f")
        : (isGround ? "#e5dfc2" : "#f7f1dc");
      const stroke = r.evilChase ? evilPalette().edge : isMayhemLevel ? (mayhemHotel ? "#b4936c" : mayhemOutside ? "#172318" : "#9aa5ad") : bossPlatforms ? "#ffffff" : levelIdRef.current === "chase" ? "#101a0f" : INK;
      sketchRect(ctx, visX, pl.y, visW, pl.h + groundDepth, fill, stroke, isGround ? 3 : 2.6, isMayhemLevel ? 0.55 : isGround ? 1.6 : 1.2);
      if (isMayhemLevel && !mayhemOutside) {
        // Hotel interior: warm timber planks with brass top trim, wood grain
        // instead of rivets, and runner rugs along the floors.
        ctx.save();
        ctx.strokeStyle = mayhemHotel ? "rgba(232,199,148,0.62)" : "rgba(220,230,235,0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(visX, pl.y + 2);
        ctx.lineTo(visR, pl.y + 2);
        ctx.stroke();
        ctx.strokeStyle = mayhemHotel ? "rgba(24,14,8,0.7)" : "rgba(0,0,0,0.55)";
        ctx.lineWidth = 1.5;
        for (let sx = Math.ceil(visX / 96) * 96; sx < visR; sx += 96) {
          ctx.beginPath();
          ctx.moveTo(sx, pl.y + 5);
          ctx.lineTo(sx, pl.y + pl.h - 5);
          ctx.stroke();
        }
        if (mayhemHotel) {
          // wood grain: short wavy horizontal strokes between plank seams
          ctx.strokeStyle = "rgba(18,10,6,0.5)";
          ctx.lineWidth = 1.1;
          for (let gy = pl.y + 14; gy < pl.y + pl.h - 6; gy += 18) {
            for (let gx = Math.ceil(visX / 130) * 130 + (Math.abs(gy * 7) % 60); gx < visR - 44; gx += 130) {
              ctx.beginPath();
              ctx.moveTo(gx, gy);
              ctx.quadraticCurveTo(gx + 20, gy + 2.5, gx + 42, gy);
              ctx.stroke();
            }
          }
        } else {
          ctx.fillStyle = "rgba(180,190,198,0.55)";
          for (let sx = Math.ceil(visX / 48) * 48; sx < visR; sx += 48) {
            ctx.beginPath();
            ctx.arc(sx, pl.y + Math.min(12, pl.h * 0.35), 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
        if (mayhemHotel && isGround) {
          // Runner rugs on the floor: dark red, gold border, fringed ends.
          ctx.save();
          for (let rx = Math.ceil((visX - 120) / 560) * 560 + 120; rx + 210 < visR; rx += 560) {
            ctx.fillStyle = "#5e1f24";
            ctx.fillRect(rx, pl.y - 12, 210, 12);
            ctx.strokeStyle = "rgba(210,164,96,0.85)";
            ctx.lineWidth = 1.4;
            ctx.strokeRect(rx + 6, pl.y - 10.5, 198, 9);
            ctx.strokeStyle = "rgba(210,164,96,0.65)";
            ctx.lineWidth = 1;
            for (let fy = pl.y - 10; fy < pl.y - 2; fy += 3) {
              ctx.beginPath(); ctx.moveTo(rx - 4, fy); ctx.lineTo(rx, fy + 1); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(rx + 210, fy); ctx.lineTo(rx + 214, fy + 1); ctx.stroke();
            }
          }
          ctx.restore();
        }
      }
      // hatching — only over the visible slice
      ctx.save();
      ctx.strokeStyle = isMayhemLevel ? (mayhemHotel ? "rgba(224,196,150,0.13)" : "rgba(180,190,198,0.16)") : bossPlatforms ? "rgba(255,255,255,0.45)" : "rgba(20,20,20,0.35)";
      ctx.lineWidth = 1;
      const hStart = Math.max(pl.x + 6, visX);
      const hEnd = Math.min(pl.x + pl.w - 4, visR);
      for (let hx = hStart; hx < hEnd; hx += 14) {
        ctx.beginPath();
        ctx.moveTo(hx, pl.y + 4);
        ctx.lineTo(hx - 6, pl.y + pl.h + groundDepth - 4);
        ctx.stroke();
      }
      ctx.restore();
    }

    // tutorial signs (if any)
    if (r.level.signs) {
      ctx.save();
      for (const s of r.level.signs) {
        if (s.x < camX - 200 || s.x > camX + w + 200) continue;
        // post
        sketchLine(ctx, s.x, s.y + 60, s.x, s.y + 110, 3, isMayhemLevel ? "#7f8a92" : INK, isMayhemLevel ? 0.5 : 1.4);
        // board
        const bw = Math.max(140, ctx.measureText(s.text).width + 40);
        if (isMayhemLevel) {
          sketchRect(ctx, s.x - bw / 2, s.y, bw, 50, "#101419", "#8e99a2", 2.2, 0.45);
          ctx.fillStyle = "#b4202d";
        } else {
          sketchRect(ctx, s.x - bw / 2, s.y, bw, 50, "#fff8d6", INK, 2.6, 1.2);
          ctx.fillStyle = INK;
        }
        ctx.font = isMayhemLevel ? "bold 15px 'Oxanium', sans-serif" : "bold 16px 'Permanent Marker', cursive";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(s.text, s.x, s.y + 25);
        ctx.textAlign = "start";
        ctx.textBaseline = "alphabetic";
      }
      ctx.restore();
    }

    // interactable NPCs (MAYHEM) — supplied receptionist art + [E] prompt
    if (r.level.npcs) {
      const nearId = nearbyNpc(r)?.id;
      for (const n of r.level.npcs) {
        if (n.x + n.w < camX - 120 || n.x > camX + w + 120) continue;
        const cx = n.x + n.w / 2;
        const bob = Math.sin(r.time * 1.8 + n.x) * 2;
        const floorPortrait = n.id === "merchant" ? receptionistFullImg : receptionistImg;
        ctx.save();
        if ((n.id === "checker" || n.id === "merchant") && floorPortrait.complete && floorPortrait.naturalWidth > 0) {
          ctx.imageSmoothingEnabled = false;
          const waveElapsed = r.receptionistWaveStart == null ? Infinity : r.time - r.receptionistWaveStart;
          const waveFrame = Math.floor(waveElapsed * 7) % 2;
          const waveImg = waveFrame === 0 ? receptionistWave1Img : receptionistWave2Img;
          const activeImg = n.id === "checker" && waveElapsed < 2.6 && waveImg.complete && waveImg.naturalWidth > 0
            ? waveImg
            : floorPortrait;
          const ratio = activeImg.naturalWidth / activeImg.naturalHeight;
          const drawH = n.h;
          const drawW = drawH * ratio;
          ctx.drawImage(activeImg, cx - drawW / 2, n.y + bob, drawW, drawH);
        } else {
          sketchRect(ctx, n.x, n.y + bob, n.w, n.h, "#1b2128", "#9aa6ae", 2.2, 0.5);
          sketchCircle(ctx, cx, n.y - 14 + bob, 13, "#20272f", "#9aa6ae", 2.2, 0.5);
          ctx.fillStyle = "#ffd94a";
          ctx.beginPath(); ctx.arc(cx - 5, n.y - 15 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
          ctx.beginPath(); ctx.arc(cx + 5, n.y - 15 + bob, 2.2, 0, Math.PI * 2); ctx.fill();
        }
        // name plate
        ctx.font = "bold 13px 'Oxanium', sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = "#8e99a2";
        ctx.fillText(n.name, cx, n.y - 40 + bob);
        // prompt when in range
        if (nearId === n.id) {
          const pulse = 0.65 + Math.sin(r.time * 6) * 0.35;
          ctx.globalAlpha = pulse;
          ctx.fillStyle = "#b4202d";
          ctx.font = "bold 16px 'Oxanium', sans-serif";
          ctx.fillText("[ E ] TALK", cx, n.y - 62 + bob);
          ctx.globalAlpha = 1;
        }
        ctx.textAlign = "start";
        ctx.restore();
      }
    }



    // hazards (spikes - scribbled triangles)
    for (const hz of r.level.hazards) {
      if (hz.x + hz.w < camX - 40 || hz.x > camX + w + 40) continue;
      const teeth = Math.max(3, Math.floor(hz.w / 14));
      ctx.save();
      ctx.fillStyle = "#f5234c";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      for (let i = 0; i < teeth; i++) {
        const tx = hz.x + (i * hz.w) / teeth;
        const tw = hz.w / teeth;
        ctx.beginPath();
        ctx.moveTo(tx, hz.y + hz.h);
        ctx.lineTo(tx + tw / 2 + (Math.random() - 0.5) * 2, hz.y - 2);
        ctx.lineTo(tx + tw, hz.y + hz.h);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // pickups
    for (const pk of r.level.pickups) {
      if (pk.collected) continue;
      if (pk.x < camX - 30 || pk.x > camX + w + 30) continue;
      const bob = Math.sin(r.time * 6 + pk.x) * 3;
      sketchCircle(ctx, pk.x, pk.y + bob, 7, "#ffd11a", INK, 2, 0.8);
      // star sparkle
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pk.x - 3, pk.y + bob);
      ctx.lineTo(pk.x + 3, pk.y + bob);
      ctx.moveTo(pk.x, pk.y + bob - 3);
      ctx.lineTo(pk.x, pk.y + bob + 3);
      ctx.stroke();
      ctx.restore();
    }

    if (r.level.secretHeart && !r.heartFound) {
      const sh = r.level.secretHeart;
      const hb = Math.sin(r.time * 4) * 4;
      const sc = 1 + Math.sin(r.time * 8) * 0.08;
      ctx.save();
      ctx.translate(sh.x, sh.y + hb); ctx.scale(sc, sc);
      ctx.beginPath();
      ctx.moveTo(0, 10);
      ctx.bezierCurveTo(-16, -2, -10, -16, 0, -6);
      ctx.bezierCurveTo(10, -16, 16, -2, 0, 10);
      ctx.fillStyle = "#ff4f9a"; ctx.strokeStyle = INK; ctx.lineWidth = 2.2;
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // invboi-star pickup (E-key spawn): big rainbow star floating in world.
    // Includes a brief spawn flash + horizontal streak trail from the player.
    if (r.invboiPickup) {
      const pkS = r.invboiPickup;
      if (pkS.x >= camX - 60 && pkS.x <= camX + w + 60) {
        const drawY = pkS.y + Math.sin(pkS.bobPhase + pkS.t * 3.2) * 6;
        const hue = (pkS.t * 180) % 360;
        const img = getRainStar(12, hue);
        const half = img.width / 2;

        // ---- spawn animation (first 0.35s) ----
        const SPAWN_DUR = 0.35;
        const sp = Math.min(1, pkS.spawnT / SPAWN_DUR); // 0 → 1
        const spawning = pkS.spawnT < SPAWN_DUR;
        if (spawning) {
          // Streak trail: a soft, fading horizontal line from the player edge
          // to the star, with sparkle dots along it.
          const fromX = pkS.spawnFromX;
          const trailAlpha = (1 - sp) * 0.85;
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          // gradient streak
          const grad = ctx.createLinearGradient(fromX, drawY, pkS.x, drawY);
          grad.addColorStop(0, `rgba(255,255,255,0)`);
          grad.addColorStop(0.55, `rgba(255,240,160,${trailAlpha})`);
          grad.addColorStop(1, `rgba(255,255,255,${trailAlpha})`);
          ctx.strokeStyle = grad;
          ctx.lineWidth = 6 * (1 - sp * 0.5);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(fromX, drawY);
          ctx.lineTo(pkS.x, drawY);
          ctx.stroke();
          // sparkle dots along the trail
          const dots = 6;
          for (let i = 1; i < dots; i++) {
            const f = i / dots;
            const dx = fromX + (pkS.x - fromX) * f;
            const jitter = (Math.random() - 0.5) * 8 * (1 - sp);
            ctx.fillStyle = `rgba(255,255,200,${trailAlpha * (1 - f * 0.4)})`;
            ctx.beginPath();
            ctx.arc(dx, drawY + jitter, 2 + Math.random() * 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        ctx.save();
        ctx.imageSmoothingEnabled = false;
        // Spawn flash: bright additive halo that scales out + fades.
        if (spawning) {
          ctx.save();
          ctx.globalCompositeOperation = "lighter";
          const flashAlpha = (1 - sp) * 0.9;
          const flashScale = 1.2 + (1 - sp) * 2.4; // 3.6 → 1.2
          ctx.globalAlpha = flashAlpha;
          ctx.drawImage(
            img,
            pkS.x - half * flashScale,
            drawY - half * flashScale,
            img.width * flashScale,
            img.height * flashScale
          );
          ctx.restore();
        }
        // Pop-in scale on the main star: 0.2 → 1 over the spawn window.
        const popScale = spawning ? 0.2 + sp * 0.8 : 1;
        // soft pulsing glow (steady)
        const pulse = 0.6 + 0.4 * Math.sin(pkS.t * 5);
        ctx.globalAlpha = 0.35 * pulse;
        ctx.drawImage(img,
          pkS.x - half * 1.6 * popScale, drawY - half * 1.6 * popScale,
          img.width * 1.6 * popScale, img.height * 1.6 * popScale);
        ctx.globalAlpha = 1;
        ctx.drawImage(img,
          pkS.x - half * popScale, drawY - half * popScale,
          img.width * popScale, img.height * popScale);
        ctx.restore();
      }
    }

    if (r.heart) drawHeartBoss(ctx, r.heart);
    if (r.evilChase) {
      drawEvilBoxes(ctx, r.evilChase, r.player);
      drawEvilClone(ctx, r.evilChase, r.time, getSelectedCharacter() === "oldtimer");
    }

    // chaser red trail (drawn behind enemies) — sized to match the spook sprite
    if (r.chaserTrail.length) {
      const tint = getSpookRedTint();
      const ratio = (spookImg.complete && spookImg.naturalWidth > 0)
        ? spookImg.naturalWidth / spookImg.naturalHeight
        : 1;
      for (const ct of r.chaserTrail) {
        if (ct.x + ct.w < camX - 40 || ct.x > camX + w + 40) continue;
        const t = ct.life / ct.maxLife; // 1 → 0
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.globalAlpha = 0.55 * t;
        if (tint) {
          // match drawEnemy's chaser sizing exactly so the ghost overlays the sprite
          const drawH = ct.h * 1.25;
          const drawW = drawH * ratio;
          const dx = ct.x + ct.w / 2 - drawW / 2;
          const dy = ct.y + ct.h - drawH;
          ctx.drawImage(tint, dx, dy, drawW, drawH);
        } else {
          ctx.fillStyle = "#f5234c";
          ctx.fillRect(ct.x, ct.y, ct.w, ct.h);
        }
        ctx.restore();
      }
    }

    // enemies
    for (const e of r.level.enemies) {
      if (!e.alive) continue;
      if (e.x + e.w < camX - 40 || e.x > camX + w + 40) continue;
      drawEnemy(ctx, e.x, e.y, e.w, e.h, e.kind, e.vx, r.time, e.hitFlash ?? 0);
    }

    // projectiles
    for (const pr of r.projectiles) {
      if (!pr.alive) continue;
      const col = pr.danger ? "#f5234c" : "#22e2ff";
      sketchCircle(ctx, pr.x, pr.y, pr.r, col, INK, 2, 0.8);
      // tail
      jaggedBolt(ctx, pr.x, pr.y, pr.x - pr.vx * 0.04, pr.y - pr.vy * 0.04, col, 2, 4, 4);
    }

    // HELD LASER (invboi vs boss): big static beam from player to screen edge
    if (r.player.laserActive && r.boss && !r.boss.defeated) {
      const pl = r.player;
      const dir = pl.laserDir;
      const x0 = pl.x + pl.w / 2 + dir * 8;
      const y0 = pl.y + pl.h * 0.4;
      // End point: across the screen in firing direction (in world coords).
      const x1 = dir > 0 ? r.cameraX + size.w + 200 : r.cameraX - 200;
      // subtle thickness pulse but mostly static
      const pulse = 1 + Math.sin(r.time * 30) * 0.04;
      ctx.save();
      ctx.lineCap = "butt";
      // Rainbow hue cycling over time — base hue shared by all layers so the
      // beam reads as one cohesive color that shifts smoothly.
      const beamHue = (r.time * 220) % 360;
      const hueHalo = beamHue;
      const hueGlow = (beamHue + 30) % 360;
      const hueBody = (beamHue + 60) % 360;
      // huge outer halo
      ctx.strokeStyle = `hsla(${hueHalo}, 100%, 55%, 0.25)`;
      ctx.lineWidth = 70 * pulse;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
      // outer glow
      ctx.strokeStyle = `hsla(${hueGlow}, 100%, 60%, 0.6)`;
      ctx.lineWidth = 42 * pulse;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
      // mid colored body
      ctx.strokeStyle = `hsla(${hueBody}, 100%, 70%, 0.92)`;
      ctx.lineWidth = 22 * pulse;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
      // bright white core (stays white so it always reads as "laser")
      ctx.strokeStyle = "rgba(255, 255, 255, 1)";
      ctx.lineWidth = 8 * pulse;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.stroke();
      // muzzle burst at player
      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.beginPath(); ctx.arc(x0, y0, 16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = `hsla(${hueGlow}, 100%, 60%, 0.6)`;
      ctx.beginPath(); ctx.arc(x0, y0, 28, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // === RAINBOW DUST out the OPPOSITE end of the beam (back of player) ===
      // Spawn a few particles per frame, drifting away from the firing dir.
      const dustCount = 3;
      for (let i = 0; i < dustCount; i++) {
        const hue = (r.time * 240 + i * 40 + Math.random() * 30) % 360;
        const back = -dir;
        const spd = 220 + Math.random() * 260;
        const spread = (Math.random() - 0.5) * 220;
        spawnParticle(r, {
          x: x0 - dir * 6,
          y: y0,
          vx: back * spd,
          vy: spread,
          color: `hsl(${hue}, 100%, 60%)`,
          size: 2 + Math.random() * 3,
          life: 0.35 + Math.random() * 0.35,
          kind: "spark",
        });
      }

      // === SPINNING BALLS along the beam, vertical orbit, advancing toward target ===
      // Balls are computed per-frame from r.time so they "travel" along the beam.
      ctx.save();
      const beamLen = Math.abs(x1 - x0);
      const ballCount = 6;
      const orbitRadius = 18; // vertical orbit radius
      const travelSpeed = 900; // px/sec along the beam
      const spinSpeed = 14;    // rad/sec
      for (let i = 0; i < ballCount; i++) {
        // Each ball has its own offset so they're spaced along the beam.
        const spacing = beamLen / ballCount;
        // Position along the beam, looping forward over time.
        const along = ((r.time * travelSpeed + i * spacing) % beamLen);
        const bx = x0 + dir * along;
        // Orbit phase — rotate around the beam axis (vertical plane = up/down).
        const phase = r.time * spinSpeed + i * 1.05;
        const by = y0 + Math.sin(phase) * orbitRadius;
        // Depth scale: balls "behind" (sin < 0) appear smaller/dimmer.
        const depth = (Math.cos(phase) + 1) / 2; // 0..1 (1 = front)
        const radius = 5 + depth * 6;
        const hue = (r.time * 260 + i * 60) % 360;
        // outer glow
        ctx.globalAlpha = 0.35 + 0.5 * depth;
        ctx.fillStyle = `hsl(${hue}, 100%, 65%)`;
        ctx.beginPath(); ctx.arc(bx, by, radius * 1.8, 0, Math.PI * 2); ctx.fill();
        // core
        ctx.globalAlpha = 0.7 + 0.3 * depth;
        ctx.fillStyle = `hsl(${hue}, 100%, 80%)`;
        ctx.beginPath(); ctx.arc(bx, by, radius, 0, Math.PI * 2); ctx.fill();
        // bright center dot
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(bx, by, Math.max(1.5, radius * 0.45), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }

    // boss world-space FX (warnings + slashes)
    if (r.boss) drawBossWorldFx(ctx, r, r.boss);
    if (r.evilChase) {
      if (r.level.escapeEntrance) drawEvilExit(ctx, r.evilChase, r.level.escapeEntrance);
      if (r.evilChase.phase === "escape") drawEvilExit(ctx, r.evilChase, r.level.goal, true);
    }
    else if (isMayhemLevel) drawMayhemDoor(ctx, r.level.goal.x, r.level.goal.y, r.level.goal.w, r.level.goal.h, r.time);
    else drawGoal(ctx, r.level.goal.x, r.level.goal.y, r.level.goal.w, r.level.goal.h, r.time);

    // Ground-level dust is drawn behind the player and anchored in world space.
    // One-shot contact burst: expand backward from the planted foot, then dissolve.
    for (const dust of r.footstepDust) {
      const age = dust.maxLife - dust.life;
      const progress = Math.max(0, Math.min(1, age / dust.maxLife));
      const spread = 1 - Math.pow(1 - progress, 3);
      const jumping = dust.kind === "jump";
      // _0 hits first, then _2 opens out once; never flicker back to the contact pose.
      const img = jumping
        ? dustJumpImg
        : dustKickImgs[progress < 0.3 ? 0 : 1];
      if (!img.complete || img.naturalWidth === 0) continue;
      // Dark scenes (chase night, MAYHEM, boss, post-impact) get the light
      // variant so the dust stays visible instead of reading as black.
      const darkScene = isChaseLevel || isMayhemLevel || isBossLevel || postImpact;
      const dustSrc: CanvasImageSource = (darkScene && lightDustVariant(img)) || img;
      const width = jumping ? 66 + spread * 20 : 54 + spread * 26;
      const height = (jumping ? 66 + spread * 10 : 54 + spread * 6) * img.naturalHeight / img.naturalWidth;
      ctx.save();
      ctx.filter = "none"; ctx.globalCompositeOperation = "source-over";
      // Immediate opaque contact; a smooth tail fades without following the runner.
      const fade = Math.max(0, (progress - 0.2) / 0.8);
      ctx.globalAlpha = 1 - fade * fade * (3 - 2 * fade);
      ctx.translate(dust.x - dust.facing * spread * (jumping ? 4 : 18), dust.y);
      ctx.scale(dust.facing, 1);
      ctx.drawImage(dustSrc, -width / 2, -height, width, height);
      ctx.restore();
    }

    // afterimages — draw before player so player sits on top
    if (!r.hidePlayer) {
      for (const ai of r.afterimages) {
        const t = ai.life / ai.maxLife; // 1 → 0
        drawAfterimage(ctx, ai, t);
      }

      // Active dust follows the feet; released dust expands from its last anchor.
      const slideDust = [
        ...r.slideDustTails.map((tail) => ({ ...tail, released: true })),
        ...(r.activeSlideDust ? [{ ...r.activeSlideDust, life: 0.28, released: false }] : []),
      ];
      for (const dust of slideDust) {
        const age = dust.released ? 0.28 - dust.life : 0;
        const img = dustSlideImgs.get(slideDustFrame(dust.elapsed + age));
        if (img?.complete && img.naturalWidth > 0) {
          const spread = slideDustSpread(dust.elapsed);
          const releaseSpread = slideDustSpread(age);
          const width = 96 + spread * 32 + releaseSpread * 26;
          const height = (96 + spread * 8 + releaseSpread * 6) * img.naturalHeight / img.naturalWidth;
          const fade = Math.min(1, age / 0.28);
          ctx.save();
          ctx.filter = "none"; ctx.globalCompositeOperation = "source-over";
          ctx.globalAlpha = 1 - fade * fade * (3 - 2 * fade);
          ctx.translate(dust.x - dust.facing * (spread * 8 + releaseSpread * 18), dust.y);
          ctx.scale(dust.facing, 1);
          ctx.drawImage(img, -width, -height, width, height);
          ctx.restore();
        }
      }
      // player
      const aura = r.player.starman && !r.player.somSom && usesSaiyanAura(getSelectedCharacter());
      const ssjT = r.player.ssjT;
      const shake = ssjShakeX(ssjT);
      // The aura thins out over the last 0.6s before the transformation ends.
      const hold = r.player.ssjHold;
      const auraPower = ssjPhase(ssjT) === "charge"
        ? 0
        : hold >= 0
          ? Math.max(0, Math.min(1, (SSJ_DURATION - hold) / 0.6))
          : 1;
      ctx.save();
      ctx.translate(shake, 0);
      if (aura) drawSaiyanAura(ctx, r.player.x + r.player.w / 2, r.player.y + r.player.h / 2, r.player.w, r.player.h, r.time, auraPower);
      drawPlayer(ctx, r);
      ctx.restore();
      if (r.player.starman && !r.player.somSom && !aura) drawStarmanStars(ctx, r);
    }


    // super dash burst VFX
    if (r.superDashBurst) {
      const b = r.superDashBurst;
      const dur = 0.18;
      const k = Math.min(1, b.t / dur);    // 0 → 1
      const inv = 1 - k;
      ctx.save();
      // bright flash core (fades fast)
      const CYAN = "#22e2ff";
      const CYAN_LIGHT = "#b9f6ff";
      const flashA = Math.max(0, 1 - k * 2.2);
      if (flashA > 0) {
        ctx.globalAlpha = flashA * 0.9;
        ctx.fillStyle = CYAN_LIGHT;
        ctx.beginPath();
        ctx.arc(b.x, b.y, 18 + k * 30, 0, Math.PI * 2);
        ctx.fill();
      }
      // shockwave rings
      ctx.globalAlpha = inv;
      sketchCircle(ctx, b.x, b.y, 10 + k * 70, null, CYAN, 3, 1.2);
      ctx.globalAlpha = inv * 0.7;
      sketchCircle(ctx, b.x, b.y, 4 + k * 44, null, CYAN, 2, 1);
      // radial speed lines
      ctx.globalAlpha = inv;
      ctx.strokeStyle = CYAN;
      ctx.lineWidth = 2.5;
      const spokes = 14;
      for (let i = 0; i < spokes; i++) {
        const ang = (i / spokes) * Math.PI * 2 + b.t * 6;
        const r0 = 14 + k * 30;
        const r1 = r0 + 18 + inv * 22;
        ctx.beginPath();
        ctx.moveTo(b.x + Math.cos(ang) * r0, b.y + Math.sin(ang) * r0);
        ctx.lineTo(b.x + Math.cos(ang) * r1, b.y + Math.sin(ang) * r1);
        ctx.stroke();
      }
      // forward streak in facing dir
      ctx.globalAlpha = inv * 0.85;
      ctx.lineWidth = 4;
      const sx = b.x + b.facing * (10 + k * 20);
      const ex = b.x + b.facing * (50 + k * 90);
      jaggedBolt(ctx, sx, b.y, ex, b.y, CYAN, 3, 4, 6);
      jaggedBolt(ctx, sx, b.y - 6, ex - b.facing * 10, b.y - 6, CYAN, 2, 3, 5);
      jaggedBolt(ctx, sx, b.y + 6, ex - b.facing * 10, b.y + 6, CYAN, 2, 3, 5);
      ctx.restore();
    }

    // particles
    const rainbowParticles = r.player.starman && !r.player.somSom;
    const cyanParticles = r.player.starman && r.player.somSom;
    for (let pi = 0; pi < r.particles.length; pi++) {
      const pa = r.particles[pi];
      const a = Math.max(0, pa.life / pa.maxLife);
      const drawColor = rainbowParticles
        ? `hsl(${(r.time * 360 + pi * 37) % 360}, 100%, 60%)`
        : cyanParticles
        ? (pi % 4 === 0 ? "#9be8f5" : DARK_CYAN)
        : pa.color;
      ctx.save();
      ctx.globalAlpha = a;
      if (pa.kind === "ring") {
        sketchCircle(ctx, pa.x, pa.y, (1 - a) * 24 + 4, null, drawColor, 2, 1);
      } else if (pa.kind === "smear") {
        ctx.fillStyle = drawColor;
        ctx.fillRect(pa.x - pa.size, pa.y - 2, pa.size * 2, 4);
      } else if (pa.kind === "shard") {
        ctx.fillStyle = drawColor;
        ctx.translate(pa.x, pa.y);
        ctx.rotate(pa.angle ?? 0);
        ctx.fillRect(-pa.size, -1, pa.size * 2, 2);
      } else if (pa.kind === "star") {
        // 5-point star
        ctx.fillStyle = drawColor;
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1;
        ctx.translate(pa.x, pa.y);
        ctx.rotate(pa.angle ?? 0);
        const sp = 5;
        const outer = pa.size + 2;
        const inner = outer * 0.45;
        ctx.beginPath();
        for (let i = 0; i < sp * 2; i++) {
          const rr = i % 2 === 0 ? outer : inner;
          const ang = (i / (sp * 2)) * Math.PI * 2 - Math.PI / 2;
          const x = Math.cos(ang) * rr;
          const y = Math.sin(ang) * rr;
          if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.fillStyle = drawColor;
        ctx.beginPath();
        ctx.arc(pa.x, pa.y, pa.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // parry flash overlay
    if (r.player.parrying > 0) {
      ctx.save();
      ctx.globalAlpha = 0.4 * (r.player.parrying / PARRY_WINDOW);
      ctx.fillStyle = "#fff34a";
      ctx.beginPath();
      ctx.arc(r.player.x + r.player.w / 2, r.player.y + r.player.h / 2, 50, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();

    // boss screen-space layer (sprite + afterimages + hp pip) — draws on top of world.
    if (r.heart) drawHeartHud(ctx, r.heart, w);
    if (r.evilChase) drawEvilAtmosphere(ctx, r.evilChase, w, h, r.time, r.player);
    if (r.boss) drawBossScreen(ctx, r, r.boss, w);

    // boss parry flash overlay (full-screen png)
    if (r.boss && r.bossParryFlash > 0 && bossParryFlashImg.complete && bossParryFlashImg.naturalWidth) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, r.bossParryFlash / 0.3);
      ctx.drawImage(bossParryFlashImg, 0, 0, w, h);
      ctx.restore();
    }

    // (rainbow star rain is rendered earlier as a background layer)

    // INVBOI: white fade-in flash when the rainbow-star downpour begins
    // at t=RAIN_START. Triangle envelope over 0.5s.
    if (false && r.player.starman && !isSomSom && starElapsed >= RAIN_START && starElapsed < RAIN_START + 0.5) {
      const f = (starElapsed - RAIN_START) / 0.5; // 0 → 1
      const alpha = f < 0.5 ? f * 2 : (1 - f) * 2;
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // SOM SOM cinematic overlays: white-out (5..6s) then cyan impact flash (6..6.45s)
    if (whiteOut > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${whiteOut})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (impactFlash > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.fillStyle = `rgba(15,181,207,${0.85 * impactFlash})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // INVBOI (non-SOM-SOM): white fade-in over 0.3s starting at 3.20s.
    if (r.player.starman && !isSomSom && starElapsed >= 3.20 && starElapsed < 3.50) {
      const f = (starElapsed - 3.20) / 0.3; // 0 → 1
      // ramp up to full white, then fade out (triangle envelope)
      const alpha = f < 0.5 ? f * 2 : (1 - f) * 2;
      ctx.save();
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // vignette / mach overlay
    const vmach = machTier(Math.abs(r.player.vx));
    if (vmach >= 2) {
      ctx.save();
      const g = ctx.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, h * 0.8);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, `rgba(0,0,0,${0.15 + vmach * 0.06})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }

    // THE CHASE contact sting: normal players see the original eye; INVBOI
    // gets the alternate "Really bro?" reaction image.
    const activeChaserHitImg = r.chaserHitWasInvboi ? chaserHitInvboiImg : chaserHitImg;
    if (r.chaserHitFlash > 0 && activeChaserHitImg.complete && activeChaserHitImg.naturalWidth > 0) {
      const progress = 1 - r.chaserHitFlash / 0.42;
      const alpha = progress < 0.16 ? progress / 0.16 : 1 - (progress - 0.16) / 0.84;
      const scale = 1.12 - progress * 0.12;
      const drawW = w * scale;
      const drawH = drawW * (activeChaserHitImg.naturalHeight / activeChaserHitImg.naturalWidth);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(activeChaserHitImg, (w - drawW) / 2, (h - drawH) / 2, drawW, drawH);
      ctx.restore();
    }

  }

  // ----- BOSS: Roaring Knight -----
  // Anchor returns world-space draw size and updates `boss.screenX/Y` (screen-space).
  // Normally camera-locked (top-right). When staggered (`worn > 0`), the boss
  // un-sticks: we pin a world X at stagger time and convert it back to screen X
  // so the camera can scroll past him.
  function bossScreenAnchor(r: GameRefs, boss: Boss, _screenW: number) {
    const drawW = KNIGHT_DRAW_H * (knightImg.naturalWidth && knightImg.naturalHeight
      ? knightImg.naturalWidth / knightImg.naturalHeight : 1);
    const worldScreenX = boss.worldX - r.cameraX;
    // Keep the knight inside the arena vicinity (between ceiling block ~y=84
    // and ground top ~y=640). Hover up high; when staggered, drop into the
    // middle of the arena but still above the lower platform so the player
    // can dash-strike him from below or beside.
    const baseY = boss.worldY - r.cameraY;
    const hover = Math.sin(boss.hoverPhase) * 14;

    const wantLow = boss.worn > 0 && !boss.defeated;
    if (wantLow) {
      // Pin world X at the moment of stagger so he no longer follows the camera.
      if (!boss.wornAnchored) {
        boss.wornWorldX = r.cameraX + (boss.screenX || worldScreenX);
        boss.wornAnchored = true;
      }
    } else {
      boss.wornAnchored = false;
    }

    const targetScreenX = wantLow ? boss.wornWorldX - r.cameraX : worldScreenX;
    // Floating up-and-down (extra bob while staggered low). Vulnerable Y sits
    // around 470 — well above the ground (top y=640) so the dash hitbox lines
    // up with the player's reach.
    const wornTargetY = 470 + Math.sin(boss.hoverPhase * 1.4) * 16;
    const baseTargetY = baseY + hover;
    const targetY = wantLow ? wornTargetY : baseTargetY;

    if (boss.screenY === 0) boss.screenY = targetY;
    if (boss.screenX === 0) boss.screenX = targetScreenX;
    boss.screenY += (targetY - boss.screenY) * 0.12;
    boss.screenX = wantLow ? boss.screenX + (targetScreenX - boss.screenX) * 0.18 : targetScreenX;
    return { drawW, drawH: KNIGHT_DRAW_H };
  }

  function spawnBossWarning(_r: GameRefs, boss: Boss) {
    // Player-centered telegraph at a RANDOM angle. The line is detached from
    // the knight and follows the player at this fixed angle for its lifetime.
    const angle = Math.random() * Math.PI * 2;
    boss.warnings.push({
      t: 0, dur: 0.5, fired: false,
      angle,
      len: 1800,
    });
  }

  function updateBoss(r: GameRefs, dt: number, screenW: number) {
    const boss = r.boss;
    if (!boss) return;
    if (boss.phase === "intro") {
      boss.introT += dt;
      bossScreenAnchor(r, boss, screenW);
      if (!boss.drawPowerStarted && boss.introT >= KNIGHT_INTRO_PAN_END) {
        boss.drawPowerStarted = true;
        sfx.bossDrawPower();
      }
      if (!boss.roarStarted && boss.introT >= KNIGHT_INTRO_ROAR_START) {
        boss.roarStarted = true;
        sfx.bossRoar();
      }
      if (boss.introT >= KNIGHT_INTRO_ROAR_START && boss.introT < KNIGHT_INTRO_ROAR_END) {
        r.shake = Math.max(r.shake, 0.72);
        boss.shakeT = Math.max(boss.shakeT, 0.2);
      }
      if (!boss.swordFallStarted && boss.introT >= KNIGHT_INTRO_ROAR_END) {
        boss.swordFallStarted = true;
        sfx.bossSwordFall();
      }
      if (!boss.swordCutStarted && boss.introT >= KNIGHT_INTRO_CUT_AT) {
        boss.swordCutStarted = true;
        sfx.bossSwordCut();
      }
      if (boss.introT >= KNIGHT_INTRO_END) {
        boss.phase = "combat";
        boss.attackTimer = 1.2;
        r.startedAt = performance.now();
        if (!boss.musicStarted) {
          boss.musicStarted = true;
          onBossIntroCompleteRef.current?.();
        }
      }
      return;
    }
    boss.hoverPhase += dt * 2.2;
    if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt * 4);
    if (boss.hurtT > 0) boss.hurtT = Math.max(0, boss.hurtT - dt);
    if (boss.shakeT > 0) boss.shakeT = Math.max(0, boss.shakeT - dt);
    // tick + cull boss explosion VFX
    for (const ex of r.bossExplosions) ex.t += dt;
    r.bossExplosions = r.bossExplosions.filter((e) => e.t < e.dur);
    bossScreenAnchor(r, boss, screenW);

    // Shake-in-fear when invboi (starman) is active — knight visibly trembles.
    if (r.player.starman && !boss.defeated) {
      boss.shakeT = Math.max(boss.shakeT, 0.18);
    }

    // afterimages — screen-space, drift right, ignore world camera.
    boss.afterTimer -= dt;
    if (boss.afterTimer <= 0 && !boss.defeated) {
      boss.afterTimer = 0.03;
      boss.afterimages.push({
        sx: boss.screenX, sy: boss.screenY,
        vx: 90, // px/sec drift to the right (screen-space)
        life: 0.2, maxLife: 0.2, flipped: false,
      });
      if (boss.afterimages.length > 12) boss.afterimages.splice(0, boss.afterimages.length - 12);
    }
    for (const ai of boss.afterimages) {
      ai.life -= dt;
      ai.sx += ai.vx * dt;
    }
    boss.afterimages = boss.afterimages.filter((a) => a.life > 0);

    if (boss.defeated) {
      boss.defeatT += dt;
      // Animated retreat: knight rockets up and to the right, accelerating.
      boss.retreatVx += 220 * dt; // accelerate horizontally
      boss.retreatVy -= 80 * dt;  // accelerate upward
      boss.retreatX += boss.retreatVx * dt;
      boss.retreatY += boss.retreatVy * dt;
      // emit small smoke/spark trail behind him during retreat
      if (Math.random() < 0.6) {
        const sx = boss.screenX + boss.retreatX + r.cameraX; // approx world for particles
        const sy = boss.screenY + boss.retreatY;
        spawnParticle(r, {
          x: sx - r.cameraX, // particles drawn in screen space won't match — keep small
          y: sy,
          vx: -boss.retreatVx * 0.4 + (Math.random() - 0.5) * 60,
          vy: -boss.retreatVy * 0.4 + (Math.random() - 0.5) * 60,
          color: Math.random() < 0.5 ? "#fff34a" : "#ffffff",
          size: 3 + Math.random() * 3,
          life: 0.4 + Math.random() * 0.3,
          kind: "spark",
        });
      }
      if (boss.defeatT > 3.2 && !r.finished) {
        r.finished = true;
        r.finishTime = performance.now() - r.startedAt;
        r.score += 5000;
        sfx.win();
        // Duck + lowpass under the boss-victory WIN overlay.
        bgmLevelEnd();
        onFinish(r.finishTime, r.score);
      }
      return;
    }

    // Attack scheduling
    if (boss.worn > 0) {
      boss.worn -= dt;
      if (boss.worn <= 0) {
        boss.attacksRemaining = 3;
        boss.attackTimer = 1.0;
      }
    } else {
      boss.attackTimer -= dt;
      if (boss.attackTimer <= 0 && boss.attacksRemaining > 0) {
        spawnBossWarning(r, boss);
        boss.attacksRemaining -= 1;
        boss.attackTimer = 0.85;
        if (boss.attacksRemaining <= 0) {
          boss.worn = 2.6;
        }
      }
    }

    // Warnings + slashes are now PLAYER-CENTERED at a random angle picked at
    // spawn time. They translate with the player but the angle stays locked,
    // so the line "sticks" on the player from a fixed random direction.
    const p = r.player;
    const pcx = p.x + p.w / 2;
    const pcy = p.y + p.h / 2;
    for (const wn of boss.warnings) {
      wn.t += dt;
      // angle stays as picked at spawn (random) — no re-aiming, no spinning
      if (!wn.fired && wn.t >= wn.dur) {
        wn.fired = true;
        boss.slashes.push({ angle: wn.angle, len: wn.len, t: 0, dur: 0.2, hit: false });
        sfx.slashShing();
      }
    }
    boss.warnings = boss.warnings.filter((w) => !w.fired);

    // Slashes — centered on the player, stretch len/2 each direction.
    for (const sl of boss.slashes) {
      sl.t += dt;
      if (!sl.hit) {
        const half = sl.len / 2;
        const cx = Math.cos(sl.angle), cy = Math.sin(sl.angle);
        const x1 = pcx - cx * half, y1 = pcy - cy * half;
        const x2 = pcx + cx * half, y2 = pcy + cy * half;
        if (segRectOverlap(x1, y1, x2, y2, p.x, p.y, p.w, p.h)) {
          if (p.parrying > 0) {
            sl.hit = true;
            parrySuccess(r, pcx, pcy);
          } else if (p.alive) {
            // BOSS RULE: no i-frames in this fight — player must parry to block.
            // Exception: invboi (starman) keeps its i-frames so the cheat still
            // makes you invincible.
            if (p.starman && p.invuln > 0) {
              sl.hit = true;
            } else {
              sl.hit = true;
              damage(r, pcx, pcy);
            }
          }
        }
      }
    }
    boss.slashes = boss.slashes.filter((s) => s.t < s.dur);

    // Player dash hit on boss — only when worn-out (vulnerable)
    if (boss.worn > 0 && r.player.dashTime > 0 && r.player.alive) {
      const { drawW, drawH } = bossScreenAnchor(r, boss, screenW);
      const bx = r.cameraX + boss.screenX - drawW * 0.35;
      const by = boss.screenY - drawH * 0.4;
      const bw = drawW * 0.7;
      const bh = drawH * 0.8;
      if (rectOverlap(p.x, p.y, p.w, p.h, bx, by, bw, bh)) {
        boss.hp -= 1;
        boss.hitFlash = 1;
        boss.hurtT = 1.2;
        boss.shakeT = 0.35;
        boss.worn = 0;
        boss.attacksRemaining = 3;
        boss.attackTimer = 1.6;
        r.shake = Math.max(r.shake, 0.5);
        r.freezeFrames = Math.max(r.freezeFrames, 4);
        r.score += 500;
        burst(r, bx + bw / 2, by + bh / 2, "#fff34a", 22, 360);
        sfx.bossHurt();
        p.vx = -p.facing * 380;
        p.vy = -260;
        p.invuln = Math.max(p.invuln, 0.4);
        if (boss.hp <= 0) {
          triggerBossDefeat(r, bx + bw / 2, by + bh / 2);
          sfx.bossDefeat();
        }
      }
    }
  }

  function segRectOverlap(x1: number, y1: number, x2: number, y2: number, rx: number, ry: number, rw: number, rh: number) {
    // Sample the segment; cheap and accurate enough for thin slashes.
    const steps = 16;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      if (x >= rx && x <= rx + rw && y >= ry && y <= ry + rh) return true;
    }
    return false;
  }

  function drawBossWorldFx(ctx: CanvasRenderingContext2D, r: GameRefs, _boss: Boss) {
    const boss = _boss;
    // Lines are PLAYER-CENTERED — origin = player center, extend len/2 each side
    // along the locked random angle. Detached from the knight entirely.
    const p = r.player;
    const pcx = p.x + p.w / 2;
    const pcy = p.y + p.h / 2;

    // Red telegraph — starts THICK then thins out over its 0.5s life.
    for (const wn of boss.warnings) {
      const k = Math.min(1, wn.t / wn.dur);
      const thickness = Math.max(1.2, 6 * (1 - k * 0.85));
      const alpha = 0.55 + 0.4 * (1 - k);
      const half = wn.len / 2;
      const cx = Math.cos(wn.angle), cy = Math.sin(wn.angle);
      const x1 = pcx - cx * half, y1 = pcy - cy * half;
      const x2 = pcx + cx * half, y2 = pcy + cy * half;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#ff1f3a";
      ctx.lineWidth = thickness;
      ctx.lineCap = "butt";
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }
    // White slash — black outline + white core, thins over 0.2s with brief glow.
    for (const sl of boss.slashes) {
      const k = Math.min(1, sl.t / sl.dur);
      const thickness = Math.max(0.4, 5 * (1 - k));
      const alpha = 1 - k * 0.5;
      const half = sl.len / 2;
      const cx = Math.cos(sl.angle), cy = Math.sin(sl.angle);
      const x1 = pcx - cx * half, y1 = pcy - cy * half;
      const x2 = pcx + cx * half, y2 = pcy + cy * half;
      ctx.save();
      ctx.lineCap = "butt";
      // glow at the snap
      const glow = Math.max(0, 1 - k * 3);
      if (glow > 0) {
        ctx.globalAlpha = 0.45 * glow;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = thickness + 5 * glow;
        ctx.shadowColor = "#ffffff";
        ctx.shadowBlur = 14 * glow;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      // BLACK outline first (thicker), then white core on top
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = "#000000";
      ctx.lineWidth = thickness + 3;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = thickness;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawBossSpriteAt(ctx: CanvasRenderingContext2D, sx: number, sy: number, drawW: number, drawH: number, alpha: number, white: boolean, vulnerable = false, hurt = false) {
    const hurtReady = knightHurtImg.complete && knightHurtImg.naturalWidth;
    const img = hurt && hurtReady
      ? knightHurtImg
      : (vulnerable && knightVulnImg.complete && knightVulnImg.naturalWidth ? knightVulnImg : knightImg);
    if (!img.complete || !img.naturalWidth) return;
    // Recompute drawW to keep aspect ratio of whichever sprite we're using.
    const ar = img.naturalWidth / img.naturalHeight;
    const dw = drawH * ar;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img, sx - dw / 2, sy - drawH / 2, dw, drawH);
    if (hurt) {
      // Tint only the sprite pixels themselves — no rectangle outline.
      const bright = (Math.floor(performance.now() / 70) % 2) === 0;
      ctx.globalCompositeOperation = "source-atop";
      ctx.globalAlpha = (bright ? 0.7 : 0.5) * alpha;
      ctx.fillStyle = bright ? "rgb(255,32,64)" : "rgb(190,20,48)";
      ctx.fillRect(sx - dw / 2, sy - drawH / 2, dw, drawH);
    } else if (white) {
      ctx.globalCompositeOperation = "source-atop";
      ctx.fillStyle = `rgba(255,255,255,${alpha})`;
      ctx.fillRect(sx - dw / 2, sy - drawH / 2, dw, drawH);
    }
    ctx.restore();
  }

  function drawBossScreen(ctx: CanvasRenderingContext2D, r: GameRefs, boss: Boss, screenW: number) {
    const { drawW, drawH } = bossScreenAnchor(r, boss, screenW);
    const vuln = boss.worn > 0 && !boss.defeated;
    // afterimages (screen-space, ignore world camera)
    for (const ai of boss.afterimages) {
      const t = ai.life / ai.maxLife; // 1 → 0
      drawBossSpriteAt(ctx, ai.sx, ai.sy, drawW, drawH, 0.35 * t, false, vuln);
    }
    // little wiggle on hit
    let wx = 0, wy = 0;
    if (boss.shakeT > 0) {
      const k = boss.shakeT;
      wx = (Math.random() - 0.5) * 10 * k;
      wy = (Math.random() - 0.5) * 10 * k;
    }
    const sx = boss.screenX + wx;
    const sy = boss.screenY + wy;
    if (boss.phase === "intro") {
      let strip = knightIdleStrip;
      let frames = 3;
      let frameW = 45;
      let frameH = 39;
      let frame = Math.floor(boss.introT * 5) % frames;
      const windingUp = boss.introT >= KNIGHT_INTRO_PAN_END && boss.introT < KNIGHT_INTRO_ROAR_START;
      if (windingUp) {
        strip = knightRoarWindupImg; frames = 1; frameW = 251; frameH = 211; frame = 0;
      } else if (boss.introT >= KNIGHT_INTRO_ROAR_START && boss.introT < KNIGHT_INTRO_ROAR_END) {
        strip = knightRoaringStrip; frames = 2; frameW = 39; frameH = 38;
        frame = Math.floor((boss.introT - KNIGHT_INTRO_ROAR_START) * 8) % frames;
      } else if (boss.introT >= KNIGHT_INTRO_ROAR_END && boss.introT < KNIGHT_INTRO_APPEAR_END) {
        strip = knightSwordAppearStrip; frames = 3; frameW = 37; frameH = 43;
        frame = Math.min(frames - 1, Math.floor((boss.introT - KNIGHT_INTRO_ROAR_END) / 0.15));
      } else if (boss.introT >= KNIGHT_INTRO_APPEAR_END && boss.introT < KNIGHT_INTRO_EQUIP_END) {
        // long overhead hold: creep slowly through the first frames
        strip = knightEquipSwordStrip; frames = 19; frameW = 55; frameH = 57;
        const holdT = (boss.introT - KNIGHT_INTRO_APPEAR_END) / (KNIGHT_INTRO_EQUIP_END - KNIGHT_INTRO_APPEAR_END);
        frame = Math.min(11, Math.floor(holdT * 12));
      } else if (boss.introT >= KNIGHT_INTRO_EQUIP_END) {
        // fast downswing into ready stance
        strip = knightEquipSwordStrip; frames = 19; frameW = 55; frameH = 57;
        const swingT = Math.min(1, (boss.introT - KNIGHT_INTRO_EQUIP_END) / (KNIGHT_INTRO_SWING_END - KNIGHT_INTRO_EQUIP_END));
        frame = Math.min(frames - 1, 12 + Math.floor(swingT * 7));
      }
      if (strip.complete && strip.naturalWidth) {
        const introH = 230;
        const introW = introH * frameW / frameH;
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        const roaring = boss.introT >= KNIGHT_INTRO_ROAR_START && boss.introT < KNIGHT_INTRO_ROAR_END;
        // --- wind-up: a soft pale-blue ORB contracts into the knight (1:1 with reference) ---
        if (windingUp) {
          const windT = Math.min(1, Math.max(0, (boss.introT - KNIGHT_INTRO_PAN_END) / (KNIGHT_INTRO_ROAR_START - KNIGHT_INTRO_PAN_END)));
          const radius = 330 - windT * 265; // huge soft sphere shrinking down onto him
          const heat = windT * windT; // brightens nonlinearly as it collapses
          const orb = ctx.createRadialGradient(sx, sy, 2, sx, sy, Math.max(8, radius));
          orb.addColorStop(0, `rgba(${190 + heat * 65},${195 + heat * 60},${235 + heat * 20},${0.55 + heat * 0.45})`);
          orb.addColorStop(0.55, `rgba(130,138,205,${0.4 + heat * 0.35})`);
          orb.addColorStop(1, "rgba(90,95,160,0)");
          ctx.fillStyle = orb;
          ctx.fillRect(sx - radius - 4, sy - radius - 4, radius * 2 + 8, radius * 2 + 8);
          // tiny white sparkles drifting around the orb
          for (let sp = 0; sp < 9; sp++) {
            const a = sp * 2.4 + boss.introT * (1.1 + sp * 0.13);
            const rr = radius * (0.35 + ((sp * 37) % 60) / 100);
            const px = sx + Math.cos(a) * rr;
            const py = sy + Math.sin(a) * rr * 0.8;
            ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * Math.abs(Math.sin(boss.introT * 5 + sp))})`;
            ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
          }
          // final collapse: white-hot flash + thin vertical beam
          if (windT > 0.88) {
            const f = (windT - 0.88) / 0.12;
            ctx.fillStyle = `rgba(255,255,255,${f * 0.9})`;
            ctx.fillRect(sx - 60, sy - 60, 120, 120);
            ctx.fillStyle = `rgba(255,255,255,${f})`;
            ctx.fillRect(sx - 2, 0, 4, ctx.canvas.height);
          }
        }
        // --- roar: a colossal soft red glow floods the whole screen, then dies down ---
        if (roaring) {
          const roarT = boss.introT - KNIGHT_INTRO_ROAR_START;
          const roarDur = KNIGHT_INTRO_ROAR_END - KNIGHT_INTRO_ROAR_START;
          const k = Math.min(1, roarT / roarDur);
          const burst = Math.min(1, roarT / 0.25); // fast explosion at the start
          const fade = 1 - k * k * 0.85; // slow decay, still glowing near the end
          const reach = (0.35 + burst * 0.75) * Math.max(ctx.canvas.width, ctx.canvas.height);
          const glow = ctx.createRadialGradient(sx, sy, 4, sx, sy, reach);
          glow.addColorStop(0, `rgba(255,205,205,${0.95 * burst * fade})`);
          glow.addColorStop(0.25, `rgba(235,90,95,${0.85 * burst * fade})`);
          glow.addColorStop(0.6, `rgba(150,15,35,${0.7 * burst * fade})`);
          glow.addColorStop(1, "rgba(40,0,8,0)");
          ctx.fillStyle = glow;
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        }
        // --- post-roar VFX, matching the reference footage ---
        const cw = ctx.canvas.width, ch = ctx.canvas.height;
        const afterRoar = boss.introT >= KNIGHT_INTRO_ROAR_END;
        if (afterRoar) {
          // the scene drops dark once the roar ends
          ctx.fillStyle = "rgba(0,0,0,0.55)";
          ctx.fillRect(0, 0, cw, ch);
          // red glow clinging to the knight, fading out over the first moment
          const glowT = Math.min(1, (boss.introT - KNIGHT_INTRO_ROAR_END) / 0.6);
          const glow = ctx.createRadialGradient(sx, sy, 10, sx, sy, 260);
          glow.addColorStop(0, `rgba(255,32,48,${0.5 * (1 - glowT)})`);
          glow.addColorStop(1, "rgba(255,32,48,0)");
          ctx.fillStyle = glow;
          ctx.fillRect(sx - 260, sy - 260, 520, 520);
        }
        // faint red aura pulsing behind him during the long overhead hold
        const holding = boss.introT >= KNIGHT_INTRO_APPEAR_END && boss.introT < KNIGHT_INTRO_EQUIP_END;
        if (holding) {
          const holdT = boss.introT - KNIGHT_INTRO_APPEAR_END;
          const breathe = 0.5 + 0.5 * Math.sin(holdT * 3.2);
          const aura = ctx.createRadialGradient(sx, sy, 20, sx, sy, 200 + breathe * 40);
          aura.addColorStop(0, `rgba(160,10,40,${0.28 + breathe * 0.14})`);
          aura.addColorStop(1, "rgba(160,10,40,0)");
          ctx.fillStyle = aura;
          ctx.fillRect(sx - 260, sy - 260, 520, 520);
        }
        ctx.drawImage(strip, frame * frameW, 0, frameW, frameH, sx - introW / 2, sy - introH / 2, introW, introH);
        // the cut: red slash streak across the screen + white impact flash
        if (boss.introT >= KNIGHT_INTRO_CUT_AT && boss.introT < KNIGHT_INTRO_CUT_AT + 0.3) {
          const cutT = (boss.introT - KNIGHT_INTRO_CUT_AT) / 0.3;
          ctx.save();
          ctx.globalAlpha = 1 - cutT;
          ctx.strokeStyle = "rgb(255,40,60)";
          ctx.lineWidth = 26 * (1 - cutT) + 4;
          ctx.shadowColor = "rgb(255,40,60)";
          ctx.shadowBlur = 30;
          ctx.beginPath();
          ctx.moveTo(sx - cw * 0.45, sy - ch * 0.35);
          ctx.lineTo(sx + cw * 0.45, sy + ch * 0.3);
          ctx.stroke();
          ctx.restore();
          if (cutT < 0.25) {
            ctx.fillStyle = `rgba(255,255,255,${0.85 * (1 - cutT / 0.25)})`;
            ctx.fillRect(0, 0, cw, ch);
          }
        }
        ctx.restore();
      }
      return;
    }
    // Boss-defeat explosion rings: drawn at the boss's spawn point (anchored
    // to where he was when he died — sx/sy at defeat moment). We use the
    // current sx/sy approximately, since the boss only just started moving.
    for (const ex of r.bossExplosions) {
      const k = ex.t / ex.dur;
      const inv = Math.max(0, 1 - k);
      const baseX = sx;
      const baseY = sy;
      ctx.save();
      // bright flash core
      const flashA = Math.max(0, 1 - k * 3);
      if (flashA > 0) {
        ctx.globalAlpha = flashA;
        ctx.fillStyle = "#ffffff";
        ctx.beginPath(); ctx.arc(baseX, baseY, 40 + k * 80, 0, Math.PI * 2); ctx.fill();
      }
      // expanding rings (multi-color)
      ctx.globalAlpha = inv;
      const ringColors = ["#ffffff", "#fff34a", "#ff7a1a", "#f5234c"];
      for (let i = 0; i < ringColors.length; i++) {
        const rad = 30 + k * (220 + i * 40);
        ctx.strokeStyle = ringColors[i];
        ctx.lineWidth = 6 * inv;
        ctx.shadowColor = ringColors[i];
        ctx.shadowBlur = 16 * inv;
        ctx.beginPath();
        ctx.arc(baseX, baseY, rad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
      // radial spokes
      ctx.strokeStyle = "#fff34a";
      ctx.lineWidth = 3 * inv;
      const spokes = 16;
      for (let i = 0; i < spokes; i++) {
        const ang = (i / spokes) * Math.PI * 2 + k * 2;
        const r0 = 40 + k * 60;
        const r1 = 80 + k * 220;
        ctx.beginPath();
        ctx.moveTo(baseX + Math.cos(ang) * r0, baseY + Math.sin(ang) * r0);
        ctx.lineTo(baseX + Math.cos(ang) * r1, baseY + Math.sin(ang) * r1);
        ctx.stroke();
      }
      ctx.restore();
    }
    if (boss.defeated) {
      // Retreat animation: knight rockets up-and-right with a wobble + tilt.
      const t = boss.defeatT;
      const wob = Math.sin(t * 22) * 6 * Math.max(0, 1 - t / 3.2);
      const tilt = -0.35 + Math.sin(t * 14) * 0.25; // shaking/tilting in fear
      const rx = sx + boss.retreatX;
      const ry = sy + boss.retreatY + wob;
      // fade only at the very end so retreat stays readable
      const fade = t < 2.6 ? 1 : Math.max(0, 1 - (t - 2.6) / 0.6);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate(tilt);
      ctx.globalAlpha = fade;
      drawBossSpriteAt(ctx, 0, 0, drawW, drawH, 1, false, false);
      ctx.restore();
    } else {
      drawBossSpriteAt(ctx, sx, sy, drawW, drawH, 1, boss.hitFlash > 0.05 && boss.hurtT <= 0, vuln, boss.hurtT > 0);
    }
    // HP pips (hide during defeat retreat)
    if (!boss.defeated) {
      const pipY = sy + drawH / 2 + 14;
      const pipW = 18, pipGap = 6;
      const totalW = boss.maxHp * pipW + (boss.maxHp - 1) * pipGap;
      let px = sx - totalW / 2;
      for (let i = 0; i < boss.maxHp; i++) {
        ctx.save();
        ctx.fillStyle = i < boss.hp ? "#f5234c" : "rgba(0,0,0,0.2)";
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.5;
        ctx.fillRect(px, pipY, pipW, 8);
        ctx.strokeRect(px, pipY, pipW, 8);
        ctx.restore();
        px += pipW + pipGap;
      }
    }
    // "VULNERABLE!" hint when worn-out
    if (boss.worn > 0 && !boss.defeated) {
      ctx.save();
      ctx.font = "bold 14px monospace";
      ctx.fillStyle = "#fff34a";
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.textAlign = "center";
      const txt = "DASH!";
      const ty = sy + drawH / 2 + 50;
      ctx.strokeText(txt, sx, ty);
      ctx.fillText(txt, sx, ty);
      ctx.restore();
    }
  }

  function drawMayhemScenery(ctx: CanvasRenderingContext2D, camX: number, w: number, levelH: number, time: number) {
    const groundY = levelH - 80;
    ctx.save();

    if (levelIdRef.current === "mayhem-main") {
      // Deep burgundy wallpaper, wooden wainscot and a patterned hotel carpet.
      ctx.fillStyle = "#21171c";
      ctx.fillRect(camX - 80, 58, w + 160, groundY - 58);
      ctx.fillStyle = "#352127";
      ctx.fillRect(camX - 80, 88, w + 160, groundY - 210);
      ctx.strokeStyle = "rgba(183,139,85,0.28)";
      ctx.lineWidth = 2;
      for (let x = Math.floor((camX - 100) / 90) * 90; x < camX + w + 100; x += 90) {
        ctx.beginPath();
        ctx.moveTo(x, 90); ctx.lineTo(x, groundY - 122); ctx.stroke();
        ctx.beginPath();
        ctx.arc(x + 45, 178, 19, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = "#171012";
      ctx.fillRect(camX - 80, groundY - 122, w + 160, 122);
      ctx.fillStyle = "#5a3035";
      ctx.fillRect(camX - 80, groundY - 18, w + 160, 18);
      ctx.strokeStyle = "rgba(218,171,95,0.48)";
      for (let x = Math.floor((camX - 100) / 72) * 72; x < camX + w + 100; x += 72) {
        ctx.beginPath(); ctx.moveTo(x, groundY - 18); ctx.lineTo(x + 36, groundY); ctx.lineTo(x + 72, groundY - 18); ctx.stroke();
      }

      // Reception key cubbies and warm desk lamps.
      ctx.fillStyle = "#100b0d";
      ctx.fillRect(760, 190, 470, 238);
      ctx.strokeStyle = "#8f6842";
      ctx.lineWidth = 4;
      ctx.strokeRect(760, 190, 470, 238);
      ctx.lineWidth = 1;
      for (let row = 0; row < 5; row++) for (let col = 0; col < 10; col++) {
        const rx = 774 + col * 44, ry = 205 + row * 40;
        ctx.strokeRect(rx, ry, 34, 27);
        if ((row * 10 + col) % 3 !== 0) {
          ctx.fillStyle = "#c89b55"; ctx.fillRect(rx + 15, ry + 8, 3, 11);
        }
      }
      const lamp = (x: number) => {
        const glow = ctx.createRadialGradient(x, groundY - 190, 5, x, groundY - 190, 92);
        glow.addColorStop(0, "rgba(255,210,132,0.3)"); glow.addColorStop(1, "rgba(255,210,132,0)");
        ctx.fillStyle = glow; ctx.fillRect(x - 92, groundY - 282, 184, 184);
        ctx.fillStyle = "#b1834f"; ctx.fillRect(x - 3, groundY - 185, 6, 108);
        ctx.beginPath(); ctx.moveTo(x - 32, groundY - 196); ctx.lineTo(x + 32, groundY - 196); ctx.lineTo(x + 20, groundY - 232); ctx.lineTo(x - 20, groundY - 232); ctx.closePath(); ctx.fill();
      };
      lamp(580); lamp(1360);

      // Framed paintings, lobby seating and luggage silhouettes.
      for (const [x, y, ww, hh] of [[1480, 170, 180, 120], [1840, 135, 220, 150], [2250, 175, 170, 110]]) {
        ctx.fillStyle = "#0c1012"; ctx.fillRect(x, y, ww, hh);
        ctx.strokeStyle = "#a77a43"; ctx.lineWidth = 7; ctx.strokeRect(x, y, ww, hh);
        ctx.fillStyle = "#273239"; ctx.beginPath(); ctx.moveTo(x + 10, y + hh - 10); ctx.lineTo(x + ww * .45, y + 32); ctx.lineTo(x + ww - 10, y + hh - 10); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "#4c2930"; ctx.fillRect(1430, groundY - 92, 300, 58); ctx.fillRect(2180, groundY - 86, 330, 52);
      ctx.strokeStyle = "#a77a43"; ctx.lineWidth = 5; ctx.strokeRect(1430, groundY - 92, 300, 58); ctx.strokeRect(2180, groundY - 86, 330, 52);
      ctx.fillStyle = "#151012"; ctx.fillRect(1860, groundY - 95, 66, 95); ctx.strokeStyle = "#9a744c"; ctx.strokeRect(1860, groundY - 95, 66, 95);
      ctx.fillStyle = "#b48a50"; ctx.fillRect(1874, groundY - 103, 38, 8);

      // Brass elevator bank at the far end.
      ctx.fillStyle = "#0b090a"; ctx.fillRect(2950, 155, 390, groundY - 155);
      ctx.strokeStyle = "#b78b4d"; ctx.lineWidth = 9; ctx.strokeRect(2950, 155, 390, groundY - 155);
      ctx.strokeStyle = "#725334"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(3145, 164); ctx.lineTo(3145, groundY); ctx.stroke();
      ctx.fillStyle = `rgba(196,45,45,${0.55 + Math.sin(time * 4) * 0.2})`; ctx.beginPath(); ctx.arc(3145, 132, 8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    if (levelIdRef.current === "mayhem-floor-1" || levelIdRef.current === "mayhem-floor-2") {
      const floor2 = levelIdRef.current === "mayhem-floor-2";
      // An impossibly long hotel hallway, with repeating guest rooms and weak sconces.
      ctx.fillStyle = "#181417";
      ctx.fillRect(camX - 80, 48, w + 160, groundY - 48);
      ctx.fillStyle = floor2 ? "#1c2925" : "#2d2025";
      ctx.fillRect(camX - 80, 78, w + 160, groundY - 190);
      ctx.fillStyle = "#121012";
      ctx.fillRect(camX - 80, groundY - 112, w + 160, 112);
      const firstDoor = Math.floor((camX - 400) / 520) * 520;
      for (let x = firstDoor; x < camX + w + 520; x += 520) {
        const room = (floor2 ? 201 : 101) + Math.floor(x / 520);
        ctx.fillStyle = "#120d10"; ctx.fillRect(x + 120, groundY - 330, 182, 330);
        ctx.strokeStyle = "#76543b"; ctx.lineWidth = 7; ctx.strokeRect(x + 120, groundY - 330, 182, 330);
        ctx.fillStyle = floor2 ? "#26332d" : "#39262b"; ctx.fillRect(x + 138, groundY - 311, 146, 292);
        ctx.strokeStyle = "rgba(171,127,75,0.42)"; ctx.lineWidth = 2; ctx.strokeRect(x + 157, groundY - 282, 108, 100); ctx.strokeRect(x + 157, groundY - 151, 108, 105);
        ctx.fillStyle = "#c09858"; ctx.beginPath(); ctx.arc(x + 258, groundY - 162, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#120d10"; ctx.fillRect(x + 180, groundY - 357, 62, 25);
        ctx.fillStyle = "#d0a766"; ctx.font = "bold 13px 'Oxanium', sans-serif"; ctx.textAlign = "center"; ctx.fillText(String(room), x + 211, groundY - 339);
        const glow = ctx.createRadialGradient(x + 52, 258, 4, x + 52, 258, 74);
        glow.addColorStop(0, "rgba(255,208,130,0.32)"); glow.addColorStop(1, "rgba(255,208,130,0)");
        ctx.fillStyle = glow; ctx.fillRect(x - 22, 184, 148, 148);
        ctx.fillStyle = "#aa7d48"; ctx.fillRect(x + 48, 226, 8, 44); ctx.beginPath(); ctx.arc(x + 52, 221, 18, Math.PI, 0); ctx.fill();
      }
      ctx.fillStyle = floor2 ? "#2b4136" : "#553039"; ctx.fillRect(camX - 80, groundY - 20, w + 160, 20);
      ctx.strokeStyle = "rgba(218,171,95,0.38)"; ctx.lineWidth = 2;
      for (let x = Math.floor((camX - 100) / 80) * 80; x < camX + w + 100; x += 80) {
        ctx.beginPath(); ctx.moveTo(x, groundY - 20); ctx.lineTo(x + 40, groundY); ctx.lineTo(x + 80, groundY - 20); ctx.stroke();
      }
      ctx.restore();
      return;
    }

    if (levelIdRef.current === "mayhem-outside") {
      // High storm shelf: broad, irregular cloud banks stay well above the tree line.
      const cloudStart = Math.floor((camX * 0.18 - 420) / 520) * 520;
      ctx.fillStyle = "rgba(9,14,18,0.58)";
      for (let x = cloudStart; x < camX * 0.18 + w + 620; x += 520) {
        const cx = x + camX * 0.82;
        const variation = Math.abs(Math.floor(x / 520)) % 3;
        ctx.beginPath();
        ctx.ellipse(cx + 80, 50 + variation * 10, 190, 62, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 245, 38 + variation * 8, 230, 76, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 430, 58 + variation * 12, 185, 58, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(76,86,92,0.18)";
      ctx.fillRect(camX - 80, 112, w + 160, 34);

      // Layered tree line behind a long, flat lawn.
      ctx.fillStyle = "rgba(18,29,26,0.78)";
      const farTree = Math.floor((camX - 300) / 260) * 260;
      for (let x = farTree; x < camX + w + 320; x += 260) {
        const crownY = groundY - 104 - (Math.abs(Math.floor(x / 260)) % 3) * 18;
        ctx.beginPath();
        ctx.arc(x + 70, crownY, 68, 0, Math.PI * 2);
        ctx.arc(x + 140, crownY - 16, 84, 0, Math.PI * 2);
        ctx.arc(x + 220, crownY + 8, 64, 0, Math.PI * 2);
        ctx.fill();
      }

      // Deep wet soil extends beyond the world bounds, so nothing shows below the lawn.
      ctx.fillStyle = "#111b16";
      ctx.fillRect(camX - 100, groundY, w + 200, levelH - groundY + 240);
      ctx.fillStyle = "#243725";
      ctx.fillRect(camX - 100, groundY - 10, w + 200, 28);
      ctx.fillStyle = "rgba(77,101,62,0.52)";
      ctx.fillRect(camX - 100, groundY - 10, w + 200, 5);

      // Dense, uneven clumps of windblown grass instead of evenly spaced spikes.
      const grassStart = Math.floor((camX - 40) / 11) * 11;
      for (let x = grassStart; x < camX + w + 40; x += 11) {
        const seed = Math.abs(Math.floor(x / 11));
        const blade = 8 + (seed % 7) * 2;
        ctx.strokeStyle = seed % 3 === 0 ? "rgba(116,139,83,0.78)" : "rgba(65,91,56,0.9)";
        ctx.lineWidth = seed % 4 === 0 ? 2.2 : 1.35;
        ctx.beginPath();
        ctx.moveTo(x, groundY + 2);
        ctx.quadraticCurveTo(x + 5 + Math.sin(time * 1.7 + x * 0.025) * 3, groundY - blade * 0.55, x + 7, groundY - blade);
        if (seed % 3 === 0) {
          ctx.moveTo(x + 2, groundY + 2);
          ctx.quadraticCurveTo(x - 3, groundY - blade * 0.45, x - 5, groundY - blade * 0.72);
        }
        ctx.stroke();
      }

      // Hotel facade comes into view at the eastern end of the lawn.
      const hotelX = 10620;
      ctx.fillStyle = "#333538";
      ctx.fillRect(hotelX, 38, 580, groundY - 38);
      ctx.fillStyle = "#48494b";
      for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) {
        const wx = hotelX + 54 + col * 126;
        const wy = 82 + row * 116;
        ctx.fillRect(wx, wy, 62, 70);
        ctx.fillStyle = "rgba(224,196,133,0.2)";
        ctx.fillRect(wx + 6, wy + 6, 50, 58);
        ctx.fillStyle = "#48494b";
      }
      ctx.fillStyle = "#202124";
      ctx.fillRect(10910, groundY - 300, 210, 300);
      ctx.strokeStyle = "#77787a";
      ctx.lineWidth = 8;
      ctx.strokeRect(10910, groundY - 300, 210, 300);
      ctx.fillStyle = "#25272a";
      ctx.beginPath(); ctx.moveTo(10870, groundY - 300); ctx.lineTo(11015, groundY - 390); ctx.lineTo(11160, groundY - 300); ctx.closePath(); ctx.fill();

      // Rain as long slanted streaks sliding down-left fast, in two depth
      // layers — never dots. Each drop's head travels along its own slant
      // path so the streak reads as falling rain, not drifting particles.
      for (let layer = 0; layer < 2; layer++) {
        const count = layer === 0 ? 110 : 70;
        const speed = layer === 0 ? 640 : 980;
        const spanH = groundY + 220;
        ctx.strokeStyle = layer === 0 ? "rgba(178,196,206,0.22)" : "rgba(214,228,236,0.5)";
        ctx.lineWidth = layer === 0 ? 1 : 1.6;
        for (let i = 0; i < count; i++) {
          const seed = i * 137.51 + layer * 911.7;
          const fall = (time * speed + seed * 13.7) % spanH;
          const ry = fall - 120;
          const rx = camX - 120 + ((seed * 7.31) % (w + 240)) - fall * 0.32;
          const len = (layer === 0 ? 16 : 26) + (i % 5) * 4;
          ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - len * 0.32, ry + len); ctx.stroke();
        }
      }
      ctx.restore();
      return;
    }

    // Far industrial ribs against the black sky.
    const ribStep = 420;
    const firstRib = Math.floor((camX - 200) / ribStep) * ribStep;
    for (let x = firstRib; x < camX + w + 300; x += ribStep) {
      const i = Math.floor(x / ribStep);
      const tall = 250 + (i % 4) * 44;
      ctx.fillStyle = i % 2 ? "rgba(22,27,33,0.72)" : "rgba(15,19,24,0.82)";
      ctx.fillRect(x, groundY - tall, 54 + (i % 3) * 18, tall);
      ctx.strokeStyle = "rgba(108,119,128,0.18)";
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 4, groundY - tall + 5, 46 + (i % 3) * 18, tall - 10);
      // tiny unsafe lights, mostly dead
      if (i % 5 === 0) {
        const flicker = Math.sin(time * 7 + i) > 0.72 ? 1 : 0.35;
        ctx.fillStyle = `rgba(180,32,45,${0.45 * flicker})`;
        ctx.fillRect(x + 16, groundY - tall + 24, 8, 8);
      }
    }

    // Overhead cable runs — slow industrial silhouettes.
    ctx.strokeStyle = "rgba(96,106,114,0.32)";
    ctx.lineWidth = 2;
    const cableStep = 760;
    const firstCable = Math.floor((camX - 300) / cableStep) * cableStep;
    for (let x = firstCable; x < camX + w + 400; x += cableStep) {
      ctx.beginPath();
      ctx.moveTo(x, 96);
      ctx.quadraticCurveTo(x + cableStep * 0.5, 170 + Math.sin(time * 0.8 + x) * 3, x + cableStep, 96);
      ctx.stroke();
      ctx.fillStyle = "rgba(96,106,114,0.42)";
      ctx.fillRect(x - 4, 88, 8, 70);
      ctx.fillRect(x + cableStep - 4, 88, 8, 70);
    }

    // Low black fog sitting over the walkway.
    const fog = ctx.createLinearGradient(0, groundY - 130, 0, groundY + 20);
    fog.addColorStop(0, "rgba(0,0,0,0)");
    fog.addColorStop(0.6, "rgba(0,0,0,0.34)");
    fog.addColorStop(1, "rgba(0,0,0,0.68)");
    ctx.fillStyle = fog;
    ctx.fillRect(camX - 60, groundY - 130, w + 120, 160);

    ctx.restore();
  }

  function drawChaseScenery(ctx: CanvasRenderingContext2D, camX: number, w: number, levelH: number, time: number) {
    const groundY = levelH - 80;
    ctx.save();

    // Distant pine wall moves slowly for depth.
    const farOffset = camX * 0.22;
    const farStart = Math.floor((camX - 300 - farOffset) / 150) * 150;
    for (let x = farStart; x < camX + w + 350; x += 150) {
      const worldX = x + farOffset;
      const n = Math.abs(Math.floor(x / 150));
      const treeH = 190 + (n % 5) * 24;
      ctx.fillStyle = n % 2 ? "rgba(13,31,24,0.62)" : "rgba(19,42,29,0.68)";
      ctx.beginPath();
      ctx.moveTo(worldX, groundY - treeH);
      ctx.lineTo(worldX - 72, groundY);
      ctx.lineTo(worldX + 72, groundY);
      ctx.closePath();
      ctx.fill();
    }

    // Foreground trunks and branch silhouettes rush past the player.
    const treeStep = 520;
    const firstTree = Math.floor((camX - 220) / treeStep) * treeStep;
    for (let x = firstTree; x < camX + w + 300; x += treeStep) {
      const n = Math.abs(Math.floor(x / treeStep));
      const trunkW = 48 + (n % 3) * 12;
      const trunkH = 360 + (n % 4) * 48;
      ctx.fillStyle = n % 2 ? "#182016" : "#111a12";
      ctx.fillRect(x, groundY - trunkH, trunkW, trunkH);
      ctx.strokeStyle = "rgba(110,126,78,0.35)";
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(x + trunkW * 0.5, groundY - trunkH * 0.55);
      ctx.lineTo(x - 105, groundY - trunkH * 0.72);
      ctx.moveTo(x + trunkW * 0.55, groundY - trunkH * 0.7);
      ctx.lineTo(x + 125, groundY - trunkH * 0.88);
      ctx.stroke();
      ctx.fillStyle = "rgba(20,43,24,0.9)";
      for (let k = 0; k < 5; k++) {
        const leafX = x - 105 + k * 52;
        const leafY = groundY - trunkH + 18 + (k % 2) * 42;
        ctx.beginPath();
        ctx.arc(leafX, leafY, 58 + (k % 3) * 8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Ground mist and firefly specks keep the forest alive without hiding hazards.
    const mist = ctx.createLinearGradient(0, groundY - 120, 0, groundY + 20);
    mist.addColorStop(0, "rgba(183,198,154,0)");
    mist.addColorStop(1, "rgba(183,198,154,0.18)");
    ctx.fillStyle = mist;
    ctx.fillRect(camX - 40, groundY - 120, w + 80, 140);
    ctx.fillStyle = "rgba(219,232,146,0.65)";
    for (let i = 0; i < 18; i++) {
      const fx = camX + ((i * 173 + Math.sin(time * 0.7 + i) * 32) % (w + 100));
      const fy = groundY - 90 - (i % 6) * 58 + Math.sin(time * 1.4 + i) * 12;
      ctx.beginPath();
      ctx.arc(fx, fy, 1.5 + (i % 2), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawScenery(ctx: CanvasRenderingContext2D, camX: number, w: number, levelH: number) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 14; i++) {
      const baseX = ((i * 480) - (camX * 0.3) % 480 + camX * 0.3);
      const x = baseX;
      const y = 80 + (i % 3) * 50;
      sketchCircle(ctx, x + camX * 0, y, 28 + (i % 4) * 6, null, "rgba(20,20,20,0.4)", 1.4, 1.2);
      sketchCircle(ctx, x + 30, y + 6, 22, null, "rgba(20,20,20,0.4)", 1.4, 1.2);
    }
    // distant mountains
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    const baseY = levelH - 90;
    ctx.moveTo(camX - 40, baseY);
    let x = camX - 40;
    while (x < camX + w + 40) {
      const peak = baseY - 100 - Math.sin(x * 0.01) * 60;
      ctx.lineTo(x + 80, peak);
      ctx.lineTo(x + 160, baseY - 30);
      x += 160;
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawAfterimage(ctx: CanvasRenderingContext2D, ai: Afterimage, t: number) {
    // t: 1 (fresh) → 0 (faded)
    const sprite = getSprite(ai.state, ai.frame);
    ctx.save();
    ctx.globalAlpha = 0.55 * t;

    if (sprite) {
      // Match drawPlayer's sizing exactly so the trail fits the PNG.
      const ratio = sprite.width / sprite.height;
      const wide = ratio > 1.1;
      let drawW: number, drawH: number;
      if (ai.state === "slide") {
        drawW = ai.w * 2.2;
        drawH = drawW / ratio;
      } else if (wide) {
        drawH = ai.w * 1.6 / ratio;
        drawW = ai.w * 1.6;
      } else {
        drawH = ai.h;
        drawW = drawH * ratio;
      }
      const dx = ai.x + ai.w / 2 - drawW / 2;
      const dy = ai.y + ai.h - drawH;

      // Flip horizontally for facing without changing the sprite's angle.
      if (ai.facing === -1) {
        ctx.translate(dx + drawW / 2, dy + drawH / 2);
        ctx.scale(-1, 1);
        ctx.translate(-(dx + drawW / 2), -(dy + drawH / 2));
      }

      ctx.imageSmoothingEnabled = false;
      // Cached rainbow tint for starman afterimages; avoids repainting an
      // offscreen sprite for every ghost every frame.
      if (ai.tintColor) {
        // Solid-color tint (e.g., red hurt trail). Draw sprite alpha mask
        // then fill with the tint inside the alpha.
        const off = document.createElement("canvas");
        off.width = sprite.width;
        off.height = sprite.height;
        const octx = off.getContext("2d")!;
        octx.imageSmoothingEnabled = false;
        octx.drawImage(sprite, 0, 0);
        octx.globalCompositeOperation = "source-in";
        octx.fillStyle = ai.tintColor;
        octx.fillRect(0, 0, off.width, off.height);
        ctx.globalAlpha = 0.75 * t * (ai.alphaBoost ?? 1);
        ctx.drawImage(off, dx, dy, drawW, drawH);
      } else if (ai.rainbowHue !== undefined) {
        const isSomSomAi = ai.color === "rainbow" && ai.rainbowHue === 190;
        const off = isSomSomAi ? getDarkCyanTintedSprite(sprite) : getTintedSprite(sprite, ai.rainbowHue);
        // invboi (starman) trail: bumped from 0.62 → 0.85 so the rainbow
        // ghosts read clearly against bright backgrounds.
        ctx.globalAlpha = 0.85 * t;
        ctx.drawImage(off, dx, dy, drawW, drawH);
      } else {
        // Default speedboi mach trail: bumped from 0.5 → 0.8 so each ghost
        // is clearly visible instead of nearly transparent.
        ctx.globalAlpha = 0.8 * t;
        ctx.drawImage(sprite, dx, dy, drawW, drawH);
      }
      ctx.restore();
      return;
    }

    // Fallback (no sprite loaded): old stick-figure silhouette.
    ctx.fillStyle = ai.color;
    ctx.strokeStyle = ai.color;
    ctx.lineWidth = 2;
    const cx = ai.x + ai.w / 2;
    const cy = ai.y + ai.h / 2;
    ctx.translate(cx, cy);
    ctx.scale(ai.facing, 1);
    ctx.translate(-ai.w / 2, -ai.h / 2);
    if (ai.sliding) {
      ctx.beginPath();
      ctx.ellipse(ai.w / 2, ai.h / 2, ai.w * 0.7, ai.h * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const headR = 12;
      const headX = ai.w / 2;
      const headY = headR + 2;
      ctx.beginPath();
      ctx.arc(headX, headY, headR, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(headX - 6, headY + headR - 4, 12, ai.h - headY - headR - 6, 4);
      ctx.fill();
    }
    ctx.restore();
  }

  // Sketchy gold 4-point star shimmers that stick to the player during invboi.
  // No orbit — each shimmer pops in at a fixed offset relative to the player,
  // lives ~0.4s, then disappears. New waves spawn on a staggered cycle so the
  // aura always feels alive but is never crowded.
  function drawStarmanStars(ctx: CanvasRenderingContext2D, r: GameRefs) {
    const p = r.player;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    // Pseudo-random body regions across the WHOLE stick figure
    // (head, torso, arms, legs, hands, feet). Each region is a rectangle
    // expressed as normalized offsets from the player center: x/y in
    // roughly [-0.5..0.5] times p.w / p.h. Shimmers pick one at random
    // each cycle and place themselves anywhere inside that rect.
    const REGIONS: Array<[number, number, number, number]> = [
      // [cx, cy, halfW, halfH] (normalized to player size)
      [ 0.00, -0.34, 0.16, 0.10], // head
      [ 0.00, -0.10, 0.20, 0.10], // shoulders/upper torso
      [ 0.00,  0.05, 0.18, 0.10], // mid torso
      [-0.28, -0.02, 0.08, 0.12], // arm L
      [ 0.28, -0.02, 0.08, 0.12], // arm R
      [-0.34,  0.16, 0.06, 0.06], // hand L
      [ 0.34,  0.16, 0.06, 0.06], // hand R
      [-0.12,  0.22, 0.08, 0.12], // thigh L
      [ 0.12,  0.22, 0.08, 0.12], // thigh R
      [-0.14,  0.42, 0.06, 0.06], // foot L
      [ 0.14,  0.42, 0.06, 0.06], // foot R
    ];
    const SHIMMER_COUNT = 10;
    const LIFE = 0.4;
    const CYCLE = 1.0;
    for (let i = 0; i < SHIMMER_COUNT; i++) {
      const phase = i / SHIMMER_COUNT;
      const offset = phase * CYCLE + (Math.sin(i * 12.9898) * 0.5 + 0.5) * 0.18;
      const local = ((r.time - offset) % CYCLE + CYCLE) % CYCLE;
      if (local > LIFE) continue;
      const lifeT = local / LIFE;
      const a = Math.sin(lifeT * Math.PI);
      // Stable per-cycle randomness: pick a body region + position within it.
      const cycleIdx = Math.floor((r.time - offset) / CYCLE);
      const seed = i * 73.13 + cycleIdx * 131.77;
      const rand = (s: number) => {
        const v = Math.sin(s) * 43758.5453;
        return v - Math.floor(v);
      };
      const reg = REGIONS[Math.floor(rand(seed) * REGIONS.length)];
      const rx = (rand(seed * 1.7) * 2 - 1) * reg[2];
      const ry = (rand(seed * 2.3) * 2 - 1) * reg[3];
      const sx = cx + (reg[0] + rx) * p.w;
      const sy = cy + (reg[1] + ry) * p.h;
      const scale = 0.32 + a * 0.45;
      // Slight per-frame ink jitter for sketchy feel.
      const ijx = (Math.random() - 0.5) * 1.4;
      const ijy = (Math.random() - 0.5) * 1.4;
      ctx.save();
      ctx.translate(sx + ijx, sy + ijy);
      ctx.rotate((Math.sin(r.time * 0.9 + phase * 4) * 0.25));
      // 4-point star: long N/S/E/W spikes + thin pinched waist (classic
      // sparkle / "shimmer" shape).
      const longR  = 7 * scale;
      const shortR = 1.6 * scale;
      ctx.beginPath();
      ctx.moveTo(0, -longR);
      ctx.lineTo(shortR, -shortR);
      ctx.lineTo(longR, 0);
      ctx.lineTo(shortR, shortR);
      ctx.lineTo(0, longR);
      ctx.lineTo(-shortR, shortR);
      ctx.lineTo(-longR, 0);
      ctx.lineTo(-shortR, -shortR);
      ctx.closePath();
      // Soft additive gold halo first.
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.35 * a;
      ctx.fillStyle = "#fff1a0";
      ctx.fill();
      ctx.restore();
      // Solid gold fill (no outline).
      ctx.globalAlpha = 0.55 + a * 0.45;
      ctx.fillStyle = "#ffd11a";
      ctx.fill();
      // Tiny inner highlight dot for that ink-on-paper sparkle pop.
      ctx.fillStyle = "#fffde0";
      ctx.globalAlpha = 0.9 * a;
      ctx.beginPath();
      ctx.arc(-longR * 0.18, -longR * 0.18, Math.max(0.8, 1.1 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawPlayer(ctx: CanvasRenderingContext2D, r: GameRefs) {
    const p = r.player;
    const speed = Math.abs(p.vx);
    const mach = machTier(speed);

    ctx.save();
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    ctx.translate(cx, cy);
    // squash (landing) → wide + short. stretch (falling) → tall + thin.
    // hStretch (dash / super dash) → wide + slightly short, motion-streak feel.
    const sx = 1 + p.squash * 0.3 - p.stretch * 0.18 + p.hStretch * 0.35;
    const sy = 1 - p.squash * 0.2 + p.stretch * 0.28 - p.hStretch * 0.12;
    // (running tilt removed — sprite stays upright)
    ctx.scale(sx * p.facing, sy);
    ctx.translate(-p.w / 2, -p.h / 2);

    // hit flash
    const flash = p.hitFlash > 0 && Math.floor(r.time * 30) % 2 === 0;
    // suppress invuln blink while starman is active so the rainbow stays solid
    const blink = !p.starman && p.invuln > 0 && Math.floor(r.time * 20) % 2 === 0;
    if (blink && p.hitFlash <= 0) {
      ctx.globalAlpha = 0.4;
    }

    const inkCol = flash ? "#f5234c" : INK;
    // tint hue: rainbow during starman, fixed cyan during SUPER DAZH
    const superDazhActive = p.superDashing && p.superDashTime >= 5;
    const rainbowHue = p.starman
      ? (p.somSom ? 190 : Math.floor(r.time * 90) % 360)
      : superDazhActive ? 190 : null;

    // ---- sprite override (use uploaded PNG if available for current state) ----
    const speedNow = Math.abs(p.vx);
    const machNow = machTier(speedNow);
    const state: SpriteState =
      p.punchFireT > 0 ? "punchFire" :
      p.punchCharge >= 2 ? "punchAim" :
      p.punchCharge >= 0 ? "punchReady" :
      p.hurtTimer > 0 ? "hurt" :
      p.beamTime > 0 ? (p.beamGrounded && p.onGround ? "beam" : "beamJump") :
      p.dashTime > 0 ? "dash" :
      p.diving ? "dive" :
      p.sliding ? "slide" :
      !p.onGround ? (p.vy > 0 ? "fall" : "jump") :
      r.isSkidding ? "skid" :
      (p.superDashing && p.superDashTime >= 5) ? "superDash" :
      speedNow > 60 ? (machNow >= 2 ? "runFast" : "run") :
      "idle";
    // Animation frame: cycles faster the faster you go (mach 2..4).
    // ~14 fps at mach 2, ~22 fps at mach 4.
    const fps = state === "superDash" ? 8 : 12 + machNow * 3;
    const frame = Math.floor(r.time * fps);
    if (getSelectedCharacter() === "oldtimer") {
      drawOldTimer(ctx, {
        w: p.w, h: p.h, time: r.time, speed: speedNow, vy: p.vy,
        onGround: p.onGround, sliding: p.sliding, diving: p.diving,
        dashing: p.dashTime > 0, hurt: p.hurtTimer > 0, mach: machNow,
        chompElapsed: p.chompT, ink: inkCol,
        ssj: ssjPhase(p.ssjT) === "charge" ? "charge" : ssjPhase(p.ssjT) === "scream" ? "scream" : undefined,
      });
      ctx.restore();
      return;
    }
    const sprite = getSprite(state, frame);
    if (sprite) {
      // Fit the sprite to the player AABB. For wide sprites (slide/dive) we
      // size by width so the pose stays readable; for tall sprites we size
      // by height. Either way the sprite is anchored to the bottom of the box.
      const ratio = sprite.width / sprite.height;
      const wide = ratio > 1.1;
      // Slide pose lives inside a square PNG, so force a wider render.
      const slideScale = 2.2;
      let drawW: number, drawH: number;
      if (state === "slide") {
        drawW = p.w * slideScale;
        drawH = drawW / ratio;
      } else if (wide) {
        drawH = p.w * 1.6 / ratio;
        drawW = p.w * 1.6;
      } else {
        drawH = p.h;
        drawW = drawH * ratio;
      }
      const dx = p.w / 2 - drawW / 2;
      const dy = p.h - drawH;
      if (flash) {
        // Tint the player red on hit. Build the red silhouette in an
        // offscreen canvas (clipped to the PNG alpha) and overlay it on the
        // sprite, so the tint never paints a square red box behind/around
        // the player.
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, dx, dy, drawW, drawH);
        const off = document.createElement("canvas");
        off.width = sprite.width;
        off.height = sprite.height;
        const octx = off.getContext("2d")!;
        octx.imageSmoothingEnabled = false;
        octx.drawImage(sprite, 0, 0);
        octx.globalCompositeOperation = "source-in";
        octx.fillStyle = "#f5234c";
        octx.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(off, dx, dy, drawW, drawH);
        ctx.restore();
      } else if (rainbowHue !== null) {
        // starman: cached rainbow-tinted sprite clipped to the PNG alpha.
        const isSomSomTint = p.somSom && rainbowHue === 190;
        const off = isSomSomTint ? getDarkCyanTintedSprite(sprite) : getTintedSprite(sprite, rainbowHue);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, dx, dy, drawW, drawH);
        ctx.globalAlpha = isSomSomTint ? 0.85 : 0.65;
        ctx.drawImage(off, dx, dy, drawW, drawH);
        ctx.restore();
      } else {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(sprite, dx, dy, drawW, drawH);
      }
      ctx.restore();
      return;
    }
    // ---- end sprite override ----

    if (p.sliding) {
      // slide pose
      // body oval
      sketchCircle(ctx, p.w / 2, p.h / 2, 14, "#fff8d6", inkCol, 2.4, 1);
      // head forward
      sketchCircle(ctx, p.w + 6, p.h / 2 - 6, 12, "#fff8d6", inkCol, 2.4, 1);
      drawFace(ctx, p.w + 6, p.h / 2 - 6, 12, inkCol, "wild");
      // trailing arm
      sketchLine(ctx, p.w / 2, p.h / 2, -8, p.h / 2 + 4, 2.6, inkCol, 1.4);
      // legs back
      sketchLine(ctx, p.w / 2 + 4, p.h / 2 + 4, -2, p.h - 2, 2.6, inkCol, 1.4);
      sketchLine(ctx, p.w / 2 + 4, p.h / 2 + 6, -6, p.h - 4, 2.6, inkCol, 1.4);
    } else {
      // head
      const headR = 14;
      const headX = p.w / 2;
      const headY = headR + 2;
      sketchCircle(ctx, headX, headY, headR, "#fff8d6", inkCol, 2.6, 1.2);
      drawFace(ctx, headX, headY, headR, inkCol, mach >= 3 ? "feral" : mach >= 1 ? "intense" : "calm");

      // body
      const bodyTop = headY + headR - 2;
      const bodyBot = p.h - 18;
      sketchLine(ctx, headX, bodyTop, headX + Math.sin(r.time * 14) * 1.5, bodyBot, 3, inkCol, 1.2);

      // arms — flailing when running
      const armPhase = r.time * (8 + mach * 4);
      const armAmp = p.onGround ? 12 + mach * 4 : 8;
      sketchLine(ctx, headX, bodyTop + 4,
        headX - 14, bodyTop + 14 + Math.sin(armPhase) * armAmp, 2.6, inkCol, 1.4);
      sketchLine(ctx, headX, bodyTop + 4,
        headX + 14, bodyTop + 14 + Math.sin(armPhase + Math.PI) * armAmp, 2.6, inkCol, 1.4);

      // legs
      const legPhase = r.time * (10 + mach * 5);
      if (p.onGround) {
        const lx1 = headX - 8 + Math.sin(legPhase) * 8;
        const lx2 = headX + 8 + Math.sin(legPhase + Math.PI) * 8;
        sketchLine(ctx, headX - 4, bodyBot, lx1, p.h, 2.8, inkCol, 1.4);
        sketchLine(ctx, headX + 4, bodyBot, lx2, p.h, 2.8, inkCol, 1.4);
      } else {
        // tucked / extended
        sketchLine(ctx, headX - 4, bodyBot, headX - 8, p.h - 2, 2.8, inkCol, 1.4);
        sketchLine(ctx, headX + 4, bodyBot, headX + 10, p.h - 6, 2.8, inkCol, 1.4);
      }

      // smear frame at high mach
      if (mach >= 3) {
        ctx.save();
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = MACH_COLORS[mach];
        ctx.fillRect(-p.w * 0.6, headY - 2, p.w * 0.6, p.h - headY + 6);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  function drawFace(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, col: string, mood: "calm" | "intense" | "feral" | "wild") {
    ctx.save();
    ctx.strokeStyle = col;
    ctx.fillStyle = col;
    ctx.lineWidth = 2;
    // eyes
    if (mood === "calm") {
      ctx.beginPath(); ctx.arc(cx - 4, cy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 5, cy - 2, 1.6, 0, Math.PI * 2); ctx.fill();
      // mouth small
      sketchLine(ctx, cx - 3, cy + 5, cx + 3, cy + 5, 1.6, col, 0.6);
    } else if (mood === "intense") {
      sketchLine(ctx, cx - 7, cy - 4, cx - 1, cy - 1, 2.2, col, 0.6);
      sketchLine(ctx, cx + 1, cy - 1, cx + 7, cy - 4, 2.2, col, 0.6);
      ctx.beginPath(); ctx.arc(cx - 4, cy - 1, 1.6, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 5, cy - 1, 1.6, 0, Math.PI * 2); ctx.fill();
      sketchLine(ctx, cx - 4, cy + 6, cx + 4, cy + 6, 2, col, 0.6);
    } else {
      // feral / wild
      sketchLine(ctx, cx - 8, cy - 5, cx - 1, cy - 2, 2.4, col, 0.8);
      sketchLine(ctx, cx + 1, cy - 2, cx + 8, cy - 5, 2.4, col, 0.8);
      ctx.beginPath(); ctx.arc(cx - 4, cy, 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(cx + 5, cy, 2.4, 0, Math.PI * 2); ctx.fill();
      // big teeth grin
      ctx.save();
      ctx.fillStyle = "#fff8d6";
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(cx - 8, cy + 4);
      ctx.lineTo(cx + 8, cy + 4);
      ctx.lineTo(cx + 6, cy + 10);
      ctx.lineTo(cx - 6, cy + 10);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // jagged teeth
      for (let i = -6; i <= 6; i += 3) {
        ctx.beginPath();
        ctx.moveTo(cx + i, cy + 4);
        ctx.lineTo(cx + i + 1.5, cy + 8);
        ctx.lineTo(cx + i + 3, cy + 4);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawEnemy(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, kind: "grunt" | "shooter" | "chaser", vx: number, time: number, hitFlash = 0) {
    const cx = x + w / 2;
    const cy = y + h / 2;
    ctx.save();
    ctx.translate(cx, cy);
    const wobbleA = Math.sin(time * 8) * 0.08;
    ctx.rotate(wobbleA);
    ctx.translate(-w / 2, -h / 2);

    if (kind === "grunt") {
      // angry blob with legs
      sketchCircle(ctx, w / 2, h / 2, 16, "#f5234c", INK, 2.6, 1.4);
      // eyes
      ctx.fillStyle = "#fff8d6";
      ctx.beginPath(); ctx.arc(w / 2 - 5, h / 2 - 4, 4, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w / 2 + 5, h / 2 - 4, 4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(w / 2 - 5 + Math.sign(vx), h / 2 - 4, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(w / 2 + 5 + Math.sign(vx), h / 2 - 4, 1.8, 0, Math.PI * 2); ctx.fill();
      // angry brows
      sketchLine(ctx, w / 2 - 9, h / 2 - 9, w / 2 - 2, h / 2 - 6, 2, INK, 0.6);
      sketchLine(ctx, w / 2 + 2, h / 2 - 6, w / 2 + 9, h / 2 - 9, 2, INK, 0.6);
      // jagged mouth
      ctx.beginPath();
      ctx.moveTo(w / 2 - 6, h / 2 + 4);
      ctx.lineTo(w / 2 - 3, h / 2 + 7);
      ctx.lineTo(w / 2, h / 2 + 4);
      ctx.lineTo(w / 2 + 3, h / 2 + 7);
      ctx.lineTo(w / 2 + 6, h / 2 + 4);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.stroke();
      // legs
      const lp = Math.sin(time * 14) * 4;
      sketchLine(ctx, w / 2 - 6, h - 4, w / 2 - 8, h + 2 + lp, 2.4, INK, 1);
      sketchLine(ctx, w / 2 + 6, h - 4, w / 2 + 8, h + 2 - lp, 2.4, INK, 1);
    } else if (kind === "shooter") {
      // shooter: tall, one big eye, glowing
      sketchRect(ctx, 4, 4, w - 8, h - 8, "#b14cff", INK, 2.6, 1.4);
      sketchCircle(ctx, w / 2, h / 2 - 4, 8, "#fff8d6", INK, 2, 1);
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(w / 2 + Math.sin(time * 6) * 2, h / 2 - 4, 3.2, 0, Math.PI * 2); ctx.fill();
      // antenna
      sketchLine(ctx, w / 2, 4, w / 2 + Math.sin(time * 4) * 4, -10, 2, INK, 0.8);
      sketchCircle(ctx, w / 2 + Math.sin(time * 4) * 4, -12, 3, "#22e2ff", INK, 1.8, 0.8);
    } else {
      // CHASER: "Man of spook" sprite, swap to OW variant on hit.
      const useHurt = hitFlash > 0;
      const img = useHurt ? spookHurtImg : spookImg;
      const ready = img.complete && img.naturalWidth > 0;
      // little nervous shake — jitters more when hurt
      const shakeAmp = useHurt ? 3 : 1.5;
      const sx = (Math.sin(time * 47.3) + Math.sin(time * 31.7)) * 0.5 * shakeAmp;
      const sy = (Math.cos(time * 53.1) + Math.sin(time * 39.9)) * 0.5 * shakeAmp;
      if (ready) {
        // size sprite to fill the chaser AABB while preserving aspect.
        const ratio = img.naturalWidth / img.naturalHeight;
        // Make him a bit larger than the hitbox so he reads as a looming threat.
        const drawH = h * 1.25;
        const drawW = drawH * ratio;
        const dx = w / 2 - drawW / 2 + sx;
        const dy = h - drawH + sy;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, dx, dy, drawW, drawH);
      } else {
        // sprite not loaded yet — draw a quick red silhouette so he's visible.
        ctx.fillStyle = "#1a1a1a";
        ctx.fillRect(sx, sy, w, h);
      }
    }
    ctx.restore();
  }

  function drawMayhemDoor(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, time: number) {
    ctx.save();
    const doorX = x - 18;
    const doorW = w + 36;
    const frameX = doorX - 12;
    const frameW = doorW + 24;

    // recessed tower doorway and heavy frame
    ctx.fillStyle = "#050607";
    ctx.fillRect(frameX - 8, y - 16, frameW + 16, h + 16);
    sketchRect(ctx, frameX, y - 10, frameW, h + 10, "#242a31", "#a8b2ba", 3, 0.45);

    // brushed metal slab
    const metal = ctx.createLinearGradient(doorX, y, doorX + doorW, y);
    metal.addColorStop(0, "#101419");
    metal.addColorStop(0.5, "#303842");
    metal.addColorStop(1, "#0b0e12");
    sketchRect(ctx, doorX, y, doorW, h, metal, "#c4ced6", 2.4, 0.35);
    ctx.save();
    ctx.strokeStyle = "rgba(225,235,240,0.16)";
    ctx.lineWidth = 1;
    for (let yy = y + 14; yy < y + h - 8; yy += 12) {
      ctx.beginPath();
      ctx.moveTo(doorX + 5, yy);
      ctx.lineTo(doorX + doorW - 5, yy + Math.sin(yy * 0.3) * 1.5);
      ctx.stroke();
    }
    ctx.restore();

    // center seam, handle, and warning light
    ctx.strokeStyle = "rgba(0,0,0,0.8)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(doorX + doorW / 2, y + 6);
    ctx.lineTo(doorX + doorW / 2, y + h - 6);
    ctx.stroke();
    ctx.fillStyle = "#b7c1c8";
    ctx.fillRect(doorX + doorW - 15, y + h * 0.52, 5, 22);
    ctx.fillStyle = `rgba(190,28,42,${0.55 + Math.sin(time * 5) * 0.3})`;
    ctx.beginPath();
    ctx.arc(doorX + doorW / 2, y + 24, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,120,130,0.24)";
    ctx.beginPath();
    ctx.arc(doorX + doorW / 2, y + 24, 17 + Math.sin(time * 5) * 3, 0, Math.PI * 2);
    ctx.fill();

    // small industrial label
    ctx.fillStyle = "#07090b";
    ctx.fillRect(doorX + 9, y + 42, doorW - 18, 20);
    ctx.strokeStyle = "rgba(170,180,188,0.5)";
    ctx.strokeRect(doorX + 9, y + 42, doorW - 18, 20);
    ctx.fillStyle = "#b4202d";
    ctx.font = "bold 12px 'Oxanium', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("03", doorX + doorW / 2, y + 52);
    ctx.restore();
  }

  function drawGoal(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, time: number) {
    // big swirling FINISH flag
    ctx.save();
    sketchLine(ctx, x + w / 2, y - 20, x + w / 2, y + h, 3, INK, 1.6);
    // flag wobble
    const off = Math.sin(time * 4) * 6;
    ctx.fillStyle = "#fff34a";
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x + w / 2, y - 18);
    ctx.lineTo(x + w / 2 + 60, y - 8 + off);
    ctx.lineTo(x + w / 2, y + 12);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = "bold 14px 'Permanent Marker', cursive";
    ctx.fillText("GO!", x + w / 2 + 14, y);
    ctx.restore();
  }
}

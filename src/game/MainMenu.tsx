import { forwardRef, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { LEVELS, type LevelId, type LevelMeta } from "@/game/level";
import {
  ACTIONS, DEFAULT_BINDS, type ActionId, type Keybinds,
  keyLabel, useKeybinds,
} from "@/game/keybinds";
import { useSettings, type Settings } from "@/game/settings";
import mvAsset from "@/assets/audio/MV.ogg.asset.json";
import { sfx, setSfxVolume, unlockAudio } from "@/game/sfx";
import { setBgmVolume, pauseBgm, resumeBgm, playMenuBgm, stopBgm, playMayhemBgm } from "@/game/bgm";
import { setNightBgmVolume } from "@/game/mayhem/nightAudio";
import { resetAllProgress, getMayhemCheckpoint, getMayhemNight } from "@/game/progress";
import exploseAsset from "@/assets/audio/explose1.mp3.asset.json";
import BgmPlayer from "@/game/BgmPlayer";
import StarVanisher from "@/game/StarVanisher";
import Shop from "@/game/Shop.tsx";
import { SPRITE_GALLERY } from "@/game/sprites";
import { useLevelStats, formatMs } from "@/game/levelStats";
import { ChevronLeft, ChevronRight, LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { characterPage, CHARACTER_SELECT_HOLD_MS, CHARACTER_SELECT_EXIT_CLOSE_MS, CHARACTER_SELECT_EXIT_OPEN_MS, CHARACTER_SELECT_SHUT_MS } from "@/game/characterSelectRules";
import "@/game/characterSelect.css";
import roaringKnightImg from "@/assets/roaring_knight_titlecard.png";
import celestialMarathonEmblem from "@/assets/celestial-marathon-emblem.png";
import TitleScreen from "@/game/TitleScreen";
import PlatformerSelect from "@/game/PlatformerSelect";
import CustomNightMenu from "@/game/custom-night/CustomNightMenu";
import { initialAggression } from "@/game/custom-night/rules";


export type MenuView = "title" | "modes" | "platformer" | "survival" | "custom-night" | "irrelevant" | "starvanisher" | "soundtrack" | "settings" | "credits" | "xtraz" | "howto";

interface Props {
  dark: boolean;
  onToggleDark: () => void;
  onPlay: (id: LevelId) => void;
  altTutorialPrompt?: boolean;
  onPlayAsAlternate?: () => void;
  /** Launches the fullscreen MAYHEM mode (the outside run into the tower). */
  onCommenceMayhem?: () => void;
  onContinueMayhem?: () => void;
}

const BACK_TARGET: Record<MenuView, MenuView> = {
  title: "title", modes: "title", settings: "title", credits: "title", xtraz: "title",
  platformer: "modes", survival: "modes", irrelevant: "modes",
  "custom-night": "survival",
  starvanisher: "irrelevant", soundtrack: "xtraz", howto: "platformer",
};

const VIEW_TITLE: Partial<Record<MenuView, string>> = {
  platformer: "PLATFORMER [MAIN MODE]", survival: "SURVIVAL [HORROR MODE]", irrelevant: "IRRELEVANT MODES",
  starvanisher: "STAR VANISHER", soundtrack: "EXTRAS", settings: "SETTINGS", credits: "CREDITS",
  xtraz: "XTRAZ", howto: "HOW TO PLAY",
};

export default function MainMenu({ onPlay, dark, onToggleDark, altTutorialPrompt = false, onPlayAsAlternate, onCommenceMayhem, onContinueMayhem }: Props) {
  const [view, setView] = useState<MenuView>("title");
  const [charSelectOpen, setCharSelectOpen] = useState(false);
  const [bestiaryOpen, setBestiaryOpen] = useState(false);
  const [shopOpen, setShopOpen] = useState(false);
  const [customLevels, setCustomLevels] = useState(initialAggression);
  const prevViewRef = useRef<MenuView>("title");

  useEffect(() => {
    const prev = prevViewRef.current;
    if (view === "custom-night") { stopBgm(); }
    else if (view === "survival" && prev !== "survival") { unlockAudio(); stopBgm(); playMayhemBgm(); }
    else if (prev === "survival" && view !== "survival") { unlockAudio(); stopBgm(); playMenuBgm(); }
    prevViewRef.current = view;
  }, [view]);

  const handlePlay = (id: LevelId) => { unlockAudio(); sfx.menuConfirm(); onPlay(id); };
  const go = (next: MenuView) => { unlockAudio(); setView(next); };
  const back = () => { sfx.menuBack(); setView(BACK_TARGET[view]); };
  const overlay = (open: (v: boolean) => void) => { unlockAudio(); sfx.menuConfirm(); open(true); };
  const command = (label: string, action: () => void) => (
    <Button key={label} className="authored-command" onMouseEnter={() => sfx.menuHover()} onClick={() => { sfx.menuConfirm(); action(); }}>{label}</Button>
  );

  const onTitle = view === "title" || view === "modes";
  return (
    <div className="fixed inset-0 z-[46]">
      {onTitle && <TitleScreen modes={view === "modes"} onModes={open => go(open ? "modes" : "title")}
        onCharacter={() => overlay(setCharSelectOpen)}
        onSettings={() => go("settings")} onCredits={() => go("credits")} onExtras={() => go("xtraz")}
        onIrrelevant={() => go("irrelevant")} onPlatformer={() => go("platformer")} onSurvival={() => go("survival")} />}
      {view === "custom-night" && createPortal(<CustomNightMenu levels={customLevels} onChange={setCustomLevels} onBack={() => { sfx.menuBack(); go("survival"); }} />, document.body)}
      {!onTitle && view !== "custom-night" && createPortal(
        <section className="authored-panel" aria-label={VIEW_TITLE[view]}>
          <Button variant="ghost" className="authored-back" onClick={back}><ChevronLeft /> Back</Button>
          <div className="authored-panel-head"><h2 className="authored-panel-title">{VIEW_TITLE[view]}</h2></div>
          {view === "platformer" && <>
            <PlatformerSelect arts={Object.fromEntries(WIP_CHARACTERS.map(c => [c.id, c.art]))} onChange={() => overlay(setCharSelectOpen)} onPlay={handlePlay} />
            <div className="authored-choice-grid mt-5">{command("HOW TO PLAY", () => go("howto"))}</div>
          </>}
          {view === "howto" && <div className="authored-panel-body paper"><TutorialTab onStartTutorial={() => handlePlay("tutorial")} altTutorialPrompt={altTutorialPrompt} onPlayAsAlternate={onPlayAsAlternate} /></div>}
          {view === "survival" && <div className="authored-panel-body"><HellPreview onCommence={onCommenceMayhem} onContinue={onContinueMayhem} onCustomNight={() => go("custom-night")} /></div>}
          {view === "irrelevant" && <div className="authored-choice-grid">
            {command("STAR VANISHER", () => go("starvanisher"))}
          </div>}
          {view === "starvanisher" && <div className="authored-panel-body paper"><StarVanisher onBack={() => setView("irrelevant")} /></div>}
          {view === "soundtrack" && <div className="authored-panel-body paper"><ExtrasTab onPlay={handlePlay} /></div>}
          {view === "settings" && <div className="authored-panel-body authored-console-settings space-y-8"><SettingsTab dark={dark} onToggleDark={onToggleDark} /><KeybindsTab /></div>}
          {view === "credits" && <div className="authored-panel-body authored-console-settings"><CreditsTab /></div>}
          {view === "xtraz" && <div className="xtraz-hub">
            {([
              ["SHOP", "spend those T tokens", "shop", () => overlay(setShopOpen)],
              ["BESTIARY", "know what's hunting you", "eye", () => overlay(setBestiaryOpen)],
              ["EXTRAS", "music, sounds & secrets", "tape", () => { sfx.menuConfirm(); go("soundtrack"); }],
            ] as const).map(([label, sub, icon, action]) => (
              <button key={label} type="button" className={`xtraz-card xtraz-${icon}`} onMouseEnter={() => sfx.menuHover()}
                onClick={action}>
                <svg className="xtraz-doodle" viewBox="0 0 64 64" aria-hidden>
                  {icon === "shop" && <g><path d="M14 24 Q12 52 18 54 L46 55 Q52 52 50 24 Z" /><path d="M22 24 Q22 10 32 10 Q42 11 42 24" /><circle cx="32" cy="38" r="7" /><path d="M32 33 V43" /></g>}
                  {icon === "eye" && <g><path d="M6 32 Q32 8 58 32 Q32 56 6 32 Z" /><circle cx="32" cy="32" r="9" /><circle cx="32" cy="32" r="3" className="fill" /><path d="M14 12 L22 22 M24 8 L28 18 M40 8 L37 18" /></g>}
                  {icon === "tape" && <g><rect x="6" y="14" width="52" height="36" rx="4" /><circle cx="22" cy="31" r="6" /><circle cx="42" cy="31" r="6" /><path d="M16 50 L20 42 H44 L48 50" /><path d="M54 6 L56 11 L61 12 L56 14 L54 19 L52 14 L47 12 L52 11 Z" className="fill" /></g>}
                </svg>
                <span className="xtraz-label">{label}</span>
                <span className="xtraz-sub">{sub}</span>
              </button>
            ))}
          </div>}
        </section>, document.body)}

      {charSelectOpen && <CharacterSelectScreen onExitCovered={() => {}} onClose={() => setCharSelectOpen(false)} />}
      {bestiaryOpen && <BestiaryScreen onClose={() => setBestiaryOpen(false)} />}
      {shopOpen && createPortal(<Shop onClose={() => setShopOpen(false)} />, document.body)}
    </div>
  );
}

function HellPreview({ onCommence, onContinue, onCustomNight }: { onCommence?: () => void; onContinue?: () => void; onCustomNight: () => void }) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [checkpoint] = useState(getMayhemCheckpoint);
  const savedNight = useState(getMayhemNight)[0];

  useEffect(() => {
    unlockAudio();
  }, []);

  return (
    <section
      className="hell-preview mayhem-preview relative aspect-[976/440] min-h-[300px] overflow-hidden border-2 border-[hsl(var(--hell-steel))]"
      aria-labelledby="mayhem-title"
    >
      <div aria-hidden="true" className="mayhem-menu-grid absolute inset-0 z-[1]" />
      <div aria-hidden="true" className="hell-static absolute inset-0 z-10" />
      <h2 id="mayhem-title" className="sr-only">MAYHEM</h2>
      {!settingsOpen && (
        <div className="mayhem-menu absolute inset-0 z-30 flex flex-col items-center justify-center px-4">
          <div className="hell-title font-pixel text-center text-[clamp(24px,5vw,58px)]">Scary Pink Haired Lady Simulator</div>
          <div className="mt-5 flex w-full max-w-sm flex-col gap-2.5">
            {checkpoint && onContinue && (
              <button
                type="button"
                onClick={() => { sfx.menuConfirm(); onContinue(); }}
                onMouseEnter={() => sfx.menuHover()}
                className="mayhem-menu-button mayhem-menu-primary"
              >
                {checkpoint.night ? `CONTINUE — NIGHT ${savedNight}` : `CONTINUE — FLOOR ${checkpoint.level.replace("mayhem-floor-", "")}`}
              </button>
            )}
            <button
              type="button"
              onClick={() => { sfx.menuConfirm(); onCommence?.(); }}
              onMouseEnter={() => sfx.menuHover()}
              className="mayhem-menu-button mayhem-menu-primary"
            >
              COMMENCE
            </button>
            <button type="button" onClick={() => { sfx.menuConfirm(); onCustomNight(); }} onMouseEnter={() => sfx.menuHover()} className="mayhem-menu-button">
              CUSTOM NIGHT
            </button>
            <button
              type="button"
              onClick={() => { sfx.menuClick(); setSettingsOpen(true); }}
              onMouseEnter={() => sfx.menuHover()}
              className="mayhem-menu-button"
            >
              SETTINGS
            </button>
             <button
              type="button"
              disabled
              title="Video link coming later"
              className="mayhem-menu-button mayhem-menu-disabled"
            >
              WATCH THIS BEFORE PLAYING.
            </button>

          </div>
        </div>
      )}
      {settingsOpen && <MayhemSettings onClose={() => setSettingsOpen(false)} />}
    </section>
  );
}

function MayhemSettings({ onClose }: { onClose: () => void }) {
  const [settings, setSettings] = useSettings();

  useEffect(() => { setSfxVolume(settings.sfxVolume); }, [settings.sfxVolume]);
  useEffect(() => {
    setBgmVolume(settings.bgmVolume * 0.5);
    setNightBgmVolume(settings.bgmVolume);
  }, [settings.bgmVolume]);

  return (
    <div className="mayhem-settings absolute inset-3 z-40 flex items-center justify-center sm:inset-8">
      <div className="w-full max-w-lg border-2 border-[hsl(var(--hell-steel))] bg-[hsl(var(--hell-black))/0.94] p-4 sm:p-6">
        <div className="mb-5 flex items-center justify-between gap-4">
          <h3 className="hell-title font-pixel text-base sm:text-xl">SETTINGS</h3>
          <button
            type="button"
            onClick={() => { sfx.menuBack(); onClose(); }}
            className="mayhem-settings-close font-pixel"
            aria-label="Close MAYHEM settings"
          >
            ×
          </button>
        </div>
        <label className="mayhem-settings-row">
          <span>SFX VOLUME</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(event) => setSettings({ sfxVolume: Number(event.target.value) })}
          />
          <output>{Math.round(settings.sfxVolume * 100)}</output>
        </label>
        <label className="mayhem-settings-row">
          <span>MUSIC VOLUME</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.bgmVolume}
            onChange={(event) => setSettings({ bgmVolume: Number(event.target.value) })}
          />
          <output>{Math.round(settings.bgmVolume * 100)}</output>
        </label>
        <button
          type="button"
          role="switch"
          aria-checked={settings.reduceShake}
          onClick={() => { sfx.menuClick(); setSettings({ reduceShake: !settings.reduceShake }); }}
          className="mayhem-settings-toggle"
        >
          <span>REDUCE SCREEN SHAKE</span>
          <strong>{settings.reduceShake ? "ON" : "OFF"}</strong>
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={settings.reducedFx}
          onClick={() => { sfx.menuClick(); setSettings({ reducedFx: !settings.reducedFx }); }}
          className="mayhem-settings-toggle"
        >
          <span>REDUCED FX</span>
          <strong>{settings.reducedFx ? "ON" : "OFF"}</strong>
        </button>
      </div>
    </div>
  );
}

// ---------------- PLAY TAB (horizontal carousel) ----------------

// Per-level extended descriptions + thumbnail theme. Subtitles on LEVELS
// are kept short for the in-game HUD; here we get a little more room.
type LevelTheme = {
  description: string;
  // HSL color (no hsl() wrapper) for the thumbnail accent.
  accent: string;
  // Big glyph drawn on the thumbnail.
  glyph: string;
};

const LEVEL_THEME: Record<LevelId, LevelTheme> = {
  "tutorial":           { description: "Learn to scribble. Run, jump, slide, parry — the whole vocabulary.", accent: "190 90% 55%", glyph: "✎" },
  "scribble-1":         { description: "A short warm-up alley. Get used to the speed and find the rhythm.", accent: "32 95% 55%", glyph: "➤" },
  "scribble-2":         { description: "Shooters everywhere. Time your parries or eat ink.", accent: "0 85% 60%", glyph: "✦" },
  "scribble-3":         { description: "Foot off the brake. Pure overdrive — chain mach tiers all the way.", accent: "280 80% 60%", glyph: "⚡" },
  "chase":              { description: "An ink wall is on your heels. Don't stop. Parry it back if it gets close.", accent: "350 85% 55%", glyph: "≫" },
  "evil-you":           { description: "Five boxes, five presses each. Your reflection wants you dead.", accent: "var(--accent)", glyph: "✦" },
  "speed-test":         { description: "The hallway never ends. Or does it? Hold dash. Find out.", accent: "60 90% 55%", glyph: "∞" },
  "just-run-bro":       { description: "No obstacles. No enemies. Just vibes and a horizon. Hold dash.", accent: "200 80% 60%", glyph: "♥" },
  "meet-invboi":        { description: "Say hi to a new friend. Grab the star and become unstoppable.", accent: "50 95% 60%", glyph: "★" },
  "roaring-knight":     { description: "Boss fight. Dodge his sweeps, parry the openings, dash to strike.", accent: "260 70% 50%", glyph: "♛" },
  "heartbreaker":       { description: "Boss fight. Dodge heart rain, beams and shockwaves. Parry her prompt bubbles back at her.", accent: "330 100% 62%", glyph: "♥" },
  "aftermath-1":        { description: "After the knight, the ink keeps bleeding. Push through the ash.", accent: "20 50% 45%", glyph: "▲" },
  "aftermath-2":        { description: "Shooters in the gaps. Mind the rips. Keep your line clean.", accent: "10 60% 50%", glyph: "▣" },
  "aftermath-3":        { description: "Final draft. Everything you've learned, all in one breath.", accent: "0 70% 45%", glyph: "✗" },
  "celestial-marathon": { description: "Every level. One breath. Invboi forever. The ultimate run.", accent: "300 80% 60%", glyph: "✦" },
  "mayhem-outside":     { description: "Cross the rain-soaked hotel grounds and reach the front door.", accent: "0 78% 52%", glyph: "▮" },
  "mayhem-main":        { description: "The lobby. Clock in with the checker and take the elevator.", accent: "45 80% 52%", glyph: "▤" },
  "mayhem-floor-1":     { description: "Floor one. Long, cold, and empty — for now.", accent: "0 60% 45%", glyph: "❶" },
  "mayhem-floor-2":     { description: "Floor two. The suites wing, and the second night.", accent: "150 40% 35%", glyph: "❷" },
};

function PlayTab({ onPlay }: { onPlay: (id: LevelId) => void }) {
  const visible = LEVELS.filter((l) => !l.hidden);
  const stats = useLevelStats();
  const [index, setIndex] = useState(0);
  const animatingRef = useRef(false);

  const TRANSITION_MS = 600;
  // Spacing between adjacent card centers (px). Featured sits at 0.
  const SLOT = 360;

  const go = (delta: number) => {
    if (animatingRef.current) return;
    if (delta === 0) return;
    animatingRef.current = true;
    sfx.menuHover();
    setIndex((i) => (i + delta + visible.length) % visible.length);
    window.setTimeout(() => { animatingRef.current = false; }, TRANSITION_MS);
  };

  // Keyboard arrows + Enter.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "ArrowLeft")  { e.preventDefault(); go(-1); }
      if (e.code === "ArrowRight") { e.preventDefault(); go(1); }
      if (e.code === "Enter")      { e.preventDefault(); if (!visible[index].locked) onPlay(visible[index].id); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, visible.length]);

  const easing = "cubic-bezier(0.16, 1, 0.3, 1)";
  const featured = visible[index];

  // Compute the signed shortest offset from `index` to card `i`, treating the
  // list as a ring. e.g. with 5 cards, from index 0 to card 4 the offset is -1,
  // not +4 — this keeps the "moving in the direction the player chose" feel.
  const offsetFor = (i: number) => {
    const n = visible.length;
    let d = i - index;
    if (d >  n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d;
  };

  return (
    <div className="relative">
      {/* Carousel stage — ONE sliding strip; all cards translate together. */}
      <div
        className="relative min-h-[440px] flex items-center justify-center select-none overflow-hidden"
      >
        {/* Prev arrow */}
        <button
          onClick={() => go(-1)}
          aria-label="Previous level"
          className="absolute left-0 sm:left-4 top-1/2 -translate-y-1/2 z-30 scribble-border bg-paper p-2 hover:-rotate-3 transition-transform"
        >
          <ChevronLeft className="w-6 h-6 text-ink" />
        </button>

        {/* All level cards laid out around the centered featured slot. */}
        {visible.map((l, i) => {
          const off = offsetFor(i);
          const isCenter = off === 0;
          const abs = Math.abs(off);
          // Cards more than 2 slots away stay hidden but still translate so
          // they appear/disappear naturally as the strip slides.
          const visibleCard = abs <= 2;

          // Center is bigger; sides shrink with distance.
          const scale = isCenter ? 1 : abs === 1 ? 0.55 : 0.4;
          const opacity = !visibleCard ? 0 : isCenter ? 1 : abs === 1 ? 0.55 : 0;
          const tilt = isCenter ? 0 : off < 0 ? -3 : 3;
          const z = 20 - abs;

          return (
            <div
              key={l.id}
              onClick={() => { if (!isCenter) go(off); }}
              className={[
                "absolute top-1/2",
                isCenter ? "" : "cursor-pointer hover:opacity-80",
              ].join(" ")}
              style={{
                left: "50%",
                width: isCenter ? "min(28rem, 90%)" : "11rem",
                transform: `translate(-50%, -50%) translateX(${off * SLOT}px) scale(${scale}) rotate(${tilt}deg)`,
                opacity,
                zIndex: z,
                pointerEvents: visibleCard ? "auto" : "none",
                transition: `transform ${TRANSITION_MS}ms ${easing}, opacity ${TRANSITION_MS}ms ${easing}`,
              }}
            >
              {isCenter ? (
                <FeaturedCard
                  lvl={l}
                  stat={stats[l.id]}
                  onPlay={() => onPlay(l.id)}
                />
              ) : (
                <MiniCard lvl={l} />
              )}
            </div>
          );
        })}

        {/* Next arrow */}
        <button
          onClick={() => go(1)}
          aria-label="Next level"
          className="absolute right-0 sm:right-4 top-1/2 -translate-y-1/2 z-30 scribble-border bg-paper p-2 hover:rotate-3 transition-transform"
        >
          <ChevronRight className="w-6 h-6 text-ink" />
        </button>
      </div>

      {/* Dots */}
      <div className="flex justify-center gap-2 mt-4 flex-wrap">
        {visible.map((l, i) => (
          <button
            key={l.id}
            onClick={() => go(offsetFor(i))}
            aria-label={`Go to ${l.name}`}
            className={[
              "w-3 h-3 scribble-border transition-transform hover:scale-125",
              i === index ? "bg-ink" : "bg-paper",
            ].join(" ")}
          />
        ))}
      </div>
      <div className="text-center font-scribble text-base text-ink/60 mt-2">
        ← → arrows to browse • ENTER to play
      </div>
    </div>
  );
}

function Thumbnail({ lvl, large = false }: { lvl: LevelMeta; large?: boolean }) {
  const theme = LEVEL_THEME[lvl.id];
  const isMarathon = lvl.id === "celestial-marathon";
  const isKnight = lvl.id === "roaring-knight";
  return (
    <div
      className={[
        "relative w-full overflow-hidden scribble-border",
        large ? "aspect-[16/7]" : "aspect-[16/9]",
        isMarathon ? "marathon-rainbow" : "",
      ].join(" ")}
      style={
        isMarathon
          ? undefined
          : isKnight
          ? { background: "#000" }
          : { background: `linear-gradient(135deg, hsl(${theme.accent} / 0.25), hsl(${theme.accent} / 0.05))` }
      }
    >
      {isMarathon && <MarathonStars />}
      <div className="absolute inset-0 flex items-center justify-center">
        {isKnight ? (
          <KnightVisual />
        ) : isMarathon ? (
          <img
            src={celestialMarathonEmblem}
            alt="Celestial Marathon emblem"
            className={[
              "object-contain select-none pointer-events-none animate-jitter-soft drop-shadow-[0_0_12px_rgba(0,0,0,0.45)]",
              large ? "h-[120%]" : "h-[112%]",
            ].join(" ")}
            draggable={false}
          />
        ) : (
          <span
            className={[
              "font-marker leading-none select-none",
              large ? "text-[140px]" : "text-[80px]",
            ].join(" ")}
            style={{ color: `hsl(${theme.accent})`, opacity: 0.85 }}
          >
            {theme.glyph}
          </span>
        )}
      </div>
      {/* corner par chip */}
      <div className="absolute top-2 right-2 scribble-border bg-paper px-2 py-0.5 font-bungee text-xs text-ink">
        PAR {lvl.par >= 9999 ? "∞" : `${lvl.par}s`}
      </div>
      {/* locked chip */}
      {lvl.locked && (
        <div className="absolute top-2 left-2 scribble-border bg-ink px-2 py-0.5 font-bungee text-xs text-paper">
          LOCKED
        </div>
      )}
      {lvl.locked && <div className="absolute inset-0 bg-paper/40" />}
    </div>
  );
}

function FeaturedCard({
  lvl, stat, onPlay,
}: {
  lvl: LevelMeta;
  stat: { bestTimeMs: number | null; bestScore: number; plays: number } | undefined;
  onPlay: () => void;
}) {
  const theme = LEVEL_THEME[lvl.id];
  const isMarathon = lvl.id === "celestial-marathon";
  return (
    <div className="scribble-border bg-paper p-3 animate-scale-in">
      <Thumbnail lvl={lvl} large />

      <div className="mt-2 flex items-baseline justify-between gap-2 flex-wrap">
        <div
          className={[
            "font-marker text-2xl sm:text-3xl leading-none -rotate-1",
            isMarathon ? "rainbow-text animate-jitter" : "text-ink",
          ].join(" ")}
        >
          {lvl.name}
        </div>
        <Difficulty value={lvl.difficulty} />
      </div>

      <div className="font-scribble text-base text-ink/80 mt-0.5">{lvl.subtitle}</div>
      <p className="font-scribble text-sm text-ink/70 mt-1 leading-snug line-clamp-2">
        {theme.description}
      </p>

      <div className="mt-2 grid grid-cols-3 gap-1.5">
        <Stat label="BEST TIME" value={formatMs(stat?.bestTimeMs)} />
        <Stat label="BEST SCORE" value={stat?.bestScore ? String(stat.bestScore) : "—"} />
        <Stat label="PLAYS" value={String(stat?.plays ?? 0)} />
      </div>

      <div className="mt-2 flex justify-end">
        <button
          onClick={onPlay}
          onMouseEnter={() => sfx.menuHover()}
          disabled={lvl.locked}
          className={[
            "scribble-border font-marker text-xl px-4 py-1 transition-transform",
            lvl.locked
              ? "bg-paper text-ink/40 cursor-not-allowed"
              : "hover:-rotate-2 bg-[hsl(var(--accent))] text-accent-foreground",
          ].join(" ")}
        >
          {lvl.locked ? "LOCKED" : "▶ PLAY"}
        </button>
      </div>
    </div>
  );
}

const MiniCard = forwardRef<HTMLDivElement, { lvl: LevelMeta }>(function MiniCard({ lvl }, ref) {
  return (
    <div ref={ref} className={["scribble-border bg-paper p-2", lvl.locked ? "opacity-70 grayscale" : ""].join(" ")}>
      <Thumbnail lvl={lvl} />
      <div className="font-marker text-xl text-ink mt-1 truncate">{lvl.name}</div>
      <div className="font-scribble text-sm text-ink/60 truncate">{lvl.subtitle}</div>
    </div>
  );
});

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="scribble-border bg-paper px-2 py-1.5 text-center">
      <div className="font-scribble text-xs text-ink/60 leading-none">{label}</div>
      <div className="font-bungee text-base text-ink mt-1 truncate">{value}</div>
    </div>
  );
}

function Difficulty({ value }: { value: 1 | 2 | 3 | 4 }) {
  return (
    <div className="flex items-center gap-2">
      <span className="font-scribble text-base text-ink/60">difficulty</span>
      {Array.from({ length: 4 }).map((_, i) => (
        <span
          key={i}
          className={[
            "inline-block w-3 h-3 scribble-border",
            i < value ? "bg-[hsl(var(--accent))]" : "bg-paper",
          ].join(" ")}
        />
      ))}
    </div>
  );
}

// Sprinkles 8 sparkly stars at random spots on the CELESTIAL MARATHON
// thumbnail. Positions/scales/delays randomize once per mount so each menu
// open is a slightly different constellation.
function MarathonStars() {
  const stars = useRef(
    Array.from({ length: 9 }).map(() => ({
      top: `${Math.random() * 80 + 5}%`,
      left: `${Math.random() * 90 + 3}%`,
      size: 10 + Math.random() * 14,
      delay: Math.random() * 1.6,
      dur: 1.2 + Math.random() * 1.4,
      rot: Math.random() * 360,
    })),
  ).current;
  return (
    <div className="pointer-events-none absolute inset-0 z-0">
      {stars.map((s, i) => (
        <span
          key={i}
          className="absolute marathon-star-twinkle"
          style={{
            top: s.top,
            left: s.left,
            fontSize: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.dur}s`,
            transform: `rotate(${s.rot}deg)`,
          }}
        >
          ✦
        </span>
      ))}
    </div>
  );
}

// Knight thumbnail visual: floating knight with afterimage ghosts that
// snapshot the knight's CURRENT position (so they look like they peeled
// off him, not just spawned dead-center).
function KnightVisual() {
  const knightRef = useRef<HTMLImageElement | null>(null);
  const [ghosts, setGhosts] = useState<Array<{ id: number; y: number }>>([]);

  useEffect(() => {
    let nextId = 0;
    const interval = window.setInterval(() => {
      const el = knightRef.current;
      if (!el) return;
      // Read the live translateY from the running float animation.
      let y = 0;
      const t = getComputedStyle(el).transform;
      if (t && t !== "none") {
        // matrix(a,b,c,d,tx,ty)  or  matrix3d(...)
        const m = t.match(/matrix.*\((.+)\)/);
        if (m) {
          const parts = m[1].split(",").map((s) => parseFloat(s.trim()));
          y = parts.length === 6 ? parts[5] : parts[13];
        }
      }
      const id = nextId++;
      setGhosts((g) => [...g, { id, y }]);
      // ghost lifetime = 0.5s; clean up shortly after
      window.setTimeout(() => {
        setGhosts((g) => g.filter((x) => x.id !== id));
      }, 600);
    }, 800);
    return () => window.clearInterval(interval);
  }, []);

  return (
    <div className="relative h-[78%] aspect-square flex items-center justify-center">
      {/* afterimage ghosts — snapshot of the knight at spawn time */}
      {ghosts.map((g) => (
        <img
          key={g.id}
          src={roaringKnightImg}
          alt=""
          aria-hidden
          className="absolute inset-0 w-full h-full object-contain pointer-events-none [image-rendering:pixelated] animate-knight-ghost"
          style={{
            ["--ghost-y" as never]: `${g.y}px`,
            filter: "drop-shadow(0 0 12px hsl(260 70% 60% / 0.7))",
          }}
        />
      ))}
      {/* main floating knight */}
      <img
        ref={knightRef}
        src={roaringKnightImg}
        alt="Roaring Knight"
        className="relative w-full h-full object-contain animate-knight-float [image-rendering:pixelated]"
        style={{ filter: "drop-shadow(0 0 8px hsl(260 80% 55% / 0.5))" }}
      />
    </div>
  );
}


// ---------------- TUTORIAL TAB ----------------
function TutorialTab({ onStartTutorial, altTutorialPrompt = false, onPlayAsAlternate }: { onStartTutorial: () => void; altTutorialPrompt?: boolean; onPlayAsAlternate?: () => void }) {
  return (
    <div className="grid md:grid-cols-2 gap-5">
      {altTutorialPrompt && onPlayAsAlternate && (
        <div className="md:col-span-2 scribble-border bg-ink text-paper p-4 -rotate-1 flex flex-col sm:flex-row items-center gap-4 animate-jitter-soft">
          <div className="flex-1">
            <div className="font-marker text-2xl text-[hsl(var(--accent))] mb-1">SOMETHING'S DIFFERENT…</div>
            <p className="font-scribble text-lg text-paper/85 leading-snug">
              your mark twitched. run the tutorial again — this time as <b>THE ALTERNATE</b>. new moveset. new punch. one hit and you're dust.
            </p>
          </div>
          <button
            onClick={onPlayAsAlternate}
            onMouseEnter={() => sfx.menuHover()}
            className="scribble-border bg-[hsl(var(--accent))] text-accent-foreground font-marker text-2xl px-6 py-3 hover:rotate-2 transition-transform shrink-0"
          >
            RE-DO IT →
          </button>
        </div>
      )}

      <Card title="THE BASICS">
        <ul className="font-scribble text-xl text-ink/85 space-y-1.5">
          <li>● <b>RUN</b> with ← / → (or A / D)</li>
          <li>● <b>JUMP</b> with Z — hold for higher jumps</li>
          <li>● <b>SLIDE</b> with C — duck under low ceilings + boost</li>
          <li>● <b>STOMP</b> enemies by landing on their heads</li>
          <li>● <b>PARRY</b> with X — deflects shots and counters enemies</li>
          <li>● <b>DASH</b> with V — burst forward</li>
        </ul>
      </Card>
      <Card title="GO FAST">
        <ul className="font-scribble text-xl text-ink/85 space-y-1.5">
          <li>● Don't stop running — momentum builds <b>MACH</b> tiers</li>
          <li>● Hit <span className="font-marker text-[hsl(var(--mach-3))]">MACH 3</span> for screen-glitch chaos</li>
          <li>● Slide into enemies at speed to obliterate them</li>
          <li>● Chain stomps + parries for <b>combo bonuses</b></li>
          <li>● Risky high routes = more pickups = more score</li>
        </ul>
      </Card>
      <Card title="PARRY WINDOW">
        <p className="font-scribble text-xl text-ink/85 leading-snug">
          Tap <b>X</b> right before a hit. A flash of <span className="text-[hsl(var(--electric))] font-marker">YELLOW</span>{" "}
          means you nailed it — projectiles reflect, enemies explode, and you get a fat combo bonus.
          Miss it and you eat damage. Get good.
        </p>
      </Card>
      <Card title="DYING">
        <p className="font-scribble text-xl text-ink/85 leading-snug">
          You will die a lot. It's funny. Try a different route, parry sooner, or just{" "}
          <span className="font-marker text-[hsl(var(--accent))]">go faster</span>.
        </p>
      </Card>
      <div className="md:col-span-2 flex justify-center mt-2">
        <button
          onClick={onStartTutorial}
          className="scribble-border bg-[hsl(var(--accent))] text-accent-foreground font-marker text-3xl px-8 py-3 hover:-rotate-2 transition-transform"
        >
          PLAY TUTORIAL LEVEL →
        </button>
      </div>
    </div>
  );
}

const Card = forwardRef<HTMLDivElement, { title: string; children: React.ReactNode }>(function Card({ title, children }, ref) {
  return (
    <div ref={ref} className="scribble-border bg-paper p-4">
      <div className="font-marker text-2xl text-ink mb-2 -rotate-1 inline-block">{title}</div>
      {children}
    </div>
  );
});

// ---------------- KEYBINDS TAB ----------------
function KeybindsTab() {
  const [binds, setBinds] = useKeybinds();
  const [capture, setCapture] = useState<{ action: ActionId; slot: number } | null>(null);
  const captureRef = useRef(capture);
  captureRef.current = capture;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const cap = captureRef.current;
      if (!cap) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.code === "Escape") { setCapture(null); return; }
      // remove this code from any other action first (no duplicates)
      const next: Keybinds = { ...binds };
      (Object.keys(next) as ActionId[]).forEach((a) => {
        next[a] = next[a].filter((c) => c !== e.code);
      });
      const slots = [...(next[cap.action] ?? [])];
      slots[cap.slot] = e.code;
      next[cap.action] = slots.filter(Boolean);
      setBinds(next);
      setCapture(null);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [binds, setBinds]);

  return (
    <div className="scribble-border bg-paper p-5">
      <div className="flex items-center justify-between mb-4">
        <div className="font-marker text-3xl text-ink -rotate-1">REBIND KEYS</div>
        <button
          onClick={() => { sfx.menuBack(); setBinds(DEFAULT_BINDS); }}
          onMouseEnter={() => sfx.menuHover()}
          className="scribble-border bg-paper px-3 py-1 font-marker text-lg text-ink hover:-rotate-2 transition-transform"
        >
          RESET DEFAULTS
        </button>
      </div>

      <p className="font-scribble text-lg text-ink/70 mb-4">
        Click a slot then press any key. Click again to clear capture (ESC cancels). Each action supports up to 3 keys.
      </p>

      <div className="space-y-2">
        {ACTIONS.map((a) => (
          <div key={a.id} className="grid grid-cols-12 items-center gap-2 py-2 border-b-2 border-dashed border-ink/20">
            <div className="col-span-12 sm:col-span-5">
              <div className="font-marker text-2xl text-ink leading-tight">{a.label}</div>
              <div className="font-scribble text-base text-ink/60">{a.desc}</div>
            </div>
            <div className="col-span-12 sm:col-span-7 flex flex-wrap gap-2">
              {[0, 1, 2].map((slot) => {
                const code = binds[a.id][slot];
                const isCapturing = capture?.action === a.id && capture?.slot === slot;
                return (
                  <button
                    key={slot}
                    onClick={() => { sfx.menuClick(); setCapture(isCapturing ? null : { action: a.id, slot }); }}
                    className={[
                      "scribble-border font-marker text-lg px-3 py-1.5 min-w-[80px] transition-transform hover:-rotate-2",
                      isCapturing
                        ? "bg-[hsl(var(--electric))] text-ink animate-pulse"
                        : code
                          ? "bg-paper text-ink"
                          : "bg-paper text-ink/40",
                    ].join(" ")}
                  >
                    {isCapturing ? "PRESS…" : code ? keyLabel(code) : "+ ADD"}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------- SETTINGS TAB ----------------
function SettingsTab({ dark, onToggleDark }: { dark: boolean; onToggleDark: () => void }) {
  const [settings, setSettings, resetSettings] = useSettings();
  const [musicMuted, setMusicMuted] = useSharedTabMute();
  const [resetOpen, setResetOpen] = useState(false);

  // Apply audio volumes live as the user drags.
  useEffect(() => { setSfxVolume(settings.sfxVolume); }, [settings.sfxVolume]);
  useEffect(() => {
    setBgmVolume(settings.bgmVolume * 0.5);
    setNightBgmVolume(settings.bgmVolume);
  }, [settings.bgmVolume]);

  const update = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings({ [key]: value } as Partial<Settings>);
  };

  return (
    <div className="scribble-border bg-paper p-5 max-w-3xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <div className="font-marker text-3xl text-ink -rotate-1">SETTINGS</div>
        <button
          onClick={() => { sfx.menuBack(); resetSettings(); }}
          onMouseEnter={() => sfx.menuHover()}
          className="scribble-border bg-paper px-3 py-1 font-marker text-lg text-ink hover:-rotate-2 transition-transform"
        >
          RESET DEFAULTS
        </button>
      </div>

      <div className="space-y-3">
        <div className="authored-settings-toggle-row">
          <span>Mute Music</span>
          <Button variant="outline" role="switch" aria-label="Mute Music" aria-checked={musicMuted} onClick={() => { sfx.menuConfirm(); setMusicMuted(!musicMuted); }}>{musicMuted ? "ON" : "OFF"}</Button>
        </div>
        <div className="authored-settings-toggle-row">
          <span>Dark Mode</span>
          <Button variant="outline" role="switch" aria-label="Dark Mode" aria-checked={dark} onClick={() => { sfx.menuConfirm(); onToggleDark(); }}>{dark ? "ON" : "OFF"}</Button>
        </div>
        <ToggleRow
          label="No jump while sliding"
          desc="Stops jump-spam during a slide. Disable for old-school slide-hop."
          value={settings.noJumpWhileSliding}
          onChange={(v) => update("noJumpWhileSliding", v)}
        />
        <ToggleRow
          label="Show timer"
          desc="Show the run timer at the top of the screen in platformer levels."
          value={settings.showTimer}
          onChange={(v) => update("showTimer", v)}
        />
        <ToggleRow
          label="Show FPS"
          desc="Display a tiny frames-per-second counter in the top-right."
          value={settings.showFps}
          onChange={(v) => update("showFps", v)}
        />
        <ToggleRow
          label="Reduce screen shake"
          desc="Quarters the camera shake — kinder on motion-sensitive eyes."
          value={settings.reduceShake}
          onChange={(v) => update("reduceShake", v)}
        />
        <ToggleRow
          label="Reduced FX"
          desc="Tones down particle bursts and glitch flashes (helps on slow devices)."
          value={settings.reducedFx}
          onChange={(v) => update("reducedFx", v)}
        />
        <ToggleRow
          label="Low-HP heartbeat"
          desc="Faint heartbeat sound when you're down to 1 HP. Turn off if it's annoying."
          value={settings.lowHpHeartbeat}
          onChange={(v) => update("lowHpHeartbeat", v)}
        />
        <SliderRow
          label="SFX volume"
          value={settings.sfxVolume}
          onChange={(v) => update("sfxVolume", v)}
        />
        <SliderRow
          label="Music volume"
          value={settings.bgmVolume}
          onChange={(v) => update("bgmVolume", v)}
        />

        {/* DANGER ZONE */}
        <div className="pt-4">
          <div className="scribble-border bg-paper p-4 border-dashed">
            <div className="grid grid-cols-12 items-center gap-3">
              <div className="col-span-12 sm:col-span-8">
                <div className="font-marker text-2xl text-ink leading-tight">Reset game progress</div>
                <div className="font-scribble text-base text-ink/60">
                  Wipes best times, tokens, shop stuff, badges and unlocks. There is no undo.
                </div>
              </div>
              <div className="col-span-12 sm:col-span-4 flex sm:justify-end">
                <button
                  onClick={() => { sfx.menuClick(); setResetOpen(true); }}
                  onMouseEnter={() => sfx.menuHover()}
                  className="scribble-border bg-ink text-paper px-4 py-1.5 font-marker text-lg hover:rotate-2 transition-transform"
                >
                  RESET PROGRESS
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {resetOpen && <ResetProgressFlow onClose={() => setResetOpen(false)} />}
    </div>
  );
}

// ---------------- RESET PROGRESS (triple confirm + doom sequence) ----------------
type ResetPhase = "c1" | "c2" | "c3" | "boom" | "dark" | "restore";

function ResetProgressFlow({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState<ResetPhase>("c1");
  const timers = useRef<number[]>([]);

  const after = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };

  useEffect(() => () => { timers.current.forEach(clearTimeout); }, []);

  // Scattered blast positions/sizes/delays — regenerated each time the flow mounts.
  const blasts = useRef(
    Array.from({ length: 9 }, (_, i) => ({
      x: 10 + Math.random() * 80,
      y: 10 + Math.random() * 80,
      size: 45 + Math.random() * 65,
      delay: i === 0 ? 0 : Math.random() * 1.5,
    })),
  ).current;

  const nuke = () => {
    // Explosion: staggered sounds + a barrage of bursts across the screen.
    blasts.forEach((b) => {
      after(Math.round(b.delay * 1000), () => {
        try {
          const a = new Audio(exploseAsset.url);
          a.volume = 0.35 + Math.random() * 0.5;
          void a.play();
        } catch { /* noop */ }
      });
    });
    pauseBgm();
    resetAllProgress();
    setPhase("boom");

    // 2.5s after the explosion starts: fade to black + the line.
    after(2500, () => setPhase("dark"));
    // Text holds 4.2s, then bring music + menu back.
    after(2500 + 4200, () => {
      setPhase("restore");
      resumeBgm();
    });
    after(2500 + 4200 + 1000, () => onClose());
  };

  const yes = (next: ResetPhase) => {
    sfx.menuConfirm();
    if (next === "c3") sfx.alarm();
    setPhase(next);
  };

  const cancel = () => { sfx.menuBack(); onClose(); };

  const dialogs: Record<"c1" | "c2" | "c3", { title: string; body: string; yes: string }> = {
    c1: {
      title: "RESET EVERYTHING?",
      body: "Best times, tokens, shop unlocks, badges, characters — all of it goes away.",
      yes: "YES, RESET",
    },
    c2: {
      title: "ARE YOU SURE?",
      body: "Seriously. This cannot be undone. No backups. No takebacks.",
      yes: "YES, I'M SURE",
    },
    c3: {
      title: "LAST CHANCE.",
      body: "Press it and your save is gone forever.",
      yes: "DO IT",
    },
  };

  const isDialog = phase === "c1" || phase === "c2" || phase === "c3";

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center">
      <style>{`
        @keyframes rpBoom {
          0%   { opacity: 0; transform: scale(0.2); }
          10%  { opacity: 1; transform: scale(0.9); }
          40%  { opacity: 1; transform: scale(1.25); }
          100% { opacity: 0; transform: scale(1.8); }
        }
        @keyframes rpFlash { 0% { opacity: 1; } 100% { opacity: 0; } }
        @keyframes rpShake {
          0%,100% { transform: translate(0,0); }
          20% { transform: translate(-10px, 6px); }
          40% { transform: translate(9px, -8px); }
          60% { transform: translate(-7px, -5px); }
          80% { transform: translate(6px, 7px); }
        }
        @keyframes rpDarkIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes rpTextIn { from { opacity: 0; letter-spacing: 0.6em; } to { opacity: 1; letter-spacing: 0.18em; } }
        @keyframes rpFadeOut { from { opacity: 1; } to { opacity: 0; } }
      `}</style>

      {isDialog && (
        <>
          <div className="absolute inset-0 bg-black/70" onClick={cancel} />
          <div className="relative scribble-border bg-paper p-6 max-w-md mx-4 rotate-[-1deg]">
            <div className="font-marker text-4xl text-ink mb-2">{dialogs[phase].title}</div>
            <p className="font-scribble text-lg text-ink/70 mb-5">{dialogs[phase].body}</p>
            <div className="flex gap-3 flex-wrap">
              <button
                onClick={() => (phase === "c3" ? nuke() : yes(phase === "c1" ? "c2" : "c3"))}
                onMouseEnter={() => sfx.menuHover()}
                className={[
                  "scribble-border px-4 py-2 font-marker text-xl transition-transform hover:-rotate-2",
                  phase === "c3" ? "bg-[hsl(var(--accent))] text-accent-foreground animate-pulse" : "bg-ink text-paper",
                ].join(" ")}
              >
                {dialogs[phase].yes}
              </button>
              <button
                onClick={cancel}
                onMouseEnter={() => sfx.menuHover()}
                className="scribble-border bg-paper px-4 py-2 font-marker text-xl text-ink hover:rotate-2 transition-transform"
              >
                NO, KEEP IT
              </button>
            </div>
          </div>
        </>
      )}

      {phase === "boom" && (
        <div className="absolute inset-0 overflow-hidden" style={{ animation: "rpShake 2.5s linear" }}>
          {blasts.map((b, i) => (
            <div
              key={i}
              className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full"
              style={{
                left: `${b.x}%`,
                top: `${b.y}%`,
                width: `${b.size}vmax`,
                height: `${b.size}vmax`,
                background:
                  "radial-gradient(circle, rgba(255,255,240,1) 0%, rgba(255,214,80,0.95) 25%, rgba(255,110,20,0.9) 45%, rgba(150,20,10,0.7) 65%, rgba(0,0,0,0) 78%)",
                animation: `rpBoom 0.9s ease-out ${b.delay}s forwards`,
                opacity: 0,
              }}
            />
          ))}
          {blasts.map((b, i) => (
            <div
              key={`f${i}`}
              className={i === 0 ? "absolute inset-0 bg-white" : "absolute inset-0 bg-white/30"}
              style={{ animation: `rpFlash 0.35s ease-out ${b.delay}s forwards`, opacity: 0 }}
            />
          ))}
        </div>
      )}


      {(phase === "dark" || phase === "restore") && (
        <div
          className="absolute inset-0 bg-black flex items-center justify-center"
          style={{
            animation: phase === "restore" ? "rpFadeOut 1s ease-in forwards" : "rpDarkIn 0.6s ease-out forwards",
          }}
        >
          <div
            className="font-marker text-white text-4xl sm:text-6xl text-center px-6"
            style={{ animation: "rpTextIn 1.2s ease-out forwards" }}
          >
            everything is gone now.
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}


function ToggleRow({ label, desc, value, onChange }: { label: string; desc: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="grid grid-cols-12 items-center gap-3 py-2 border-b-2 border-dashed border-ink/20">
      <div className="col-span-12 sm:col-span-8">
        <div className="font-marker text-2xl text-ink leading-tight">{label}</div>
        <div className="font-scribble text-base text-ink/60">{desc}</div>
      </div>
      <div className="col-span-12 sm:col-span-4 flex sm:justify-end">
        <button
          onClick={() => { sfx.menuClick(); onChange(!value); }}
          className={[
            "scribble-border font-marker text-lg px-4 py-1.5 transition-transform hover:-rotate-2",
            value ? "bg-ink text-paper" : "bg-paper text-ink",
          ].join(" ")}
        >
          {value ? "ON" : "OFF"}
        </button>
      </div>
    </div>
  );
}

function SliderRow({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  return (
    <div className="grid grid-cols-12 items-center gap-3 py-2 border-b-2 border-dashed border-ink/20">
      <div className="col-span-12 sm:col-span-4">
        <div className="font-marker text-2xl text-ink leading-tight">{label}</div>
      </div>
      <div className="col-span-9 sm:col-span-7 flex items-center">
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={value}
          onChange={(e) => onChange(parseFloat(e.target.value))}
          className="w-full accent-[hsl(var(--accent))]"
        />
      </div>
      <div className="col-span-3 sm:col-span-1 text-right font-marker text-lg text-ink">
        {Math.round(value * 100)}
      </div>
    </div>
  );
}

// ---------------- EXTRAS ----------------
const SECRETS: { name: string; how: string; reward: string }[] = [
  {
    name: "??? SPEED TEST ???",
    how: "Type 'testpls' anywhere on the page.",
    reward: "Launches a hidden, never-ending speed-test hallway.",
  },
  {
    name: ":3 BADGE",
    how: "Beat 'just run bro' and watch the cutscene through.",
    reward: "Cute badge in the header — click it for a meow & face flip.",
  },
];

const SFX_LIST: { id: string; label: string; play: () => void }[] = [
  { id: "jump",       label: "JUMP",        play: () => sfx.jump() },
  { id: "land",       label: "LAND (psh)",  play: () => sfx.land() },
  { id: "step",       label: "STEP",        play: () => sfx.step() },
  { id: "run",        label: "RUN",         play: () => sfx.run() },
  { id: "slide",      label: "SLIDE",       play: () => sfx.slide() },
  { id: "slideEnd",   label: "SLIDE END",   play: () => sfx.slideEnd() },
  { id: "skid",       label: "SKID",        play: () => sfx.skid() },
  { id: "dash",       label: "DASH",        play: () => sfx.dash() },
  { id: "superDash",  label: "SUPER DASH",  play: () => sfx.superDash() },
  { id: "mach",       label: "MACH UP",     play: () => sfx.mach() },
  { id: "parryStart", label: "PARRY START", play: () => sfx.parryStart() },
  { id: "parryHit",   label: "PARRY HIT",   play: () => sfx.parryHit() },
  { id: "hit",        label: "PLAYER HIT",  play: () => sfx.hit() },
  { id: "fatalHit",   label: "FATAL HIT",   play: () => sfx.fatalHit() },
  { id: "enemyKill",  label: "ENEMY KILL",  play: () => sfx.enemyKill() },
  { id: "shoot",      label: "SHOOT",       play: () => sfx.shoot() },
  { id: "pickup",     label: "PICKUP",      play: () => sfx.pickup() },
  { id: "win",        label: "WIN",         play: () => sfx.win() },
  { id: "die",        label: "DIE",         play: () => sfx.die() },
  { id: "meow",       label: "MEOW",        play: () => sfx.meow() },
  { id: "thunder",    label: "THUNDER",     play: () => sfx.thunder() },
  { id: "heartbeat",  label: "HEARTBEAT",   play: () => sfx.heartbeat() },
  { id: "slashShing", label: "SLASH SHING", play: () => sfx.slashShing() },
  { id: "bossHurt",   label: "BOSS HURT",   play: () => sfx.bossHurt() },
  { id: "bossDefeat", label: "BOSS DEFEAT", play: () => sfx.bossDefeat() },
  { id: "alarm",      label: "ALARM",       play: () => sfx.alarm() },
  { id: "megaVanish", label: "MEGA VANISH", play: () => { const a = new Audio(mvAsset.url); a.volume = 0.95; void a.play().catch(() => { /* noop */ }); } },
];

const SFX_LOOPS: { id: string; label: string; start: () => void; stop: () => void }[] = [
  { id: "shine",     label: "SHINE (starman)", start: () => sfx.shineStart(), stop: () => sfx.shineStop() },
  { id: "laser",     label: "LASER BEAM",      start: () => sfx.laserStart(), stop: () => sfx.laserStop() },
  { id: "rain",      label: "RAIN",            start: () => sfx.rainStart(),  stop: () => sfx.rainStop()  },
  { id: "slideLoop", label: "SLIDE LOOP",      start: () => sfx.slideStart(), stop: () => sfx.slideStop() },
];

export function ExtrasTab({ onPlay }: { onPlay: (id: LevelId) => void }) {
  const [active, setActive] = useState<Record<string, boolean>>({});

  // Stop any running loops on unmount so they don't bleed into gameplay.
  useEffect(() => {
    return () => { SFX_LOOPS.forEach((l) => l.stop()); };
  }, []);

  const toggleLoop = (id: string, start: () => void, stop: () => void) => {
    unlockAudio();
    setActive((a) => {
      const on = !a[id];
      if (on) start(); else stop();
      return { ...a, [id]: on };
    });
  };

  const speedTest = LEVELS.find((l) => l.id === "speed-test");

  return (
    <div className="space-y-5">
      {/* UPDATE LOG */}
      <UpdatesTab />

      {/* SECRETS */}
      <div className="scribble-border bg-paper p-5 taped">
        <div className="font-marker text-3xl text-ink -rotate-1 mb-3">SECRETS</div>
        <div className="grid sm:grid-cols-2 gap-3">
          {SECRETS.map((s) => (
            <div key={s.name} className="scribble-border bg-paper p-3 taped">
              <div className="font-marker text-2xl text-ink mb-1">{s.name}</div>
              <div className="font-scribble text-lg text-ink/85"><b>How:</b> {s.how}</div>
              <div className="font-scribble text-lg text-ink/70"><b>Reward:</b> {s.reward}</div>
            </div>
          ))}
        </div>
        {speedTest && (
          <div className="mt-4 flex justify-center">
            <button
              onClick={() => onPlay("speed-test")}
              className="scribble-border bg-[hsl(var(--accent))] text-accent-foreground font-marker text-2xl px-5 py-2 hover:-rotate-2 transition-transform"
            >
              ▶ LAUNCH ??? SPEED TEST ???
            </button>
          </div>
        )}
      </div>

      {/* BGM PLAYER */}
      <BgmPlayer />

      {/* SFX GALLERY */}
      <div className="scribble-border bg-paper p-5 taped">
        <div className="font-marker text-3xl text-ink -rotate-1 mb-3">SFX GALLERY</div>
        <p className="font-scribble text-base text-ink/70 mb-3">
          Click any sound to preview it. Loops toggle on/off.
        </p>
        <div className="flex flex-wrap gap-2 mb-4">
          {SFX_LIST.map((s) => (
            <button
              key={s.id}
              onClick={() => { unlockAudio(); s.play(); }}
              className="scribble-border bg-paper px-3 py-1.5 font-marker text-lg text-ink hover:-rotate-2 transition-transform"
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="font-marker text-xl text-ink/70 mb-2">LOOPING SOUNDS</div>
        <div className="flex flex-wrap gap-2">
          {SFX_LOOPS.map((l) => {
            const on = !!active[l.id];
            return (
              <button
                key={l.id}
                onClick={() => toggleLoop(l.id, l.start, l.stop)}
                className={[
                  "scribble-border font-marker text-lg px-3 py-1.5 transition-transform hover:-rotate-2",
                  on ? "bg-ink text-paper" : "bg-paper text-ink",
                ].join(" ")}
              >
                {on ? "■ " : "▶ "}{l.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SPRITE GALLERY */}
      <div className="scribble-border bg-paper p-5 taped">
        <div className="font-marker text-3xl text-ink -rotate-1 mb-3">SPRITE GALLERY</div>
        <p className="font-scribble text-base text-ink/70 mb-3">
          Every player sprite, in all its scribbly glory.
        </p>
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {SPRITE_GALLERY.map((s) => (
            <div
              key={s.id}
              className="scribble-border bg-paper p-2 flex flex-col items-center hover:-rotate-2 transition-transform"
            >
              <div className="w-full aspect-square flex items-center justify-center bg-[hsl(var(--paper))]">
                <img
                  src={s.url}
                  alt={s.label}
                  className="max-w-full max-h-full object-contain"
                  style={{ imageRendering: "pixelated" }}
                  draggable={false}
                />
              </div>
              <div className="font-marker text-xs md:text-sm text-ink mt-1 text-center leading-tight">
                {s.label}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------- CREDITS ----------------

// Total Lovable credits spent building this game (project spend, Aug–Nov 2026).
const CREDITS_SPENT = "695.85";

const CREDIT_SPARKS = Array.from({ length: 14 }, (_, i) => {
  const rand = (salt: number) => {
    const v = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
    return v - Math.floor(v);
  };
  return {
    left: Math.round(rand(1) * 94),
    delay: Number((rand(2) * 2.4).toFixed(2)),
    duration: Number((1.6 + rand(3) * 1.5).toFixed(2)),
    size: 2 + Math.round(rand(4) * 3),
  };
});

function CreditTotal() {
  return (
    <span className="credit-total">
      <span className="credit-total__halo" aria-hidden="true" />
      <span className="credit-total__num">{CREDITS_SPENT}</span>
      <span className="credit-total__particles" aria-hidden="true">
        {CREDIT_SPARKS.map((s, i) => (
          <i
            key={i}
            style={{
              left: `${s.left}%`,
              width: `${s.size}px`,
              height: `${s.size}px`,
              animationDelay: `${s.delay}s`,
              animationDuration: `${s.duration}s`,
            }}
          />
        ))}
      </span>
    </span>
  );
}

export function CreditsTab() {
  return (
    <div className="scribble-border bg-paper p-6 max-w-2xl mx-auto text-center">
      <div className="font-marker text-3xl text-ink -rotate-1 mb-3">CREDITS</div>
      <p className="font-scribble text-xl text-ink/85 mb-2">
        Inspired by the following: <b>AVOOOID!!! Hero</b>, <b>RUN!! Hero</b>, <b>Pizza Tower</b>, <b>Five Nights at Freddy's</b> <b>Zenless Zone Zero</b> " for some odd reason..] and of course, <b>my comic series</b> you don't know about. :)
      </p>
      <p className="font-scribble text-lg text-ink/70">
        A Vibe Coded Web-Game that costed me a total of <CreditTotal /> credits,
        which is wonderful.
      </p>
    </div>
  );
}

// ---------------- UPDATES TAB ----------------

type UpdateEntry = {
  version: string;
  date?: string;
  title: string;
  changes: ReactNode[];
  image?: string;
  pinned?: boolean;
};




const UPDATES: UpdateEntry[] = [
  {
    version: "TEASER",
    title: "Whats next?",
    pinned: true,
    changes: [
      "I am proud to announce the all new mode i an developing! stay tuned for it.. what is it? aahh.. heheh. you'll figure out soon enough. ;3",
    ],
  },
  {
    version: "v1.4",
    date: "2026-06-07",
    title: "The MASSIVE update",
    image: massiveUpdateAsset.url,
    changes: [
      <>
        [this took me <span className="green-shimmer">$25</span> to get finished with... 〒▽〒]
      </>,
      "Added [ THE ALTERNATE ] and a proper character selection",
      "Revamped Bestiary's UI",
      "NEW MODE! : Star Vanisher...!!",
      "Added the shop, will be used for STAR VANISHER for now, but expect it to be used for later purposes..",
    ],

  },
  {
    version: "v1.3",
    date: "2026-05-19",
    title: "Mobile-Friendly Camera",
    changes: [
      "Added a follow camera that keeps the player centered on iPhone/iPad in landscape.",
      "Game canvas now scales properly for smaller screens so the whole level is visible.",
      "Camera shifted slightly so you can see more of what's ahead.",
    ],
  },
  {
    version: "v1.2",
    date: "2026-05-19",
    title: "HUD Cleanup",
    changes: [
      "Moved parry & dash cooldowns above the player as floating numbers.",
      "Level progress now sits under the level timer.",
      "Removed the speed meter — it was just in the way.",
    ],
  },
  {
    version: "v1.1",
    date: "2026-05-18",
    title: "Celestial Marathon",
    changes: [
      "Every level chained back-to-back as one continuous run.",
      "Speedrun timer ticks across all sub-levels.",
      "Invboi stays with you the whole run, starman BGM never stops.",
    ],
  },
  {
    version: "v1.0",
    date: "2026-05-15",
    title: "DASH GAEM REMASTERED",
    changes: [
      "Full remaster with new sprites, levels, and BGM.",
      "Added Roaring Knight boss fight.",
      "Just Run Bro cutscene + badge reward.",
    ],
  },
];

function UpdatesTab() {
  return (
    <div className="max-w-3xl mx-auto">
      <div className="text-center mb-4">
        <div className="font-marker text-4xl text-ink -rotate-1 inline-block">UPDATE LOG</div>
        <p className="font-scribble text-lg text-ink/70 mt-1">
          what's new, what's fixed, what's broken on purpose
        </p>
      </div>
      <div className="space-y-4">
        {UPDATES.map((u, i) => (
          u.pinned ? (
            <div
              key={u.version}
              className="hell-preview relative overflow-hidden border-2 border-[hsl(var(--hell-steel))] p-5 sm:p-6"
            >
              <div aria-hidden="true" className="mayhem-rain-field absolute inset-0 overflow-hidden">
                <i className="mayhem-rain-sheet mayhem-rain-sheet--far" />
                <i className="mayhem-rain-sheet mayhem-rain-sheet--near" />
              </div>
              <div aria-hidden="true" className="hell-static absolute inset-0" />
              <div className="relative z-10">
                <div className="flex items-baseline gap-3 flex-wrap mb-3">
                  <span className="font-pixel text-[10px] text-[hsl(var(--hell-warning))]">{u.version}</span>
                  <span className="font-pixel text-[8px] px-1.5 py-0.5 bg-[hsl(var(--hell-warning))] text-[hsl(var(--hell-black))]">
                    PINNED
                  </span>
                  <span className="hell-title font-pixel text-sm sm:text-base">{u.title}</span>
                </div>
                <p className="mayhem-caption font-pixel text-[clamp(8px,1.2vw,13px)] leading-relaxed max-w-xl">
                  {u.changes[0]}
                </p>
              </div>
            </div>
          ) : (
          <div
            key={u.version}
            className="scribble-border bg-paper p-4 update-card"
            style={{ transform: `rotate(${i % 2 === 0 ? -0.4 : 0.4}deg)` }}
          >
            <div className="flex items-baseline justify-between flex-wrap gap-2 mb-2">
              <div className="flex items-baseline gap-3">
                <span className="font-bungee text-xl text-[hsl(var(--accent))]">{u.version}</span>
                {u.pinned && (
                  <span className="font-bungee text-xs px-2 py-0.5 bg-[hsl(var(--accent))] text-paper rotate-1">
                    PINNED
                  </span>
                )}
                <span className="font-marker text-2xl text-ink">{u.title}</span>
              </div>
              {u.date && <span className="font-scribble text-sm text-ink/60">{u.date}</span>}
            </div>
            {u.image && (
              <img
                src={u.image}
                alt={u.title}
                className="w-full h-auto mb-3 border-2 border-ink"
              />
            )}
            <ul className="font-scribble text-lg text-ink/85 space-y-1 list-disc list-inside">
              {u.changes.map((c, j) => (
                <li key={j}>{c}</li>
              ))}
            </ul>
          </div>
          )
        ))}
        </div>
      </div>
    );
  }

// ---------------- YOUTUBE TAB ----------------
const YT_PLAYLISTS: { videoId: string; listId: string; title: string }[] = [
  { videoId: "iLWcdug6oqY", listId: "PLbnpeZR6mTMqh7rXBNyaiph005odpazgi", title: "Playlist 1" },
  { videoId: "MMOziflvcZo", listId: "PLbnpeZR6mTMrXyq0WMWecp8oFSY3DR-3h", title: "Playlist 2" },
  { videoId: "DMBYQEHxxA0", listId: "PLbnpeZR6mTMoTxvpVdx4heygZazsujA-N", title: "Playlist 3" },
];

export function YouTubeTab() {
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch("https://www.youtube.com/favicon.ico", { mode: "no-cors", cache: "no-store" })
      .then(() => { /* reachable */ })
      .catch(() => { if (!cancelled) setBlocked(true); });
    return () => { cancelled = true; };
  }, []);

  // Debug shortcut: hold "1" and press Backspace to force-block all playlists.
  useEffect(() => {
    const keys = new Set<string>();
    const down = (e: KeyboardEvent) => {
      keys.add(e.key);
      if (keys.has("1") && e.key === "Backspace") {
        e.preventDefault();
        setBlocked(true);
      }
    };
    const up = (e: KeyboardEvent) => { keys.delete(e.key); };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
    };
  }, []);


  return (
    <div className="flex flex-col items-center min-h-[300px] py-4 sm:py-6 px-2 sm:px-4 overflow-y-auto max-h-[85vh] w-full">
      <a
        href="https://www.youtube.com/@StarryEVO"
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => { unlockAudio(); sfx.menuConfirm(); }}
        className="animate-yt-glow font-marker text-2xl sm:text-4xl md:text-6xl text-center hover:scale-105 transition-transform"
      >
        SUB TO THE YT!
      </a>
      <p className="font-scribble text-base sm:text-xl text-ink/70 mt-3 sm:mt-4 text-center">
        @StarryEVO — new devlogs, speedruns, and chaos
      </p>

      <p className="font-marker text-lg sm:text-2xl md:text-3xl text-ink mt-6 sm:mt-10 mb-3 sm:mb-4 text-center">
        check out the appitizers first..
      </p>

      {blocked ? (
        <div className="scribble-border bg-paper rounded w-full max-w-3xl py-10 px-6 text-center">
          <p className="animate-yt-glow font-marker text-2xl sm:text-4xl md:text-5xl">
            CURSE YOU GOGUARDIAN!!!! &gt;:(
          </p>
          <p className="font-scribble text-base sm:text-lg text-ink/70 mt-4">
            the playlists are blocked on this network.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-5 w-full max-w-6xl">
          {YT_PLAYLISTS.map((p, i) => (
            <PlaylistCard key={p.listId} p={p} i={i} onBlocked={() => setBlocked(true)} />
          ))}
        </div>
      )}
    </div>
  );
}

function PlaylistCard({
  p,
  i,
  onBlocked,
}: {
  p: { videoId: string; listId: string; title: string };
  i: number;
  onBlocked: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!loaded) onBlocked();
    }, 6000);
    return () => window.clearTimeout(t);
  }, [loaded, onBlocked]);

  return (
    <div className="scribble-border bg-paper rounded overflow-hidden flex flex-col min-w-0">
      <div className="relative w-full" style={{ paddingTop: "56.25%" }}>
        <iframe
          className="absolute inset-0 w-full h-full"
          src={`https://www.youtube.com/embed/${p.videoId}?list=${p.listId}`}
          title={p.title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          onLoad={() => setLoaded(true)}
          onError={() => onBlocked()}
        />
      </div>
      <a
        href={`https://www.youtube.com/playlist?list=${p.listId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="font-marker text-center text-sm sm:text-base text-ink py-2 px-2 hover:bg-ink hover:text-paper transition-colors"
      >
        ▶ open playlist {i + 1}
      </a>
    </div>
  );
}

// ---------------- BESTIARY TAB ----------------
import ragingCrittersImg from "@/assets/bestiary/raging-critters.png";
import chargedOutletsAsset from "@/assets/bestiary/charged_out_outlets.png.asset.json";
import bestiaryBgm from "@/assets/audio/bgm_champion_map.mp3";
import gachaBgmAsset from "@/assets/audio/bgm_map3.mp3.asset.json";
const gachaBgm = gachaBgmAsset.url;
import thePlayerArt from "@/assets/characters/the_player.png";
import greenMachineArt from "@/assets/characters/green_machine.png";
import blueBlurArtAsset from "@/assets/characters/blue_blur_art.png.asset.json";
import sharkGalArtAsset from "@/assets/characters/shark_gal_art.png.asset.json";
import theAlternateArtAsset from "@/assets/characters/the_alternate_art.png.asset.json";
import mmguyArt from "@/assets/characters/mmguy.png.asset.json";
import mmguyIconAsset from "@/assets/characters/mmguy-icon.png.asset.json";
import oldTimerIconAsset from "@/assets/characters/old-timer-icon.png.asset.json";
import massiveUpdateAsset from "@/assets/updates/massive_update.png.asset.json";
import selectInfoArt from "@/assets/character-select/info.png.asset.json";
import selectLeaveArt from "@/assets/character-select/leave.png.asset.json";
import selectLeaveHoverArt from "@/assets/character-select/leave-hover.png.asset.json";
import { setBgmMuted as setGameBgmMuted, isBgmMuted as isGameBgmMuted, subscribeBgmMuted } from "@/game/bgm";
import { useCharacter, selectCharacter, unlockCharacter, type CharacterId } from "@/game/character";

// Tab BGM mute now mirrors the global BGM mute state (the toggle next to the
// DASH GAEM REMASTERED title). One switch controls every track.
function useSharedTabMute(): [boolean, (m: boolean | ((p: boolean) => boolean)) => void] {
  const [muted, setMuted] = useState(isGameBgmMuted());
  useEffect(() => subscribeBgmMuted((m) => setMuted(m)), []);
  const update = (m: boolean | ((p: boolean) => boolean)) => {
    setGameBgmMuted(typeof m === "function" ? (m as (p: boolean) => boolean)(isGameBgmMuted()) : m);
  };
  return [muted, update];
}

// Shared fade-in/out tab BGM with a shared mute toggle.
function useTabBgm(src: string, targetVolume = 0.6, fadeInMs = 1200, fadeOutMs = 500) {
  const [muted, setMuted] = useSharedTabMute();
  const [settings] = useSettings();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  // The tab track's tuned level scaled by the BGM volume setting, kept in a
  // ref so the fade-in loop and live volume updates always read the current
  // slider value.
  const volRef = useRef(targetVolume * settings.bgmVolume);
  volRef.current = muted ? 0 : Math.max(0, Math.min(1, targetVolume * settings.bgmVolume));

  useEffect(() => {
    const a = new Audio(src);
    a.loop = true;
    a.volume = 0;
    audioRef.current = a;
    // Pause the underlying WebAudio BGM so the tab track plays solo. This
    // doesn't change the user-facing mute state (the title button stays in
    // sync with the actual mute flag).
    pauseBgm();
    a.play().catch(() => { /* needs gesture */ });

    let raf = 0;
    const start = performance.now();
    const tickIn = (t: number) => {
      const k = Math.min(1, (t - start) / fadeInMs);
      a.volume = Math.max(0, Math.min(1, volRef.current * k));
      if (k < 1) raf = requestAnimationFrame(tickIn);
    };
    raf = requestAnimationFrame(tickIn);

    return () => {
      cancelAnimationFrame(raf);
      const startOut = performance.now();
      const startVol = a.volume;
      const tickOut = (t: number) => {
        const k = Math.min(1, (t - startOut) / fadeOutMs);
        a.volume = Math.max(0, Math.min(1, startVol * (1 - k)));
        if (k < 1) requestAnimationFrame(tickOut);
        else { a.pause(); a.src = ""; }
      };
      requestAnimationFrame(tickOut);
      resumeBgm();
    };
  }, [src, targetVolume, fadeInMs, fadeOutMs]);

  // Live BGM volume + mute sync (after fade-in completes, keep volume in sync)
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.volume = volRef.current;
  }, [settings.bgmVolume, muted]);

  return { muted, setMuted };
}





type BestiaryEntry = {
  id: string;
  name: string;
  image: string;
  description: string;
  tags?: string[];
  lore?: string;
  combat?: string[];
};

const BESTIARY: BestiaryEntry[] = [
  {
    id: "raging-critters",
    name: "Raging Critters",
    image: ragingCrittersImg,
    description:
      "Tiny red circle goons with anger issues. They travel in packs and charge anything that moves. Quick to spawn, quicker to lose their temper.",
    tags: ["common", "melee", "swarm"],
    lore:
      "Nobody's sure where the critters come from — one moment the field is empty, the next there's a dozen of them rolling at you in a furious little stampede. Locals say they're the leftover tantrums of bigger monsters, given just enough body to roll.",
    combat: [
      "Dash through gaps in the swarm — never stand still.",
      "They commit to a charge; sidestep at the last second.",
      "Pick off stragglers before the pack regroups.",
    ],
  },
  {
    id: "charged-out-outlets",
    name: "Charged-Out Outlets",
    image: chargedOutletsAsset.url,
    description:
      "Wall-socket goons that pace the back rows and lob bolts of leftover voltage. Range attackers — they want you pinned, not tackled.",
    tags: ["ranged", "shooter", "uncommon"],
    lore:
      "When the world stopped being plugged in, the outlets kept their charge. Bitter little rectangles, still humming, still mad they got unplugged. They cope by zapping anything that runs past.",
    combat: [
      "Close the gap fast — they're useless within arm's reach.",
      "Watch the prong-tip — it sparks one beat before the shot.",
      "Use uneven ground to break their line of sight.",
    ],
  },
];

function BestiaryScreen({ onClose }: { onClose: () => void }) {
  useTabBgm(bestiaryBgm);
  const [pickedId, setPickedId] = useState<string>(BESTIARY[0]?.id ?? "");
  const selected = BESTIARY.find((b) => b.id === pickedId) ?? BESTIARY[0];

  const [shown, setShown] = useState(false);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    const r = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(r);
  }, []);

  const handleClose = () => {
    if (closing) return;
    sfx.menuTab();
    setClosing(true);
    setShown(false);
    window.setTimeout(onClose, 500);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") { e.preventDefault(); handleClose(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [closing]);

  // Field-guide palette — distinct from character select's cool gray.
  const PAPER = "#1a1410";        // dark "scorched parchment" backdrop
  const KRAFT = "#d9c69a";        // aged kraft paper card
  const INK   = "#1a1410";
  const ACCENT = "#c44a2c";       // hazard red-orange

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden"
      style={{
        background: PAPER,
        backgroundImage:
          "repeating-linear-gradient(0deg, rgba(255,255,255,0.025) 0 1px, transparent 1px 4px), radial-gradient(ellipse at center, rgba(217,198,154,0.08), transparent 70%)",
        opacity: shown ? 1 : 0,
        transition: "opacity 480ms ease-out",
      }}
    >
      {/* Top bar — title + close */}
      <div
        className="relative z-20 flex shrink-0 items-center justify-between gap-3 px-4 sm:px-8 py-3"
        style={{
          background: KRAFT,
          borderBottom: `4px solid ${INK}`,
          transform: shown ? "translateY(0)" : "translateY(-100%)",
          transition: "transform 550ms cubic-bezier(0.16,1,0.3,1)",
        }}
      >
        <div
          className="min-w-0 font-marker text-2xl sm:text-4xl"
          style={{ color: INK }}
        >
          ✶ BESTIARY ✶ <span className="opacity-60 text-base sm:text-xl">field guide</span>
        </div>
        <Button variant="ghost"
          type="button"
          onClick={handleClose}
          className="h-auto shrink-0 rounded-none font-marker text-base sm:text-xl px-4 py-1 hover:rotate-2 transition-transform"
          style={{
            background: ACCENT,
            color: KRAFT,
            border: `3px solid ${INK}`,
            boxShadow: `3px 3px 0 ${INK}`,
          }}
        >
          ◀ CLOSE
        </Button>
      </div>

      {/* Layout — left scrolling index, right featured creature dossier */}
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[280px_minmax(0,1fr)] md:grid-rows-1 gap-0">
        {/* LEFT — sticker-style index of creatures */}
        <aside
          className="max-h-48 md:max-h-none min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3"
          style={{
            background: "#2a1f17",
            borderRight: `3px dashed ${KRAFT}`,
            transform: shown ? "translateX(0)" : "translateX(-30px)",
            opacity: shown ? 1 : 0,
            transition: "transform 600ms cubic-bezier(0.16,1,0.3,1) 100ms, opacity 500ms ease-out 100ms",
          }}
        >
          <div className="font-marker text-sm tracking-widest" style={{ color: KRAFT, opacity: 0.7 }}>
            CATALOGUED — {BESTIARY.length}
          </div>
          {BESTIARY.map((b, i) => {
            const active = b.id === pickedId;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => { sfx.menuHover(); setPickedId(b.id); }}
                onMouseEnter={() => sfx.menuHover()}
                className="w-full text-left flex items-center gap-3 p-2 transition-transform hover:translate-x-1"
                style={{
                  background: active ? KRAFT : "rgba(217,198,154,0.08)",
                  border: `2px solid ${active ? ACCENT : KRAFT}`,
                  borderLeftWidth: active ? "6px" : "2px",
                  borderLeftColor: active ? ACCENT : KRAFT,
                  color: active ? INK : KRAFT,
                  transform: `${shown ? "translateY(0)" : "translateY(20px)"} rotate(${i % 2 ? -0.5 : 0.5}deg)`,
                  opacity: shown ? 1 : 0,
                  transition: `transform 500ms cubic-bezier(0.16,1,0.3,1) ${180 + i * 70}ms, opacity 400ms ease-out ${180 + i * 70}ms, background 200ms, border-color 200ms`,
                }}
              >
                <div
                  className="w-12 h-12 flex-shrink-0 flex items-center justify-center"
                  style={{ background: "#000", border: `2px solid ${INK}` }}
                >
                  <img
                    src={b.image}
                    alt=""
                    className="w-full h-full object-contain p-0.5"
                    style={{ imageRendering: "pixelated" }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-marker text-base leading-tight truncate">{b.name}</div>
                  {b.tags && (
                    <div className="font-scribble text-xs opacity-70 truncate">
                      {b.tags.join(" · ")}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </aside>

        {/* RIGHT — large dossier card */}
        <section
          key={selected?.id}
          className="min-h-0 min-w-0 overflow-y-auto p-4 sm:p-8"
          style={{
            transform: shown ? "translateY(0)" : "translateY(30px)",
            opacity: shown ? 1 : 0,
            transition: "transform 600ms cubic-bezier(0.16,1,0.3,1) 220ms, opacity 500ms ease-out 220ms",
          }}
        >
          {selected && (
            <div
              className="mx-auto max-w-4xl p-5 sm:p-8"
              style={{
                background: KRAFT,
                border: `4px solid ${INK}`,
                boxShadow: `8px 8px 0 ${ACCENT}, 8px 8px 0 4px ${INK}`,
                transform: "rotate(-0.4deg)",
              }}
            >
              {/* Header */}
              <div className="flex items-baseline gap-3 flex-wrap mb-4 pb-3 border-b-2 border-dashed" style={{ borderColor: INK }}>
                <div className="font-marker text-xs sm:text-sm tracking-[0.3em]" style={{ color: ACCENT }}>
                  ENTRY № {String(BESTIARY.findIndex((b) => b.id === selected.id) + 1).padStart(3, "0")}
                </div>
                <h2 className="font-marker text-4xl sm:text-6xl leading-none" style={{ color: INK }}>
                  {selected.name}
                </h2>
              </div>

              <div className="grid items-start md:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] gap-5 sm:gap-7">
                {/* Specimen image with hazard frame */}
                <div
                  className="relative w-full min-w-0 aspect-square self-start flex items-center justify-center"
                  style={{
                    background: "#000",
                    border: `4px solid ${INK}`,
                    boxShadow: `inset 0 0 0 6px ${KRAFT}, inset 0 0 0 8px ${INK}`,
                  }}
                >
                  <img
                    src={selected.image}
                    alt={selected.name}
                    className="absolute inset-[6%] w-[88%] h-[88%] object-contain"
                    style={{ imageRendering: "pixelated" }}
                  />
                  {/* corner tape */}
                  <span
                    className="absolute -top-3 -left-3 w-12 h-5 -rotate-12 opacity-80"
                    style={{ background: "rgba(255,255,210,0.55)", border: "1px solid rgba(0,0,0,0.2)" }}
                  />
                  <span
                    className="absolute -bottom-3 -right-3 w-12 h-5 rotate-12 opacity-80"
                    style={{ background: "rgba(255,255,210,0.55)", border: "1px solid rgba(0,0,0,0.2)" }}
                  />
                </div>

                {/* Details */}
                <div className="min-w-0 flex flex-col gap-4" style={{ color: INK }}>
                  {selected.tags && (
                    <div className="flex flex-wrap gap-1.5">
                      {selected.tags.map((t) => (
                        <span
                          key={t}
                          className="font-scribble text-xs uppercase tracking-widest px-2 py-0.5"
                          style={{ background: INK, color: KRAFT }}
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  <p className="font-scribble text-base sm:text-lg leading-snug italic">
                    “{selected.description}”
                  </p>
                  <div>
                    <h3 className="font-marker text-2xl mb-1" style={{ color: ACCENT }}>FIELD LORE</h3>
                    <p className="font-scribble text-base leading-snug">
                      {selected.lore ?? selected.description}
                    </p>
                  </div>
                  {selected.combat && selected.combat.length > 0 && (
                    <div>
                      <h3 className="font-marker text-2xl mb-1" style={{ color: ACCENT }}>COMBAT NOTES</h3>
                      <ul className="font-scribble text-base leading-snug space-y-1">
                        {selected.combat.map((c, i) => (
                          <li key={i} className="flex gap-2">
                            <span style={{ color: ACCENT }}>✶</span>
                            <span>{c}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>, document.body
  );
}

// ---------------- WIP CHARACTER SELECTION TAB ----------------
type WipCharacter = {
  id: CharacterId;
  name: string;
  blurb: string;
  /** Small art shown on the grid card. */
  art?: string;
  /** Detailed info shown in the INFO modal. */
  howToPlay?: string;
  lore?: string;
  abilities?: { name: string; description: string }[];
  locked?: boolean;
};

const WIP_CHARACTERS: WipCharacter[] = [
  {
    id: "stick",
    name: "The Player",
    blurb: "The Original.",
    art: thePlayerArt,
    howToPlay:
      "Keep moving. The Player thrives on momentum — chain jumps and dashes to maintain speed across gaps. Tap jump for short hops over small hazards, hold for higher arcs. Use dash to cancel fall speed and slip past tight obstacles. Stay grounded only long enough to reposition.",
    lore:
      "Nobody remembers when The Player showed up. One day the world started scrolling and they were already running. No name, no backstory — just a silhouette with a death wish and perfect form. The OG. Every other character is, in some way, a reaction to them.",
    abilities: [
      { name: "Run", description: "Constant forward momentum. Speed builds the longer you stay alive without taking a hit." },
      { name: "Jump", description: "Variable-height jump. Tap for hops, hold for full arcs. Master it to thread spike gaps." },
      { name: "Dash", description: "Short horizontal burst that briefly cancels gravity. Use it to recover from misjudged jumps." },
    ],
  },
  {
    id: "green",
    name: "green",
    blurb: "green",
    art: greenMachineArt,
    howToPlay:
      "green",
    lore:
      "green",
    abilities: [
      { name: "green", description: "green" },
      { name: "green", description: "green" },
      { name: "green", description: "green" },
    ],
  },
  { id: "dasher",  name: "Blue Blur",       blurb: "Dashes faster. Thinks slower.", art: blueBlurArtAsset.url },
  { id: "shadow",  name: "Shark Gal",      blurb: "A rumor in pencil form. Hard to pin down.", art: sharkGalArtAsset.url },
  {
    id: "oldtimer",
    name: "Old Timer",
    blurb: "The very first sketch. Still got teeth.",
    art: oldTimerIconAsset.url,
    howToPlay: "Plays like the classic run — then press B to Feral Chomp: a short coil, a fast lunge and a snap that bites through enemies in front of you.",
    lore: "What if you were abandoned by your owner and your owner brought you back? That would be Old Timer. Heh, see what I did there? With the \"what if\" thing?... yeah, never mind. This guy is in like his early 20s. Back then he was an unfortunate cannibal, and he also likes old games. Smells like coal from a mine.",
    abilities: [
      { name: "Feral Chomp [B]", description: "You bite whatever's in front of you. It acts like a dash, so I would use this if your dash is on cooldown for extra speed." },
      { name: "Ink Body", description: "" },
    ],
  },
  { id: "mmguy",   name: "M&M's Guy",      blurb: "BOIII IM SO TUFF ✌️😂", art: mmguyIconAsset.url },
  { id: "x3mode",  name: "THE ALTERNATE",       blurb: "TO ACHIVE SUCH FORM, YOU MUST UNLOCK THE MARK, MANIPULATE IT'S FACE AND RE-COMPLETE YOUR GENISIS WITH YOUR NEW FOUND POWER.", art: theAlternateArtAsset.url, locked: true },
];

function CharacterSelectScreen({ onClose, onExitCovered }: { onClose: () => void; onExitCovered: () => void }) {
  useTabBgm(gachaBgm);
  const charState = useCharacter();
  const [picked, setPicked] = useState<CharacterId>(charState.selected);
  const [infoOpen, setInfoOpen] = useState(false);
  const [phase, setPhase] = useState<"entering" | "shutting" | "open" | "closing" | "returning">("entering");
  const [page, setPage] = useState<1 | 2>(characterPage(charState.selected));
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gridRef = useRef<HTMLCanvasElement | null>(null);
  const selected = WIP_CHARACTERS.find((c) => c.id === picked) ?? WIP_CHARACTERS[0];
  const isNotYet = (id: string) => id === "dasher" || id === "shadow";
  const isCharLocked = (id: string) => isNotYet(id) || !charState.unlocked[id as CharacterId];

  // Background grid that drifts upward: vertical lines hold their columns while
  // horizontal rows scroll up through them, advancing by exactly one cell per
  // wrap so the loop is seamless. Every 4th line is a stronger "major" line.
  useEffect(() => {
    if (phase !== "open" && phase !== "closing") return;
    const canvas = gridRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const style = getComputedStyle(canvas);
    const dark = `hsl(${style.getPropertyValue("--select-black").trim()})`;
    const CELL = 72;   // grid spacing, css px
    const SPEED = 36;  // upward drift, css px per second
    const MINOR = 3;   // line thickness, css px
    const MAJOR = 6;   // every 4th line is chunkier
    let W = 0, H = 0, raf = 0, last = performance.now(), total = 0;
    const resize = () => {
      W = canvas.width = canvas.clientWidth;
      H = canvas.height = canvas.clientHeight;
    };
    resize();
    window.addEventListener("resize", resize);
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      total += SPEED * dt;
      const cols = Math.ceil(W / CELL) + 1;
      // Each row keeps a fixed identity and wraps from the top edge back to the
      // bottom, so motion is continuous — no teleport when the offset wraps.
      // The cycle is a multiple of 4 cells so thick/thin assignment never flips.
      const rows = Math.ceil(H / CELL) + 2;
      const cycleRows = Math.ceil(rows / 4) * 4;
      const cycle = cycleRows * CELL;
      ctx.clearRect(0, 0, W, H);
      ctx.strokeStyle = dark;
      // Vertical columns — invariant under vertical translation, so they stay put.
      for (let c = 0; c < cols; c++) {
        const x = c * CELL + 0.5;
        ctx.lineWidth = c % 4 === 0 ? MAJOR : MINOR;
        ctx.globalAlpha = c % 4 === 0 ? 1 : 0.85;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      // Horizontal rows scroll upward through the columns, wrapping seamlessly.
      for (let k = 0; k < cycleRows; k++) {
        const y = Math.round(H - ((total + k * CELL) % cycle)) + 0.5;
        if (y < -1 || y > H + 1) continue;
        ctx.lineWidth = k % 4 === 0 ? MAJOR : MINOR;
        ctx.globalAlpha = k % 4 === 0 ? 1 : 0.85;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, [phase]);

  // Borders appear and slide closed together first; the 3-second hold only
  // begins once they are fully shut.
  useEffect(() => {
    sfx.wallShutterAppear();
    const raf = requestAnimationFrame(() => requestAnimationFrame(() => setPhase((p) => (p === "entering" ? "shutting" : p))));
    return () => cancelAnimationFrame(raf);
  }, []);
  useEffect(() => () => { if (closeTimer.current) clearTimeout(closeTimer.current); }, []);
  useEffect(() => {
    if (phase !== "shutting") return;
    // Borders finish sliding shut after SHUT_MS — close sound on impact, then
    // the hold, then the open sound as they part onto the roster.
    const shutTimer = window.setTimeout(() => sfx.wallShutterClose(), CHARACTER_SELECT_SHUT_MS);
    const timer = window.setTimeout(() => { sfx.wallShutterOpen(); setPhase("open"); }, CHARACTER_SELECT_SHUT_MS + CHARACTER_SELECT_HOLD_MS);
    return () => { window.clearTimeout(shutTimer); window.clearTimeout(timer); };
  }, [phase]);

  const handleClose = () => {
    if (phase !== "open") return;
    sfx.menuTab();
    setInfoOpen(false);
    setPhase("closing");
    closeTimer.current = setTimeout(() => {
      sfx.wallShutterCloseShort();
      onExitCovered();
      closeTimer.current = setTimeout(() => {
        sfx.wallShutterOpenShort();
        setPhase("returning");
        closeTimer.current = setTimeout(onClose, CHARACTER_SELECT_EXIT_OPEN_MS);
      }, 20);
    }, CHARACTER_SELECT_EXIT_CLOSE_MS);
  };
  const changePage = (next: 1 | 2) => {
    if (phase !== "open" || next === page) return;
    sfx.charSelectClick();
    setPage(next);
    const first = WIP_CHARACTERS.find((c) => characterPage(c.id) === next);
    if (first) setPicked(first.id);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === "Escape") { e.preventDefault(); if (infoOpen) setInfoOpen(false); else handleClose(); }
      if (!infoOpen && e.code === "ArrowLeft") changePage(1);
      if (!infoOpen && e.code === "ArrowRight") changePage(2);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, infoOpen, page]);

  const pageCharacters = WIP_CHARACTERS.filter((c) => characterPage(c.id) === page);
  // During entering/shutting only the shutters render, so the transition plays
  // over the main menu with no character select UI underneath.
  const uiVisible = phase === "open" || phase === "closing";
  return createPortal(
    <div className="character-select" data-phase={phase} role="dialog" aria-label="Character select">
      {uiVisible && <canvas ref={gridRef} className="select-grid" aria-hidden="true" />}
      {uiVisible && <Button variant="ghost" className="select-leave" onClick={handleClose} disabled={phase === "closing"} aria-label="back to menu" onMouseEnter={() => sfx.charSelectHover()}>
        <img className="select-leave-art" src={selectLeaveArt.url} alt="" draggable={false} />
        <img className="select-leave-art hover" src={selectLeaveHoverArt.url} alt="" draggable={false} aria-hidden="true" />
      </Button>}
      {uiVisible && <Button variant="ghost" className="select-page-arrow previous" aria-label="previous page" title="Actual characters" disabled={page === 1 || phase !== "open"} onMouseEnter={() => sfx.charSelectHover()} onClick={() => changePage(1)}>
        <svg viewBox="0 0 120 200" aria-hidden="true"><path d="M5 100 58 7 58 58 114 58 114 142 58 142 58 193Z" /></svg>
      </Button>}
      {uiVisible && <main className="select-stage">
        <div className="select-roster">
          <div className="select-page-label font-marker"><span>{page === 1 ? "CANONICAL CHARACTERS" : "JOKE CHARACTERS"}</span><span>PG. {page} / 2</span></div>
          <div className="select-cards">
            {pageCharacters.map((c) => {
              const locked = isCharLocked(c.id);
              return (
                <Button variant="ghost" key={c.id} className={`select-card ${isNotYet(c.id) ? "select-unavailable" : ""}`} data-character={c.id} data-locked={locked} aria-label={c.name} aria-pressed={picked === c.id} title={c.name} disabled={phase !== "open"}
                  onMouseEnter={() => sfx.charSelectHover()}
                  onClick={() => { setPicked(c.id); if (locked) { sfx.charSelectNegative(); } else { selectCharacter(c.id); sfx.charSelectClick(); } }}>
                  {c.art && <img src={c.art} alt={c.name} draggable={false} />}
                  {locked && !isNotYet(c.id) && <LockKeyhole className="select-lock-icon" aria-label="Locked" />}
                  {!c.art && <span className="select-question">?</span>}
                </Button>
              );
            })}
            {Array.from({ length: page === 2 ? 4 : 1 }, (_, i) => <div className="select-empty" aria-hidden="true" key={`empty-${page}-${i}`}><span className="font-scribble">?</span></div>)}
          </div>
          <Button variant="ghost" className="select-info-banner" aria-label={`Show info for ${selected.name}`} disabled={phase !== "open"} onMouseEnter={() => sfx.charSelectHover()} onClick={() => { sfx.charSelectClick(); setInfoOpen(true); }}>
            <img className="select-info-art" src={selectInfoArt.url} alt="" draggable={false} />
          </Button>
        </div>
      </main>}
      {uiVisible && <Button variant="ghost" className="select-page-arrow next" aria-label="next page" title="Joke characters" disabled={page === 2 || phase !== "open"} onMouseEnter={() => sfx.charSelectHover()} onClick={() => changePage(2)}>
        <svg viewBox="0 0 120 200" aria-hidden="true"><path d="M115 100 62 7 62 58 6 58 6 142 62 142 62 193Z" /></svg>
      </Button>}
      <div className="select-shutter top" aria-hidden="true" /><div className="select-shutter bottom" aria-hidden="true" />

      {/* INFO modal — character details. Click outside or press ESC to close. */}
      {infoOpen && (
        <div
          className="select-info-overlay absolute inset-0 z-[60] flex items-center justify-center p-4 sm:p-8 animate-fade-in"
          onClick={() => setInfoOpen(false)}
        >
          <div
            className="select-info-dialog relative bg-paper max-w-xl w-full p-6 sm:p-8 -rotate-1" role="dialog" aria-label={`${selected.name} info`}
            onClick={(e) => e.stopPropagation()}
          >
            <Button variant="ghost"
              type="button"
              onClick={() => setInfoOpen(false)}
              onMouseEnter={() => sfx.charSelectHover()}
              className="absolute top-2 right-2 scribble-border bg-paper px-3 py-1 font-marker text-xl text-ink hover:rotate-3 transition-transform"
              aria-label="Close info"
            >
              ✕
            </Button>
            <h2 className="font-marker text-4xl sm:text-5xl text-ink mb-2 -rotate-1">
              {selected.name}
            </h2>
            <p className="font-scribble text-lg text-ink/70 leading-snug mb-4 italic">
              {selected.id === "x3mode" && !isCharLocked(selected.id)
                ? "no description for now, its in wip, more stuff will be added to this character later."
                : selected.blurb}
            </p>
            {isCharLocked(selected.id) && (
              <p className="font-scribble text-base text-accent leading-snug mb-4 -rotate-1">
                Obtainment method not out yet
              </p>
            )}
            <div className="max-h-[60vh] overflow-y-auto pr-2 space-y-4">
              {selected.howToPlay && (
                <section>
                  <h3 className="font-marker text-2xl text-ink mb-1 rotate-1">How to Play</h3>
                  <p className="font-scribble text-base text-ink/85 leading-snug">{selected.howToPlay}</p>
                </section>
              )}
              {selected.lore && (
                <section>
                  <h3 className="font-marker text-2xl text-ink mb-1 -rotate-1">Lore</h3>
                  <p className="font-scribble text-base text-ink/85 leading-snug">{selected.lore}</p>
                </section>
              )}
              {selected.abilities && selected.abilities.length > 0 && (
                <section>
                  <h3 className="font-marker text-2xl text-ink mb-1 rotate-1">Abilities</h3>
                  <ul className="space-y-2">
                    {selected.abilities.map((a, i) => (
                      <li key={`${a.name}-${i}`} className="font-scribble text-base text-ink/85 leading-snug">
                        <span className="font-marker text-ink">{a.name}:</span> {a.description}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {!selected.howToPlay && !selected.lore && !selected.abilities && (
                <p className="font-scribble text-base text-ink/60 italic">Nothing yet.</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
    , document.body
  );
}


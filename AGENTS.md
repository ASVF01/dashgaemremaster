# Project Architecture Rules

- Evil-clone chase uses isolated pure objective/radius/route/phase rules and map data; the powered gate starts a continuous escape corridor, reseeding pursuit from the traversed route so vertical pursuit cannot tunnel through terrain.
- Evil-chase music owns synchronized native Web Audio loops and live mute/volume control; latch the chase band until outside the outermost radius, and clean up on pause, death, retry and exit so radius stems cannot layer over shared music.

- Manager's Office music uses an office-owned Web Audio lifecycle with five-bit quantization and 6 kHz sample-and-hold applied once after decoding, live settings/mute subscriptions, and a dry gain path; pause the shared soundtrack during the office and release/resume on exit so closing the console cannot restart or layer music.
- Night 5 atmosphere uses an office-owned SFX lifecycle and a pointer-transparent screen-space effect layer; this keeps storm ducking, flashlight masks and cleanup independent of the shared soundtrack, box camera and encounters.
- Office death immediately clears stage zoom and hit transforms without a transition, so every death sequence and its recovery controls stay viewport-sized.

- Active game sessions use a fixed edge-to-edge stage and a viewport-sized canvas; scale logical dimensions uniformly on small screens to preserve world proportions, while keeping menu presentation independent.
- Touch controls follow the primary coarse-pointer media query, not touch API presence or window width; ordinary gameplay camera keeps the visible world inside the level; when the view is taller than the level the camera window sits lowered (a tested fraction of the extra view hangs below the level) and ground platforms extend to the screen bottom, so fullscreen can never expose below-level void.

- Footstep artwork is captured at each step in world-space canvas runtime state and rendered behind the player; its lifetime is independent of player transforms so it never follows the sprite.
- Slide dust follows feet, then captures its anchor and clock for a detached fade.
- Bestiary uses a body portal to clear menu stacking; intrinsic dossier sizing contains notes.

- Character selection uses timed shutter phases with roster and INFO interactions gated until open; exit keeps the roster stationary, resets main-menu presentation while fully covered, and reveals it before unmounting. Presentation stays independent of saved character state.



- Playable character variants use `CharacterId` plus per-character sprite overrides; variants without gameplay branches inherit The Player mechanics to prevent physics drift.
- Character-wide action audio overrides are selected by a tested event allowlist in the shared SFX engine; leave menu, ambience, and boss sounds untouched to avoid replacing unrelated world audio.
- Continuous character friction audio is gated by tested ground, velocity and active-gameplay rules each frame and stopped on canvas cleanup, so jumps, pauses and scene changes cannot leave scraping audible.
- Distinct level environments use dedicated canvas scenery renderers while shared collisions stay data-driven in `level.ts`, keeping visuals isolated from physics.
- Boss cinematics live in boss runtime state and signal the page-level audio owner when combat begins, preventing visual and music timing drift.
- MAYHEM environmental look uses an isolated Three.js angular projection with a painting fallback and shared smoothed gaze; room-turn shading covers artwork swaps without changing encounter logic.

- Subdirectories have their own `AGENTS.md`; read it before changing files there.
- Title-screen and mode-selection presentation is isolated from existing game/settings destinations; use cropped user artwork and scoped semantic colors so menu redesigns cannot change gameplay or saved settings.
- Console Settings uses the existing shared music-mute bus and page-owned theme state, preserving saved preferences while hiding the legacy header on the menu.
- Default gameplay bindings live in one table in `keybinds.ts`; a save identical to the previous defaults is upgraded on load while any customised save is kept, so default changes reach existing players without wiping rebinds, and on-screen key hints read the live table.
- Title-screen mode buttons are full-width slices of their card artwork; the interactive overlay must cover that exact band at the slice's own aspect ratio (never a fixed button height), or the drawn START bar renders squashed.
- Before changing or recreating artwork, inspect `src/assets/sprites/` and the relevant existing asset folders. Prefer the project's/user-provided sprites over CSS approximations, bundle user-provided artwork and audio locally, and verify images load in the running app.
- Old Timer is drawn live by `oldTimerDraw.ts` (no sprites, `getSprite` returns null) with pure Feral Chomp timing in `oldTimerRules.ts`, so his look stays the original ink figure and the B move stays testable.
- Invboi visuals are chosen per character by tested `usesSaiyanAura` in `saiyanAura.ts`: classic roster keeps rainbow trail + sparkles, Old Timer and later characters get the canvas aura drawn behind the player, so new characters inherit it by default.

- Old Timer SSJ transformation timing/zoom/shake live in pure `ssjRules.ts`; its audio lifecycle is isolated in `ssjAudio.ts` and stopped on every reset/unmount so loops never leak. The powered state holds for `SSJ_DURATION` seconds and then ends through a single teardown that clears starman/i-frames, stops the aura loop and plays the power-off cue, so no path can leave the aura or cheat BGM running.
- THE HEARTBREAKER boss keeps attack/damage rules pure in `heartBoss/heartBossRules.ts` and drawing in `heartBossDraw.ts`; GameCanvas only feeds player box/parry and applies results, reusing the knight arena.
- Secret-boss unlock (beat required levels + collect per-level secret hearts) is a pure tested rule in `secretHearts.ts`; level-select previews are a self-contained low-res canvas autoplay of real level geometry, so menus never depend on GameCanvas.
- Custom Night setup lives in isolated `game/custom-night` modules with pure aggression/portrait/music-gain rules; MainMenu owns session selection, preserving campaign nights. Its audio owner starts both stems on one clock and common loop interval, switches gains only, follows shared mute/volume and disposes on exit to prevent layering.
- Custom Night number shake uses level-driven CSS variables scoped to the aggression input, keeping portraits and controls still while respecting reduced-motion and effects settings.
- Main menu rotation uses an isolated native audio-clock scheduler and shared playlist for the BGM player; schedule two full plays per track and dispose current and queued sources before game-mode audio takes over.

- Tutorial lessons use isolated real-time cinematic rules and a shared-context dual-stem audio owner; scale only gameplay time, reset lesson history each attempt and dispose both synchronized sources on soundtrack changes.

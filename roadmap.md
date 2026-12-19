# Roadmap

- [x] Add Custom Night SPHLS sub-tab, four-column scrolling roster, supplied portrait stages, 0–35 controls (neutral portraits from 6) and synchronized dual-track music; navigation, music switching and all four main threats’ portrait stages verified.
- [ ] Custom Night playable office, threat logic and modifiers await the next requested step; START remains unavailable in this menu-only step.

- [x] Extend the powered exit into a 48,000px vertical, pillar-free escape hallway; latch BFF4 until leaving every radius. All five tasks, jumping through the first exit, full hallway pursuit and final victory verified live; 25 focused tests pass.

- [x] Build “Literally just you but evil”: 30,000px vertical map without crawlspaces, five R×5 boxes, 10-second spawn-point clone, modest chase boost/effects and BFF1–4 synchronized native loops with Ogg padding excluded; 23 tests pass, all five boxes and exit completed live, mobile R taps and chase/death/pause verified.

- [x] Add Night 5 muffled storm from Task 1, music-aware ducking, textured vignette, flashlight-lit dust and subtle scanlines; 26 focused tests pass, live switch/plug/crank-to-Task-2 flow and ceiling clicks verified, office audio closes on exit, desktop and landscape-phone effects checked.

- [x] Night 5 Task 1 on the real Stevenson generator (switch + crank in its box, plug into console, rising hum); office music starts only after Task 1.
- [x] NEO-MATA test: crawl -> appears in vent (user art) -> shaking air gauge with accelerating rattles -> SHOCK swaps to shocked art with 0.5s calming horizontal shake.
- [ ] Death screen / death video for the office: on hold by request (empty air costs 25 HP for now).

- [ ] Finish Task 4 after one matched wire board, remove both table shadows, and add the supplied dry bitcrushed office soundtrack at 0.82× speed; verify the full console flow and music lifecycle.

- [x] Audit approved outstanding requests; deferred art, Night 5 brainstorming, desktop packaging and promotion remain untouched. Dust artwork already renders untinted.
- [x] Finish Settings music/theme controls, Extra Modes (Star Vanisher only), PLAY character access and outlined character shutters; live navigation and saved switches verified.
- [x] Supply an editable copy of the original startup artwork and wire FM confirm/back cues to title/menu commands; 23 focused tests pass.
- [x] Add authored post-tip night start (0.5s static, staggered text, 3.5s hold, staggered exit and office fade), with loading gate; verified Night 1 → office and removed hallway text warnings.

- [x] Apply the user-drawn title screen and PLAY mode-selection sketch; verified title, all three mode choices, settings and MAYHEM destinations at 1340×935 with local artwork interception; seven character-selection tests pass.

- [x] Rework MAYHEM POV with curved environmental head rotation and darkened room turns; verified live Night 1 looking, room changes, keyhole and tracking-grid interaction with local artwork interception; 46 MAYHEM tests pass.

- [x] Verify MAYHEM POV movement: center dead zone, bounded left/right pan, room turns, keyhole zoom, and normal pointers during panels and pause; camera tests and live Night 1 checks pass with local uploaded-art interception.

- [x] Fix bestiary header overlap and overflowing combat notes; verified contained notes at multiple widths and Close returning to menu.

- [x] Speed up slide dust, expand backward, and detach a fading tail at the last slide position; frame/anchor tests and tutorial slide-release fade check pass.

- [x] Replace slide particles with transparent attached dust in 1 → 4 → 3 → 2 order; sequencing/anchor tests pass and tutorial renders all four frames, stopping on release (local artwork interception).

- [x] Refine dust to the Stylish Sprint reference: immediate contact, one-shot frame progression, backward expansion and smooth fade; verified running and jumping in the tutorial with local dust asset interception.

- [x] Lower the camera window on tall views: less empty sky, ground rendering fills below the level, never exposing below-level void; verify in the tutorial.
- [x] Animate footstep dust with the supplied dust_kick frames and replace the jump puff with dust_jump; store uploads as assets.

- [x] Restore the pre-zoom camera framing with only a slight zoom in (flat 1.07 on ordinary levels, MAYHEM unchanged) while keeping the floor pinned to the bottom edge; verified with viewport-rule tests and a tutorial run.

- [x] Hide desktop touch controls, use ESC to leave levels, and tighten the player camera without changing movement physics; verified desktop ESC, mobile controls, floor framing, and three viewport-rule tests.

- [x] Make platformer gameplay edge-to-edge and hide the page header during runs; verified movement, exact viewport coverage at desktop/landscape sizes, and return to menu without runtime errors.

- [x] Remove run lines, reduce afterimages, and add the supplied transparent dust at world-space footstep positions; verified running in the tutorial with detached ground dust and no errors.

- [x] Clean up character-select exit: close over the unchanged roster, reset the menu while covered, and reopen onto it; verified the full exit and selection/sound tests.

- [x] Fix the character-select jagged borders to repeat seamlessly without jumping at the loop boundary.

- [x] Move green (Green Machine) to the joke-characters page; canonical page shows 4 characters plus one "?" slot.

- [x] Swap M&M's Guy's character-select icon to the newly supplied drawing (in-game sprite unchanged).
- [x] Character select background: now a grid that drifts upward (canvas; vertical columns static, horizontal rows scroll up, seamless one-cell loop). Lines are solid black and thick (3px minor, 6px every 4th); the drifting diagonal stripes are black too (8px, one 160px period per loop).
- [x] Rework character select to the supplied sketch, remove previews, add moving borders and entry/exit transitions; verify selection, paging and INFO.
- [x] Swap in supplied INFO.png banner art and Leave.png / Leave_hover.png arrow art (white keyed out of the arrows), and enlarge the leave button.

- [x] Character select: page 1 real characters, page 2 joke characters (Sir Wobble removed).

- [x] Add 25% double-charge rewards with stronger impact, boss parry audio, and the supplied fading picture; verify chance, gains, and completion cap.
- [x] Add the "I'm not gonna sugarcoat it" callout to doubled generator charges alongside the boss parry cue.

- [x] Add the supplied lower-pitched, bitcrushed generator hover sound and new Receptionist greeting/question poses.
- [x] Apply the supplied paper-giving pose when the Receptionist offers the tutorial paper.

- [x] Add Floor 2 Receptionist dialogue, tutorial comic, bag sound, shop music, free first upgrade and generator upgrades.
- [ ] Place the merchant on Floors 3–4 when those floors are supplied; replacement enemy sprites await the user's art. Existing enemies remain disabled.

- [x] Add supplied crushed generator loops, fade on opening/closing, accelerate to original speed at 50%, switch to Fury, and verify audio lifecycle.

- [x] Match the reference generator snap, add subtle looking movement to panel and flip tab, remove the table square, and layer the three supplied impact sounds.

- [x] Add office generator with Simon, three-pair memory, and 6×6 Flow Free stages.
- [x] Add dedicated storage door room and control.
- [x] Add persistent ERR_273 and ERR_104 terminal recovery flows.
- [x] Verify pause behavior, puzzle completion, terminal recovery, and build.
- [x] Replace generator completion with randomized 15%-per-puzzle rounds and a progress bar.
- [x] Randomize the generator and ERR_273 Flow Free solutions.
- [x] Verify randomized generator rounds and both Flow Free boards.
- [x] Add rain, wind, grass movement, and normal dash audio to the hotel exterior.
- [x] Add the supplied night-clear picture and sound with frozen gameplay and a synchronized fade into Floor 2; keep the completion screen after Night 2 because Floor 3 is not supplied.
- [x] Verify timing tests and the live floor transition; verify uploaded media using browser interception because local CDN requests return HTML.
- [x] Shop portrait: use the counter from the user's own doodle (not the flat drawn bar) - key the doodle, clear trapped white gaps, re-upload pointer.

- [x] Apply the supplied Receptionist shop-UI expression as the shop portrait (counter kept as drawn, white keyed out).
- [x] Shop stall portrait: keep the corner-table doodle on white (the blue-box drawing stays only in the post-bag dialogue).

- [x] Post-bag dialogue: use the newly supplied Receptionist expression (Recep_Shop_UI_Dialouge_2.png, white keyed out); shop stall keeps the counter doodle.
- [x] Make M&M's Guy playable with the supplied icon/sprite, ground-only stone scraping, voice on jumps/dashes/dive impacts and powered invboi audio.
- [x] Character icons: drop the diagonal stripe and the diagonal cut so each sprite shows exactly as supplied (only the red X and yellow lock remain).

- [x] Fix shop header overlapping (same as bestiary)
- [x] Set default bindings to Z jump / X parry / C slide-dive / V dash (older keys kept as alternates), with tested save migration and updated HUD + tutorial key hints; verified Z jumping in a live level.
- [x] Fix the unproportional START buttons: the overlay now covers each card's drawn button band at the artwork's own aspect ratio (390×60) instead of a pinned 40px height; verified undistorted text, clean edges, hover swap and level entry.
- [x] Play the supplied night-start sting when the Night card appears, and allow head movement in the room behind the card; verified the 5.3s sample starting with the card text and the room panning with the mouse while the card is up.

- [x] Add the update log to EXTRAS; verified EXTRAS lists UPDATE LOG v1.4 down to v1.0 and the Credits screen shows the glowing 695.85 total; 125 tests pass.
- [x] MAYHEM hotel interior: wood look + rugs + wood movement SFX; dash uses default SFX

- [x] Night 5 Manager's Office test room on "\": 3D box look, door/blue nope button, tip note, wire-patch terminal, medkit, shaking vent + SHOCK. Threats/boss not added (by request).
- [x] Manager's Office: edge-scroll look that holds its angle, desks as free-standing 3D layers, background cut from between desk legs, A door / G look right + terminal / hold Z flashlight, one vent jolt per crawl footstep.

- [x] Replace main menu loop with Map 1-first, two-play shuffled OST rotation; five supplied tracks play in the BGM player, accelerated preview checks verify rotation/navigation/mute/mode cleanup, and eight focused playlist tests pass.

- [x] Overhaul tutorial with an elevated course and timed circular spotlights every run; full route completed alive, nine lessons, replay, ESC exit, real synchronized music/cleanup and landscape mobile verified. All 239 tests pass.

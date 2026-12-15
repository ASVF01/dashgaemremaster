import { useEffect, useState, type CSSProperties } from 'react';
import { isBgmMuted, setBgmMuted, subscribeBgmMuted } from '@/game/bgm';
import { sfx } from '@/game/sfx';
import { useSettings } from '@/game/settings';
import { ROSTER, initialAggression, clampAggression, portraitTier, usesEcho, type Aggression, type ThreatId } from './rules';
import { portraitsFor } from './portraits';
import { useMenuMusic } from './useMenuMusic';
import './customNight.css';

// Heat follows the reference's gradual grey-to-red rise, with a clean red cap at 21+.
const numberHeat = [[0, 138, 138, 138], [5, 165, 144, 144], [10, 184, 94, 94], [15, 207, 46, 46], [20, 230, 22, 22], [21, 255, 0, 34]];
function aggressionColor(level: number) {
  const upper = numberHeat.findIndex(stop => stop[0] >= level);
  if (upper <= 0) return level >= 21 ? '#ff0022' : '#8a8a8a';
  const from = numberHeat[upper - 1], to = numberHeat[upper];
  const amount = (level - from[0]) / (to[0] - from[0]);
  return `rgb(${from.slice(1).map((channel, i) => Math.round(channel + (to[i + 1] - channel) * amount)).join(', ')})`;
}

export default function CustomNightMenu({ levels, onChange, onBack }: { levels: Aggression; onChange: (levels: Aggression) => void; onBack: () => void }) {
  const [settings] = useSettings();
  const [muted, setMuted] = useState(isBgmMuted);
  const echo = usesEcho(levels);
  const music = useMenuMusic(echo);
  useEffect(() => subscribeBgmMuted(setMuted), []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onBack(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [onBack]);
  const change = (id: ThreatId, value: number) => { sfx.menuClick(); onChange({ ...levels, [id]: clampAggression(value) }); };
  return <section className="cn-screen" aria-label="Custom Night setup">
    <div className="cn-frame">
      <header className="cn-header">
        <button onClick={onBack}>‹ BACK TO SPHLS</button>
        <h1>CUSTOM NIGHT</h1>
        <button onClick={() => setBgmMuted(!muted)} aria-label={muted ? 'Unmute music' : 'Mute music'}>{muted ? 'MUSIC OFF' : 'MUSIC ON'}</button>
      </header>
      <div className="cn-toolbar"><span>0 = OFF · MAX 35</span><button onClick={() => onChange(initialAggression())}>RESET ALL</button></div>
      <div className="cn-scroll" tabIndex={0} aria-label="Character roster">
        <div className="cn-grid">
          {ROSTER.map(character => {
            const level = levels[character.id];
            const tier = portraitTier(level);
            const portraits = portraitsFor(character.id);
            const unstable = level >= 5 && !settings.reduceShake && !settings.reducedFx;
            const shakeRise = Math.max(0, Math.min(1, (level - 5) / 30));
            const numberStyle = {
              color: aggressionColor(level),
              '--cn-shake-distance': `${1 + shakeRise * 3}px`,
              '--cn-shake-duration': `${360 - shakeRise * 180}ms`,
            } as CSSProperties;
            return <article className="cn-card" key={character.id} aria-label={character.name}>
              <div className="cn-card-row">
                <div className={`cn-portrait ${level === 0 ? 'cn-off' : ''}`}>
                  <img src={portraits[tier]} alt={`${character.name} portrait`} draggable={false} data-tier={tier} />
                </div>
                <div className="cn-stepper">
                  <button className="cn-arrow cn-up" aria-label={`Increase ${character.name} aggression`} disabled={level === 35} onClick={() => change(character.id, level + 1)} />
                  <input className={unstable ? 'cn-unstable' : undefined} style={numberStyle} type="number" inputMode="numeric" min={0} max={35} value={String(level).padStart(2, '0')} onFocus={e => e.currentTarget.select()} onChange={e => change(character.id, Number(e.target.value))} aria-label={`${character.name} aggression`} />
                  <button className="cn-arrow cn-down" aria-label={`Decrease ${character.name} aggression`} disabled={level === 0} onClick={() => change(character.id, level - 1)} />
                </div>
              </div>
              <h2>{character.name}</h2>
            </article>;
          })}
        </div>
      </div>
      <footer className="cn-footer">
        <p className={echo ? 'cn-danger' : ''} aria-live="polite">{echo ? '21+ · NO EXTRA REWARDS. JUST CHAOS.' : 'SET YOUR NIGHT.'}</p>
        <button className="cn-start" disabled aria-describedby="cn-start-note">START</button>
        <p id="cn-start-note">Office coming later — roster setup only.</p>
        <span className="cn-music-status" role="status">{music === 'error' ? 'Music could not load.' : music === 'loading' ? 'Loading music…' : echo ? 'ECHO MIX' : 'NORMAL MIX'}</span>
      </footer>
    </div>
  </section>;
}

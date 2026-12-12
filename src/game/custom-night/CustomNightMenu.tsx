import { useEffect, useState } from 'react';
import { isBgmMuted, setBgmMuted, subscribeBgmMuted } from '@/game/bgm';
import { sfx } from '@/game/sfx';
import { useSettings } from '@/game/settings';
import { ROSTER, initialAggression, clampAggression, portraitTier, usesEcho, type Aggression, type ThreatId } from './rules';
import { nicolePortraits, placeholderPortraits } from './portraits';
import { useMenuMusic } from './useMenuMusic';
import './customNight.css';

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
            const portraits = character.id === 'nicole' ? nicolePortraits : placeholderPortraits;
            return <article className="cn-card" key={character.id} aria-label={character.name}>
              <div className="cn-card-row">
                <div className={`cn-portrait ${level === 0 ? 'cn-off' : ''} ${level >= 21 && !settings.reduceShake && !settings.reducedFx ? 'cn-unstable' : ''}`}>
                  <img src={portraits[tier]} alt={`${character.name} portrait`} draggable={false} data-tier={tier} />
                </div>
                <div className="cn-stepper">
                  <button className="cn-arrow cn-up" aria-label={`Increase ${character.name} aggression`} disabled={level === 35} onClick={() => change(character.id, level + 1)} />
                  <input type="number" min={0} max={35} value={level} onChange={e => change(character.id, Number(e.target.value))} aria-label={`${character.name} aggression`} />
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

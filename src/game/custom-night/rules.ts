export const ROSTER = [
  { id: 'nicole', name: 'The Gifted Specialist / Nicole Demake' },
  { id: 'kid', name: 'NEO-KID / Billy The Kid' },
  { id: 'anb', name: 'ANYDROID-B' },
  { id: 'mata', name: 'NEO-MATA' },
  { id: 'jane', name: 'Jane Dough' },
  { id: 'arc', name: 'Faceless Entity / ARC_No. 272' },
  { id: 'generation', name: 'GENERATION / The OverSeer' },
  { id: 'tony', name: 'Tony Smith' },
  { id: 'stick', name: 'StickARG325.exe / The Unwanted Fool' },
  { id: 'louie', name: 'Louie "R" Lamar / El Ratatouille' },
  { id: 'bloatware', name: 'V1RU2_T0T@L.EXE / BLOATWARE' },
] as const;
export type ThreatId = typeof ROSTER[number]['id'];
export type Aggression = Record<ThreatId, number>;
export const initialAggression = (): Aggression => Object.fromEntries(ROSTER.map(c => [c.id, 0])) as Aggression;
export const clampAggression = (n: number) => Number.isFinite(n) ? Math.min(35, Math.max(0, Math.round(n))) : 0;
export const portraitTier = (n: number) => n <= 0 ? 0 : n <= 5 ? 1 : n <= 15 ? 2 : n <= 20 ? 3 : 4;
export const usesEcho = (levels: Aggression) => Object.values(levels).some(n => n >= 21);
export const musicGains = (echo: boolean, muted: boolean, volume: number) => {
  const gain = muted ? 0 : Math.max(0, Math.min(1, volume)) * 0.5;
  return echo ? [0, gain] : [gain, 0];
};

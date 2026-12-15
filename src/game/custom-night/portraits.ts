import type { ThreatId } from './rules';
import n0 from '@/assets/custom-night/Nicole_at_0.png.asset.json';
import n1 from '@/assets/custom-night/Nicole_at_1-5.png.asset.json';
import n2 from '@/assets/custom-night/Nicole_at_10-15.png.asset.json';
import n3 from '@/assets/custom-night/Nicole_at_16-20.png.asset.json';
import n4 from '@/assets/custom-night/Nicole_at_21_or_more.png.asset.json';
import b0 from '@/assets/custom-night/Billy_at_0.png.asset.json';
import b1 from '@/assets/custom-night/Billy_at_1-5.png.asset.json';
import b2 from '@/assets/custom-night/Billy_at_6-15.png.asset.json';
import b3 from '@/assets/custom-night/Billy_at_16_-_20.png.asset.json';
import b4 from '@/assets/custom-night/Billy_at_21_or_more.png.asset.json';
import a0 from '@/assets/custom-night/Any_at_0.png.asset.json';
import a1 from '@/assets/custom-night/Any_at_1-5.png.asset.json';
import a2 from '@/assets/custom-night/Any_at_6-15.png.asset.json';
import a3 from '@/assets/custom-night/Any_at_16_-_20.png.asset.json';
import a4 from '@/assets/custom-night/Any_at_21_or_more.png.asset.json';
import m0 from '@/assets/custom-night/Mata_at_0.png.asset.json';
import m1 from '@/assets/custom-night/Mata_at_1-5.png.asset.json';
import m2 from '@/assets/custom-night/Mata_at_6-15.png.asset.json';
import m3 from '@/assets/custom-night/Mata_at_16-20.png.asset.json';
import m4 from '@/assets/custom-night/Mata_at_21_or_more.png.asset.json';
import p0 from '@/assets/custom-night/PlaceHolder_0.png.asset.json';
import p1 from '@/assets/custom-night/PlaceHolder_1-5.png.asset.json';
import p2 from '@/assets/custom-night/PlaceHolder_10-15.png.asset.json';
import p3 from '@/assets/custom-night/PlaceHolder_16-20.png.asset.json';
import p4 from '@/assets/custom-night/PlaceHolder_21_or_more.png.asset.json';

const urls = (portraits: { url: string }[]) => portraits.map(portrait => portrait.url);
export const nicolePortraits = urls([n0, n1, n2, n3, n4]);
export const billyPortraits = urls([b0, b1, b2, b3, b4]);
export const anydroidPortraits = urls([a0, a1, a2, a3, a4]);
export const mataPortraits = urls([m0, m1, m2, m3, m4]);
export const placeholderPortraits = urls([p0, p1, p2, p3, p4]);

const portraitsByThreat: Partial<Record<ThreatId, string[]>> = {
  nicole: nicolePortraits,
  kid: billyPortraits,
  anb: anydroidPortraits,
  mata: mataPortraits,
};

export const portraitsFor = (id: ThreatId) => portraitsByThreat[id] ?? placeholderPortraits;

// Time of day: a looping set of colour keys (dawn → day → golden hour → dusk → night)
// that the sky, fog and lights blend between. Pure data + maths, no rendering.

import { Color } from 'three';

export interface AtmosphereKey {
  t: number; // 0..1 position in the day
  top: number; // sky overhead
  horizon: number; // sky at the horizon
  haze: number; // valley mist below the horizon = fog colour
  sun: number; // sun (or moon) light colour
  sunPower: number;
  hemiSky: number;
  hemiGround: number;
  hemiPower: number;
  elevDeg: number; // sun / moon height
  azimDeg: number; // 0 = straight down the course (−Z), positive = to the right
  stars: number; // 0..1
  glow: number; // strength of the sun glow in the sky
}

// The sun stays ahead of the rider (backlit slopes, long shadows toward the camera).
const KEYS: AtmosphereKey[] = [
  { t: 0.0, top: 0x4a6fc0, horizon: 0xffc9a8, haze: 0xf1d6cf, sun: 0xffd9b0, sunPower: 2.0, hemiSky: 0xc4d6ff, hemiGround: 0x8f9fc4, hemiPower: 1.15, elevDeg: 24, azimDeg: -42, stars: 0, glow: 1.0 },
  { t: 0.22, top: 0x2f7fe0, horizon: 0xcfe6fa, haze: 0xdcebf8, sun: 0xfff6e6, sunPower: 2.3, hemiSky: 0xcfe3ff, hemiGround: 0x8fa6cc, hemiPower: 1.25, elevDeg: 52, azimDeg: -20, stars: 0, glow: 0.55 },
  { t: 0.45, top: 0x3b72cc, horizon: 0xffd9a0, haze: 0xf6dcc0, sun: 0xffdca6, sunPower: 2.2, hemiSky: 0xd5def5, hemiGround: 0x9aa3c6, hemiPower: 1.2, elevDeg: 34, azimDeg: 24, stars: 0, glow: 0.9 },
  { t: 0.58, top: 0x3d3f8f, horizon: 0xffa878, haze: 0xe6b9b0, sun: 0xffc095, sunPower: 1.7, hemiSky: 0xc4b9ea, hemiGround: 0x857fae, hemiPower: 1.15, elevDeg: 22, azimDeg: 40, stars: 0.1, glow: 0.8 },
  { t: 0.68, top: 0x1b1d55, horizon: 0xc56a8c, haze: 0x8d6f9f, sun: 0xd99ab0, sunPower: 1.2, hemiSky: 0x8f8fd6, hemiGround: 0x54548a, hemiPower: 1.0, elevDeg: 22, azimDeg: 46, stars: 0.6, glow: 0.8 },
  { t: 0.76, top: 0x070b24, horizon: 0x27407a, haze: 0x2c477d, sun: 0xa9c4ff, sunPower: 1.15, hemiSky: 0x6f8fe0, hemiGround: 0x2f4380, hemiPower: 0.95, elevDeg: 40, azimDeg: -28, stars: 1, glow: 0.5 },
  { t: 0.92, top: 0x070b24, horizon: 0x27407a, haze: 0x2c477d, sun: 0xa9c4ff, sunPower: 1.15, hemiSky: 0x6f8fe0, hemiGround: 0x2f4380, hemiPower: 0.95, elevDeg: 40, azimDeg: -28, stars: 1, glow: 0.5 },
];

export interface Atmosphere {
  top: Color;
  horizon: Color;
  haze: Color;
  sun: Color;
  sunPower: number;
  hemiSky: Color;
  hemiGround: Color;
  hemiPower: number;
  /** Unit vector from the scene toward the sun or moon. */
  sunDir: { x: number; y: number; z: number };
  stars: number;
  glow: number;
  night: number; // 0 day .. 1 night (the light is the moon)
}

export function createAtmosphere(): Atmosphere {
  return {
    top: new Color(),
    horizon: new Color(),
    haze: new Color(),
    sun: new Color(),
    sunPower: 1,
    hemiSky: new Color(),
    hemiGround: new Color(),
    hemiPower: 1,
    sunDir: { x: 0, y: 1, z: 0 },
    stars: 0,
    glow: 0,
    night: 0,
  };
}

const a = new Color();
const b = new Color();
const mixHex = (out: Color, h0: number, h1: number, k: number) => out.copy(a.setHex(h0)).lerp(b.setHex(h1), k);
const DEG = Math.PI / 180;

/** Fill `out` with the atmosphere at time of day `t` (any number; it wraps at 1). */
export function sampleAtmosphere(t: number, out: Atmosphere): Atmosphere {
  t = t - Math.floor(t);
  let i = KEYS.length - 1;
  for (let k = 0; k < KEYS.length; k++) if (KEYS[k].t <= t) i = k;
  const k0 = KEYS[i];
  const k1 = KEYS[(i + 1) % KEYS.length];
  const span = (k1.t - k0.t + 1) % 1 || 1;
  const u = ((t - k0.t + 1) % 1) / span;
  const s = u * u * (3 - 2 * u);
  const num = (x: number, y: number) => x + (y - x) * s;
  mixHex(out.top, k0.top, k1.top, s);
  mixHex(out.horizon, k0.horizon, k1.horizon, s);
  mixHex(out.haze, k0.haze, k1.haze, s);
  mixHex(out.sun, k0.sun, k1.sun, s);
  mixHex(out.hemiSky, k0.hemiSky, k1.hemiSky, s);
  mixHex(out.hemiGround, k0.hemiGround, k1.hemiGround, s);
  out.sunPower = num(k0.sunPower, k1.sunPower);
  out.hemiPower = num(k0.hemiPower, k1.hemiPower);
  out.stars = num(k0.stars, k1.stars);
  out.glow = num(k0.glow, k1.glow);
  out.night = out.stars;
  const elev = num(k0.elevDeg, k1.elevDeg) * DEG;
  const azim = num(k0.azimDeg, k1.azimDeg) * DEG;
  out.sunDir.x = Math.sin(azim) * Math.cos(elev);
  out.sunDir.y = Math.sin(elev);
  out.sunDir.z = -Math.cos(azim) * Math.cos(elev);
  return out;
}

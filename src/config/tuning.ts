// Every gameplay number lives here, grouped and typed.
// The debug panel mirrors this object, edits it live, and can copy it as JSON.

export const tuning = {
  world: {
    seed: 1337,
    slopeDeg: 21, // base fall-line slope
    valleyHalfWidth: 55, // m, flat-ish riding corridor half width
    wallHeight: 70, // m, how high the valley sides rise
    wallSteepness: 1.6, // >1 = steeper side walls
    spineAmplitude: 90, // m, how far the course winds left/right
    spineWavelength: 520, // m
    rollAmplitude: 3.2, // m, macro rolls along the course (crests to jump off)
    rollWavelength: 95, // m
    bumpAmplitude: 1.1, // m, small noise
    viewDistance: 420, // m ahead
    chunkSize: 64, // m
    chunkSegments: 32,
  },
  props: {
    treesPerChunk: 28,
    rocksPerChunk: 8,
    clearLineHalfWidth: 16, // m kept free around the spine
    treeRadius: 1.1, // collider radius
    rockRadius: 1.4,
  },
  riding: {
    gravity: 9.81,
    friction: { groomed: 0.045, powder: 0.11, ice: 0.02 },
    grip: { groomed: 7.5, powder: 5.0, ice: 2.2 }, // how fast sideways slip is removed (1/s)
    carveEfficiency: 0.86, // share of removed sideways speed that turns into forward speed
    drag: 0.0105, // air drag k in a = k v²
    tuckDrag: 0.0047,
    turnRate: 2.6, // rad/s the board turns toward the wanted carve angle (low speed)
    maxCarveDeg: 62, // max steering: biggest carve angle away from straight down the course
    highSpeedTurnFactor: 0.55, // turn rate multiplier at 25 m/s
    steerResponse: 14, // how fast actual steer follows input (1/s) – ~0.25 s full carve
    snapTolerance: 0.06, // m, max gap still treated as ground contact
    ollieMinHeight: 0.8,
    ollieMaxHeight: 1.8,
    chargeTime: 0.6, // s to full ollie charge
    airTurnRate: 1.1, // rad/s air steering
    airMaxAngleDeg: 25, // max board angle away from the flight direction (keeps landings clean)
    minSpeedForGrip: 3.0, // below this the board swings toward the fall line
    respawnSpeed: 12, // m/s after a crash
  },
  landing: {
    maxAngleDeg: 35, // board vs velocity (switch allowed)
    maxImpact: { groomed: 13, powder: 18, ice: 10 }, // m/s into the slope
    squashPerImpact: 0.045,
  },
  crash: {
    tumbleTime: 1.2,
    tumbleDrag: 2.5,
    safePointInterval: 0.8, // s between saved safe points
  },
  camera: {
    distance: 6.2,
    height: 2.4,
    fovMin: 60,
    fovMax: 82,
    fovSpeedMax: 26, // m/s at which FOV is max
    stiffness: 9, // spring follow (1/s)
    lookAhead: 0.35, // s of velocity to look ahead
    closeAtSpeed: 0.8, // distance multiplier at top speed
    minClearance: 1.4,
  },
  fx: {
    sprayRate: 220, // particles/s at full carve and speed
    landingPuff: 50,
  },
  audio: {
    master: 0.8,
    wind: 0.55,
    scrape: 0.35,
  },
  time: {
    slowMo: 1, // global time scale (debug)
  },
};

export type Tuning = typeof tuning;
export type Surface = 'groomed' | 'powder' | 'ice' | 'rock';

/** Deep-merge plain JSON (e.g. pasted "Copy settings") into the tuning object. */
export function applyTuning(target: Record<string, unknown>, patch: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(patch)) {
    const current = target[key];
    if (current && typeof current === 'object' && value && typeof value === 'object') {
      applyTuning(current as Record<string, unknown>, value as Record<string, unknown>);
    } else if (typeof current === typeof value) {
      target[key] = value;
    }
  }
}

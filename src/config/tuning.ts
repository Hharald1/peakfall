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
    steerCurve: 1.6, // >1 = progressive: small drags turn gently, only big drags turn hard
    steerEase: 6, // 1/s how softly the board settles on its angle (higher = snappier)
    carveThreshold: 0.72, // stick deflection (0..1) where a real carve starts (deep lean, hand in the snow, boost)
    highSpeedTurnFactor: 0.55, // turn rate multiplier at 25 m/s
    steerResponse: 14, // how fast actual steer follows input (1/s) – ~0.25 s full carve
    snapTolerance: 0.06, // m, max gap still treated as ground contact
    ollieMinHeight: 0.8,
    ollieMaxHeight: 1.8,
    chargeTime: 0.6, // s to full ollie charge
    airTurnRate: 1.1, // rad/s air steering
    airMaxAngleDeg: 25, // max board angle away from the flight direction (keeps landings clean)
    lightLeanDeg: 14, // bank for small stick moves (gentle turns)
    maxLeanDeg: 52, // bank at full lock: a deep carve (visual)
    leanSmoothTime: 0.18, // s for the bank to follow the stick (higher = softer, flowier edge changes)
    minSpeedForGrip: 3.0, // below this the board swings toward the fall line
    respawnSpeed: 12, // m/s after a crash
  },
  boost: {
    minCarveDeg: 30, // hold the board at least this far across the course to charge
    minSpeed: 8, // m/s
    levelTimes: [0.7, 1.5, 2.4], // s of held carve for boost level 1 / 2 / 3
    speeds: [3.5, 6, 9], // m/s gained per level when you switch edge or straighten out
    time: 0.6, // s the boost pushes
  },
  landing: {
    maxAngleDeg: 35, // board vs velocity (switch allowed)
    maxImpact: { groomed: 13, powder: 18, ice: 10 }, // m/s into the slope
    squashPerImpact: 0.045,
  },
  cliffs: {
    spacing: 520, // m between cliff bands (average)
    firstAt: 260, // m from the start to the first cliff
    minDrop: 40, // m total drop (wall + landing slope)
    maxDrop: 110,
    wallShare: 0.55, // share of the drop that is the near-vertical wall
    wallLength: 5, // m horizontal length of the wall (near vertical)
    landingSlopeFactor: 1.2, // landing slope length = factor × drop (≈37°)
    runoutFactor: 3, // flatter run-out length = factor × drop
    runoutFlatten: 0.2, // how much flatter the run-out is than the base slope
    canyonNarrowing: 0.45, // valley half-width multiplier below the cliff (canyon)
  },
  wingsuit: {
    minClearance: 12, // m of air under you before WINGS can open
    gammaMinDeg: -60, // steepest dive
    gammaMaxDeg: 8, // max pull-up
    gammaGlideDeg: -18.4, // neutral glide path (≈ 3:1)
    drag: 0.00153, // k in ds/dt = −g sinγ − k s² (best glide ≈ 160 km/h)
    tuckDrag: 0.0009, // arms in: dive faster
    tuckGammaBiasDeg: -14,
    pitchResponse: 1.6, // how fast γ follows the target (1/s at reference speed)
    refSpeed: 45, // m/s
    maxBankDeg: 55,
    bankResponse: 4,
    stallSpeed: 19.4, // m/s (70 km/h)
    stallTumbleTime: 0.8, // s of pulling up while stalled before you tumble
    minSpeed: 14,
    maxSpeed: 62, // m/s (≈ 220 km/h)
    deploySlowMo: 0.35,
    deploySlowMoTime: 0.6,
    barrelRollTime: 0.6,
  },
  proximity: {
    range: 20, // m ray length
    close: 15,
    tight: 7,
    insane: 3,
    warnTime: 1.2, // s to impact before the red warning
  },
  flare: {
    showMarkerBelow: 25, // m above ground
    duration: 0.9, // s the flare acts
    normalDamping: 5.5, // 1/s: how fast the flare kills speed into the slope
    settleSpeed: 1.5, // m/s: soft sink toward the snow while flaring
    speedLoss: 0.12, // share of speed lost by a full flare
    perfectNormal: 4, // m/s into the slope
    perfectAngleDeg: 12,
    cleanNormal: 8,
    cleanAngleDeg: 24,
    sketchyNormal: 12,
    sketchyAngleDeg: 35,
    powderBonus: 1.3, // thresholds × this on powder
    hardPenalty: 0.75, // thresholds × this on ice/rock
    perfectBoost: 1.1, // speed × this after a PERFECT flare
    perfectSlowMo: 0.35,
    perfectSlowMoTime: 0.6,
  },
  tricks: {
    spinRate: 600, // °/s at full speed
    spinEase: 0.07, // s to wind a spin up to full speed (and to slow it down at the end)
    flipTime: 0.7, // s per flip (wind-up included)
    flipEase: 0.1, // s to wind a flip up to full speed
    spinLandTolerance: 35, // ° off a 180 step still lands
    flipLandTolerance: 45, // ° off upright still lands
    grabMinHold: 0.12, // s before a hold in the air counts as a grab
    grabDragPx: 28, // thumb drag that picks a grab direction
    airPointsAfter: 1.2, // s of air before plain air scores ("BIG AIR")
    airPointsPerSecond: 120,
  },
  rails: {
    height: 0.7, // m above the snow
    length: 14,
    mountRadius: 1.1, // m sideways from the rail that still snaps on (generous)
    friction: 0.03,
    drift: 1.6, // how fast you lose balance
    instability: 2.2, // the further off, the faster you fall
    control: 3.4, // how strongly steering fixes balance
    popHeight: 1.0,
  },
  kickers: {
    spacing: 120, // m between possible features
    height: 2.3, // m lip height
    length: 9, // m ramp length
    halfWidth: 4.5,
  },
  score: {
    flip: 600,
    grab: 150,
    tweakAfter: 0.3, // s
    tweakPerSecond: 250,
    tweakMax: 300,
    switchBonus: 0.2,
    rail: 100, // per second
    press: 50, // per second
    proximity: 100, // per second × tier multiplier
    perfectFlare: 1000,
    comboTime: 2.5, // s of plain riding before the pot is banked
    repeatDecay: [0.5, 0.25, 0.1],
  },
  crash: {
    tumbleTime: 1.2,
    tumbleDrag: 2.5,
    safePointInterval: 0.8, // s between saved safe points
  },
  flightCamera: {
    distance: 7,
    height: 1.8,
    maxRollDeg: 15,
    fovMax: 88,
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

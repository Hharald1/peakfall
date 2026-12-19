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
    friction: { groomed: 0.045, powder: 0.11, ice: 0.02 }, // gliding along the board
    drag: 0.0084, // air drag k in a = k v² (top speed ≈ 78 km/h standing on the base slope)
    tuckDrag: 0.0039, // (≈ 110 km/h in a tuck)
    turnRate: 2.6, // rad/s the board turns toward the wanted carve angle (low speed)
    maxCarveDeg: 62, // max steering: biggest carve angle away from straight down the course
    steerCurve: 1.6, // >1 = progressive: small drags turn gently, only big drags turn hard
    steerEase: 6, // 1/s how softly the board settles on its angle (higher = snappier)
    turnAccel: 40, // rad/s² how quickly the board starts and stops turning (no instant swings)
    carveThreshold: 0.72, // stick deflection (0..1) where a real carve starts (deep lean, hand in the snow, board bends)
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
    skateBelow: 3.5, // m/s: slower than this (and not braking) he pushes himself along the course
    skateAccel: 4.5, // m/s² of that push at a standstill
  },
  carving: {
    // Real carving: the edge holds the turn without costing speed; a board that slides
    // sideways (a skid) scrapes speed away. See src/player/edge.ts.
    minRadius: 3.5, // m, tightest arc the board can carve (its sidecut on a high edge)
    grip: { groomed: 2.2, powder: 1.6, ice: 0.8 }, // g the edge holds: how sharp you can carve at speed
    slipDeg: 3, // steering hard, the board may lead its path by this much (a touch of skid, a little speed lost)
    scrape: { groomed: 0.75, powder: 1.0, ice: 0.3 }, // g a board sliding right across scrapes (the brake)
    skidAngleDeg: 35, // board this far across its path = sliding, not carving
    flexTime: 0.9, // s of hard carving to bend the board fully
    flexLoad: 1.2, // g of edge load that bends the board at full rate
    flexRelax: 0.5, // s for the bend to fade once you stop carving
    minFlex: 0.3, // bend needed for a rebound at the edge change
    reboundSpeed: 1.0, // m/s kick into the next turn after a full bend
    reboundTime: 0.25, // s the rebound pushes
    reboundMinSpeed: 6, // m/s
  },
  brake: {
    // Pull the left stick back: the board swings across and skids on its edge ("kasa").
    deadZone: 0.25, // how far back (0..1) before braking starts
    angleDeg: 80, // board this far across its path while braking
    turnRate: 4.5, // rad/s the board swings across
    light: 0.5, // edge pressure just past the dead zone (× carving.scrape)
    hard: 1.4, // edge pressure with the stick all the way back
    leanDeg: 30, // lean into the hill at full brake (visual)
  },
  kick: {
    // Push the left stick forward: he pumps and pushes himself along (the opposite of the brake).
    deadZone: 0.3, // how far forward (0..1) before he starts pushing
    accel: 5.5, // m/s² at a standstill with the stick all the way forward
    maxSpeed: 15, // m/s (54 km/h): the push fades out to nothing at this speed
    rhythm: 1.5, // pushes per second
  },
  butter: {
    // Press on the nose or tail (right thumb held and dragged) and steer: the board spins flat on the snow.
    spinRate: 6.5, // rad/s at full stick (a 360 in about a second)
    spinAccel: 40, // rad/s²
    deadZone: 0.25, // stick deflection before the board starts to spin
    settle: 9, // 1/s how quickly the board swings back in line when you let go
    liftDeg: 19, // how far the other end of the board lifts off the snow (visual)
  },
  landing: {
    maxAngleDeg: 35, // board vs velocity (switch allowed)
    maxImpact: { groomed: 15, powder: 20, ice: 12 }, // m/s into the slope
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
    autoTime: 0.45, // s before touchdown the suit flares by itself if you haven't (0 = never). A flare of your own can be PERFECT, the automatic one at best CLEAN
    duration: 0.9, // s the flare acts
    normalDamping: 8, // 1/s: how fast the flare kills speed into the slope
    settleSpeed: 1.5, // m/s: soft sink toward the snow while flaring
    sinkPerMeter: 0.7, // extra sink (m/s) per metre of height while flaring: no floating if you flare high
    standUpAt: 0.9, // s before touchdown he swings out of the flying pose into his snowboard stance
    standUpBelow: 12, // m: only this close to the snow
    standUpTime: 0.16, // s (smoothing) that swing takes
    lookAhead: 0.3, // s ahead along the flight where the flare reads the ground
    speedLoss: 0.12, // share of speed lost by a full flare
    perfectNormal: 4, // m/s into the slope
    perfectAngleDeg: 12,
    cleanNormal: 8,
    cleanAngleDeg: 32,
    sketchyNormal: 12,
    sketchyAngleDeg: 55,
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
    butter: 250, // per half turn of a butter spin
    proximity: 100, // per second × tier multiplier
    perfectFlare: 1000,
    comboTime: 2.5, // s of plain riding before the pot is banked
    repeatDecay: [0.5, 0.25, 0.1],
  },
  crash: {
    tumbleTime: 1.7, // s of ragdoll before he's back on his feet
    tumbleDrag: 2.0,
    rollPart: 0.78, // share of the tumble he rolls; the rest he lies in the snow
    bounce: 0.22, // m he bounces off the snow per roll
    safePointInterval: 0.8, // s between saved safe points
  },
  flightCamera: {
    distance: 4.6,
    height: 2.6, // high enough to look down on the open wings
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
    snowfall: 1, // 0 = clear air, 1 = light snow drifting past
    trackLength: 90, // m of board track left in the snow behind the rider (0 = none)
  },
  sky: {
    dayLength: 300, // s for a whole day: dawn → day → sunset → night → dawn (0 = time stands still)
    startTime: 0.08, // time of day at the start of a run: 0 dawn, 0.22 midday, 0.45 golden hour, 0.6 sunset, 0.8 night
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

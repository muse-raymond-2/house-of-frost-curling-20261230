// constants.js — sheet geometry, team identities and tuning shared by every module.
// The game world uses the 1280x720 design canvas as its coordinate space, so a
// position in physics is the same position the renderer draws. That keeps the
// AI's simulated shots and the player's predicted line honest: they run the
// exact code the live stone runs.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.VIEW = { width: 1280, height: 720 };

// The sheet: delivery hack at the left, house at the right. Distances are
// compressed compared with a real 45 m sheet (a true-scale sheet would be a
// thin ribbon on a landscape screen), but the proportions that matter for
// play — guard zone depth, house size against stone size, hog-line distance —
// are kept close to the real game.
HOF.SHEET = {
  x: 24, y: 84, w: 1024, h: 528,          // ice rectangle including boards margin
  cy: 348,                                 // centre line y
  hackX: 108,                              // delivery hack
  hogNearX: 252,                           // near hog line
  hogFarX: 688,                            // far hog line (must be crossed)
  teeX: 880,                               // house centre / tee line
  backX: 1002,                             // back line
  houseR: 98,                              // outer ring (12-foot) radius
  ringR: [98, 64, 32],                     // blue, white gap, red ring radii
  buttonR: 12,
  stoneR: 17,
};

HOF.TEAMS = {
  ruby: {
    id: 'ruby', name: 'RUBY', fullName: 'Ruby Reindeer',
    handle: '#d7263d', handleDark: '#9c1626', soft: '#f6c9cf', text: '#ffffff',
  },
  amber: {
    id: 'amber', name: 'AMBER', fullName: 'Amber Lynx',
    handle: '#f2a007', handleDark: '#b97700', soft: '#fbe3ae', text: '#2a1c00',
  },
};
HOF.TEAM_IDS = ['ruby', 'amber'];
HOF.otherTeam = function otherTeam(team) { return team === 'ruby' ? 'amber' : 'ruby'; };

// Physics tuning, in pixels and seconds. Friction is a constant deceleration
// (a curling stone's running band on pebbled ice is close to Coulomb), curl is
// a lateral acceleration that grows as the stone slows, which is why a draw
// bends most in its last metres.
HOF.TUNING = {
  friction: 58,          // px/s^2 deceleration on unswept ice
  sweepFriction: 0.88,   // friction multiplier while sweeping ahead of the stone
  sweepCurl: 0.45,       // curl multiplier while sweeping (sweeping holds the line)
  curlAccel: 12,         // peak lateral acceleration, px/s^2, at walking pace
  restitution: 0.93,     // stone-on-stone elasticity
  stopSpeed: 5,          // below this a stone is at rest
  stonesPerEnd: 8,
  endsPerMatch: 6,
};

// Weight (the power control) maps non-linearly to launch speed so the narrow
// guard/draw band gets a generous slice of the meter, while takeout weight
// still lives at the top. speedForWeight(0.42) is a button draw.
HOF.speedForWeight = function speedForWeight(weight) {
  var w = Math.max(0, Math.min(1, weight));
  return 210 + 300 * Math.pow(w, 1.35);
};
HOF.weightForSpeed = function weightForSpeed(speed) {
  var t = Math.max(0, Math.min(1, (speed - 210) / 300));
  return Math.pow(t, 1 / 1.35);
};

// Named weight zones shown on the meter, by launch speed. The boundaries come
// from stopping distances on this sheet: a guard must cross the far hog line
// and stop in front of the house, a draw stops in the house, hit weight moves
// stones, takeout weight removes them and rolls away.
HOF.WEIGHT_ZONES = [
  { name: 'TAKEOUT', min: 395, max: 520, color: '#d7263d' },
  { name: 'HIT', min: 322, max: 395, color: '#ef7d1a' },
  { name: 'DRAW', min: 288, max: 322, color: '#2e9e5b' },
  { name: 'GUARD', min: 262, max: 288, color: '#2f6fb2' },
  { name: 'SHORT', min: 200, max: 262, color: '#7d8a94' },
];
HOF.zoneForSpeed = function zoneForSpeed(speed) {
  for (var i = 0; i < HOF.WEIGHT_ZONES.length; i++) {
    var z = HOF.WEIGHT_ZONES[i];
    if (speed >= z.min && speed < z.max) return z;
  }
  return HOF.WEIGHT_ZONES[HOF.WEIGHT_ZONES.length - 1];
};

// Small deterministic RNG (mulberry32) so demo scenes and tests are stable,
// while live games seed it from the clock.
HOF.makeRng = function makeRng(seed) {
  var a = seed >>> 0;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};
HOF.clamp = function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); };
HOF.lerp = function lerp(a, b, t) { return a + (b - a) * t; };

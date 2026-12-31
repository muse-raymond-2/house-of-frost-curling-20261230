// demo.js — deterministic showcase scenes reached by URL hash
// (#demo=cover, #demo=aim, #demo=sweep, #demo=summary, plus #demo=levels and
// #demo=challenge). Each scene builds a genuine game state through the same
// code the game plays with and freezes it, so screenshots are real renders
// of real states — menu, curlers, house cam, brush and scoreboard are the
// game's own drawing.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Demo = (function buildDemo() {
  var S = HOF.SHEET;
  var P = HOF.Physics;
  var M = HOF.Match;

  function place(G, team, x, y, angle) {
    var stone = P.createStone(team, x, y);
    stone.angle = angle || 0.4;
    G.match.stones.push(stone);
    return stone;
  }

  // A believable mid-match scoreboard: ends 1-3 played, Ruby up 5-4 in the
  // fourth with Amber holding hammer.
  function setMatchSituation(G, end, thrownRuby, thrownAmber) {
    var match = G.match;
    match.scores = { ruby: [2, 0, 3], amber: [0, 3, 1] };
    match.end = end;
    match.hammer = 'amber';
    match.thrown = { ruby: thrownRuby, amber: thrownAmber };
    G.screen = 'game';
    G.demoFrozen = true;
  }

  // Brush trail marks along a swept path, as the live game would have laid
  // them: a polished streak with the brush working across it.
  function layBrushTrail(G, fromX, toX, centreY, bend) {
    G.brushTrail = [];
    var steps = 26;
    for (var i = 0; i < steps; i++) {
      var t = i / (steps - 1);
      var x = HOF.lerp(fromX, toX, t);
      var y = centreY + Math.sin(t * Math.PI * 5) * 20 + bend * t * t;
      G.brushTrail.push({ x: x, y: y, age: (1 - t) * 1.9, tilt: Math.cos(t * Math.PI * 5) * 0.35 });
    }
  }

  function houseStones(G) {
    // A contested house: Ruby counting one on the button, Amber close,
    // guards standing in front for both teams.
    place(G, 'ruby', S.teeX - 14, S.cy - 10, 0.7);
    place(G, 'amber', S.teeX + 34, S.cy + 30, -0.5);
    place(G, 'ruby', S.teeX - 58, S.cy + 44, 1.9);
    place(G, 'amber', S.teeX + 8, S.cy - 62, 2.6);
    place(G, 'ruby', S.hogFarX + 54, S.cy - 6, 0.2);       // centre guard
    place(G, 'amber', S.hogFarX + 96, S.cy + 84, -1.1);    // corner guard
  }

  // The cover is the title menu itself, over a contested house: mascots,
  // mode select and the challenge ladder, exactly as a player first sees it.
  function coverScene(G) {
    G.actions.goToTitle();
    G.match.stones = [];
    G.brushTrail = [];
    houseStones(G);
    G.screen = 'title';
    G.phase = 'aim';
    G.demoFrozen = true;
    G.hoverId = 'start-challenge';
    G.challenge.stars = {
      'first-draw': 3, 'behind-the-guard': 2, 'clean-takeout': 3, 'freeze-frame': 1,
    };
    G.message = 'Welcome to the Aurora Rink. Pick a mode to begin.';
  }

  function levelsScene(G) {
    coverScene(G);
    G.screen = 'levels';
    G.hoverId = 'level-4';
    G.message = 'Draw to the Button: eight set pieces, three stars each. Pick a level.';
  }

  // A challenge level mid-aim: guard-and-draw, gold target rings on Amber.
  function challengeScene(G) {
    G.actions.startChallenge(4);
    G.demoFrozen = true;
    G.demoAim = true;
    G.curlDir = -1;
    G.weight = HOF.weightForSpeed(276);
    var bend = P.expectedCurl(276, -1);
    G.aimAngle = Math.atan2(-58 - bend * 0.92, 742 - S.hackX);
    G.aimTarget = { x: 742, y: S.cy - 58 };
    G.actions.updatePrediction();
    G.shotLabel = 'RUBY · GUARD weight';
    G.challenge.stars = {
      'first-draw': 3, 'behind-the-guard': 2, 'clean-takeout': 3, 'freeze-frame': 1,
    };
  }

  function aimScene(G) {
    setMatchSituation(G, 4, 4, 4);
    houseStones(G);
    G.match.stones[4].y = S.cy - 72; // guard stands corner-side; the draw line is open
    G.phase = 'aim';
    G.curlDir = 1;
    G.weight = HOF.weightForSpeed(302);
    // Aim off against the bend, target on the button.
    var bend = P.expectedCurl(302, 1);
    G.aimAngle = Math.atan2(-bend * 0.92, S.teeX - S.hackX);
    G.aimTarget = { x: S.teeX, y: S.cy };
    G.demoAim = true;
    G.actions.updatePrediction();
    G.shotLabel = 'RUBY · DRAW weight';
    G.message = 'Ruby to throw: aim off for the bend, draw weight, sweep it home.';
  }

  function sweepScene(G) {
    setMatchSituation(G, 5, 8, 7);
    G.match.scores = { ruby: [2, 0, 3, 0], amber: [0, 3, 1, 2] };
    // A crowded house late in the end, Amber's stone arriving with sweepers.
    place(G, 'amber', S.teeX - 8, S.cy + 6, 0.9);
    place(G, 'ruby', S.teeX + 26, S.cy - 24, -0.8);
    place(G, 'ruby', S.teeX - 44, S.cy - 38, 2.2);
    place(G, 'amber', S.teeX + 52, S.cy + 40, 1.4);
    place(G, 'ruby', S.teeX - 70, S.cy + 30, 0.1);
    place(G, 'amber', S.hogFarX + 50, S.cy - 56, -0.3);
    place(G, 'ruby', S.hogFarX + 104, S.cy - 78, 1.1);
    var stone = place(G, 'amber', 706, S.cy + 52, 0.6);
    stone.delivered = true;
    stone.vx = 150; stone.vy = -18; stone.curlDir = -1; stone.spin = -1.1;
    G.phase = 'sliding';
    G.sweeping = true;
    G.activeStoneId = stone.id;
    G.brush = { x: 752, y: S.cy + 34, tilt: -0.35 };
    layBrushTrail(G, 430, 762, S.cy + 44, -14);
    G.stoneTrail = [];
    for (var i = 0; i <= 16; i++) {
      var t = i / 16;
      G.stoneTrail.push({ x: HOF.lerp(170, 718, t), y: S.cy + 92 - 44 * t * t });
    }
    G.shotLabel = 'AMBER · Freeze';
    G.message = 'Amber counting one, Ruby close behind. Hard sweeping on the freeze…';
    G.callout = { text: 'HARD! HARD!', color: '#ffd34d', at: 900 };
    G.lastStoneDrama = false;
  }

  // The championship moment: Ruby steal two in the last end to win 8—6,
  // confetti falling over the trophy celebration.
  function summaryScene(G) {
    setMatchSituation(G, 6, 8, 8);
    G.match.scores = { ruby: [2, 0, 3, 0, 1, 2], amber: [0, 3, 1, 2, 0, 0] };
    G.match.hammer = 'amber';
    G.match.finished = true;
    G.match.winner = 'ruby';
    G.match.lastEndResult = {
      end: 6, team: 'ruby', points: 2, blank: false, countingIds: [],
      totals: { ruby: 8, amber: 6 },
    };
    place(G, 'ruby', S.teeX - 12, S.cy - 8, 0.7);
    place(G, 'ruby', S.teeX + 30, S.cy + 34, 1.8);
    place(G, 'amber', S.teeX + 58, S.cy - 40, -0.6);
    place(G, 'amber', S.hogFarX + 56, S.cy + 10, 0.3);
    G.phase = 'matchEnd';
    G.message = 'Ruby steal two in the final end and take the match 8—6.';
    G.shotLabel = '';
  }

  function setup(G, name) {
    G.match = M.createMatch('ai', 'medium');
    G.brushTrail = [];
    G.stoneTrail = [];
    G.callout = null;
    G.paused = false;
    G.helpOpen = false;
    if (name === 'cover') coverScene(G);
    else if (name === 'aim') aimScene(G);
    else if (name === 'sweep') sweepScene(G);
    else if (name === 'summary') summaryScene(G);
    else if (name === 'levels') levelsScene(G);
    else if (name === 'challenge') challengeScene(G);
    else return false;
    return true;
  }

  return { setup: setup };
})();

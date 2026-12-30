// ai.js — the Amber opponent. It builds a list of candidate shots a real skip
// would call (draw to the button, draw behind a guard, takeout, guard, freeze,
// raise), simulates each one with the real physics, scores the resulting
// position, and plays the best — with execution noise scaled by difficulty,
// so Easy misses lines that Hard makes.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.AI = (function buildAI() {
  var S = HOF.SHEET;
  var P = HOF.Physics;
  var M = HOF.Match;

  var NOISE = {
    easy:   { angle: 0.011, speed: 20, pickiness: 0.55 },
    medium: { angle: 0.0055, speed: 11, pickiness: 0.85 },
    hard:   { angle: 0.0022, speed: 5, pickiness: 1.0 },
  };

  // Angle from the hack that sends a stone of this speed and curl through the
  // target point: aim off against the expected bend, then correct once from a
  // simulated line so the call is exact on empty ice.
  function aimAngleFor(team, targetX, targetY, speed, curlDir, stones) {
    var bend = P.expectedCurl(speed, curlDir);
    var angle = Math.atan2(targetY - bend - S.cy, targetX - S.hackX);
    var probe = P.simulateShot(stones || [], {
      team: team, angle: angle, speed: speed, curlDir: curlDir,
    });
    var missY = probe.delivered.y - targetY;
    if (!probe.delivered.removed && Math.abs(missY) > 2) {
      angle -= Math.atan2(missY, Math.max(200, targetX - S.hackX));
    }
    return angle;
  }

  function drawCandidate(team, label, targetX, targetY, stones) {
    var speed = P.speedToStopAt(targetX);
    // Curl toward the centre line reads naturally and swings behind guards.
    var curlDir = targetY <= S.cy ? 1 : -1;
    return {
      label: label, kind: 'draw', speed: speed, curlDir: curlDir,
      angle: aimAngleFor(team, targetX, targetY, speed, curlDir, stones),
    };
  }

  function hitCandidate(team, label, kind, targetStone, speed) {
    // Aim at the stone's centre, compensating only for the bend accumulated
    // by the time the delivered stone arrives (less than the full draw bend).
    var curlDir = targetStone.y <= S.cy ? 1 : -1;
    var bendAtContact = P.expectedCurl(speed, curlDir) * 0.55;
    return {
      label: label, kind: kind, speed: speed, curlDir: curlDir,
      angle: Math.atan2(targetStone.y - bendAtContact - S.cy, targetStone.x - S.hackX),
    };
  }

  // Every shot worth considering in this position.
  function candidateShots(match, team) {
    var stones = match.stones.filter(function alive(s) { return !s.removed; });
    var opp = HOF.otherTeam(team);
    var candidates = [];
    var position = M.scorePosition(stones);
    var oppInHouse = position.ranked.filter(function isOpp(e) { return e.stone.team === opp; });
    var myGuards = stones.filter(function myGuard(s) {
      return s.team === team && P.isInGuardZone(s);
    });
    var oppGuards = stones.filter(function oppGuard(s) {
      return s.team === opp && P.isInGuardZone(s);
    });
    var lastStone = M.isLastStoneOfEnd(match);
    var i;

    // Draws: to the button, to either side of it, and the top of the house.
    candidates.push(drawCandidate(team, 'Draw to the button', S.teeX, S.cy, stones));
    candidates.push(drawCandidate(team, 'Draw top of the house', S.teeX - 52, S.cy - 30, stones));
    candidates.push(drawCandidate(team, 'Draw back of the house', S.teeX + 48, S.cy + 26, stones));
    // Draw behind our own guard, if one is standing.
    for (i = 0; i < myGuards.length; i++) {
      candidates.push(drawCandidate(team, 'Draw behind the guard',
        myGuards[i].x + 62, myGuards[i].y, stones));
    }
    // Guards: centre guard when we are counting or hold hammer, corner guard
    // to protect a stone already in the house.
    candidates.push(drawCandidate(team, 'Centre guard', S.hogFarX + 52, S.cy, stones));
    candidates.push(drawCandidate(team, 'Corner guard', S.hogFarX + 58, S.cy - 78, stones));
    candidates.push(drawCandidate(team, 'Corner guard', S.hogFarX + 58, S.cy + 78, stones));

    // Takeouts on the opponent's best stones, plus a softer hit-and-roll.
    for (i = 0; i < Math.min(3, oppInHouse.length); i++) {
      candidates.push(hitCandidate(team, 'Takeout', 'takeout', oppInHouse[i].stone, 438));
      candidates.push(hitCandidate(team, 'Hit and roll', 'hit', oppInHouse[i].stone, 372));
    }
    // Freeze onto the opponent's closest stone when it is buried.
    if (oppInHouse.length > 0) {
      var target = oppInHouse[0].stone;
      candidates.push(drawCandidate(team, 'Freeze', target.x - 37, target.y, stones));
    }
    // Peel an opponent guard that is protecting their counting stone, and
    // raise our own guard into the house when we need a point.
    for (i = 0; i < oppGuards.length; i++) {
      candidates.push(hitCandidate(team, 'Peel the guard', 'peel', oppGuards[i], 452));
    }
    for (i = 0; i < myGuards.length; i++) {
      candidates.push(hitCandidate(team, 'Raise the guard', 'raise', myGuards[i], 386));
    }
    // With the last stone and no opponent stone in the house, any draw that
    // stays in scores — a gentle one to the top of the house is safest.
    if (lastStone && oppInHouse.length === 0) {
      candidates.push(drawCandidate(team, 'Draw for the point', S.teeX - 30, S.cy, stones));
    }
    return candidates;
  }

  // Heuristic value of a position for `team`, roughly in "points" units.
  // Counting stones dominate; closeness, guards in front of counting stones,
  // and stones in the house break ties. Context (hammer, last stone, score)
  // is folded in by the caller through weights.
  function evaluatePosition(stones, team, context) {
    var opp = HOF.otherTeam(team);
    var position = M.scorePosition(stones);
    var value = 0;
    if (position.team === team) value += position.points * 100;
    else if (position.team === opp) value -= position.points * 100;

    var myBest = Infinity, oppBest = Infinity;
    position.ranked.forEach(function trackBest(entry) {
      if (entry.stone.team === team) myBest = Math.min(myBest, entry.dist);
      else oppBest = Math.min(oppBest, entry.dist);
    });
    // Shot stone matters even before points: being closest is worth a lot,
    // and every stone in the house is a potential counter or a blocker.
    if (myBest < Infinity) value += Math.max(0, 60 - myBest * 0.55);
    if (oppBest < Infinity) value -= Math.max(0, 60 - oppBest * 0.55);
    position.ranked.forEach(function countHouse(entry) {
      value += entry.stone.team === team ? 14 : -14;
    });

    // Guards: ours in front of our counting stone are gold; theirs in front
    // of theirs are a problem. A centre guard with hammer sets up the end.
    stones.forEach(function guardValue(stone) {
      if (stone.removed || !P.isInGuardZone(stone)) return;
      var centreBonus = Math.max(0, 42 - Math.abs(stone.y - S.cy) * 0.3);
      if (stone.team === team) {
        value += centreBonus + (position.team === team ? 16 : 4);
        if (context.hammer === team) value += 20;
      } else {
        value -= centreBonus * 0.8 + (position.team === opp ? 14 : 3);
      }
    });

    // Stealing or forcing matters more late: when the opponent holds hammer,
    // blanking or stealing is precious, so counting without hammer is prized.
    if (context.hammer !== team && position.team === team) value += 30;
    if (context.lastStone && position.team === team) value += 40;
    return value;
  }

  // Choose and "throw" a shot: returns {angle, speed, curlDir, label, kind,
  // sweepPlan} with difficulty noise already applied to angle and speed.
  function chooseShot(match, team, difficulty, rng) {
    rng = rng || Math.random;
    var noise = NOISE[difficulty] || NOISE.medium;
    var context = { hammer: match.hammer, lastStone: M.isLastStoneOfEnd(match) };
    var stones = match.stones.filter(function alive(s) { return !s.removed; });
    var candidates = candidateShots(match, team);

    var scored = candidates.map(function scoreCandidate(candidate) {
      var result = P.simulateShot(stones, {
        team: team, angle: candidate.angle, speed: candidate.speed, curlDir: candidate.curlDir,
      });
      var value = evaluatePosition(result.stones, team, context);
      // Removed opponent stones are progress even if the position is level;
      // a hogged or lost delivered stone is a wasted turn.
      result.removed.forEach(function removedValue(stone) {
        if (stone.team !== team) value += 10;
      });
      if (result.delivered.removed) value -= candidate.kind === 'takeout' ? 6 : 55;
      if (result.hogViolation) value -= 70;
      // Small preference for the called shot matching the situation: guards
      // early with hammer, takeouts when the opponent is counting.
      var thrownTotal = match.thrown.ruby + match.thrown.amber;
      if (candidate.label.indexOf('guard') >= 0 && thrownTotal < 8 && match.hammer === team) value += 72;
      // With hammer, blasting the house open early helps the stealing team:
      // a good skip guards and draws first, and only hits when counting
      // against them late. Without hammer, removing stones is how you steal.
      if (match.hammer === team && thrownTotal < 9 &&
          (candidate.kind === 'takeout' || candidate.kind === 'hit' || candidate.kind === 'peel')) {
        value -= 26;
      }
      if (match.hammer !== team && candidate.kind === 'takeout') value += 8;
      // A draw that finishes counting behind our own guard is the classic
      // hammer-end setup and deserves a bonus beyond the raw position.
      if (candidate.kind === 'draw' && !result.delivered.removed &&
          P.isInHouse(result.delivered)) {
        var covered = result.stones.some(function guardCovers(stone) {
          return stone.team === team && P.isInGuardZone(stone) &&
            Math.abs(stone.y - result.delivered.y) < 54;
        });
        if (covered) value += 24;
      }
      return { candidate: candidate, value: value };
    }).sort(function byValue(a, b) { return b.value - a.value; });

    // Easy sometimes talks itself into the second- or third-best call.
    var pickIndex = 0;
    if (rng() > noise.pickiness && scored.length > 2) {
      pickIndex = 1 + Math.floor(rng() * Math.min(3, scored.length - 1));
    }
    var chosen = scored[pickIndex].candidate;

    // Execution noise: gaussian-ish (sum of uniforms) around the called line.
    function gauss() { return (rng() + rng() + rng() - 1.5) / 1.5; }
    var angle = chosen.angle + gauss() * noise.angle;
    var speed = chosen.speed + gauss() * noise.speed;

    // Sweeping plan: sweepers work on draws and guards to hold the line and
    // carry the stone; takeouts are left alone except on Hard.
    var sweepPlan = { active: false, fromX: S.hogNearX, toX: S.hogFarX };
    if (chosen.kind === 'draw' && rng() < 0.85) {
      sweepPlan = { active: true, fromX: S.hogNearX + 60, toX: S.teeX - 130 };
    } else if (difficulty === 'hard' && chosen.kind === 'takeout' && rng() < 0.5) {
      sweepPlan = { active: true, fromX: S.hogNearX, toX: S.hogFarX + 40 };
    }

    return {
      angle: angle, speed: speed, curlDir: chosen.curlDir,
      label: chosen.label, kind: chosen.kind, sweepPlan: sweepPlan,
      value: scored[pickIndex].value,
    };
  }

  return {
    chooseShot: chooseShot,
    candidateShots: candidateShots,
    evaluatePosition: evaluatePosition,
    aimAngleFor: aimAngleFor,
    NOISE: NOISE,
  };
})();

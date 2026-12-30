// physics.js — stone motion: friction, curl, sweeping effect, elastic
// stone-on-stone collisions and the boundary rules. Pure functions over plain
// stone objects, with no DOM access, so the AI, the aim prediction and the
// headless tests all run this same code.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Physics = (function buildPhysics() {
  var S = HOF.SHEET;
  var T = HOF.TUNING;
  var nextStoneId = 1;

  function createStone(team, x, y) {
    return {
      id: nextStoneId++, team: team,
      x: x, y: y, vx: 0, vy: 0,
      curlDir: 1,          // +1 bends toward the bottom of the sheet, -1 to the top
      angle: 0,            // handle rotation, radians
      spin: 0,
      delivered: false,    // true for the stone thrown this turn
      contacted: false,    // has touched another stone this turn
      removed: false,
      removeReason: '',
    };
  }

  function cloneStone(stone) {
    var copy = {};
    for (var k in stone) copy[k] = stone[k];
    return copy;
  }
  function cloneStones(stones) { return stones.map(cloneStone); }

  function stoneSpeed(stone) { return Math.hypot(stone.vx, stone.vy); }
  function distanceToButton(stone) { return Math.hypot(stone.x - S.teeX, stone.y - S.cy); }
  // A stone counts if any part of it touches the house.
  function isInHouse(stone) { return distanceToButton(stone) - S.stoneR <= S.houseR; }
  function isInGuardZone(stone) {
    return stone.x > S.hogFarX && stone.x < S.teeX - S.houseR && Math.abs(stone.y - S.cy) < 150;
  }

  function launchStone(stone, angle, speed, curlDir) {
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    stone.curlDir = curlDir;
    stone.delivered = true;
    // Handle rotation: a stone that bends down was released clockwise.
    stone.spin = curlDir * 1.5;
    stone.angle = -0.5 * curlDir;
  }

  // Lateral curl acceleration at a given speed. It is small at delivery pace
  // and grows as the stone slows — the late bend that makes a draw swing
  // behind a guard in its final metres.
  function curlAccelerationAt(speed) {
    var factor = HOF.clamp(1.18 - speed / 430, 0.12, 1.0);
    return T.curlAccel * factor;
  }

  // Advance every stone by dt. opts: { sweepStoneId, onCollide(a, b, impact) }.
  // Returns the list of stones removed by the boundary rules this step.
  function stepStones(stones, dt, opts) {
    opts = opts || {};
    var removedNow = [];
    var i, stone, speed;
    for (i = 0; i < stones.length; i++) {
      stone = stones[i];
      if (stone.removed) continue;
      speed = stoneSpeed(stone);
      if (speed <= 0) continue;
      var sweeping = opts.sweepStoneId === stone.id;
      var ux = stone.vx / speed, uy = stone.vy / speed;
      // Curl acts perpendicular to travel, on the side the handle was turned.
      var curl = curlAccelerationAt(speed) * (sweeping ? T.sweepCurl : 1);
      stone.vx += -uy * stone.curlDir * curl * dt;
      stone.vy += ux * stone.curlDir * curl * dt;
      // Friction: constant deceleration along the direction of travel.
      var decel = T.friction * (sweeping ? T.sweepFriction : 1);
      var newSpeed = stoneSpeed(stone) - decel * dt;
      if (newSpeed <= T.stopSpeed && speed < 40) {
        stone.vx = 0; stone.vy = 0; stone.spin = 0;
      } else {
        var scale = Math.max(newSpeed, 0) / stoneSpeed(stone);
        stone.vx *= scale; stone.vy *= scale;
      }
      stone.x += stone.vx * dt;
      stone.y += stone.vy * dt;
      stone.angle += stone.spin * dt;
      stone.spin *= Math.max(0, 1 - 0.25 * dt);
      // Boundary rules: touching a side line is out; completely past the back
      // line is out; a stone knocked back past the delivery end is out.
      if (stone.y < S.y + 6 || stone.y > S.y + S.h - 6) markRemoved(stone, 'side', removedNow);
      else if (stone.x - S.stoneR > S.backX) markRemoved(stone, 'back', removedNow);
      else if (stone.x + S.stoneR < S.x + 8) markRemoved(stone, 'front', removedNow);
    }
    resolveCollisions(stones, opts.onCollide);
    return removedNow;
  }

  function markRemoved(stone, reason, removedNow) {
    if (stone.removed) return;
    stone.removed = true;
    stone.removeReason = reason;
    stone.vx = 0; stone.vy = 0;
    if (removedNow) removedNow.push(stone);
  }

  // Equal-mass elastic collisions with a touch of energy loss. The normal
  // component of velocity is exchanged (scaled by restitution), the tangential
  // component is untouched — which is what makes raises, rolls and doubles
  // behave like the real thing.
  function resolveCollisions(stones, onCollide) {
    var minDist = S.stoneR * 2;
    for (var i = 0; i < stones.length; i++) {
      var a = stones[i];
      if (a.removed) continue;
      for (var j = i + 1; j < stones.length; j++) {
        var b = stones[j];
        if (b.removed) continue;
        var dx = b.x - a.x, dy = b.y - a.y;
        var distSq = dx * dx + dy * dy;
        if (distSq >= minDist * minDist || distSq === 0) continue;
        var dist = Math.sqrt(distSq);
        var nx = dx / dist, ny = dy / dist;
        // Separate the overlap so stones never interpenetrate visually.
        var push = (minDist - dist) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
        var relNormal = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
        if (relNormal >= 0) continue; // already separating
        var impulse = -(1 + T.restitution) / 2 * relNormal;
        a.vx -= impulse * nx; a.vy -= impulse * ny;
        b.vx += impulse * nx; b.vy += impulse * ny;
        a.contacted = true; b.contacted = true;
        // A struck stone picks up a little rotation from the contact.
        b.spin += (a.spin - b.spin) * 0.3;
        if (onCollide) onCollide(a, b, -relNormal);
      }
    }
  }

  function anyStoneMoving(stones) {
    for (var i = 0; i < stones.length; i++) {
      if (!stones[i].removed && stoneSpeed(stones[i]) > 0) return true;
    }
    return false;
  }

  // The hog-line rule, applied when everything stops: the delivered stone must
  // have completely crossed the far hog line or it is removed from play.
  function applyHogLineRule(stones) {
    for (var i = 0; i < stones.length; i++) {
      var stone = stones[i];
      if (stone.delivered && !stone.removed && stone.x + S.stoneR <= S.hogFarX) {
        markRemoved(stone, 'hog');
        return stone;
      }
    }
    return null;
  }

  // Simulate a whole shot on a clone of the position. shot: {team, angle,
  // speed, curlDir}; opts: {sweepAt(t, stone)->bool, recordPath}. The live
  // game, the AI's candidate search and the aim prediction share this, so a
  // predicted line is the line the stone will actually take.
  function simulateShot(stones, shot, opts) {
    opts = opts || {};
    var sim = cloneStones(stones.filter(function alive(s) { return !s.removed; }));
    sim.forEach(function resetFlags(s) { s.delivered = false; s.contacted = false; });
    var delivered = createStone(shot.team, S.hackX, S.cy);
    delivered.id = -1;
    launchStone(delivered, shot.angle, shot.speed, shot.curlDir);
    sim.push(delivered);
    var path = [{ x: delivered.x, y: delivered.y }];
    var dt = 1 / 120;
    var t = 0;
    var firstContactAt = -1;
    while (t < 14 && anyStoneMoving(sim)) {
      var sweeping = opts.sweepAt ? !!opts.sweepAt(t, delivered) : false;
      stepStones(sim, dt, { sweepStoneId: sweeping ? delivered.id : -999 });
      t += dt;
      if (firstContactAt < 0 && delivered.contacted) firstContactAt = t;
      if (opts.recordPath && Math.round(t / dt) % 10 === 0) {
        path.push({ x: delivered.x, y: delivered.y });
      }
    }
    path.push({ x: delivered.x, y: delivered.y });
    var hogged = applyHogLineRule(sim);
    return {
      stones: sim.filter(function alive(s) { return !s.removed; }),
      removed: sim.filter(function gone(s) { return s.removed; }),
      delivered: delivered,
      path: path,
      seconds: t,
      contacted: delivered.contacted,
      hogViolation: !!hogged,
    };
  }

  // How far a straight-aimed stone of this speed bends before stopping, used
  // to aim off for the curl. Measured by simulating on empty ice, so it can
  // never drift out of sync with the physics.
  var curlCache = {};
  function expectedCurl(speed, curlDir) {
    var key = Math.round(speed / 5) * 5;
    if (curlCache[key] === undefined) {
      var result = simulateShot([], { team: 'ruby', angle: 0, speed: key, curlDir: 1 });
      curlCache[key] = result.delivered.y - S.cy;
    }
    return curlCache[key] * curlDir;
  }

  // Launch speed whose stone stops at the given x on empty ice (binary search
  // over the real simulation, cached). The AI uses it to call exact weights.
  var speedCache = {};
  function speedToStopAt(targetX) {
    var key = Math.round(targetX / 4) * 4;
    if (speedCache[key] !== undefined) return speedCache[key];
    var lo = 200, hi = 520;
    for (var i = 0; i < 18; i++) {
      var mid = (lo + hi) / 2;
      var result = simulateShot([], { team: 'ruby', angle: 0, speed: mid, curlDir: 1 });
      if (result.delivered.x < key) lo = mid; else hi = mid;
    }
    speedCache[key] = (lo + hi) / 2;
    return speedCache[key];
  }

  return {
    createStone: createStone,
    cloneStones: cloneStones,
    stoneSpeed: stoneSpeed,
    distanceToButton: distanceToButton,
    isInHouse: isInHouse,
    isInGuardZone: isInGuardZone,
    launchStone: launchStone,
    stepStones: stepStones,
    anyStoneMoving: anyStoneMoving,
    applyHogLineRule: applyHogLineRule,
    simulateShot: simulateShot,
    expectedCurl: expectedCurl,
    speedToStopAt: speedToStopAt,
    markRemoved: markRemoved,
  };
})();

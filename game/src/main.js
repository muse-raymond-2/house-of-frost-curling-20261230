// main.js — game state and flow: title menu, challenge ladder, aiming,
// delivery, sweeping, shot evaluation, end and match transitions, and the
// frame loop. Physics, rules, AI, rendering, input and audio live in their
// own modules; this file wires them together.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

(function startGame() {
  var S = HOF.SHEET;
  var P = HOF.Physics;
  var M = HOF.Match;
  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var G = {
    screen: 'title',            // 'title' | 'levels' | 'game'
    phase: 'aim',               // 'aim' | 'sliding' | 'summary' | 'matchEnd' | 'challengeResult'
    match: M.createMatch('ai', 'medium'),
    challenge: { levelIndex: 0, result: null, stars: loadStars() },
    aimAngle: 0,
    aimTarget: { x: S.teeX, y: S.cy },
    weight: 0.42,
    curlDir: 1,
    predictedPath: [],
    activeStoneId: null,
    sweeping: false,
    sweepKeyHeld: false,
    sweepMouseHeld: false,
    sweepButtonHeld: false,
    brush: null,
    brushTrail: [],
    stoneTrail: [],
    trailTimer: 0,
    shotLabel: '',
    shotInfo: null,
    message: '',
    callout: null,
    paused: false,
    helpOpen: false,
    muted: false,
    hoverId: null,
    pressedId: null,
    mouse: { x: 0, y: 0 },
    draggingMeter: false,
    aiTimer: 0,
    aiShot: null,
    confirmConcedeAt: 0,
    lastStoneDrama: false,
    demoFrozen: false,
    demoAim: false,
    rng: Math.random,
  };
  HOF.Game = G;

  // ---------------------------------------------------------- helpers
  // Challenge stars persist between visits when storage is available; the
  // game still runs from a bare file where it may not be.
  function loadStars() {
    try {
      var raw = window.localStorage.getItem('house-of-frost-stars');
      return raw ? JSON.parse(raw) : {};
    } catch (err) { return {}; }
  }
  function saveStars() {
    try {
      window.localStorage.setItem('house-of-frost-stars', JSON.stringify(G.challenge.stars));
    } catch (err) { /* storage unavailable: stars live for this session */ }
  }
  function challengeLevel() {
    return HOF.Challenges.LEVELS[G.challenge.levelIndex];
  }
  function thrower() { return M.currentThrower(G.match); }
  function isHumanTurn() {
    var team = thrower();
    return !!team && (G.match.mode === 'hotseat' || team === 'ruby');
  }
  function activeStone() {
    for (var i = 0; i < G.match.stones.length; i++) {
      if (G.match.stones[i].id === G.activeStoneId) return G.match.stones[i];
    }
    return null;
  }
  function showCallout(text, color) {
    G.callout = { text: text, color: color || '#ffd34d', at: performance.now() };
  }
  function positionSummary() {
    var position = M.scorePosition(G.match.stones);
    if (!position.team) return 'House is empty.';
    return HOF.TEAMS[position.team].name + ' counting ' + position.points +
      (position.points === 1 ? ' point.' : ' points.');
  }
  function turnMessage() {
    var team = thrower();
    if (G.match.mode === 'challenge') {
      var level = challengeLevel();
      var left = M.stonesRemaining(G.match, 'ruby');
      return 'Level ' + (G.challenge.levelIndex + 1) + ' · ' + level.name + ': ' +
        level.objective + ' (' + left + (left === 1 ? ' stone' : ' stones') + ' left)';
    }
    if (!team) return positionSummary();
    var who = HOF.TEAMS[team].name;
    var stonesLeft = M.stonesRemaining(G.match, team);
    var last = M.isLastStoneOfEnd(G.match) ? ' Last stone of the end!' : '';
    if (G.match.mode === 'ai' && team === 'amber') {
      return 'Amber skip is reading the ice… ' + positionSummary() + last;
    }
    return who + ' to throw (' + stonesLeft + ' left). ' + positionSummary() + last;
  }

  function updatePrediction() {
    if (G.phase !== 'aim') { G.predictedPath = []; return; }
    var team = thrower() || 'ruby';
    var result = P.simulateShot(G.match.stones, {
      team: team,
      angle: G.aimAngle,
      speed: HOF.speedForWeight(G.weight),
      curlDir: G.curlDir,
    }, { recordPath: true });
    G.predictedPath = result.path;
  }

  function resetAimForTurn() {
    G.weight = 0.42;
    var speed = HOF.speedForWeight(G.weight);
    var bend = P.expectedCurl(speed, G.curlDir);
    G.aimAngle = Math.atan2(-bend * 0.92, S.teeX - S.hackX);
    G.aimTarget = { x: S.teeX, y: S.cy };
    G.shotLabel = '';
    updatePrediction();
  }

  // ---------------------------------------------------------- match flow
  function startMatch(mode, difficulty) {
    G.match = M.createMatch(mode, difficulty);
    G.challenge.result = null;
    G.screen = 'game';
    G.phase = 'aim';
    G.paused = false;
    G.helpOpen = false;
    G.demoFrozen = false;
    G.brushTrail = [];
    G.stoneTrail = [];
    G.callout = null;
    G.aiTimer = 0;
    resetAimForTurn();
    G.message = 'End 1: Ruby throw first, Amber hold hammer. ' +
      'Draw to the button or set a guard — your call.';
    showCallout('END 1', '#7fd4c1');
  }

  function goToTitle() {
    G.screen = 'title';
    G.phase = 'aim';
    G.paused = false;
    G.helpOpen = false;
    G.demoFrozen = false;
    G.challenge.result = null;
    G.match = M.createMatch('ai', 'medium');
    placeAttractStones();
    G.message = 'Welcome to the Aurora Rink. Pick a mode to begin.';
  }

  function showLevels() {
    G.screen = 'levels';
    G.phase = 'aim';
    G.paused = false;
    G.helpOpen = false;
    G.challenge.result = null;
    G.match = M.createMatch('ai', 'medium');
    placeAttractStones();
    G.message = 'Draw to the Button: eight set pieces, three stars each. Pick a level.';
  }

  // Start a challenge level: preset position on the sheet, Ruby to throw
  // every stone, objective judged after each shot.
  function startChallenge(levelIndex) {
    var level = HOF.Challenges.LEVELS[levelIndex];
    G.challenge.levelIndex = levelIndex;
    G.challenge.result = null;
    G.match = M.createMatch('challenge', 'medium');
    G.match.stonesAllowed = level.stones;
    level.preset.forEach(function placePreset(spec, i) {
      var stone = P.createStone(spec.team, spec.x, spec.y);
      stone.role = spec.role;
      stone.angle = 0.6 + i * 1.1;
      G.match.stones.push(stone);
    });
    G.screen = 'game';
    G.phase = 'aim';
    G.paused = false;
    G.helpOpen = false;
    G.demoFrozen = false;
    G.brushTrail = [];
    G.stoneTrail = [];
    G.callout = null;
    G.aiTimer = 0;
    resetAimForTurn();
    G.message = 'Level ' + (levelIndex + 1) + ' · ' + level.name + ': ' + level.objective;
    showCallout('LEVEL ' + (levelIndex + 1), '#7fd4c1');
  }

  // Decorative stones behind the title panel: a house worth looking at.
  function placeAttractStones() {
    G.match.stones = [];
    var spots = [
      ['ruby', S.teeX - 16, S.cy - 12], ['amber', S.teeX + 38, S.cy + 28],
      ['ruby', S.teeX - 62, S.cy + 46], ['amber', S.teeX + 10, S.cy - 66],
      ['ruby', S.hogFarX + 54, S.cy - 4], ['amber', S.hogFarX + 98, S.cy + 86],
    ];
    spots.forEach(function placeSpot(spot, i) {
      var stone = P.createStone(spot[0], spot[1], spot[2]);
      stone.angle = i * 0.9;
      G.match.stones.push(stone);
    });
    G.brushTrail = [];
    for (var i = 0; i < 20; i++) {
      var t = i / 19;
      G.brushTrail.push({
        x: HOF.lerp(360, 700, t),
        y: S.cy - 30 + Math.sin(t * Math.PI * 4) * 18,
        age: (1 - t) * 1.6, tilt: 0.3,
      });
    }
  }

  // ---------------------------------------------------------- delivery
  function deliverShot(team, angle, speed, curlDir, label, kind) {
    G.match.stones.forEach(function clearFlags(s) {
      s.delivered = false; s.contacted = false;
    });
    var opp = HOF.otherTeam(team);
    G.shotInfo = {
      team: team, label: label, kind: kind || 'draw',
      oppAliveBefore: G.match.stones.filter(function oppAlive(s) {
        return !s.removed && s.team === opp;
      }).length,
      ownAliveBefore: G.match.stones.filter(function ownAlive(s) {
        return !s.removed && s.team === team;
      }).length,
    };
    var stone = P.createStone(team, S.hackX, S.cy);
    P.launchStone(stone, angle, speed, curlDir);
    G.match.stones.push(stone);
    G.match.thrown[team] += 1;
    G.activeStoneId = stone.id;
    G.phase = 'sliding';
    G.predictedPath = [];
    G.stoneTrail = [{ x: stone.x, y: stone.y }];
    G.trailTimer = 0;
    G.shotLabel = HOF.TEAMS[team].name + ' · ' + label;
    G.message = HOF.TEAMS[team].name + ': ' + label + ' — stone away! ' +
      (isHumanStone(team) ? 'Hold Space or the mouse to sweep.' : '');
    HOF.Audio.deliverWhoosh();
  }

  function isHumanStone(team) {
    return G.match.mode === 'hotseat' || team === 'ruby';
  }

  function deliverHumanShot() {
    var team = thrower();
    if (!team || G.phase !== 'aim') return;
    var zone = HOF.zoneForSpeed(HOF.speedForWeight(G.weight));
    var label = zone.name.charAt(0) + zone.name.slice(1).toLowerCase() + ' weight';
    deliverShot(team, G.aimAngle, HOF.speedForWeight(G.weight), G.curlDir, label, 'human');
  }

  function deliverAiShot() {
    var shot = HOF.AI.chooseShot(G.match, 'amber', G.match.difficulty, G.rng);
    G.aiShot = shot;
    G.curlDir = shot.curlDir;
    deliverShot('amber', shot.angle, shot.speed, shot.curlDir, shot.label, shot.kind);
  }

  // ---------------------------------------------------------- shot result
  function finishShot() {
    var stone = activeStone();
    var hogged = P.applyHogLineRule(G.match.stones);
    HOF.Audio.setSlideSpeed(0);
    HOF.Audio.setSweeping(false);
    G.sweeping = false;
    G.brush = null;
    evaluateShot(stone, hogged);
    G.activeStoneId = null;
    G.aiShot = null;

    if (G.match.mode === 'challenge') {
      finishChallengeShot();
      return;
    }

    if (M.isEndComplete(G.match)) {
      var result = M.finishEnd(G.match);
      G.phase = 'summary';
      if (result.blank) {
        HOF.Audio.blankTone();
        showCallout('BLANK END', '#cfe8f5');
      } else {
        HOF.Audio.scoreChime(result.points);
        showCallout(HOF.TEAMS[result.team].name + ' +' + result.points,
          result.team === 'ruby' ? '#ff8b96' : '#ffc95e');
      }
      G.message = 'End ' + result.end + ' complete. ' +
        (result.blank ? 'No score; hammer stays with ' + HOF.TEAMS[G.match.hammer].name + '.'
          : HOF.TEAMS[result.team].fullName + ' score ' + result.points + '.') +
        '  Ruby ' + M.totalScore(G.match, 'ruby') + ' — ' +
        M.totalScore(G.match, 'amber') + ' Amber.';
      return;
    }
    G.phase = 'aim';
    G.aiTimer = 0;
    resetAimForTurn();
    G.message = turnMessage();
  }

  // Judge a challenge shot: passing ends the level at once (a stone to spare
  // can lift the stars), running out of stones ends it the other way.
  function finishChallengeShot() {
    var level = challengeLevel();
    var left = M.stonesRemaining(G.match, 'ruby');
    var verdict = HOF.Challenges.evaluate(level, G.match.stones, left);
    if (verdict.pass || left <= 0) {
      G.challenge.result = verdict;
      G.phase = 'challengeResult';
      if (verdict.pass) {
        var best = G.challenge.stars[level.id] || 0;
        if (verdict.stars > best) {
          G.challenge.stars[level.id] = verdict.stars;
          saveStars();
        }
        HOF.Audio.scoreChime(verdict.stars);
        showCallout('LEVEL CLEAR!', '#ffd34d');
        G.message = level.name + ' clear — ' + verdict.headline;
      } else {
        HOF.Audio.blankTone();
        showCallout('NOT THIS TIME', '#ff8b96');
        G.message = level.name + ': ' + verdict.headline;
      }
      return;
    }
    G.phase = 'aim';
    G.aiTimer = 0;
    resetAimForTurn();
    G.message = verdict.progress + '. ' + left + (left === 1 ? ' stone' : ' stones') + ' left.';
  }

  // Name what just happened, the way a commentator would: takeouts, draws to
  // the button, freezes, guards, hog-line heartbreak.
  function evaluateShot(stone, hogged) {
    if (!stone || !G.shotInfo) return;
    var team = G.shotInfo.team;
    var opp = HOF.otherTeam(team);
    var oppAliveNow = G.match.stones.filter(function oppAlive(s) {
      return !s.removed && s.team === opp;
    }).length;
    var oppRemoved = G.shotInfo.oppAliveBefore - oppAliveNow;
    var position = M.scorePosition(G.match.stones);
    var teamName = HOF.TEAMS[team].name;

    if (hogged && hogged.id === stone.id) {
      HOF.Audio.hogBuzz();
      showCallout('HOG LINE!', '#ff8b96');
      G.message = teamName + ' stone stopped short of the far hog line — removed. ' +
        'Guard weight must still cross the line.';
      return;
    }
    if (oppRemoved >= 2) {
      showCallout('DOUBLE TAKEOUT!', '#ffd34d');
      G.message = teamName + ' clear two ' + HOF.TEAMS[opp].name + ' stones in one shot. ' + positionSummary();
      return;
    }
    if (oppRemoved === 1) {
      var rolledOut = stone.removed;
      showCallout(rolledOut ? 'TAKEOUT — ROLLED OUT' : 'TAKEOUT!', '#ffd34d');
      G.message = teamName + ' remove the ' + HOF.TEAMS[opp].name + ' stone' +
        (rolledOut ? ', and the shooter rolls out too. ' : ' and stay. ') + positionSummary();
      return;
    }
    if (stone.removed && stone.removeReason === 'back') {
      showCallout('THROUGH THE HOUSE', '#ff8b96');
      G.message = teamName + ' stone slides through the house and out the back. ' + positionSummary();
      return;
    }
    if (stone.removed && stone.removeReason === 'side') {
      showCallout('OUT THE SIDE', '#ff8b96');
      G.message = teamName + ' stone catches the side line — out of play. ' + positionSummary();
      return;
    }
    if (!stone.removed && P.isInHouse(stone)) {
      var dist = P.distanceToButton(stone);
      if (dist <= 26) {
        showCallout('ON THE BUTTON!', '#7fd4c1');
        G.message = teamName + ' draw right to the button. ' + positionSummary();
      } else if (position.counting.indexOf(stone) >= 0) {
        showCallout('COUNTING!', '#7fd4c1');
        G.message = teamName + ' stone lies counting in the house. ' + positionSummary();
      } else {
        showCallout('IN THE HOUSE', '#cfe8f5');
        G.message = teamName + ' stone is in the house but not counting yet. ' + positionSummary();
      }
      return;
    }
    if (!stone.removed && P.isInGuardZone(stone)) {
      var centre = Math.abs(stone.y - S.cy) < 42;
      showCallout(centre ? 'CENTRE GUARD' : 'GUARD SET', '#7fd4c1');
      G.message = teamName + ' set a ' + (centre ? 'centre' : 'corner') +
        ' guard in front of the house. ' + positionSummary();
      return;
    }
    showCallout('STONE AT REST', '#cfe8f5');
    G.message = teamName + ' stone comes to rest. ' + positionSummary();
  }

  // ---------------------------------------------------------- actions
  G.actions = {
    isHumanTurn: isHumanTurn,
    updatePrediction: updatePrediction,
    deliverHumanShot: deliverHumanShot,
    startChallenge: startChallenge,
    showLevels: showLevels,
    goToTitle: goToTitle,

    aimAtPoint: function aimAtPoint(x, y) {
      if (!isHumanTurn() || G.phase !== 'aim') return;
      if (x < S.hackX + 60) return;
      var angle = Math.atan2(y - S.cy, x - S.hackX);
      G.aimAngle = HOF.clamp(angle, -0.16, 0.16);
      var targetX = HOF.clamp(x, 340, 1012);
      G.aimTarget = { x: targetX, y: S.cy + Math.tan(G.aimAngle) * (targetX - S.hackX) };
      updatePrediction();
    },
    nudgeAim: function nudgeAim(delta) {
      G.aimAngle = HOF.clamp(G.aimAngle + delta, -0.16, 0.16);
      G.aimTarget = { x: S.teeX, y: S.cy + Math.tan(G.aimAngle) * (S.teeX - S.hackX) };
      updatePrediction();
    },
    setWeight: function setWeight(weight) {
      G.weight = HOF.clamp(weight, 0, 1);
      updatePrediction();
    },
    setCurl: function setCurl(dir) {
      if (G.curlDir === dir) return;
      G.curlDir = dir;
      HOF.Audio.buttonClick();
      updatePrediction();
    },
    toggleHelp: function toggleHelp() {
      G.helpOpen = !G.helpOpen;
      HOF.Audio.buttonClick();
    },
    togglePause: function togglePause() {
      if (G.helpOpen) { G.helpOpen = false; return; }
      if (G.screen !== 'game') return;
      G.paused = !G.paused;
      HOF.Audio.buttonClick();
    },
    toggleMute: function toggleMute() {
      G.muted = !G.muted;
      HOF.Audio.setMuted(G.muted);
      if (!G.muted) HOF.Audio.buttonClick();
    },

    pressButton: function pressButton(id) {
      HOF.Audio.buttonClick();
      var levelMatch = /^level-(\d+)$/.exec(id);
      if (levelMatch) { startChallenge(Number(levelMatch[1])); return; }
      switch (id) {
        case 'start-easy': startMatch('ai', 'easy'); break;
        case 'start-medium': startMatch('ai', 'medium'); break;
        case 'start-hard': startMatch('ai', 'hard'); break;
        case 'start-hotseat': startMatch('hotseat', 'medium'); break;
        case 'start-challenge': showLevels(); break;
        case 'challenge-retry': startChallenge(G.challenge.levelIndex); break;
        case 'challenge-next':
          if (G.challenge.levelIndex + 1 < HOF.Challenges.LEVELS.length) {
            startChallenge(G.challenge.levelIndex + 1);
          } else {
            showLevels();
          }
          break;
        case 'challenge-levels': showLevels(); break;
        case 'deliver': deliverHumanShot(); break;
        case 'curl-up': G.actions.setCurl(-1); break;
        case 'curl-down': G.actions.setCurl(1); break;
        case 'help': G.helpOpen = true; break;
        case 'close-help': G.helpOpen = false; break;
        case 'pause': G.paused = !G.paused; break;
        case 'resume': G.paused = false; break;
        case 'mute': G.actions.toggleMute(); break;
        case 'quit-title': goToTitle(); break;
        case 'back-title': goToTitle(); break;
        case 'new-match':
        case 'play-again':
          if (G.match.mode === 'challenge') startChallenge(G.challenge.levelIndex);
          else startMatch(G.match.mode, G.match.difficulty);
          break;
        case 'next-end':
          if (G.match.finished) {
            G.phase = 'matchEnd';
            showCallout(HOF.TEAMS[G.match.winner].name + ' WIN!', '#ffd34d');
          } else {
            M.startNextEnd(G.match);
            G.phase = 'aim';
            G.brushTrail = [];
            G.stoneTrail = [];
            G.aiTimer = 0;
            resetAimForTurn();
            showCallout(M.endLabel(G.match), '#7fd4c1');
            G.message = turnMessage();
          }
          break;
        case 'concede': {
          var now = performance.now();
          if (now - G.confirmConcedeAt < 3000) {
            var conceder = G.match.mode === 'ai' ? 'ruby' : (thrower() || 'ruby');
            M.concede(G.match, conceder);
            G.phase = 'matchEnd';
            G.message = HOF.TEAMS[conceder].name + ' concede the match.';
          } else {
            G.confirmConcedeAt = now;
            G.message = 'Concede the match? Click Concede again to shake hands.';
          }
          break;
        }
        default: break;
      }
    },
  };

  // ---------------------------------------------------------- update loop
  function updateSweeping(dt, time) {
    var stone = activeStone();
    var humanSweep = (G.sweepKeyHeld || G.sweepMouseHeld || G.sweepButtonHeld) &&
      stone && isHumanStone(stone.team);
    var aiSweep = false;
    if (stone && G.aiShot && G.aiShot.sweepPlan.active && stone.team === 'amber') {
      aiSweep = stone.x >= G.aiShot.sweepPlan.fromX && stone.x <= G.aiShot.sweepPlan.toX &&
        P.stoneSpeed(stone) > 60;
    }
    G.sweeping = !!(stone && P.stoneSpeed(stone) > 10 && (humanSweep || aiSweep));
    HOF.Audio.setSweeping(G.sweeping);
    if (G.sweeping && stone) {
      // Brush works back and forth just ahead of the stone.
      var sway = Math.sin(time * 0.028) * 24;
      G.brush = {
        x: stone.x + 38,
        y: stone.y + sway,
        tilt: Math.cos(time * 0.028) * 0.38,
      };
      G.trailTimer -= dt;
      if (G.trailTimer <= 0) {
        G.trailTimer = 0.045;
        G.brushTrail.push({ x: G.brush.x, y: G.brush.y, age: 0, tilt: G.brush.tilt });
        if (G.brushTrail.length > 110) G.brushTrail.shift();
      }
    } else {
      G.brush = null;
    }
  }

  function update(dt, time) {
    // Brush trail fades whether or not anyone is sweeping now.
    G.brushTrail.forEach(function ageMark(mark) { mark.age += dt; });
    G.brushTrail = G.brushTrail.filter(function fresh(mark) { return mark.age < 2.4; });

    G.lastStoneDrama = G.screen === 'game' && G.match.mode !== 'challenge' &&
      M.isLastStoneOfEnd(G.match) &&
      (G.phase === 'aim' || G.phase === 'sliding') &&
      Math.abs(M.totalScore(G.match, 'ruby') - M.totalScore(G.match, 'amber')) <= 3;

    if (G.screen !== 'game' || G.paused || G.helpOpen) return;

    if (G.phase === 'aim') {
      var team = thrower();
      if (team) {
        var zone = HOF.zoneForSpeed(HOF.speedForWeight(G.weight));
        G.shotLabel = isHumanTurn()
          ? HOF.TEAMS[team].name + ' · ' + zone.name + ' weight'
          : HOF.TEAMS[team].name + ' · reading the ice';
      }
      if (G.match.mode === 'ai' && team === 'amber') {
        G.aiTimer += dt;
        if (G.aiTimer > 1.05) {
          G.aiTimer = 0;
          deliverAiShot();
        }
      }
      return;
    }

    if (G.phase === 'sliding') {
      updateSweeping(dt, time);
      var stone = activeStone();
      var subSteps = Math.max(1, Math.ceil(dt / (1 / 240)));
      var stepDt = dt / subSteps;
      for (var i = 0; i < subSteps; i++) {
        P.stepStones(G.match.stones, stepDt, {
          sweepStoneId: G.sweeping && stone ? stone.id : -999,
          onCollide: function onCollide(a, b, impact) {
            HOF.Audio.collision(impact);
          },
        });
      }
      if (stone && !stone.removed) {
        HOF.Audio.setSlideSpeed(P.stoneSpeed(stone));
        var lastPoint = G.stoneTrail[G.stoneTrail.length - 1];
        if (!lastPoint || Math.hypot(stone.x - lastPoint.x, stone.y - lastPoint.y) > 14) {
          G.stoneTrail.push({ x: stone.x, y: stone.y });
        }
      }
      if (!P.anyStoneMoving(G.match.stones)) finishShot();
    }
  }

  var lastTime = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (G.demoFrozen) {
      // Showcase scenes render one genuine, frozen state.
      HOF.Render.drawScene(ctx, G, 1200);
    } else {
      update(dt, now);
      HOF.Render.drawScene(ctx, G, now);
    }
    requestAnimationFrame(frame);
  }

  // ---------------------------------------------------------- boot
  HOF.Input.attach(canvas, G);
  goToTitle();
  var demoMatch = /#demo=([a-z]+)/.exec(window.location.hash || '');
  if (demoMatch) HOF.Demo.setup(G, demoMatch[1]);
  requestAnimationFrame(frame);
})();

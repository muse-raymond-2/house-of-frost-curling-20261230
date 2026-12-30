// render.js — all drawing: the aurora rink, sheet markings, stones, brush and
// trail, aim prediction, scoreboard, side panel, banners and overlays. Every
// frame re-registers its buttons through HOF.UI, so the visible controls and
// the clickable controls can never disagree.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Render = (function buildRender() {
  var S = HOF.SHEET;
  var UI = HOF.UI;
  var P = HOF.Physics;
  var M = HOF.Match;
  var iceTexture = null;

  // ------------------------------------------------------------ background
  function drawBackground(ctx, time) {
    ctx.fillStyle = '#0a1c30';
    ctx.fillRect(0, 0, 1280, 720);
    // Aurora bands: three translucent ribbons across the top of the hall.
    var bands = [
      { color: 'rgba(46,204,170,0.20)', y: 6, amp: 16, phase: 0 },
      { color: 'rgba(64,140,255,0.16)', y: 26, amp: 20, phase: 1.7 },
      { color: 'rgba(150,90,255,0.12)', y: 48, amp: 14, phase: 3.4 },
    ];
    bands.forEach(function drawBand(band) {
      ctx.beginPath();
      for (var x = 0; x <= 1280; x += 32) {
        var y = band.y + Math.sin(x / 260 + band.phase + time * 0.00012) * band.amp;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (var x2 = 1280; x2 >= 0; x2 -= 32) {
        var y2 = band.y + 30 + Math.sin(x2 / 260 + band.phase + time * 0.00012) * band.amp;
        ctx.lineTo(x2, y2);
      }
      ctx.closePath();
      ctx.fillStyle = band.color;
      ctx.fill();
    });
    // Sparse snow sparkle in the dark margins.
    var rng = HOF.makeRng(20261230);
    ctx.fillStyle = 'rgba(220,240,255,0.5)';
    for (var i = 0; i < 90; i++) {
      var sx = rng() * 1280, sy = rng() * 720;
      if (sx > 8 && sx < 1066 && sy > 66 && sy < 630) continue;
      ctx.fillRect(sx, sy, 2, 2);
    }
  }

  // ------------------------------------------------------------ top bar
  function drawTopBar(ctx, G) {
    var match = G.match;
    UI.drawText(ctx, 'HOUSE OF FROST', 26, 26, 25, '#eaf6ff', 'left', 800);
    UI.drawText(ctx, 'A U R O R A   C U R L I N G   C L U B', 27, 50, 11, '#7fd4c1', 'left', 700);

    // Central scoreboard card: end, score, hammer.
    UI.drawPanel(ctx, 336, 8, 452, 56, 'rgba(10,38,58,0.92)', 'rgba(127,212,193,0.5)');
    UI.drawText(ctx, M.endLabel(match), 356, 37, 17, '#ffd34d', 'left', 800);
    var rubyTotal = M.totalScore(match, 'ruby');
    var amberTotal = M.totalScore(match, 'amber');
    UI.drawText(ctx, 'RUBY', 512, 37, 19, '#ff8b96', 'right', 800);
    UI.drawText(ctx, rubyTotal + ' — ' + amberTotal, 562, 37, 26, '#ffffff', 'center', 800);
    UI.drawText(ctx, 'AMBER', 612, 37, 19, '#ffc95e', 'left', 800);
    // Hammer pill: last-stone advantage, always on screen.
    var hammerTeam = HOF.TEAMS[match.hammer];
    UI.roundRect(ctx, 684, 20, 92, 34, 17);
    ctx.fillStyle = hammerTeam.handle;
    ctx.fill();
    UI.drawText(ctx, 'HAMMER', 730, 31, 10, hammerTeam.text, 'center', 800);
    UI.drawText(ctx, hammerTeam.name, 730, 45, 13, hammerTeam.text, 'center', 800);

    drawEndTable(ctx, G, 804, 8);
  }

  // Per-end score grid (ends 1..6 plus extra end when it happens).
  function drawEndTable(ctx, G, x, y) {
    var match = G.match;
    var cols = Math.max(match.maxEnds, match.scores.ruby.length, match.end);
    var colW = 52, labelW = 74;
    var w = labelW + cols * colW + 56;
    UI.drawPanel(ctx, x, y, Math.min(w, 468), 56, 'rgba(10,38,58,0.92)', 'rgba(127,212,193,0.5)');
    UI.drawText(ctx, 'END', x + labelW - 8, y + 14, 11, '#9fc6d8', 'right', 700);
    for (var e = 0; e < cols; e++) {
      var cx = x + labelW + e * colW + colW / 2;
      var isCurrent = e + 1 === match.end && !match.finished;
      if (isCurrent) {
        UI.roundRect(ctx, cx - colW / 2 + 3, y + 4, colW - 6, 48, 7);
        ctx.fillStyle = 'rgba(255,211,77,0.16)';
        ctx.fill();
      }
      UI.drawText(ctx, e + 1 > match.maxEnds ? 'X' : String(e + 1), cx, y + 14, 12,
        isCurrent ? '#ffd34d' : '#9fc6d8', 'center', 800);
      drawEndCell(ctx, match, 'ruby', e, cx, y + 32);
      drawEndCell(ctx, match, 'amber', e, cx, y + 47);
    }
    var totalX = x + labelW + cols * colW + 26;
    UI.drawText(ctx, 'TOT', totalX, y + 14, 11, '#9fc6d8', 'center', 700);
    UI.drawText(ctx, String(M.totalScore(match, 'ruby')), totalX, y + 32, 15, '#ff8b96', 'center', 800);
    UI.drawText(ctx, String(M.totalScore(match, 'amber')), totalX, y + 47, 15, '#ffc95e', 'center', 800);
    UI.drawText(ctx, 'RUBY', x + labelW - 8, y + 32, 11, '#ff8b96', 'right', 800);
    UI.drawText(ctx, 'AMBER', x + labelW - 8, y + 47, 11, '#ffc95e', 'right', 800);
  }

  function drawEndCell(ctx, match, team, endIndex, cx, cy) {
    var played = endIndex < match.scores[team].length;
    var value = played ? String(match.scores[team][endIndex]) : '·';
    UI.drawText(ctx, value, cx, cy, 14,
      played ? '#ffffff' : 'rgba(159,198,216,0.45)', 'center', 800);
  }

  // ------------------------------------------------------------ the sheet
  function makeIceTexture() {
    var canvas = document.createElement('canvas');
    canvas.width = S.w; canvas.height = S.h;
    var c = canvas.getContext('2d');
    c.fillStyle = '#e9f4f9';
    c.fillRect(0, 0, S.w, S.h);
    // Long sheen bands from the hall lights.
    for (var i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? 'rgba(255,255,255,0.20)' : 'rgba(170,205,228,0.16)';
      c.fillRect(0, i * (S.h / 5), S.w, S.h / 10);
    }
    // Pebbled ice: thousands of tiny frozen droplets, kept very subtle.
    var rng = HOF.makeRng(987654);
    for (var n = 0; n < 1400; n++) {
      var x = rng() * S.w, y = rng() * S.h;
      c.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.26)' : 'rgba(150,190,215,0.20)';
      c.beginPath();
      c.arc(x, y, 1 + rng() * 1.4, 0, Math.PI * 2);
      c.fill();
    }
    // Faint skate scuffs near the house and hack.
    c.strokeStyle = 'rgba(140,180,205,0.10)';
    c.lineWidth = 2;
    for (var s = 0; s < 12; s++) {
      var cx = rng() > 0.5 ? S.teeX - S.x + (rng() - 0.5) * 320 : 90 + rng() * 200;
      var cy = S.h / 2 + (rng() - 0.5) * 340;
      c.beginPath();
      c.arc(cx, cy, 14 + rng() * 30, rng() * 6.28, rng() * 2 + 0.4);
      c.stroke();
    }
    return canvas;
  }

  function drawSheet(ctx, G, time) {
    // Boards around the ice, with the club name painted along them.
    UI.roundRect(ctx, 10, 70, 1052, 556, 18);
    ctx.fillStyle = '#123a4d';
    ctx.fill();
    ctx.strokeStyle = '#2a6a86';
    ctx.lineWidth = 2;
    ctx.stroke();
    UI.drawText(ctx, 'HOUSE OF FROST  ·  AURORA RINK  ·  EST. 2026', 536, 80, 11,
      'rgba(190,230,245,0.75)', 'center', 800);
    UI.drawText(ctx, 'HOUSE OF FROST  ·  AURORA RINK', 536, 618, 11,
      'rgba(190,230,245,0.55)', 'center', 800);

    if (!iceTexture) iceTexture = makeIceTexture();
    ctx.save();
    UI.roundRect(ctx, S.x, S.y, S.w, S.h, 8);
    ctx.clip();
    ctx.drawImage(iceTexture, S.x, S.y);

    // Guard zone tint between the far hog line and the house.
    ctx.fillStyle = 'rgba(47,111,178,0.07)';
    ctx.fillRect(S.hogFarX, S.y, S.teeX - S.houseR - S.hogFarX, S.h);

    drawHouse(ctx);
    drawSheetLines(ctx);
    drawHack(ctx);

    // Brush trail under the stones: polished streaks where sweepers worked.
    drawBrushTrail(ctx, G);
    // Faint path the delivered stone has travelled.
    drawStoneTrail(ctx, G);

    if (G.phase === 'aim' && G.screen === 'game') drawAim(ctx, G, time);
    drawStones(ctx, G, time);
    if (G.phase === 'sliding' && G.sweeping) drawBrush(ctx, G, time);
    ctx.restore();

    // Last-stone drama: a breathing gold frame around the sheet.
    if (G.lastStoneDrama && G.screen === 'game') {
      var pulse = 0.45 + 0.35 * Math.sin(time * 0.006);
      UI.roundRect(ctx, 10, 70, 1052, 556, 18);
      ctx.strokeStyle = 'rgba(255,211,77,' + pulse.toFixed(3) + ')';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
  }

  function drawHouse(ctx) {
    var rings = [
      { r: S.ringR[0], color: '#2f6fb2' },
      { r: S.ringR[1], color: '#f4f9fc' },
      { r: S.ringR[2], color: '#d7263d' },
      { r: S.buttonR + 6, color: '#f4f9fc' },
    ];
    rings.forEach(function drawRing(ring) {
      ctx.beginPath();
      ctx.arc(S.teeX, S.cy, ring.r, 0, Math.PI * 2);
      ctx.fillStyle = ring.color;
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(S.teeX, S.cy, 5, 0, Math.PI * 2);
    ctx.fillStyle = '#123a4d';
    ctx.fill();
    // Ring edge definition so the house reads at small size.
    ctx.beginPath();
    ctx.arc(S.teeX, S.cy, S.houseR, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(18,58,77,0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  function drawSheetLines(ctx) {
    var top = S.y, bottom = S.y + S.h;
    // Centre line.
    ctx.strokeStyle = 'rgba(215,38,61,0.55)';
    ctx.lineWidth = 2;
    line(ctx, S.x, S.cy, S.x + S.w, S.cy);
    // Hog lines: thick red.
    ctx.strokeStyle = '#d7263d';
    ctx.lineWidth = 7;
    line(ctx, S.hogNearX, top, S.hogNearX, bottom);
    line(ctx, S.hogFarX, top, S.hogFarX, bottom);
    // Tee line and back line.
    ctx.strokeStyle = 'rgba(47,111,178,0.65)';
    ctx.lineWidth = 2.5;
    line(ctx, S.teeX, top, S.teeX, bottom);
    ctx.strokeStyle = 'rgba(18,58,77,0.7)';
    line(ctx, S.backX, top, S.backX, bottom);
    // Side lines.
    ctx.strokeStyle = 'rgba(18,58,77,0.55)';
    ctx.lineWidth = 3;
    line(ctx, S.x + 2, top + 2, S.x + S.w - 2, top + 2);
    line(ctx, S.x + 2, bottom - 2, S.x + S.w - 2, bottom - 2);

    // Small painted labels so the markings explain themselves.
    var labelColor = 'rgba(18,58,77,0.62)';
    UI.drawText(ctx, 'HACK', S.hackX, top + 18, 12, labelColor, 'center', 800);
    UI.drawText(ctx, 'HOG LINE', S.hogFarX, top + 18, 12, 'rgba(180,20,40,0.75)', 'center', 800);
    UI.drawText(ctx, 'GUARD ZONE', (S.hogFarX + S.teeX - S.houseR) / 2, bottom - 16, 11, labelColor, 'center', 800);
    UI.drawText(ctx, 'THE HOUSE', S.teeX, top + 18, 12, labelColor, 'center', 800);
    UI.drawText(ctx, 'BACK LINE', S.backX, bottom - 16, 10, labelColor, 'center', 800);
  }

  function line(ctx, x1, y1, x2, y2) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  function drawHack(ctx) {
    // Two footholds set into the ice at the delivery end.
    [-26, 26].forEach(function drawFoothold(offset) {
      UI.roundRect(ctx, S.hackX - 30, S.cy + offset - 9, 44, 18, 6);
      ctx.fillStyle = '#33566b';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    });
  }

  // ------------------------------------------------------------ stones
  function drawStones(ctx, G, time) {
    var position = M.scorePosition(G.match.stones);
    var countingIds = {};
    position.counting.forEach(function mark(s) { countingIds[s.id] = true; });
    // Resting stones first, the moving stone last so it rides on top.
    var ordered = G.match.stones.slice().sort(function movingLast(a, b) {
      return (P.stoneSpeed(a) > 0 ? 1 : 0) - (P.stoneSpeed(b) > 0 ? 1 : 0);
    });
    ordered.forEach(function drawOne(stone) {
      if (stone.removed) return;
      drawStone(ctx, stone, {
        counting: !!countingIds[stone.id],
        closest: position.closest === stone,
        time: time,
      });
    });
    // The stone about to be delivered waits in the hack during aiming.
    if (G.phase === 'aim' && G.screen === 'game') {
      var thrower = M.currentThrower(G.match);
      if (thrower) {
        drawStone(ctx, {
          id: -7, team: thrower, x: S.hackX, y: S.cy,
          angle: -0.5 * G.curlDir, vx: 0, vy: 0,
        }, { ghost: false, time: time });
      }
    }
  }

  function drawStone(ctx, stone, opts) {
    opts = opts || {};
    var team = HOF.TEAMS[stone.team];
    var r = S.stoneR;
    ctx.save();
    ctx.translate(stone.x, stone.y);
    // Shadow.
    ctx.beginPath();
    ctx.ellipse(3, 5, r * 0.98, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,58,77,0.30)';
    ctx.fill();
    // Counting stones wear a gold ring; the closest stone a brighter one.
    if (opts.counting) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = opts.closest ? '#ffb400' : 'rgba(255,180,0,0.65)';
      ctx.lineWidth = opts.closest ? 3.4 : 2.4;
      ctx.stroke();
    }
    // Granite body.
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = '#c9d4da';
    ctx.fill();
    ctx.strokeStyle = '#7e939e';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
    ctx.fillStyle = '#dde7ec';
    ctx.fill();
    // Speckles, fixed per stone so they rotate with it.
    var rng = HOF.makeRng(stone.id * 7919 + 13);
    ctx.fillStyle = 'rgba(90,115,128,0.55)';
    for (var i = 0; i < 7; i++) {
      var a = rng() * Math.PI * 2, d = 4 + rng() * (r - 8);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }
    // Team-colour handle, rotating as the stone turns.
    ctx.rotate(stone.angle || 0);
    UI.roundRect(ctx, -r + 3, -5, (r - 3) * 2, 10, 5);
    ctx.fillStyle = team.handle;
    ctx.fill();
    ctx.strokeStyle = team.handleDark;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fillStyle = team.handleDark;
    ctx.fill();
    ctx.restore();
  }

  // ------------------------------------------------------------ brush
  function drawBrushTrail(ctx, G) {
    G.brushTrail.forEach(function drawTrailMark(mark) {
      var alpha = Math.max(0, 1 - mark.age / 2.4);
      if (alpha <= 0) return;
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.tilt || 0);
      ctx.beginPath();
      ctx.ellipse(0, 0, 24, 8, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(110,205,235,' + (alpha * 0.30).toFixed(3) + ')';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 0, 20, 5.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,' + (alpha * 0.5).toFixed(3) + ')';
      ctx.fill();
      ctx.restore();
    });
  }

  function drawStoneTrail(ctx, G) {
    if (G.stoneTrail.length < 2) return;
    ctx.beginPath();
    G.stoneTrail.forEach(function point(p, i) {
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    });
    ctx.strokeStyle = 'rgba(47,111,178,0.35)';
    ctx.lineWidth = 3;
    ctx.setLineDash([2, 7]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // The sweeper's brush, working back and forth just ahead of the stone.
  function drawBrush(ctx, G, time) {
    var brush = G.brush;
    if (!brush) return;
    ctx.save();
    ctx.translate(brush.x, brush.y);
    ctx.rotate(brush.tilt);
    // Handle angling up and back toward the sweeper.
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    line(ctx, 0, 0, -64, -52);
    // Brush head with bristles.
    UI.roundRect(ctx, -34, -9, 68, 18, 7);
    ctx.fillStyle = '#0e7c86';
    ctx.fill();
    ctx.strokeStyle = '#083f45';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 2;
    for (var i = -28; i <= 28; i += 8) line(ctx, i, 8, i - 3, 15);
    ctx.restore();
  }

  // ------------------------------------------------------------ aiming
  function drawAim(ctx, G, time) {
    var thrower = M.currentThrower(G.match);
    if (!thrower) return;
    var humanTurn = G.match.mode === 'hotseat' || thrower === 'ruby';
    if (!humanTurn && !G.demoAim) return;
    // Predicted line: simulated with the real physics, dots fading out past
    // the far hog line — you read the ice from there, sweeper included.
    if (G.predictedPath && G.predictedPath.length > 1) {
      G.predictedPath.forEach(function drawDot(point, i) {
        if (i % 2 === 1) return;
        var fade = point.x > S.hogFarX
          ? Math.max(0.08, 1 - (point.x - S.hogFarX) / 190) : 0.85;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(18,58,77,' + fade.toFixed(3) + ')';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(point.x, point.y, 1.6, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,255,255,' + fade.toFixed(3) + ')';
        ctx.fill();
      });
    }
    // Aim line and target reticle.
    ctx.strokeStyle = 'rgba(215,38,61,0.65)';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 6]);
    line(ctx, S.hackX, S.cy, G.aimTarget.x, G.aimTarget.y);
    ctx.setLineDash([]);
    var pulse = 11 + Math.sin(time * 0.008) * 2;
    ctx.beginPath();
    ctx.arc(G.aimTarget.x, G.aimTarget.y, pulse, 0, Math.PI * 2);
    ctx.strokeStyle = '#d7263d';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(G.aimTarget.x, G.aimTarget.y, 2.6, 0, Math.PI * 2);
    ctx.fillStyle = '#d7263d';
    ctx.fill();
    // Curl direction arrow curving away from the hack.
    var dir = G.curlDir;
    ctx.strokeStyle = '#0e7c86';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(S.hackX + 34, S.cy + dir * 8);
    ctx.quadraticCurveTo(S.hackX + 104, S.cy + dir * 10, S.hackX + 142, S.cy + dir * 44);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(S.hackX + 142, S.cy + dir * 44);
    ctx.lineTo(S.hackX + 126, S.cy + dir * 40);
    ctx.lineTo(S.hackX + 138, S.cy + dir * 26);
    ctx.closePath();
    ctx.fillStyle = '#0e7c86';
    ctx.fill();
    UI.drawText(ctx, dir > 0 ? 'bends down' : 'bends up',
      S.hackX + 152, S.cy + dir * 50, 13, '#0e5a63', 'left', 800);
  }

  // ------------------------------------------------------------ side panel
  function drawSidePanel(ctx, G) {
    var match = G.match;
    UI.drawPanel(ctx, 1064, 84, 200, 528, 'rgba(10,38,58,0.94)', 'rgba(127,212,193,0.45)');
    var thrower = M.currentThrower(match);
    var pillTeamId = thrower;
    if (G.phase === 'sliding' && G.activeStoneId !== null) {
      for (var si = 0; si < match.stones.length; si++) {
        if (match.stones[si].id === G.activeStoneId) pillTeamId = match.stones[si].team;
      }
    }
    var turnTeam = pillTeamId ? HOF.TEAMS[pillTeamId] : null;

    if (G.screen === 'title') {
      UI.drawText(ctx, 'SIX ENDS', 1164, 130, 20, '#ffd34d', 'center', 800);
      UI.drawText(ctx, '8 stones a side', 1164, 158, 14, '#cfe8f5', 'center', 600);
      UI.drawText(ctx, 'hammer to the loser', 1164, 180, 14, '#cfe8f5', 'center', 600);
      UI.drawText(ctx, 'of the last end', 1164, 202, 14, '#cfe8f5', 'center', 600);
      UI.drawText(ctx, 'Closest stone scores.', 1164, 250, 14, '#ffffff', 'center', 700);
      UI.drawText(ctx, 'Sweep to hold the line.', 1164, 274, 14, '#ffffff', 'center', 700);
      UI.drawText(ctx, 'Mind the hog line!', 1164, 298, 14, '#ff8b96', 'center', 700);
      return;
    }

    // Whose stone, and what they are doing.
    if (turnTeam && G.phase !== 'summary' && G.phase !== 'matchEnd') {
      UI.roundRect(ctx, 1080, 98, 168, 40, 12);
      ctx.fillStyle = turnTeam.handle;
      ctx.fill();
      var action = G.phase === 'sliding' ? 'STONE AWAY'
        : (match.mode === 'ai' && pillTeamId === 'amber' ? 'THINKING…' : 'TO THROW');
      UI.drawText(ctx, turnTeam.name + ' ' + action, 1164, 118, 16, turnTeam.text, 'center', 800);
    } else {
      UI.drawText(ctx, match.finished ? 'MATCH OVER' : 'END COMPLETE', 1164, 118, 16, '#ffd34d', 'center', 800);
    }
    if (G.shotLabel) {
      UI.drawText(ctx, G.shotLabel, 1164, 152, 13.5, '#9fe8d8', 'center', 700);
    }

    drawStonesRemaining(ctx, G, 1080, 168);
    drawWeightMeter(ctx, G);
    drawShotControls(ctx, G);
  }

  function drawStonesRemaining(ctx, G, x, y) {
    ['ruby', 'amber'].forEach(function drawRow(teamId, row) {
      var team = HOF.TEAMS[teamId];
      var remaining = M.stonesRemaining(G.match, teamId);
      var cy = y + row * 30;
      UI.drawText(ctx, team.name, x, cy, 12, team.handle === '#f2a007' ? '#ffc95e' : '#ff8b96', 'left', 800);
      if (G.match.hammer === teamId) {
        UI.drawText(ctx, '⚒', x + 48, cy, 13, '#ffd34d', 'left', 800);
      }
      for (var i = 0; i < HOF.TUNING.stonesPerEnd; i++) {
        var cx = x + 60 + i * 16.5;
        ctx.beginPath();
        ctx.arc(cx, cy, 7.2, 0, Math.PI * 2);
        if (i < remaining) {
          ctx.fillStyle = '#dde7ec';
          ctx.fill();
          ctx.strokeStyle = '#7e939e';
          ctx.lineWidth = 1.4;
          ctx.stroke();
          UI.roundRect(ctx, cx - 5, cy - 2.2, 10, 4.4, 2.2);
          ctx.fillStyle = team.handle;
          ctx.fill();
        } else {
          ctx.strokeStyle = 'rgba(159,198,216,0.35)';
          ctx.lineWidth = 1.2;
          ctx.stroke();
        }
      }
    });
  }

  function drawWeightMeter(ctx, G) {
    var meter = UI.WEIGHT_METER;
    UI.drawText(ctx, 'WEIGHT', 1164, meter.y - 16, 13, '#9fc6d8', 'center', 800);
    // Zone bands, top (takeout) to bottom (short).
    HOF.WEIGHT_ZONES.forEach(function drawZone(zone) {
      var yTop = UI.meterYForSpeed(Math.min(zone.max, 510));
      var yBottom = UI.meterYForSpeed(zone.min);
      ctx.fillStyle = zone.color;
      ctx.fillRect(meter.x, yTop, meter.w, Math.max(2, yBottom - yTop));
      UI.drawText(ctx, zone.name, meter.x - 8, (yTop + yBottom) / 2, 12.5,
        '#cfe8f5', 'right', 800);
    });
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(meter.x, meter.y, meter.w, meter.h);
    // Current weight marker with the called zone name.
    var speed = HOF.speedForWeight(G.weight);
    var markerY = UI.meterYForWeight(G.weight);
    ctx.beginPath();
    ctx.moveTo(meter.x + meter.w + 4, markerY);
    ctx.lineTo(meter.x + meter.w + 16, markerY - 8);
    ctx.lineTo(meter.x + meter.w + 16, markerY + 8);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.fillRect(meter.x - 2, markerY - 1.6, meter.w + 4, 3.2);
    var zone = HOF.zoneForSpeed(speed);
    UI.roundRect(ctx, 1080, meter.y + meter.h + 8, 168, 26, 8);
    ctx.fillStyle = zone.color;
    ctx.fill();
    UI.drawText(ctx, zone.name + ' WEIGHT', 1164, meter.y + meter.h + 21, 13.5, '#ffffff', 'center', 800);
  }

  function drawShotControls(ctx, G) {
    var match = G.match;
    var thrower = M.currentThrower(match);
    var humanAim = G.phase === 'aim' && thrower &&
      (match.mode === 'hotseat' || thrower === 'ruby');
    var y = 516;
    // Curl direction toggle.
    var upButton = UI.addButton('curl-up', 1080, y, 82, 34, '⟲ bends up',
      { fill: '#14586e', fontSize: 12.5, selected: G.curlDir === -1, disabled: !humanAim });
    var downButton = UI.addButton('curl-down', 1166, y, 82, 34, '⟳ bends down',
      { fill: '#14586e', fontSize: 12.5, selected: G.curlDir === 1, disabled: !humanAim });
    UI.drawButton(ctx, upButton, G.hoverId === 'curl-up', G.pressedId === 'curl-up');
    UI.drawButton(ctx, downButton, G.hoverId === 'curl-down', G.pressedId === 'curl-down');

    if (G.phase === 'sliding') {
      var sweepButton = UI.addButton('sweep-hold', 1080, y + 42, 168, 46,
        G.sweeping ? 'SWEEPING!' : 'HOLD TO SWEEP',
        { fill: G.sweeping ? '#0e7c86' : '#14586e', fontSize: 17, hold: true });
      UI.drawButton(ctx, sweepButton, G.hoverId === 'sweep-hold', G.sweeping);
    } else {
      var deliverLabel = humanAim ? 'DELIVER  (Space)'
        : (G.phase === 'aim' ? 'AMBER TO THROW' : '—');
      var deliverButton = UI.addButton('deliver', 1080, y + 42, 168, 46, deliverLabel,
        { fill: '#1e8a4c', fontSize: 16, disabled: !humanAim });
      UI.drawButton(ctx, deliverButton, G.hoverId === 'deliver', G.pressedId === 'deliver');
    }
  }

  // ------------------------------------------------------------ bottom bar
  function drawBottomBar(ctx, G) {
    UI.drawPanel(ctx, 10, 634, 1254, 76, 'rgba(10,38,58,0.92)', 'rgba(127,212,193,0.4)');
    var message = G.message || '';
    UI.drawText(ctx, message, 28, 658, 19, '#ffffff', 'left', 700);
    var hint = G.screen === 'title'
      ? 'Mouse or keyboard · H help · M sound'
      : 'Aim: mouse / ←→ · Weight: ↑↓ or drag meter · Curl: Q/E · Space deliver & sweep · H help · Esc pause';
    UI.drawText(ctx, hint, 28, 690, 13, '#9fc6d8', 'left', 600);

    // Small utility buttons, always available during a match.
    if (G.screen === 'game') {
      var defs = [
        { id: 'help', label: 'Help (H)' },
        { id: 'pause', label: G.paused ? 'Resume' : 'Pause' },
        { id: 'mute', label: G.muted ? 'Sound: off' : 'Sound: on' },
        { id: 'concede', label: 'Concede' },
        { id: 'new-match', label: 'New match' },
      ];
      defs.forEach(function drawUtility(def, i) {
        var bx = 806 + i * 92;
        var button = UI.addButton(def.id, bx, 650, 86, 44, def.label,
          { fill: '#123a4d', fontSize: 12.5 });
        UI.drawButton(ctx, button, G.hoverId === def.id, G.pressedId === def.id);
      });
    }
  }

  // ------------------------------------------------------------ banners
  function drawCallout(ctx, G, time) {
    if (!G.callout) return;
    var age = (time - G.callout.at) / 1000;
    if (age > 2.6) return;
    var alpha = age < 0.15 ? age / 0.15 : (age > 2.0 ? Math.max(0, 1 - (age - 2.0) / 0.6) : 1);
    var scale = 1 + Math.max(0, 0.25 - age) * 0.9;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(536, 148);
    ctx.scale(scale, scale);
    ctx.font = '800 40px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 7;
    ctx.strokeStyle = 'rgba(10,38,58,0.85)';
    ctx.strokeText(G.callout.text, 0, 0);
    ctx.fillStyle = G.callout.color || '#ffd34d';
    ctx.fillText(G.callout.text, 0, 0);
    ctx.restore();
  }

  // ------------------------------------------------------------ overlays
  function dimSheet(ctx, alpha) {
    ctx.fillStyle = 'rgba(6,22,38,' + alpha + ')';
    ctx.fillRect(0, 0, 1280, 720);
  }

  function drawTitleOverlay(ctx, G, time) {
    dimSheet(ctx, 0.42);
    UI.drawPanel(ctx, 196, 116, 680, 492, 'rgba(8,32,50,0.96)', 'rgba(127,212,193,0.65)');
    UI.drawText(ctx, 'HOUSE OF FROST', 536, 168, 52, '#eaf6ff', 'center', 800);
    UI.drawText(ctx, 'A U R O R A   C U R L I N G   C L U B', 536, 204, 15, '#7fd4c1', 'center', 700);
    UI.drawText(ctx, 'Six ends. Eight stones a side. Closest to the button scores —',
      536, 240, 16.5, '#cfe8f5', 'center', 600);
    UI.drawText(ctx, 'and the hammer changes hands every end you lose.',
      536, 264, 16.5, '#cfe8f5', 'center', 600);

    UI.drawText(ctx, 'PLAY AS RUBY AGAINST THE AMBER SKIP', 536, 302, 13, '#9fc6d8', 'center', 800);
    var difficulties = [
      { id: 'start-easy', label: 'Easy\nclub night', fill: '#1e8a4c' },
      { id: 'start-medium', label: 'Medium\na real skip', fill: '#b97700' },
      { id: 'start-hard', label: 'Hard\nchampionship', fill: '#b01e32' },
    ];
    difficulties.forEach(function drawDifficulty(def, i) {
      var button = UI.addButton(def.id, 252 + i * 196, 322, 180, 62, def.label,
        { fill: def.fill, fontSize: 17 });
      UI.drawButton(ctx, button, G.hoverId === def.id, G.pressedId === def.id);
    });
    var hotseat = UI.addButton('start-hotseat', 348, 400, 376, 52,
      '2 PLAYERS — same keyboard, take turns', { fill: '#14586e', fontSize: 16 });
    UI.drawButton(ctx, hotseat, G.hoverId === 'start-hotseat', G.pressedId === 'start-hotseat');

    UI.drawText(ctx, 'HOW TO PLAY', 536, 482, 13, '#9fc6d8', 'center', 800);
    var lines = [
      'Move the mouse to aim · Q/E choose the bend · ↑↓ or drag the meter for weight',
      'Space (or DELIVER) throws · hold Space or the mouse to sweep the stone home',
      'Sweeping carries the stone farther and holds its line. Stones short of the',
      'far hog line are removed. No undo — like the real sheet.  H for full rules.',
    ];
    lines.forEach(function drawHowLine(text, i) {
      UI.drawText(ctx, text, 536, 506 + i * 24, 14.5, '#e6f3fa', 'center', 600);
    });
  }

  function drawHelpOverlay(ctx, G) {
    dimSheet(ctx, 0.55);
    UI.drawPanel(ctx, 236, 84, 808, 552, 'rgba(8,32,50,0.97)', 'rgba(127,212,193,0.65)');
    UI.drawText(ctx, 'HOW CURLING WORKS HERE', 640, 122, 28, '#eaf6ff', 'center', 800);
    var sections = [
      ['THE MATCH', 'Six ends, eight stones per team per end, alternating throws. The team ' +
        'with hammer throws last. Whoever scores gives up hammer next end; a blank end ' +
        '(nobody in the house) keeps hammer where it is. Tied after six? Extra end.'],
      ['SCORING', 'Only the team with the stone closest to the button scores — one point ' +
        'for each of its stones closer than the opponent\'s best. Counting stones wear ' +
        'a gold ring so you can read the house at a glance.'],
      ['THE SHOT', 'Aim with the mouse (or ←/→), pick the bend with Q/E, set weight with ' +
        '↑/↓ or the meter: GUARD stops in front of the house, DRAW stops in it, HIT moves ' +
        'stones, TAKEOUT removes them. The dotted line is the true simulated path, fading ' +
        'past the far hog line where you must read the ice yourself.'],
      ['SWEEPING', 'Hold Space or the mouse while your stone slides. Sweeping melts a ' +
        'film of water ahead of the stone: it travels farther and curls less. Sweep a ' +
        'draw home, or hold a takeout on line — but sweep a guard and it may slide in.'],
      ['RULES THAT BITE', 'A delivered stone that stops short of the far hog line is ' +
        'removed. Stones touching a side line, or completely past the back line, are ' +
        'out. There is no undo and no restarting an end — concede or play it out.'],
      ['KEYS', '←/→ aim · ↑/↓ weight · Q/E bend · Space deliver & sweep · H help · ' +
        'M sound · Esc pause. Everything also works with the mouse.'],
    ];
    var y = 158;
    sections.forEach(function drawSection(section) {
      UI.drawText(ctx, section[0], 276, y, 14, '#ffd34d', 'left', 800);
      y += 22;
      wrapText(ctx, section[1], 276, y, 728, 15.5, 21, '#e6f3fa');
      y += Math.ceil(section[1].length / 88) * 21 + 16;
    });
    var close = UI.addButton('close-help', 540, 578, 200, 44, 'Back to the ice',
      { fill: '#1e8a4c', fontSize: 16 });
    UI.drawButton(ctx, close, G.hoverId === 'close-help', G.pressedId === 'close-help');
  }

  function wrapText(ctx, text, x, y, maxWidth, size, lineHeight, color) {
    ctx.font = '600 ' + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    var words = text.split(' ');
    var lineText = '';
    var cy = y;
    words.forEach(function addWord(word) {
      var trial = lineText ? lineText + ' ' + word : word;
      if (ctx.measureText(trial).width > maxWidth && lineText) {
        ctx.fillText(lineText, x, cy);
        cy += lineHeight;
        lineText = word;
      } else {
        lineText = trial;
      }
    });
    if (lineText) ctx.fillText(lineText, x, cy);
    return cy;
  }

  function drawPauseOverlay(ctx, G) {
    dimSheet(ctx, 0.5);
    UI.drawPanel(ctx, 440, 232, 400, 256, 'rgba(8,32,50,0.97)', 'rgba(127,212,193,0.65)');
    UI.drawText(ctx, 'PAUSED', 640, 282, 34, '#eaf6ff', 'center', 800);
    UI.drawText(ctx, 'The ice waits. Stones do not.', 640, 318, 15, '#9fc6d8', 'center', 600);
    var resume = UI.addButton('resume', 520, 344, 240, 50, 'Resume (Esc)',
      { fill: '#1e8a4c', fontSize: 17 });
    UI.drawButton(ctx, resume, G.hoverId === 'resume', G.pressedId === 'resume');
    var quit = UI.addButton('quit-title', 520, 406, 240, 50, 'Abandon match',
      { fill: '#7a2432', fontSize: 16 });
    UI.drawButton(ctx, quit, G.hoverId === 'quit-title', G.pressedId === 'quit-title');
  }

  function drawSummaryOverlay(ctx, G) {
    var match = G.match;
    var result = match.lastEndResult;
    if (!result) return;
    dimSheet(ctx, 0.38);
    UI.drawPanel(ctx, 316, 168, 648, 356, 'rgba(8,32,50,0.96)', 'rgba(255,211,77,0.6)');
    UI.drawText(ctx, 'END ' + result.end + ' COMPLETE', 640, 212, 30, '#eaf6ff', 'center', 800);
    var headline;
    if (result.blank) {
      headline = 'Blank end — hammer stays with ' + HOF.TEAMS[match.hammer].name;
    } else {
      headline = HOF.TEAMS[result.team].fullName + ' score ' + result.points +
        (result.points === 1 ? ' point' : ' points');
    }
    var headlineColor = result.blank ? '#cfe8f5'
      : (result.team === 'ruby' ? '#ff8b96' : '#ffc95e');
    UI.drawText(ctx, headline, 640, 252, 21, headlineColor, 'center', 800);
    UI.drawText(ctx, 'RUBY ' + result.totals.ruby + ' — ' + result.totals.amber + ' AMBER',
      640, 292, 26, '#ffffff', 'center', 800);
    drawScoreGrid(ctx, G, 640, 330);
    if (!match.finished) {
      UI.drawText(ctx, HOF.TEAMS[match.hammer].name + ' hold hammer next end — last stone advantage.',
        640, 420, 14.5, '#9fc6d8', 'center', 600);
    }
    var nextLabel = match.finished ? 'See the result'
      : (match.extraEnd && match.end >= match.maxEnds ? 'Play the extra end'
        : 'Start end ' + (match.end + 1) + ' — ' + HOF.TEAMS[match.hammer].name + ' has hammer');
    var next = UI.addButton('next-end', 440, 448, 400, 52, nextLabel,
      { fill: '#1e8a4c', fontSize: 17 });
    UI.drawButton(ctx, next, G.hoverId === 'next-end', G.pressedId === 'next-end');
  }

  // Centred per-end grid used by summary and match-end screens.
  function drawScoreGrid(ctx, G, centreX, y) {
    var match = G.match;
    var cols = Math.max(match.scores.ruby.length, 1);
    var colW = 54, labelW = 84;
    var x = centreX - (labelW + cols * colW + 60) / 2;
    UI.drawText(ctx, 'END', x + labelW - 10, y, 12, '#9fc6d8', 'right', 700);
    for (var e = 0; e < cols; e++) {
      var cx = x + labelW + e * colW + colW / 2;
      UI.drawText(ctx, e + 1 > match.maxEnds ? 'X' : String(e + 1), cx, y, 13, '#9fc6d8', 'center', 800);
      UI.drawText(ctx, String(match.scores.ruby[e]), cx, y + 26, 17, '#ffffff', 'center', 800);
      UI.drawText(ctx, String(match.scores.amber[e]), cx, y + 52, 17, '#ffffff', 'center', 800);
    }
    var totalX = x + labelW + cols * colW + 30;
    UI.drawText(ctx, 'TOT', totalX, y, 12, '#9fc6d8', 'center', 700);
    UI.drawText(ctx, String(M.totalScore(match, 'ruby')), totalX, y + 26, 18, '#ff8b96', 'center', 800);
    UI.drawText(ctx, String(M.totalScore(match, 'amber')), totalX, y + 52, 18, '#ffc95e', 'center', 800);
    UI.drawText(ctx, 'RUBY', x + labelW - 10, y + 26, 13, '#ff8b96', 'right', 800);
    UI.drawText(ctx, 'AMBER', x + labelW - 10, y + 52, 13, '#ffc95e', 'right', 800);
  }

  function drawMatchEndOverlay(ctx, G) {
    var match = G.match;
    dimSheet(ctx, 0.45);
    UI.drawPanel(ctx, 296, 140, 688, 440, 'rgba(8,32,50,0.97)', 'rgba(255,211,77,0.7)');
    var winner = HOF.TEAMS[match.winner];
    UI.drawText(ctx, match.concededBy ? 'CONCEDED' : 'MATCH RESULT', 640, 188, 15, '#9fc6d8', 'center', 800);
    UI.drawText(ctx, winner.fullName.toUpperCase() + ' WIN', 640, 232, 42,
      match.winner === 'ruby' ? '#ff8b96' : '#ffc95e', 'center', 800);
    UI.drawText(ctx, 'RUBY ' + M.totalScore(match, 'ruby') + ' — ' +
      M.totalScore(match, 'amber') + ' AMBER', 640, 282, 27, '#ffffff', 'center', 800);
    if (match.concededBy) {
      UI.drawText(ctx, HOF.TEAMS[match.concededBy].name + ' shook hands early.',
        640, 316, 15, '#cfe8f5', 'center', 600);
    }
    drawScoreGrid(ctx, G, 640, 352);
    var again = UI.addButton('play-again', 396, 478, 232, 54, 'New match',
      { fill: '#1e8a4c', fontSize: 18 });
    UI.drawButton(ctx, again, G.hoverId === 'play-again', G.pressedId === 'play-again');
    var title = UI.addButton('back-title', 652, 478, 232, 54, 'Title screen',
      { fill: '#14586e', fontSize: 18 });
    UI.drawButton(ctx, title, G.hoverId === 'back-title', G.pressedId === 'back-title');
  }

  // ------------------------------------------------------------ frame
  function drawScene(ctx, G, time) {
    UI.resetButtons();
    drawBackground(ctx, time);
    drawTopBar(ctx, G);
    drawSheet(ctx, G, time);
    drawSidePanel(ctx, G);
    drawBottomBar(ctx, G);
    drawCallout(ctx, G, time);
    if (G.screen === 'title') drawTitleOverlay(ctx, G, time);
    else if (G.phase === 'summary') drawSummaryOverlay(ctx, G);
    else if (G.phase === 'matchEnd') drawMatchEndOverlay(ctx, G);
    if (G.helpOpen) drawHelpOverlay(ctx, G);
    else if (G.paused && G.screen === 'game') drawPauseOverlay(ctx, G);
  }

  return {
    drawScene: drawScene,
    drawStone: drawStone,
  };
})();

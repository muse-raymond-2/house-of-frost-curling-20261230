// render.js — all drawing: the aurora rink, sheet markings, curlers, stones,
// brush and trail, aim prediction, the broadcast house-cam inset, scoreboard,
// side panel, banners and overlays (title menu, challenge ladder, results).
// Every frame re-registers its buttons through HOF.UI, so the visible
// controls and the clickable controls can never disagree.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Render = (function buildRender() {
  var S = HOF.SHEET;
  var UI = HOF.UI;
  var P = HOF.Physics;
  var M = HOF.Match;
  var People = HOF.People;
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

    // Central scoreboard card: end, score, hammer — or, in a challenge
    // level, the level name, stones left and stars earned so far.
    UI.drawPanel(ctx, 336, 8, 452, 56, 'rgba(10,38,58,0.92)', 'rgba(127,212,193,0.5)');
    if (match.mode === 'challenge' && G.screen === 'game') {
      var level = HOF.Challenges.LEVELS[G.challenge.levelIndex];
      var left = M.stonesRemaining(match, 'ruby');
      UI.drawText(ctx, 'CHALLENGE ' + (G.challenge.levelIndex + 1) + ' OF ' +
        HOF.Challenges.LEVELS.length, 356, 26, 12, '#7fd4c1', 'left', 800);
      UI.drawText(ctx, level.name.toUpperCase(), 356, 47, 19, '#ffd34d', 'left', 800);
      UI.drawText(ctx, left + (left === 1 ? ' STONE' : ' STONES') + ' LEFT',
        768, 26, 12, '#9fc6d8', 'right', 800);
      UI.drawText(ctx, '★ ' + totalStars(G) + ' / ' + HOF.Challenges.LEVELS.length * 3,
        768, 47, 15, '#ffd34d', 'right', 800);
      drawChallengeProgress(ctx, G, 804, 8);
      return;
    }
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

  // Three stars, `earned` of them gold. align 'center' centres the row on x,
  // 'right' ends the row at x.
  function drawStars(ctx, x, y, earned, r, align) {
    var gap = r * 2.35;
    var startX = align === 'right' ? x - gap * 2 : x - gap;
    for (var i = 0; i < 3; i++) {
      People.drawStar(ctx, startX + i * gap, y, r,
        i < earned ? '#ffd34d' : 'rgba(159,198,216,0.35)');
    }
  }

  function totalStars(G) {
    var total = 0;
    HOF.Challenges.LEVELS.forEach(function add(level) {
      total += G.challenge.stars[level.id] || 0;
    });
    return total;
  }

  // Challenge ladder progress in place of the end table: one cell per level
  // with its stars, current level highlighted.
  function drawChallengeProgress(ctx, G, x, y) {
    var levels = HOF.Challenges.LEVELS;
    UI.drawPanel(ctx, x, y, 468, 56, 'rgba(10,38,58,0.92)', 'rgba(127,212,193,0.5)');
    UI.drawText(ctx, 'LEVEL', x + 66, y + 14, 11, '#9fc6d8', 'right', 700);
    levels.forEach(function drawCell(level, i) {
      var cx = x + 96 + i * 42;
      if (i === G.challenge.levelIndex) {
        UI.roundRect(ctx, cx - 19, y + 4, 38, 48, 7);
        ctx.fillStyle = 'rgba(255,211,77,0.16)';
        ctx.fill();
      }
      UI.drawText(ctx, String(i + 1), cx, y + 14, 12,
        i === G.challenge.levelIndex ? '#ffd34d' : '#9fc6d8', 'center', 800);
      var earned = G.challenge.stars[level.id] || 0;
      for (var sIdx = 0; sIdx < 3; sIdx++) {
        People.drawStar(ctx, cx - 11 + sIdx * 11, y + 36, 5,
          sIdx < earned ? '#ffd34d' : 'rgba(159,198,216,0.30)');
      }
    });
    UI.drawText(ctx, totalStars(G) + ' / ' + levels.length * 3 + ' ★',
      x + 452, y + 36, 14, '#ffd34d', 'right', 800);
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
    // Diagonal light sheen, like hall lights raking across the sheet.
    var sheen = c.createLinearGradient(0, 0, S.w, S.h);
    sheen.addColorStop(0, 'rgba(255,255,255,0.20)');
    sheen.addColorStop(0.38, 'rgba(255,255,255,0)');
    sheen.addColorStop(0.62, 'rgba(140,190,225,0.13)');
    sheen.addColorStop(1, 'rgba(255,255,255,0.10)');
    c.fillStyle = sheen;
    c.fillRect(0, 0, S.w, S.h);
    // Pebbled ice: tiny frozen droplets, kept very subtle.
    var rng = HOF.makeRng(987654);
    for (var n = 0; n < 800; n++) {
      var x = rng() * S.w, y = rng() * S.h;
      c.fillStyle = rng() > 0.5 ? 'rgba(255,255,255,0.22)' : 'rgba(150,190,215,0.16)';
      c.beginPath();
      c.arc(x, y, 1 + rng() * 1.3, 0, Math.PI * 2);
      c.fill();
    }
    // Sponsor logos painted under the ice, the way real sheets carry them —
    // they fill the quiet delivery half without touching play.
    var logos = [
      { x: 470, y: 76, text: 'AURORA RINK', color: 'rgba(18,90,110,0.34)' },
      { x: 470, y: S.h - 76, text: 'FROST BANK', color: 'rgba(47,111,178,0.32)' },
      { x: 128, y: S.h - 76, text: 'HOUSE OF FROST', color: 'rgba(18,58,77,0.30)' },
    ];
    logos.forEach(function paintLogo(logo) {
      c.beginPath();
      c.ellipse(logo.x, logo.y, 92, 30, 0, 0, Math.PI * 2);
      c.strokeStyle = logo.color;
      c.lineWidth = 2.4;
      c.stroke();
      c.font = '800 19px "Segoe UI", Arial, sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = logo.color;
      c.fillText(logo.text, logo.x, logo.y);
    });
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
    if (G.screen === 'game' && G.match.mode === 'challenge') drawChallengeTarget(ctx, G, time);

    // Brush trail under the stones: polished streaks where sweepers worked.
    drawBrushTrail(ctx, G);
    // Faint path the delivered stone has travelled.
    drawStoneTrail(ctx, G);

    if (G.phase === 'aim' && G.screen === 'game') drawAim(ctx, G, time);
    drawStones(ctx, G, time);
    if (G.phase === 'sliding' && G.sweeping) drawBrush(ctx, G, time);
    // The curlers stand on the ice over the markings: thrower in the hack,
    // sweepers with the stone, skips at the house.
    if (G.screen === 'game') drawCurlers(ctx, G, time);
    ctx.restore();

    // Broadcast house-cam inset while a shot is being called or played.
    if (G.screen === 'game' && (G.phase === 'aim' || G.phase === 'sliding')) {
      drawHouseCam(ctx, G, time);
    }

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

  // Challenge objective made visible on the ice: a pulsing gold ring on the
  // button for draw levels, a dashed ring around stones to remove or freeze.
  function drawChallengeTarget(ctx, G, time) {
    var level = HOF.Challenges.LEVELS[G.challenge.levelIndex];
    var pulse = 0.55 + 0.3 * Math.sin(time * 0.006);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,180,0,' + pulse.toFixed(3) + ')';
    ctx.lineWidth = 3;
    ctx.setLineDash([8, 6]);
    if (level.kind === 'button') {
      ctx.beginPath();
      ctx.arc(S.teeX, S.cy, level.passDist, 0, Math.PI * 2);
      ctx.stroke();
    } else if (level.targets || level.target) {
      var roles = level.targets || [level.target];
      G.match.stones.forEach(function ringTarget(stone) {
        if (stone.removed || roles.indexOf(stone.role) < 0) return;
        ctx.beginPath();
        ctx.arc(stone.x, stone.y, S.stoneR + 9, 0, Math.PI * 2);
        ctx.stroke();
      });
    }
    ctx.restore();
  }

  // ------------------------------------------------------------ the curlers
  // Thrower, sweepers and skips for the team in play. Positions follow the
  // phase: crouched in the hack while aiming, sweepers gliding with the
  // stone (brushes down when sweeping), skips at the house calling the line.
  function drawCurlers(ctx, G, time) {
    var match = G.match;
    var throwerTeam = M.currentThrower(match);
    var active = null;
    match.stones.forEach(function findActive(s) {
      if (s.id === G.activeStoneId) active = s;
    });
    if (G.phase === 'sliding' && active) throwerTeam = active.team;
    if (!throwerTeam) throwerTeam = match.mode === 'challenge' ? 'ruby' : match.hammer;
    var other = HOF.otherTeam(throwerTeam);
    var bob = Math.sin(time * 0.004) * 1.6;

    // Opposing team waits along the far side of the sheet (not in challenges,
    // where Amber is only the set position).
    if (match.mode !== 'challenge') {
      People.drawPerson(ctx, { x: 742, y: 172 + bob, team: other, pose: 'stand', variant: 2, scale: 0.92 });
      People.drawPerson(ctx, { x: 806, y: 172 - bob, team: other, pose: 'stand', variant: 3, scale: 0.92 });
      People.drawPerson(ctx, {
        x: 1008, y: S.cy + 132, team: other, pose: 'skip', variant: 0, flip: -1,
        broomTo: { x: 984, y: S.cy + 104 }, broomHead: true,
      });
    }

    // Throwing team's skip at the house, broom planted as the target.
    People.drawPerson(ctx, {
      x: 1008, y: S.cy - 128, team: throwerTeam, pose: 'skip', variant: 0, flip: -1,
      broomTo: { x: 984, y: S.cy - 100 }, broomHead: true,
    });

    // Sweepers: waiting by the near hog line while aiming, then travelling
    // with the stone, brushes working when the call is to sweep.
    var sweepers;
    if (G.phase === 'sliding' && active && !active.removed) {
      var sx = Math.min(active.x - 4, 972);
      sweepers = [
        { x: sx, y: HOF.clamp(active.y - 56, 148, 560), variant: 1 },
        { x: sx - 14, y: HOF.clamp(active.y + 62, 160, 572), variant: 2 },
      ];
    } else {
      sweepers = [
        { x: 440, y: S.cy - 100 + bob, variant: 1 },
        { x: 440, y: S.cy + 108 - bob, variant: 2 },
      ];
    }
    sweepers.forEach(function drawSweeper(sw, i) {
      var broomTo;
      if (G.phase === 'sliding' && G.sweeping && G.brush) {
        broomTo = { x: G.brush.x, y: G.brush.y + (i === 0 ? -6 : 8) };
      } else if (G.phase === 'sliding' && active) {
        broomTo = { x: sw.x + 44, y: sw.y + (i === 0 ? 26 : -20) };
      } else {
        broomTo = { x: sw.x + 30, y: sw.y + 4 };
      }
      People.drawPerson(ctx, {
        x: sw.x, y: sw.y, team: throwerTeam,
        pose: G.phase === 'sliding' ? 'sweep' : 'stand',
        variant: sw.variant, broomTo: broomTo,
        broomHead: !(G.phase === 'sliding' && G.sweeping),
        broomTilt: i === 0 ? -0.3 : 0.3,
      });
    });

    // The thrower: crouched over the stone in the hack while aiming,
    // standing to watch it away once delivered.
    if (G.phase === 'aim') {
      People.drawPerson(ctx, {
        x: S.hackX - 38, y: S.cy + 14, team: throwerTeam, pose: 'crouch', variant: 3,
      });
    } else {
      People.drawPerson(ctx, {
        x: S.hackX - 36, y: S.cy + 30 + bob * 0.4, team: throwerTeam, pose: 'stand', variant: 3,
        broomTo: { x: S.hackX - 6, y: S.cy + 34 }, broomHead: true,
      });
    }
  }

  // ------------------------------------------------------------ house cam
  // Broadcast-style picture-in-picture: the house magnified in the quiet
  // top-left of the sheet while aiming or sweeping, so counting stones and
  // the target read at a glance. Same stones, same gold counting rings.
  function drawHouseCam(ctx, G, time) {
    var cx = 292, cy = 212, r = 92;
    var scale = 0.8;
    ctx.save();
    // Frame and drop shadow.
    ctx.beginPath();
    ctx.arc(cx + 4, cy + 6, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(6,22,38,0.35)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, r + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#0a2c44';
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,212,193,0.8)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    // Magnified ice, clipped to the lens.
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = '#e9f4f9';
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-S.teeX, -S.cy);
    drawHouse(ctx);
    ctx.strokeStyle = 'rgba(215,38,61,0.5)';
    ctx.lineWidth = 2.5;
    line(ctx, S.teeX - 130, S.cy, S.teeX + 130, S.cy);
    ctx.strokeStyle = 'rgba(47,111,178,0.6)';
    line(ctx, S.teeX, S.cy - 130, S.teeX, S.cy + 130);
    if (G.match.mode === 'challenge') drawChallengeTarget(ctx, G, time);
    // Predicted line through the house, at lens scale.
    if (G.phase === 'aim' && G.predictedPath && G.predictedPath.length > 1) {
      G.predictedPath.forEach(function camDot(point, i) {
        if (i % 2 === 1 || point.x < S.teeX - 130) return;
        ctx.beginPath();
        ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(18,58,77,0.75)';
        ctx.fill();
      });
    }
    var position = M.scorePosition(G.match.stones);
    var countingIds = {};
    position.counting.forEach(function mark(s) { countingIds[s.id] = true; });
    G.match.stones.forEach(function camStone(stone) {
      if (stone.removed) return;
      if (Math.hypot(stone.x - S.teeX, stone.y - S.cy) > 132) return;
      drawStone(ctx, stone, {
        counting: !!countingIds[stone.id],
        closest: position.closest === stone,
        time: time,
      });
    });
    ctx.restore();
    // Label pill: HOUSE CAM · LIVE with a red broadcast dot.
    UI.roundRect(ctx, cx - 62, cy - r - 16, 124, 24, 12);
    ctx.fillStyle = 'rgba(8,32,50,0.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(127,212,193,0.65)';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx - 44, cy - r - 4, 4.4, 0, Math.PI * 2);
    ctx.fillStyle = (Math.floor(time / 600) % 2 === 0) ? '#ff4757' : '#a33';
    ctx.fill();
    UI.drawText(ctx, 'HOUSE CAM', cx + 8, cy - r - 4, 12.5, '#eaf6ff', 'center', 800);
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
    // Soft double shadow: contact shade plus a wider ambient pool.
    ctx.beginPath();
    ctx.ellipse(4, 7, r * 1.06, r * 0.86, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,58,77,0.20)';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(2.5, 4.5, r * 0.98, r * 0.8, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,58,77,0.28)';
    ctx.fill();
    // Counting stones wear a gold ring; the closest stone a brighter one.
    if (opts.counting) {
      ctx.beginPath();
      ctx.arc(0, 0, r + 4.5, 0, Math.PI * 2);
      ctx.strokeStyle = opts.closest ? '#ffb400' : 'rgba(255,180,0,0.65)';
      ctx.lineWidth = opts.closest ? 3.4 : 2.4;
      ctx.stroke();
    }
    // Granite body: radial shading so the stone reads as a domed disc of
    // polished rock, darker running band around the rim.
    var granite = ctx.createRadialGradient(-r * 0.38, -r * 0.42, r * 0.2, 0, 0, r);
    granite.addColorStop(0, '#f2f7fa');
    granite.addColorStop(0.55, '#cfdde5');
    granite.addColorStop(0.85, '#a9bfca');
    granite.addColorStop(1, '#849dab');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = granite;
    ctx.fill();
    ctx.strokeStyle = '#6d8794';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    // Speckled granite grain, fixed per stone, clipped inside the rim.
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - 2.5, 0, Math.PI * 2);
    ctx.clip();
    var rng = HOF.makeRng(Math.abs(stone.id) * 7919 + 13);
    for (var i = 0; i < 26; i++) {
      var a = rng() * Math.PI * 2, d = 3 + rng() * (r - 6);
      ctx.fillStyle = rng() > 0.45
        ? 'rgba(82,108,124,0.50)' : 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * d, Math.sin(a) * d, 0.8 + rng() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    // Polished top face ring and a crescent highlight.
    ctx.beginPath();
    ctx.arc(0, 0, r - 5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r - 3.4, Math.PI * 0.95, Math.PI * 1.55);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
    ctx.restore();

    // Team-colour handle, rotating as the stone turns: raised bar with
    // gradient, end bolts and a centre grip, shadowed onto the granite.
    ctx.rotate(stone.angle || 0);
    UI.roundRect(ctx, -r + 4, -3.4, (r - 4) * 2, 10, 5);
    ctx.fillStyle = 'rgba(18,58,77,0.30)';
    ctx.fill();
    var handleGrad = ctx.createLinearGradient(0, -6, 0, 6);
    handleGrad.addColorStop(0, team.soft);
    handleGrad.addColorStop(0.35, team.handle);
    handleGrad.addColorStop(1, team.handleDark);
    UI.roundRect(ctx, -r + 3, -5.6, (r - 3) * 2, 11.2, 5.6);
    ctx.fillStyle = handleGrad;
    ctx.fill();
    ctx.strokeStyle = team.handleDark;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(-r + 6, -4.2, (r - 6) * 2, 2);
    [-r + 7.5, r - 7.5].forEach(function bolt(bx) {
      ctx.beginPath();
      ctx.arc(bx, 0, 2.4, 0, Math.PI * 2);
      ctx.fillStyle = '#e8eef2';
      ctx.fill();
      ctx.strokeStyle = 'rgba(60,80,95,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.arc(0, 0, 4.6, 0, Math.PI * 2);
    ctx.fillStyle = team.handleDark;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-1.3, -1.4, 1.6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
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

  // The brush head working back and forth just ahead of the stone; the
  // shafts are drawn by the sweepers who hold them (drawCurlers).
  function drawBrush(ctx, G, time) {
    var brush = G.brush;
    if (!brush) return;
    var active = null;
    G.match.stones.forEach(function findActive(s) {
      if (s.id === G.activeStoneId) active = s;
    });
    People.drawBroomHead(ctx, brush.x, brush.y, brush.tilt,
      active ? HOF.TEAMS[active.team] : null);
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
    // Challenge levels need room for the objective above the meter, so the
    // meter runs shorter there; input reads the same geometry object.
    if (match.mode === 'challenge' && G.screen === 'game') {
      UI.WEIGHT_METER.y = 298; UI.WEIGHT_METER.h = 174;
    } else {
      UI.WEIGHT_METER.y = 252; UI.WEIGHT_METER.h = 222;
    }
    UI.drawPanel(ctx, 1064, 84, 200, 528, 'rgba(10,38,58,0.94)', 'rgba(127,212,193,0.45)');
    var thrower = M.currentThrower(match);
    var pillTeamId = thrower;
    if (G.phase === 'sliding' && G.activeStoneId !== null) {
      for (var si = 0; si < match.stones.length; si++) {
        if (match.stones[si].id === G.activeStoneId) pillTeamId = match.stones[si].team;
      }
    }
    var turnTeam = pillTeamId ? HOF.TEAMS[pillTeamId] : null;

    if (G.screen === 'title' || G.screen === 'levels') {
      People.drawMascot(ctx, 'ruby', 1116, 142, 30);
      People.drawMascot(ctx, 'amber', 1212, 142, 30);
      UI.drawText(ctx, 'VS', 1164, 142, 15, '#ffd34d', 'center', 800);
      UI.drawText(ctx, 'RUBY REINDEER', 1116, 190, 11, '#ff8b96', 'center', 800);
      UI.drawText(ctx, 'AMBER LYNX', 1212, 190, 11, '#ffc95e', 'center', 800);
      UI.drawText(ctx, 'SIX ENDS', 1164, 238, 20, '#ffd34d', 'center', 800);
      UI.drawText(ctx, '8 stones a side', 1164, 266, 14, '#cfe8f5', 'center', 600);
      UI.drawText(ctx, 'hammer to the loser', 1164, 288, 14, '#cfe8f5', 'center', 600);
      UI.drawText(ctx, 'of the last end', 1164, 310, 14, '#cfe8f5', 'center', 600);
      UI.drawText(ctx, 'Closest stone scores.', 1164, 356, 14, '#ffffff', 'center', 700);
      UI.drawText(ctx, 'Sweep to hold the line.', 1164, 380, 14, '#ffffff', 'center', 700);
      UI.drawText(ctx, 'Mind the hog line!', 1164, 404, 14, '#ff8b96', 'center', 700);
      UI.drawText(ctx, 'CHALLENGE STARS', 1164, 462, 12, '#9fc6d8', 'center', 800);
      UI.drawText(ctx, totalStars(G) + ' / ' + HOF.Challenges.LEVELS.length * 3,
        1164, 492, 24, '#ffd34d', 'center', 800);
      drawStars(ctx, 1164, 526, Math.min(3, totalStars(G)), 10, 'center');
      return;
    }

    if (match.mode === 'challenge') {
      drawChallengePanel(ctx, G);
      drawWeightMeter(ctx, G);
      drawShotControls(ctx, G);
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

  // Challenge side panel: objective, live progress, stones and stars.
  function drawChallengePanel(ctx, G) {
    var level = HOF.Challenges.LEVELS[G.challenge.levelIndex];
    var left = M.stonesRemaining(G.match, 'ruby');
    UI.roundRect(ctx, 1080, 98, 168, 40, 12);
    ctx.fillStyle = HOF.TEAMS.ruby.handle;
    ctx.fill();
    UI.drawText(ctx, G.phase === 'sliding' ? 'STONE AWAY' : 'YOUR SHOT',
      1164, 118, 16, '#ffffff', 'center', 800);
    UI.drawText(ctx, 'OBJECTIVE', 1080, 152, 11, '#7fd4c1', 'left', 800);
    wrapText(ctx, level.objective, 1080, 170, 168, 13.5, 18, '#ffffff');
    var verdict = HOF.Challenges.evaluate(level, G.match.stones, left);
    UI.drawText(ctx, 'PROGRESS', 1080, 206, 11, '#7fd4c1', 'left', 800);
    wrapText(ctx, G.challenge.result ? G.challenge.result.headline : verdict.progress,
      1080, 224, 168, 12.5, 17, '#ffd34d');
    // Stones left as mini stones.
    UI.drawText(ctx, 'STONES', 1080, 256, 11, '#9fc6d8', 'left', 800);
    for (var i = 0; i < level.stones; i++) {
      var cx = 1146 + i * 24;
      ctx.beginPath();
      ctx.arc(cx, 256, 9, 0, Math.PI * 2);
      if (i < left) {
        ctx.fillStyle = '#dde7ec';
        ctx.fill();
        ctx.strokeStyle = '#7e939e';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        UI.roundRect(ctx, cx - 6, 253.4, 12, 5.2, 2.6);
        ctx.fillStyle = HOF.TEAMS.ruby.handle;
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(159,198,216,0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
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
    var hint = (G.screen === 'title' || G.screen === 'levels')
      ? 'Pick a mode · H help · M sound'
      : 'Aim: mouse / ←→ · Weight: ↑↓ or drag meter · Curl: Q/E · Space deliver & sweep · H help · Esc pause';
    UI.drawText(ctx, hint, 28, 690, 13, '#9fc6d8', 'left', 600);

    // Small utility buttons, always available during play.
    if (G.screen === 'game') {
      var defs = G.match.mode === 'challenge' ? [
        { id: 'help', label: 'Help (H)' },
        { id: 'pause', label: G.paused ? 'Resume' : 'Pause' },
        { id: 'mute', label: G.muted ? 'Sound: off' : 'Sound: on' },
        { id: 'challenge-retry', label: 'Restart level' },
        { id: 'challenge-levels', label: 'All levels' },
      ] : [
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

  // Title menu: mascots, mode select (AI difficulties, hotseat, challenge
  // ladder), rules and sound — over the live sheet so the house still shows.
  function drawTitleOverlay(ctx, G, time) {
    dimSheet(ctx, 0.26);
    UI.drawPanel(ctx, 96, 92, 800, 536, 'rgba(8,32,50,0.96)', 'rgba(127,212,193,0.65)');
    People.drawMascot(ctx, 'ruby', 188, 186, 52);
    People.drawMascot(ctx, 'amber', 804, 186, 52);
    UI.drawText(ctx, 'RUBY REINDEER', 188, 252, 12, '#ff8b96', 'center', 800);
    UI.drawText(ctx, 'AMBER LYNX', 804, 252, 12, '#ffc95e', 'center', 800);
    UI.drawText(ctx, 'HOUSE OF FROST', 496, 152, 54, '#eaf6ff', 'center', 800);
    UI.drawText(ctx, 'A U R O R A   C U R L I N G   C L U B', 496, 190, 15, '#7fd4c1', 'center', 700);
    UI.drawText(ctx, 'Six ends. Eight stones a side. Closest to the button scores —',
      496, 220, 16, '#cfe8f5', 'center', 600);
    UI.drawText(ctx, 'and the hammer changes hands every end you lose.',
      496, 243, 16, '#cfe8f5', 'center', 600);

    UI.drawText(ctx, 'PLAY AS RUBY AGAINST THE AMBER SKIP', 496, 282, 13, '#9fc6d8', 'center', 800);
    var difficulties = [
      { id: 'start-easy', label: 'Easy\nclub night', fill: '#1e8a4c' },
      { id: 'start-medium', label: 'Medium\na real skip', fill: '#b97700' },
      { id: 'start-hard', label: 'Hard\nchampionship', fill: '#b01e32' },
    ];
    difficulties.forEach(function drawDifficulty(def, i) {
      var button = UI.addButton(def.id, 128 + i * 248, 298, 232, 60, def.label,
        { fill: def.fill, fontSize: 17 });
      UI.drawButton(ctx, button, G.hoverId === def.id, G.pressedId === def.id);
    });
    var hotseat = UI.addButton('start-hotseat', 128, 374, 360, 60,
      '2 PLAYERS\nsame keyboard, take turns', { fill: '#14586e', fontSize: 16 });
    UI.drawButton(ctx, hotseat, G.hoverId === 'start-hotseat', G.pressedId === 'start-hotseat');
    var challenge = UI.addButton('start-challenge', 504, 374, 360, 60,
      '★ CHALLENGE: DRAW TO THE BUTTON\n8 set pieces · earn 24 stars',
      { fill: '#6b4fa1', fontSize: 15.5 });
    UI.drawButton(ctx, challenge, G.hoverId === 'start-challenge', G.pressedId === 'start-challenge');

    var lines = [
      'Aim with the mouse · Q/E choose the bend · ↑↓ or drag the meter for weight',
      'Space throws · hold Space or the mouse to sweep · stones short of the hog line are removed',
    ];
    lines.forEach(function drawHowLine(text, i) {
      UI.drawText(ctx, text, 496, 464 + i * 25, 14.5, '#e6f3fa', 'center', 600);
    });

    // A curler from each team flanking the menu footer.
    People.drawPerson(ctx, { x: 176, y: 614, team: 'ruby', pose: 'crouch', variant: 3, scale: 0.95 });
    People.drawPerson(ctx, {
      x: 816, y: 614, team: 'amber', pose: 'sweep', variant: 1, flip: -1, scale: 0.95,
      broomTo: { x: 756, y: 600 }, broomHead: true, broomTilt: 0.3,
    });
    var help = UI.addButton('help', 300, 540, 260, 48, 'How to play — full rules',
      { fill: '#14586e', fontSize: 16 });
    UI.drawButton(ctx, help, G.hoverId === 'help', G.pressedId === 'help');
    var mute = UI.addButton('mute', 576, 540, 180, 48,
      G.muted ? 'Sound: off' : 'Sound: on', { fill: '#123a4d', fontSize: 16 });
    UI.drawButton(ctx, mute, G.hoverId === 'mute', G.pressedId === 'mute');
  }

  // Challenge ladder: one card per level with objective, stone allowance and
  // stars earned. Every card is a real button into that level.
  function drawLevelsOverlay(ctx, G, time) {
    dimSheet(ctx, 0.3);
    UI.drawPanel(ctx, 96, 92, 800, 536, 'rgba(8,32,50,0.96)', 'rgba(127,212,193,0.65)');
    People.drawMascot(ctx, 'ruby', 168, 150, 40);
    UI.drawText(ctx, 'DRAW TO THE BUTTON', 496, 140, 38, '#eaf6ff', 'center', 800);
    UI.drawText(ctx, 'Eight set pieces. Three stars each — ' + totalStars(G) + ' of ' +
      HOF.Challenges.LEVELS.length * 3 + ' earned so far.',
      496, 176, 15, '#cfe8f5', 'center', 600);
    HOF.Challenges.LEVELS.forEach(function drawCard(level, i) {
      var col = i % 2, row = Math.floor(i / 2);
      var x = 128 + col * 376, y = 202 + row * 92;
      var earned = G.challenge.stars[level.id] || 0;
      var button = UI.addButton('level-' + i, x, y, 360, 80, '',
        { fill: earned ? '#17503c' : '#123a4d', fontSize: 15 });
      UI.drawButton(ctx, button, G.hoverId === 'level-' + i, G.pressedId === 'level-' + i);
      UI.drawText(ctx, (i + 1) + '. ' + level.name, x + 18, y + 22, 17, '#ffffff', 'left', 800);
      drawStars(ctx, x + 342, y + 22, earned, 9, 'right');
      wrapText(ctx, level.objective, x + 18, y + 46, 324, 13, 17, '#cfe8f5');
      UI.drawText(ctx, level.stones + (level.stones === 1 ? ' stone' : ' stones'),
        x + 342, y + 64, 12, '#9fc6d8', 'right', 700);
    });
    var back = UI.addButton('back-title', 366, 574, 260, 44, 'Back to menu',
      { fill: '#14586e', fontSize: 16 });
    UI.drawButton(ctx, back, G.hoverId === 'back-title', G.pressedId === 'back-title');
  }

  // Challenge result: stars and confetti on a clear, plain talk on a miss,
  // with next / retry / ladder routes either way.
  function drawChallengeResultOverlay(ctx, G, time) {
    var level = HOF.Challenges.LEVELS[G.challenge.levelIndex];
    var result = G.challenge.result;
    if (!result) return;
    dimSheet(ctx, 0.3);
    if (result.pass) People.drawConfetti(ctx, time, 0.8);
    UI.drawPanel(ctx, 286, 150, 620, 420, 'rgba(8,32,50,0.97)',
      result.pass ? 'rgba(255,211,77,0.75)' : 'rgba(255,139,150,0.55)');
    UI.drawText(ctx, 'LEVEL ' + (G.challenge.levelIndex + 1) + ' · ' + level.name.toUpperCase(),
      596, 196, 15, '#9fc6d8', 'center', 800);
    UI.drawText(ctx, result.pass ? 'LEVEL CLEAR!' : 'NOT THIS TIME', 596, 238, 40,
      result.pass ? '#ffd34d' : '#ff8b96', 'center', 800);
    if (result.pass) {
      var pop = 1 + Math.max(0, 0.18 - Math.abs(Math.sin(time * 0.004)) * 0.18);
      drawStars(ctx, 596, 292, result.stars, 26 * pop, 'center');
      People.drawPerson(ctx, { x: 386, y: 392, team: 'ruby', pose: 'celebrate', variant: 3 });
      People.drawPerson(ctx, { x: 806, y: 392, team: 'ruby', pose: 'celebrate', variant: 1 });
      People.drawMascot(ctx, 'ruby', 596, 372, 34);
    } else {
      People.drawMascot(ctx, 'amber', 596, 330, 40);
    }
    wrapText(ctx, result.headline, 356, result.pass ? 428 : 398, 480, 16, 22, '#e6f3fa');
    var last = G.challenge.levelIndex + 1 >= HOF.Challenges.LEVELS.length;
    var primary = result.pass && !last
      ? { id: 'challenge-next', label: 'Next level ▸' }
      : { id: 'challenge-retry', label: result.pass ? 'Play it again' : 'Try again' };
    var mainBtn = UI.addButton(primary.id, 356, 478, 220, 54, primary.label,
      { fill: '#1e8a4c', fontSize: 17 });
    UI.drawButton(ctx, mainBtn, G.hoverId === primary.id, G.pressedId === primary.id);
    var retryBtn = UI.addButton('challenge-retry', 592, 478, 150, 54, 'Retry',
      { fill: '#14586e', fontSize: 16 });
    UI.drawButton(ctx, retryBtn, G.hoverId === 'challenge-retry', G.pressedId === 'challenge-retry');
    var levelsBtn = UI.addButton('challenge-levels', 758, 478, 150, 54, 'All levels',
      { fill: '#123a4d', fontSize: 16 });
    UI.drawButton(ctx, levelsBtn, G.hoverId === 'challenge-levels', G.pressedId === 'challenge-levels');
  }

  function drawHelpOverlay(ctx, G) {
    dimSheet(ctx, 0.55);
    UI.drawPanel(ctx, 180, 66, 920, 588, 'rgba(8,32,50,0.97)', 'rgba(127,212,193,0.65)');
    UI.drawText(ctx, 'HOW CURLING WORKS HERE', 640, 104, 28, '#eaf6ff', 'center', 800);
    var columns = [
      [
        ['THE MATCH', 'Six ends, eight stones per team per end, alternating throws. ' +
          'Hammer throws last; whoever scores gives up hammer next end, a blank end ' +
          'keeps it. Tied after six? Extra end.'],
        ['SCORING', 'Only the team closest to the button scores — one point per stone ' +
          'closer than the opponent\'s best. Counting stones wear a gold ring.'],
        ['THE SHOT', 'Aim with the mouse (or ←/→), bend with Q/E, weight with ↑/↓ or ' +
          'the meter: GUARD stops in front, DRAW in the house, HIT moves stones, ' +
          'TAKEOUT removes them. The dotted line is the true simulated path, fading ' +
          'past the far hog line.'],
        ['SWEEPING', 'Hold Space or the mouse while your stone slides: it travels ' +
          'farther and curls less. Sweep a draw home — but sweep a guard and it may ' +
          'slide into the house.'],
      ],
      [
        ['CHALLENGE: DRAW TO THE BUTTON', 'Eight set pieces from the menu — draws, ' +
          'takeouts, a freeze, a guard-and-draw. Each gives you one or two stones ' +
          'and awards up to three stars; gold rings mark the target.'],
        ['HOUSE CAM', 'The round inset magnifies the house while you aim and sweep, ' +
          'like a broadcast replay — counting stones keep their gold rings there too.'],
        ['RULES THAT BITE', 'A stone stopping short of the far hog line is removed. ' +
          'Touching a side line or past the back line is out. No undo — like the ' +
          'real sheet.'],
        ['KEYS', '←/→ aim · ↑/↓ weight · Q/E bend · Space deliver & sweep · H help · ' +
          'M sound · Esc pause. Everything also works with the mouse.'],
      ],
    ];
    columns.forEach(function drawColumn(sections, col) {
      var x = 220 + col * 440;
      var y = 140;
      sections.forEach(function drawSection(section) {
        UI.drawText(ctx, section[0], x, y, 14, '#ffd34d', 'left', 800);
        y = wrapText(ctx, section[1], x, y + 24, 400, 14.5, 20, '#e6f3fa') + 38;
      });
    });
    var close = UI.addButton('close-help', 540, 596, 200, 44, 'Back to the ice',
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
    var quit = UI.addButton('quit-title', 520, 406, 240, 50, 'Quit to menu',
      { fill: '#7a2432', fontSize: 16 });
    UI.drawButton(ctx, quit, G.hoverId === 'quit-title', G.pressedId === 'quit-title');
  }

  function drawSummaryOverlay(ctx, G, time) {
    var match = G.match;
    var result = match.lastEndResult;
    if (!result) return;
    dimSheet(ctx, 0.22);
    if (!result.blank) People.drawConfetti(ctx, time, 0.45);
    UI.drawPanel(ctx, 316, 168, 648, 356, 'rgba(10,42,66,0.97)', 'rgba(255,211,77,0.75)');
    if (!result.blank) People.drawMascot(ctx, result.team, 392, 226, 34);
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

  // Championship celebration: confetti, trophy, mascot and the winning team
  // with arms in the air — bright, not a dimmed dialog.
  function drawMatchEndOverlay(ctx, G, time) {
    var match = G.match;
    dimSheet(ctx, 0.24);
    People.drawConfetti(ctx, time, 1);
    UI.drawPanel(ctx, 276, 118, 728, 484, 'rgba(10,42,66,0.97)', 'rgba(255,211,77,0.8)');
    var winner = HOF.TEAMS[match.winner];
    UI.drawText(ctx, match.concededBy ? 'CONCEDED' : '★ CHAMPIONS ★', 640, 158, 16, '#ffd34d', 'center', 800);
    UI.drawText(ctx, winner.fullName.toUpperCase() + ' WIN', 640, 202, 44,
      match.winner === 'ruby' ? '#ff8b96' : '#ffc95e', 'center', 800);
    People.drawTrophy(ctx, 640, 292, 1.05);
    People.drawMascot(ctx, match.winner, 508, 262, 44);
    People.drawMascot(ctx, HOF.otherTeam(match.winner), 772, 262, 34);
    UI.drawText(ctx, 'RUBY ' + M.totalScore(match, 'ruby') + ' — ' +
      M.totalScore(match, 'amber') + ' AMBER', 640, 330, 27, '#ffffff', 'center', 800);
    if (match.concededBy) {
      UI.drawText(ctx, HOF.TEAMS[match.concededBy].name + ' shook hands early.',
        640, 360, 15, '#cfe8f5', 'center', 600);
    }
    drawScoreGrid(ctx, G, 640, match.concededBy ? 386 : 372);
    // The winning four celebrate along the panel footer.
    [0, 1, 2, 3].forEach(function celebrate(i) {
      People.drawPerson(ctx, {
        x: 372 + i * 66, y: 590, team: match.winner, pose: 'celebrate',
        variant: i, scale: 0.92,
      });
    });
    var again = UI.addButton('play-again', 724, 496, 240, 48, 'New match',
      { fill: '#1e8a4c', fontSize: 18 });
    UI.drawButton(ctx, again, G.hoverId === 'play-again', G.pressedId === 'play-again');
    var title = UI.addButton('back-title', 724, 552, 240, 40, 'Title screen',
      { fill: '#14586e', fontSize: 16 });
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
    if (G.phase === 'aim' || G.phase === 'sliding') drawCallout(ctx, G, time);
    if (G.screen === 'title') drawTitleOverlay(ctx, G, time);
    else if (G.screen === 'levels') drawLevelsOverlay(ctx, G, time);
    else if (G.phase === 'summary') drawSummaryOverlay(ctx, G, time);
    else if (G.phase === 'matchEnd') drawMatchEndOverlay(ctx, G, time);
    else if (G.phase === 'challengeResult') drawChallengeResultOverlay(ctx, G, time);
    if (G.helpOpen) drawHelpOverlay(ctx, G);
    else if (G.paused && G.screen === 'game') drawPauseOverlay(ctx, G);
  }

  return {
    drawScene: drawScene,
    drawStone: drawStone,
  };
})();

// people.js — the curlers themselves, drawn in code: thrower crouched in the
// hack, sweepers working the brush, skips calling the line, plus the team
// mascots (Ruby Reindeer, Amber Lynx), the trophy and celebration confetti.
// Figures are stylised three-quarter view with team kit, caps, skin tones and
// soft shadows, so the sheet reads as a match being played by people, not
// stones moving on their own.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.People = (function buildPeople() {
  var UI = HOF.UI;

  var SKIN = ['#f2c79b', '#c98a5a', '#8a5a3b', '#f7d7b5'];
  var HAIR = ['#3a2a1c', '#14100c', '#7a4a21', '#c9a24d'];

  function limb(ctx, x1, y1, x2, y2, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // One curler. opts: {x, y (feet centre), team, pose, scale, flip (facing),
  // variant (skin/hair/number), broomTo {x,y} or null, broomHead bool}
  // Poses: 'stand' | 'crouch' (delivery) | 'sweep' (leaning on the brush) |
  // 'skip' (broom planted, calling) | 'celebrate' (arms up).
  function drawPerson(ctx, opts) {
    var team = HOF.TEAMS[opts.team];
    var s = opts.scale || 1;
    var flip = opts.flip || 1;
    var variant = opts.variant || 0;
    var skin = SKIN[variant % SKIN.length];
    var hair = HAIR[(variant + 1) % HAIR.length];
    var pose = opts.pose || 'stand';
    ctx.save();
    ctx.translate(opts.x, opts.y);
    ctx.scale(flip * s, s);

    // Soft shadow on the ice.
    ctx.beginPath();
    ctx.ellipse(2, 3, 21, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,58,77,0.28)';
    ctx.fill();

    // Pose skeleton (local coords, feet at y=0, facing +x).
    var hip = { x: 0, y: -30 };
    var shoulder = { x: 1, y: -52 };
    var head = { x: 2, y: -64 };
    var lean = 0;
    if (pose === 'crouch') {
      hip = { x: -8, y: -20 }; shoulder = { x: 6, y: -34 }; head = { x: 10, y: -45 };
    } else if (pose === 'sweep') {
      hip = { x: -4, y: -30 }; shoulder = { x: 8, y: -50 }; head = { x: 12, y: -61 };
      lean = 0.22;
    } else if (pose === 'celebrate') {
      hip = { x: 0, y: -32 }; shoulder = { x: 0, y: -55 }; head = { x: 0, y: -67 };
    }

    // Legs: dark trousers, team-trim shoes. Crouch = slider leg extended,
    // trailing knee down, the classic delivery shape.
    var pants = '#22303e';
    if (pose === 'crouch') {
      limb(ctx, hip.x, hip.y, 16, -8, 9, pants);          // slider leg forward
      limb(ctx, 16, -8, 26, -2, 8, pants);
      limb(ctx, hip.x, hip.y, -14, -6, 9, pants);         // trailing leg back
      limb(ctx, -14, -6, -24, -1, 8, pants);
      shoe(ctx, 28, -1, team);
      shoe(ctx, -26, 0, team);
    } else if (pose === 'sweep') {
      limb(ctx, hip.x, hip.y, 10, -14, 9, pants);
      limb(ctx, 10, -14, 14, -1, 8, pants);
      limb(ctx, hip.x, hip.y, -12, -14, 9, pants);
      limb(ctx, -12, -14, -16, -1, 8, pants);
      shoe(ctx, 16, 0, team);
      shoe(ctx, -18, 0, team);
    } else {
      limb(ctx, hip.x, hip.y, 7, -14, 9, pants);
      limb(ctx, 7, -14, 8, -1, 8, pants);
      limb(ctx, hip.x, hip.y, -7, -14, 9, pants);
      limb(ctx, -7, -14, -8, -1, 8, pants);
      shoe(ctx, 10, 0, team);
      shoe(ctx, -10, 0, team);
    }

    // Torso: team jacket with white chest band, zip and squad number.
    ctx.save();
    ctx.translate(hip.x, hip.y);
    ctx.rotate(lean);
    var torsoH = hip.y - shoulder.y;
    UI.roundRect(ctx, -11, -torsoH, 22, torsoH + 4, 8);
    var grad = ctx.createLinearGradient(-11, 0, 11, 0);
    grad.addColorStop(0, team.handleDark);
    grad.addColorStop(0.45, team.handle);
    grad.addColorStop(1, team.handleDark);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(10,30,45,0.35)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(-11, -torsoH + 9, 22, 5);
    ctx.fillStyle = 'rgba(10,30,45,0.45)';
    ctx.fillRect(-0.8, -torsoH + 2, 1.6, torsoH);
    // Squad number badge.
    ctx.beginPath();
    ctx.arc(5.5, -torsoH + 20, 5.4, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    UI.drawText(ctx, String(variant + 1), 5.5, -torsoH + 20.5, 8, team.handleDark, 'center', 800);
    ctx.restore();

    // Arms by pose. Sleeves are team colour, hands skin (or gloves).
    var glove = '#2b3a47';
    if (pose === 'crouch') {
      // Throwing arm reaching to the handle, stabiliser arm back.
      limb(ctx, shoulder.x, shoulder.y, 24, -26, 8, team.handle);
      limb(ctx, 24, -26, 38, -17, 7, team.handle);
      hand(ctx, 39, -16, skin);
      limb(ctx, shoulder.x - 2, shoulder.y + 2, -14, -22, 8, team.handleDark);
      hand(ctx, -15, -21, glove);
    } else if (pose === 'sweep') {
      limb(ctx, shoulder.x, shoulder.y, 20, -38, 8, team.handle);
      limb(ctx, 20, -38, 30, -26, 7, team.handle);
      hand(ctx, 31, -25, glove);
      limb(ctx, shoulder.x - 2, shoulder.y + 3, 12, -34, 8, team.handleDark);
      hand(ctx, 17, -30, glove);
    } else if (pose === 'celebrate') {
      limb(ctx, shoulder.x - 3, shoulder.y, -16, -72, 8, team.handle);
      hand(ctx, -17, -74, skin);
      limb(ctx, shoulder.x + 3, shoulder.y, 16, -74, 8, team.handle);
      hand(ctx, 17, -76, skin);
    } else if (pose === 'skip') {
      // One hand on the planted broom, the other pointing the line.
      limb(ctx, shoulder.x + 3, shoulder.y + 2, 18, -40, 8, team.handle);
      hand(ctx, 19, -39, glove);
      limb(ctx, shoulder.x - 3, shoulder.y + 2, -16, -44, 8, team.handleDark);
      hand(ctx, -17, -44, skin);
    } else {
      limb(ctx, shoulder.x + 4, shoulder.y + 2, 14, -34, 8, team.handle);
      hand(ctx, 15, -32, glove);
      limb(ctx, shoulder.x - 4, shoulder.y + 2, -13, -34, 8, team.handleDark);
      hand(ctx, -14, -32, glove);
    }

    // Head: skin, hair under a team cap with brim toward the facing side.
    ctx.beginPath();
    ctx.arc(head.x, head.y, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = skin;
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,55,30,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (variant % 2 === 1) { // hair bun at the back
      ctx.beginPath();
      ctx.arc(head.x - 9, head.y - 2, 4.6, 0, Math.PI * 2);
      ctx.fillStyle = hair;
      ctx.fill();
    }
    ctx.beginPath(); // cap dome
    ctx.arc(head.x, head.y - 1.5, 9.8, Math.PI * 1.02, Math.PI * 1.98);
    ctx.closePath();
    ctx.fillStyle = team.handleDark;
    ctx.fill();
    ctx.beginPath(); // cap brim
    ctx.ellipse(head.x + 11, head.y - 4.5, 7.5, 2.6, 0.12, 0, Math.PI * 2);
    ctx.fillStyle = team.handle;
    ctx.fill();
    // Eyes and a determined little smile.
    ctx.fillStyle = '#26313c';
    ctx.beginPath(); ctx.arc(head.x + 3.4, head.y + 0.5, 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(head.x + 7.6, head.y + 0.5, 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,60,40,0.8)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(head.x + 5.4, head.y + 3.4, 3, 0.25, Math.PI - 0.7);
    ctx.stroke();

    ctx.restore();

    // Broom shaft from the hands to its head, in world coords so it can
    // reach the brush working ahead of a sliding stone.
    if (opts.broomTo) {
      var handWorld = pose === 'sweep'
        ? { x: opts.x + flip * s * 26, y: opts.y - s * 30 }
        : { x: opts.x + flip * s * 19, y: opts.y - s * 39 };
      ctx.save();
      ctx.strokeStyle = '#8a5a2b';
      ctx.lineWidth = 4.4 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(handWorld.x, handWorld.y);
      ctx.lineTo(opts.broomTo.x, opts.broomTo.y);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,220,170,0.55)';
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.moveTo(handWorld.x, handWorld.y - 1.4);
      ctx.lineTo(opts.broomTo.x, opts.broomTo.y - 1.4);
      ctx.stroke();
      if (opts.broomHead) drawBroomHead(ctx, opts.broomTo.x, opts.broomTo.y, opts.broomTilt || 0, team);
      ctx.restore();
    }
  }

  function shoe(ctx, x, y, team) {
    UI.roundRect(ctx, x - 6, y - 3.4, 13, 5.4, 2.6);
    ctx.fillStyle = '#eef3f6';
    ctx.fill();
    ctx.fillStyle = team.handle;
    ctx.fillRect(x - 6, y + 0.4, 13, 1.8);
  }
  function hand(ctx, x, y, color) {
    ctx.beginPath();
    ctx.arc(x, y, 4, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  // The brush head itself: teal pad, white bristles, team stripe.
  function drawBroomHead(ctx, x, y, tilt, team) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.beginPath();
    ctx.ellipse(2, 5, 30, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,58,77,0.25)';
    ctx.fill();
    UI.roundRect(ctx, -32, -8, 64, 16, 7);
    ctx.fillStyle = '#0e7c86';
    ctx.fill();
    ctx.strokeStyle = '#083f45';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (team) {
      ctx.fillStyle = team.handle;
      ctx.fillRect(-32, -2.4, 64, 4.4);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    for (var i = -26; i <= 26; i += 7.5) {
      ctx.beginPath();
      ctx.moveTo(i, 7);
      ctx.lineTo(i - 3, 14);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------------------------------------------------------- mascots
  // Circular team badge with the mascot's head: reindeer for Ruby, lynx for
  // Amber. Drawn big on the title screen, small on the scoreboard.
  function drawMascot(ctx, teamId, x, y, r) {
    var team = HOF.TEAMS[teamId];
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    var bg = ctx.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.2, 0, 0, r);
    bg.addColorStop(0, '#fdf6e9');
    bg.addColorStop(1, team.soft);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = Math.max(2, r * 0.09);
    ctx.strokeStyle = team.handle;
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r - ctx.lineWidth / 2, 0, Math.PI * 2);
    ctx.clip();
    if (teamId === 'ruby') drawReindeer(ctx, r);
    else drawLynx(ctx, r);
    ctx.restore();
    ctx.restore();
  }

  function drawReindeer(ctx, r) {
    var u = r / 50;
    // Antlers.
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 4.4 * u;
    ctx.lineCap = 'round';
    [-1, 1].forEach(function antler(side) {
      ctx.beginPath();
      ctx.moveTo(side * 13 * u, -26 * u);
      ctx.quadraticCurveTo(side * 26 * u, -44 * u, side * 34 * u, -52 * u);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * 20 * u, -36 * u);
      ctx.lineTo(side * 30 * u, -42 * u);
      ctx.moveTo(side * 27 * u, -46 * u);
      ctx.lineTo(side * 38 * u, -48 * u);
      ctx.stroke();
    });
    // Ears.
    ctx.fillStyle = '#a06a3c';
    [-1, 1].forEach(function ear(side) {
      ctx.beginPath();
      ctx.ellipse(side * 27 * u, -14 * u, 11 * u, 6 * u, side * -0.5, 0, Math.PI * 2);
      ctx.fill();
    });
    // Face.
    ctx.beginPath();
    ctx.ellipse(0, 2 * u, 24 * u, 30 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#b57e4a';
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, 18 * u, 15 * u, 14 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e8c9a0';
    ctx.fill();
    // Ruby nose, eyes, smile.
    ctx.beginPath();
    ctx.arc(0, 12 * u, 7 * u, 0, Math.PI * 2);
    ctx.fillStyle = '#d7263d';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-2.4 * u, 9.6 * u, 2.2 * u, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fill();
    eyes(ctx, u, 11, -8);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.arc(0, 19 * u, 8 * u, 0.35, Math.PI - 0.35);
    ctx.stroke();
    // Scarf in team colours.
    ctx.fillStyle = '#d7263d';
    UI.roundRect(ctx, -24 * u, 34 * u, 48 * u, 11 * u, 5 * u);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-24 * u, 38.4 * u, 48 * u, 2.6 * u);
  }

  function drawLynx(ctx, r) {
    var u = r / 50;
    // Ear tufts and ears.
    ctx.fillStyle = '#c47f1e';
    [-1, 1].forEach(function ear(side) {
      ctx.beginPath();
      ctx.moveTo(side * 12 * u, -24 * u);
      ctx.lineTo(side * 24 * u, -46 * u);
      ctx.lineTo(side * 30 * u, -20 * u);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#5a3a10';
      ctx.lineWidth = 3 * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(side * 24 * u, -46 * u);
      ctx.lineTo(side * 27 * u, -56 * u);
      ctx.stroke();
    });
    // Face with cheek ruffs.
    ctx.beginPath();
    ctx.ellipse(0, 0, 27 * u, 28 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#e0a33e';
    ctx.fill();
    ctx.fillStyle = '#f3d9a4';
    [-1, 1].forEach(function cheek(side) {
      ctx.beginPath();
      ctx.moveTo(side * 24 * u, 2 * u);
      ctx.lineTo(side * 36 * u, 16 * u);
      ctx.lineTo(side * 20 * u, 20 * u);
      ctx.closePath();
      ctx.fill();
    });
    ctx.beginPath();
    ctx.ellipse(0, 16 * u, 14 * u, 12 * u, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fbeed2';
    ctx.fill();
    // Spots.
    ctx.fillStyle = 'rgba(122,74,18,0.55)';
    [[-17, -16], [16, -18], [-21, 2], [21, 0], [0, -24]].forEach(function spot(p) {
      ctx.beginPath();
      ctx.arc(p[0] * u, p[1] * u, 2.6 * u, 0, Math.PI * 2);
      ctx.fill();
    });
    // Nose, eyes, whiskers.
    ctx.beginPath();
    ctx.moveTo(-5 * u, 9 * u);
    ctx.lineTo(5 * u, 9 * u);
    ctx.lineTo(0, 15 * u);
    ctx.closePath();
    ctx.fillStyle = '#8a4a3a';
    ctx.fill();
    eyes(ctx, u, 12, -6);
    ctx.strokeStyle = 'rgba(90,58,16,0.75)';
    ctx.lineWidth = 1.8 * u;
    ctx.lineCap = 'round';
    [-1, 1].forEach(function whiskers(side) {
      for (var i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.moveTo(side * 9 * u, (13 + i * 3.4) * u);
        ctx.lineTo(side * 30 * u, (10 + i * 5) * u);
        ctx.stroke();
      }
    });
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2.4 * u;
    ctx.beginPath();
    ctx.arc(0, 17 * u, 7 * u, 0.35, Math.PI - 0.35);
    ctx.stroke();
  }

  function eyes(ctx, u, spread, y) {
    [-1, 1].forEach(function eye(side) {
      ctx.beginPath();
      ctx.arc(side * spread * u, y * u, 3.6 * u, 0, Math.PI * 2);
      ctx.fillStyle = '#26313c';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(side * spread * u - 1.1 * u, (y - 1.2) * u, 1.2 * u, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
    });
  }

  // ---------------------------------------------------------- celebration
  function drawTrophy(ctx, x, y, s) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    // Handles.
    ctx.strokeStyle = '#d99a16';
    ctx.lineWidth = 6;
    [-1, 1].forEach(function handle(side) {
      ctx.beginPath();
      ctx.arc(side * 30, -34, 15, side > 0 ? -1.2 : Math.PI - 1.9, side > 0 ? 1.9 : Math.PI + 1.2, side < 0);
      ctx.stroke();
    });
    // Cup.
    var grad = ctx.createLinearGradient(-30, 0, 30, 0);
    grad.addColorStop(0, '#b97700');
    grad.addColorStop(0.35, '#ffd34d');
    grad.addColorStop(0.6, '#fff0b3');
    grad.addColorStop(1, '#d99a16');
    ctx.beginPath();
    ctx.moveTo(-30, -58);
    ctx.lineTo(30, -58);
    ctx.quadraticCurveTo(28, -12, 8, -4);
    ctx.lineTo(-8, -4);
    ctx.quadraticCurveTo(-28, -12, -30, -58);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = '#8a5c00';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Star on the cup.
    drawStar(ctx, 0, -36, 11, '#b97700');
    // Stem and base.
    ctx.fillStyle = '#d99a16';
    ctx.fillRect(-5, -4, 10, 14);
    UI.roundRect(ctx, -22, 10, 44, 10, 3);
    ctx.fillStyle = '#8a5c00';
    ctx.fill();
    ctx.restore();
  }

  function drawStar(ctx, x, y, r, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 === 0 ? r : r * 0.45;
      var a = -Math.PI / 2 + i * Math.PI / 5;
      var px = Math.cos(a) * rad, py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }

  var CONFETTI_COLORS = ['#d7263d', '#f2a007', '#2e9e5b', '#2f6fb2', '#7fd4c1', '#ffd34d', '#ff8b96'];
  // Falling confetti across the whole canvas, deterministic per piece so it
  // animates smoothly from the clock alone. `density` 0..1.
  function drawConfetti(ctx, time, density) {
    var rng = HOF.makeRng(424242);
    var count = Math.round(150 * (density || 1));
    for (var i = 0; i < count; i++) {
      var seedX = rng(), seedY = rng(), speed = 0.5 + rng() * 0.9;
      var size = 4 + rng() * 6, swayPhase = rng() * 6.28, spin = rng() * 6.28;
      var color = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
      var fall = ((seedY + time * 0.00007 * speed) % 1) * 780 - 30;
      var x = seedX * 1280 + Math.sin(time * 0.002 + swayPhase) * 26;
      ctx.save();
      ctx.translate(x, fall);
      ctx.rotate(spin + time * 0.003 * speed);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.92;
      ctx.fillRect(-size / 2, -size / 4, size, size / 2);
      ctx.restore();
    }
  }

  return {
    drawPerson: drawPerson,
    drawBroomHead: drawBroomHead,
    drawMascot: drawMascot,
    drawTrophy: drawTrophy,
    drawStar: drawStar,
    drawConfetti: drawConfetti,
  };
})();

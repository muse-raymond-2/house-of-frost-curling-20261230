// challenges.js — "Draw to the Button" challenge ladder: eight set-piece
// positions, each with a stone allowance and a clear objective (draw to the
// button, come around a guard, take out, freeze, guard-and-draw, double,
// hit-and-roll, steal the end). Pure data plus a pure evaluator over the
// stone list, so the headless tests judge a level exactly the way the game
// does. Preset stones carry a `role` tag; the player's stones are the ruby
// stones with no role.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Challenges = (function buildChallenges() {
  var S = HOF.SHEET;
  var P = HOF.Physics;
  var TEE = S.teeX, CY = S.cy, HOG = S.hogFarX;

  // Objective kinds understood by evaluate():
  //   button       best ruby stone within passDist of the button
  //   closest      a ruby stone in the house, closer than every amber stone
  //   remove       every preset stone with a role in `targets` is gone
  //   freeze       a ruby stone rests against the `target` preset stone
  //   guardAndDraw one ruby guard in front of the house AND a ruby stone
  //                counting (closer than the best amber stone)
  //   hitAndRoll   `targets` removed AND a ruby stone still in the house
  // Stars always run 1 (passed) to 3 (textbook), thresholds per level.
  var LEVELS = [
    {
      id: 'first-draw', name: 'First Draw', stones: 1,
      objective: 'Draw one stone onto the button.',
      detail: 'Empty house, one stone. Stop it inside the red ring — ' +
        'the closer to the button, the more stars.',
      kind: 'button', passDist: 46, starDist: [46, 32, 18],
      preset: [],
    },
    {
      id: 'behind-the-guard', name: 'Behind the Guard', stones: 2,
      objective: 'Come around the centre guard and out-count Amber.',
      detail: 'Amber sits counting behind a centre guard. Bend a draw ' +
        'around it and finish closer to the button than Amber.',
      kind: 'closest', starDist: [64, 44, 28],
      preset: [
        { role: 'guard', team: 'amber', x: HOG + 56, y: CY },
        { role: 'counter', team: 'amber', x: TEE + 34, y: CY - 30 },
      ],
    },
    {
      id: 'clean-takeout', name: 'Clean Takeout', stones: 1,
      objective: 'Remove the Amber stone on the button.',
      detail: 'One stone, hit weight. Take Amber out — and stay in the ' +
        'house yourself for the extra stars.',
      kind: 'remove', targets: ['counter'], starDist: [70, 46, 30],
      preset: [
        { role: 'counter', team: 'amber', x: TEE - 6, y: CY + 4 },
      ],
    },
    {
      id: 'freeze-frame', name: 'Freeze Frame', stones: 1,
      objective: 'Freeze against the Amber stone.',
      detail: 'Draw up and rest touching the Amber stone without moving ' +
        'it. Dead weight, perfect line.',
      kind: 'freeze', target: 'counter', passGap: 54, starGap: [54, 45, 38],
      preset: [
        { role: 'counter', team: 'amber', x: TEE - 48, y: CY - 20 },
      ],
    },
    {
      id: 'guard-and-draw', name: 'Guard & Draw', stones: 2,
      objective: 'Set a guard, then draw in behind it and count.',
      detail: 'Two stones: first a guard in front of the house, then a ' +
        'draw that finishes closer than Amber. Either order works.',
      kind: 'guardAndDraw', starDist: [64, 44, 28],
      preset: [
        { role: 'counter', team: 'amber', x: TEE + 30, y: CY + 28 },
      ],
    },
    {
      id: 'double-trouble', name: 'Double Trouble', stones: 2,
      objective: 'Clear both Amber stones from the house.',
      detail: 'Two Amber stones, two of yours. A double takeout does it ' +
        'in one; two singles still pass.',
      kind: 'remove', targets: ['front', 'back'], starDist: [80, 56, 36],
      preset: [
        { role: 'front', team: 'amber', x: TEE - 24, y: CY - 18 },
        { role: 'back', team: 'amber', x: TEE + 36, y: CY + 32 },
      ],
    },
    {
      id: 'hit-and-roll', name: 'Hit & Roll', stones: 1,
      objective: 'Take out Amber and roll into the house.',
      detail: 'Amber guards the top of the house. Hit it out and let the ' +
        'shooter roll in and stay counting.',
      kind: 'hitAndRoll', targets: ['counter'], starDist: [72, 50, 34],
      preset: [
        { role: 'counter', team: 'amber', x: TEE - 60, y: CY + 36 },
      ],
    },
    {
      id: 'steal-the-end', name: 'Steal the End', stones: 2,
      objective: 'Steal it: finish counting against guard and shot stone.',
      detail: 'Amber holds shot stone behind a centre guard, with a ' +
        'second stone in the house. Two stones to steal the end.',
      kind: 'closest', starDist: [56, 38, 24],
      preset: [
        { role: 'guard', team: 'amber', x: HOG + 54, y: CY + 2 },
        { role: 'counter', team: 'amber', x: TEE - 14, y: CY - 12 },
        { role: 'second', team: 'amber', x: TEE + 46, y: CY + 40 },
      ],
    },
  ];

  function playerStones(stones) {
    return stones.filter(function mine(s) {
      return !s.removed && s.team === 'ruby' && !s.role;
    });
  }
  function presetStone(stones, role) {
    for (var i = 0; i < stones.length; i++) {
      if (stones[i].role === role) return stones[i];
    }
    return null;
  }
  function bestDist(stoneList) {
    var best = Infinity;
    stoneList.forEach(function check(s) {
      var d = P.distanceToButton(s);
      if (d < best) best = d;
    });
    return best;
  }
  function starsForDist(level, dist) {
    if (!level.starDist) return 1;
    if (dist <= level.starDist[2]) return 3;
    if (dist <= level.starDist[1]) return 2;
    return 1;
  }

  // Judge a position. stonesLeft counts unthrown stones, so clearing a
  // level with a stone to spare can lift the star rating. Returns
  // {pass, stars, headline, progress} — progress is the live one-liner the
  // side panel shows while the level is still being played.
  function evaluate(level, stones, stonesLeft) {
    var mine = playerStones(stones);
    var amberAlive = stones.filter(function alive(s) {
      return !s.removed && s.team === 'amber';
    });
    var myBest = bestDist(mine.filter(function inHouse(s) { return P.isInHouse(s); }));
    var amberBest = bestDist(amberAlive.filter(function inHouse(s) { return P.isInHouse(s); }));
    var spare = stonesLeft > 0 ? 1 : 0;
    var result = { pass: false, stars: 0, headline: '', progress: '' };

    if (level.kind === 'button') {
      var d = bestDist(mine);
      result.pass = d <= level.passDist;
      result.stars = result.pass ? starsForDist(level, d) : 0;
      result.headline = result.pass
        ? 'On the button — ' + Math.round(d) + ' px from centre.'
        : 'Your stone stopped ' + Math.round(d) + ' px from the button.';
      result.progress = mine.length
        ? 'Best stone: ' + Math.round(d) + ' px from the button (need ≤ ' + level.passDist + ')'
        : 'Draw to the button';
      return result;
    }

    if (level.kind === 'closest') {
      result.pass = myBest < amberBest && myBest !== Infinity;
      result.stars = result.pass ? starsForDist(level, myBest) : 0;
      result.headline = result.pass
        ? 'You out-count Amber, ' + Math.round(myBest) + ' px to ' + Math.round(amberBest) + ' px.'
        : 'Amber still counts — you must finish closer than ' + Math.round(amberBest) + ' px.';
      result.progress = 'Amber counts at ' + Math.round(amberBest) + ' px — beat it';
      return result;
    }

    if (level.kind === 'remove' || level.kind === 'hitAndRoll') {
      var remaining = level.targets.filter(function stillThere(role) {
        var s = presetStone(stones, role);
        return s && !s.removed;
      }).length;
      var cleared = remaining === 0;
      if (level.kind === 'remove') {
        result.pass = cleared;
        // One star for clearing, one for staying in the house, one for a
        // stone to spare or a shooter finishing close to the button.
        result.stars = cleared
          ? Math.min(3, 1 + (myBest !== Infinity ? 1 : 0) +
            ((spare || myBest <= 36) ? 1 : 0)) : 0;
        result.headline = cleared
          ? (myBest !== Infinity ? 'Cleared out — and your stone stayed in the house.'
            : 'Cleared out. The house is yours.')
          : remaining + ' Amber stone' + (remaining === 1 ? '' : 's') + ' still standing.';
        result.progress = cleared ? 'House cleared!'
          : remaining + ' of ' + level.targets.length + ' Amber stones left';
      } else {
        result.pass = cleared && myBest !== Infinity;
        result.stars = result.pass
          ? Math.max(1, Math.min(3, starsForDist(level, myBest) + spare - (spare ? 1 : 0))) : 0;
        result.headline = result.pass
          ? 'Hit and rolled in — counting at ' + Math.round(myBest) + ' px.'
          : (cleared ? 'Amber is out, but the shooter rolled away too.'
            : 'The Amber stone is still in play.');
        result.progress = cleared ? 'Now stay in the house' : 'Remove Amber, stay in the house';
      }
      return result;
    }

    if (level.kind === 'freeze') {
      var target = presetStone(stones, level.target);
      var gap = Infinity;
      mine.forEach(function measure(s) {
        var g = Math.hypot(s.x - target.x, s.y - target.y);
        if (g < gap) gap = g;
      });
      var targetMoved = !target || target.removed;
      result.pass = !targetMoved && gap <= level.passGap;
      result.stars = result.pass
        ? (gap <= level.starGap[2] ? 3 : (gap <= level.starGap[1] ? 2 : 1)) : 0;
      result.headline = result.pass
        ? 'Frozen on — stone centres ' + Math.round(gap) + ' px apart.'
        : (targetMoved ? 'You moved the Amber stone — a freeze leaves it untouched.'
          : 'Too far off: centres ' + Math.round(gap) + ' px apart, need ≤ ' + level.passGap + '.');
      result.progress = mine.length
        ? 'Gap to Amber: ' + Math.round(gap) + ' px (need ≤ ' + level.passGap + ')'
        : 'Rest touching the Amber stone';
      return result;
    }

    if (level.kind === 'guardAndDraw') {
      var hasGuard = mine.some(function isGuard(s) { return P.isInGuardZone(s); });
      var counting = myBest < amberBest && myBest !== Infinity;
      result.pass = hasGuard && counting;
      result.stars = result.pass ? starsForDist(level, myBest) : 0;
      result.headline = result.pass
        ? 'Guard set, draw counting at ' + Math.round(myBest) + ' px. Textbook end.'
        : (!hasGuard && !counting ? 'No guard set and Amber still counts.'
          : (!hasGuard ? 'Counting — but no guard stands in front of the house.'
            : 'Guard set — now draw closer than Amber (' + Math.round(amberBest) + ' px).'));
      result.progress = (hasGuard ? 'Guard ✓' : 'Guard ✗') + ' · ' +
        (counting ? 'Counting ✓' : 'Counting ✗ (beat ' + Math.round(amberBest) + ' px)');
      return result;
    }

    return result;
  }

  return { LEVELS: LEVELS, evaluate: evaluate };
})();

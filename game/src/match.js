// match.js — match and end state: throw order, hammer, scoring, extra ends.
// No rendering and no physics here; this module only knows the rules of a
// curling match and whose stone it is. Challenge levels reuse the same state
// with mode 'challenge': Ruby throws every stone, up to `stonesAllowed`.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Match = (function buildMatch() {
  var P = HOF.Physics;

  // mode: 'ai' (player is Ruby, AI is Amber), 'hotseat' (two humans) or
  // 'challenge' (set-piece levels, Ruby throws every stone).
  // difficulty: 'easy' | 'medium' | 'hard' (AI execution noise).
  function createMatch(mode, difficulty) {
    return {
      mode: mode,
      difficulty: difficulty || 'medium',
      stonesAllowed: HOF.TUNING.stonesPerEnd, // challenge levels override
      end: 1,
      maxEnds: HOF.TUNING.endsPerMatch,
      extraEnd: false,
      hammer: 'amber',               // Amber holds last stone in end 1
      stones: [],                    // stones in play this end
      thrown: { ruby: 0, amber: 0 }, // stones delivered this end
      scores: { ruby: [], amber: [] }, // points per completed end
      concededBy: null,
      finished: false,
      winner: null,
      lastEndResult: null,
    };
  }

  function totalScore(match, team) {
    return match.scores[team].reduce(function add(a, b) { return a + b; }, 0);
  }

  // The team without hammer throws first; teams then alternate, so the
  // hammer team's eighth stone is the last stone of the end.
  function currentThrower(match) {
    if (match.mode === 'challenge') {
      return match.thrown.ruby < match.stonesAllowed ? 'ruby' : null;
    }
    var first = HOF.otherTeam(match.hammer);
    var totalThrown = match.thrown.ruby + match.thrown.amber;
    if (totalThrown >= HOF.TUNING.stonesPerEnd * 2) return null;
    return totalThrown % 2 === 0 ? first : match.hammer;
  }

  function stonesRemaining(match, team) {
    if (match.mode === 'challenge') {
      return team === 'ruby' ? match.stonesAllowed - match.thrown.ruby : 0;
    }
    return HOF.TUNING.stonesPerEnd - match.thrown[team];
  }
  function isEndComplete(match) { return currentThrower(match) === null; }
  function isLastStoneOfEnd(match) {
    if (match.mode === 'challenge') {
      return match.thrown.ruby === match.stonesAllowed - 1;
    }
    return match.thrown.ruby + match.thrown.amber === HOF.TUNING.stonesPerEnd * 2 - 1;
  }

  // Score the stones currently in play. Only the team with the stone closest
  // to the button scores, one point for each of its stones that lies closer
  // than the opponent's best. A blank end (nobody in the house) scores zero.
  function scorePosition(stones) {
    var inHouse = stones.filter(function aliveInHouse(s) {
      return !s.removed && P.isInHouse(s);
    }).map(function withDist(s) {
      return { stone: s, dist: P.distanceToButton(s) };
    }).sort(function byDist(a, b) { return a.dist - b.dist; });
    if (inHouse.length === 0) {
      return { team: null, points: 0, counting: [], closest: null, ranked: inHouse };
    }
    var scoringTeam = inHouse[0].stone.team;
    var opponentBest = Infinity;
    inHouse.forEach(function findOpponentBest(entry) {
      if (entry.stone.team !== scoringTeam && entry.dist < opponentBest) {
        opponentBest = entry.dist;
      }
    });
    var counting = inHouse.filter(function counts(entry) {
      return entry.stone.team === scoringTeam && entry.dist < opponentBest;
    }).map(function toStone(entry) { return entry.stone; });
    return {
      team: scoringTeam,
      points: counting.length,
      counting: counting,
      closest: inHouse[0].stone,
      ranked: inHouse,
    };
  }

  // Close the current end: record the score, move the hammer to the team that
  // did not score (a blank end keeps the hammer where it is), and decide
  // whether the match is over, tied into an extra end, or rolls on.
  function finishEnd(match) {
    var result = scorePosition(match.stones);
    match.scores.ruby.push(result.team === 'ruby' ? result.points : 0);
    match.scores.amber.push(result.team === 'amber' ? result.points : 0);
    match.lastEndResult = {
      end: match.end,
      team: result.team,
      points: result.points,
      blank: result.team === null,
      countingIds: result.counting.map(function idOf(s) { return s.id; }),
      totals: { ruby: totalScore(match, 'ruby'), amber: totalScore(match, 'amber') },
    };
    if (result.team !== null) match.hammer = HOF.otherTeam(result.team);

    var endsPlayed = match.scores.ruby.length;
    var tied = totalScore(match, 'ruby') === totalScore(match, 'amber');
    if (endsPlayed >= match.maxEnds && !tied) {
      match.finished = true;
      match.winner = totalScore(match, 'ruby') > totalScore(match, 'amber') ? 'ruby' : 'amber';
    } else if (endsPlayed >= match.maxEnds && tied) {
      match.extraEnd = true; // one more end, hammer unchanged from above
    }
    return match.lastEndResult;
  }

  function startNextEnd(match) {
    match.end += 1;
    match.stones = [];
    match.thrown = { ruby: 0, amber: 0 };
    match.lastEndResult = null;
  }

  function concede(match, team) {
    match.concededBy = team;
    match.finished = true;
    match.winner = HOF.otherTeam(team);
  }

  // Human-readable label for the current end, e.g. "END 4 OF 6" or
  // "EXTRA END" when a tied match goes one more.
  function endLabel(match) {
    if (match.extraEnd && match.end > match.maxEnds) return 'EXTRA END';
    return 'END ' + match.end + ' OF ' + match.maxEnds;
  }

  return {
    createMatch: createMatch,
    totalScore: totalScore,
    currentThrower: currentThrower,
    stonesRemaining: stonesRemaining,
    isEndComplete: isEndComplete,
    isLastStoneOfEnd: isLastStoneOfEnd,
    scorePosition: scorePosition,
    finishEnd: finishEnd,
    startNextEnd: startNextEnd,
    concede: concede,
    endLabel: endLabel,
  };
})();

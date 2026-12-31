[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/muse-raymond-2/house-of-frost-curling-20261230/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/muse-raymond-2/house-of-frost-curling-20261230/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

# House of Frost — Aurora Curling Club

A complete curling match in the browser, under the aurora. You skip the Ruby
Reindeer against the Amber Lynx over six ends: eight stones a side, hammer to
the team that lost the last end, blank ends keep hammer, and a tied match goes
to an extra end. Counting stones wear a gold ring so the house always reads at
a glance — and a broadcast **house cam** inset magnifies the house while you
aim and sweep, so the counting stones are never in doubt. The curlers are on
the ice with you: the thrower crouched in the hack, sweepers travelling with
the stone and working the brush when you call for it, skips at the house
calling the line.

The ice is honest. Stones decelerate on pebbled ice, bend more as they slow,
and collide elastically — takeouts, hit-and-rolls, raises and freezes all come
out of the same physics the AI simulates when it calls its shots. The dotted
aim line is that simulation too, fading past the far hog line where you have
to read the ice yourself. Sweeping (hold Space or the mouse) carries a stone
farther and holds its line, leaving a polished brush trail behind it. Stones
short of the far hog line are removed, stones touching a side line or past the
back line are out, and there is no undo — like the real sheet.

## Modes

- **Vs the Amber skip** on Easy, Medium or Hard. The AI weighs draws to the
  button, draws behind guards, takeouts, guards, freezes, peels and raises by
  simulating each candidate shot and scoring the resulting position; difficulty
  is execution noise, so Easy misses lines that Hard makes. Its sweepers work
  on draws and guards.
- **2 players, same keyboard** — hotseat, taking turns.
- **Challenge: Draw to the Button** — eight set pieces with one or two stones
  each and up to three stars per level (24 in all, kept between visits): draw
  to the button, come around a centre guard, a clean takeout, a freeze against
  the shot stone, guard-and-draw, a double takeout, hit-and-roll, and stealing
  the end against guard and shot stone. Gold rings mark the target on the ice
  and in the house cam; the side panel tracks the objective live.

## How to play

1. **Aim** with the mouse (or ←/→). The red dashed line is your delivery line;
   the dotted curve is where the stone will actually travel as it bends.
2. **Choose the bend** with Q/E (or the bends up / bends down buttons). Aim off
   against the curl — a draw bends about a stone's width and a half.
3. **Set weight** with ↑/↓ or by dragging the meter: GUARD stops in front of
   the house, DRAW stops in it, HIT moves stones, TAKEOUT removes them. SHORT
   weight dies before the hog line and is removed.
4. **Deliver** with Space, Enter or the DELIVER button.
5. **Sweep** by holding Space, the mouse, or the HOLD TO SWEEP button while
   your stone slides. Sweep to carry a draw home or hold a takeout on line —
   but sweep a guard too hard and it slides into the house.

Only the team with the stone closest to the button scores, one point per stone
closer than the opponent's best. The scoreboard tracks the end, the score,
hammer, and every end's result; the side panel shows stones remaining and the
weight meter. End summaries and the championship celebration — confetti,
trophy, mascots and the winning four with arms in the air — close out the
match. Press H in game for the full rules, Esc to pause, M for sound.
All sound — stone rumble, granite clicks, sweeping swish — is synthesized with
WebAudio; all art, from the granite grain on the stones to the team mascots,
is drawn in code. No network, no assets, no build step.

## Run it

Open `game/index.html` in a desktop browser — it plays offline straight from
the file. To produce the make.fun hand-in bundle (game, screenshots and
`dossier.json`) with Node 22:

```sh
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```

Entered on make.fun for the "Make the best curling game" bounty
(best-curling-game-20261228-2125).

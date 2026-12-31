// input.js — mouse and keyboard. Mouse aims, drags the weight meter, presses
// every button and holds to sweep; the keyboard mirrors all of it. Input only
// translates events into game actions — rules live in main.js.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.Input = (function buildInput() {
  var S = HOF.SHEET;
  var UI = HOF.UI;

  function attach(canvas, G) {
    function toGameCoords(event) {
      var rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * (1280 / rect.width),
        y: (event.clientY - rect.top) * (720 / rect.height),
      };
    }

    canvas.addEventListener('mousemove', function onMouseMove(event) {
      var point = toGameCoords(event);
      G.mouse = point;
      var hovered = UI.buttonAt(point.x, point.y);
      G.hoverId = hovered ? hovered.id : null;
      canvas.style.cursor = hovered ? 'pointer' : 'crosshair';
      if (G.draggingMeter) {
        G.actions.setWeight(UI.weightForMeterY(point.y));
      } else if (G.screen === 'game' && G.phase === 'aim' && !G.paused && !G.helpOpen &&
          point.x < S.x + S.w && point.y > S.y && point.y < S.y + S.h) {
        // Only aim while the pointer is over the ice — reaching for the
        // DELIVER button or the meter must not swing the delivery line.
        G.actions.aimAtPoint(point.x, point.y);
      }
    });

    canvas.addEventListener('mousedown', function onMouseDown(event) {
      var point = toGameCoords(event);
      G.mouse = point;
      HOF.Audio.ensureContext();
      var button = UI.buttonAt(point.x, point.y);
      if (button) {
        G.pressedId = button.id;
        if (button.hold) {
          G.sweepButtonHeld = true;
        } else {
          G.actions.pressButton(button.id);
        }
        return;
      }
      if (G.screen === 'game' && UI.pointOnMeter(point.x, point.y) &&
          G.phase === 'aim' && G.actions.isHumanTurn()) {
        G.draggingMeter = true;
        G.actions.setWeight(UI.weightForMeterY(point.y));
        return;
      }
      if (G.screen === 'game' && G.phase === 'sliding') {
        G.sweepMouseHeld = true; // hold anywhere on the sheet to sweep
      } else if (G.screen === 'game' && G.phase === 'aim') {
        G.actions.aimAtPoint(point.x, point.y);
      }
    });

    window.addEventListener('mouseup', function onMouseUp() {
      G.pressedId = null;
      G.sweepButtonHeld = false;
      G.sweepMouseHeld = false;
      G.draggingMeter = false;
    });
    canvas.addEventListener('mouseleave', function onMouseLeave() {
      G.hoverId = null;
    });

    window.addEventListener('keydown', function onKeyDown(event) {
      var key = event.key;
      var lower = key.toLowerCase();
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].indexOf(key) >= 0) {
        event.preventDefault();
      }
      HOF.Audio.ensureContext();
      if (key === 'Escape') { G.actions.togglePause(); return; }
      if (lower === 'h') { G.actions.toggleHelp(); return; }
      if (lower === 'm') { G.actions.toggleMute(); return; }
      if (G.screen !== 'game' || G.paused || G.helpOpen) {
        if (key === 'Enter' && G.phase === 'summary') G.actions.pressButton('next-end');
        if (key === 'Escape' && G.screen === 'levels') G.actions.pressButton('back-title');
        return;
      }
      if (key === 'Enter' && G.phase === 'challengeResult') {
        var result = G.challenge.result;
        var last = G.challenge.levelIndex + 1 >= HOF.Challenges.LEVELS.length;
        G.actions.pressButton(result && result.pass && !last
          ? 'challenge-next' : 'challenge-retry');
        return;
      }
      if (key === ' ') {
        if (event.repeat) return;
        if (G.phase === 'aim' && G.actions.isHumanTurn()) G.actions.deliverHumanShot();
        else if (G.phase === 'sliding') G.sweepKeyHeld = true;
        return;
      }
      if (G.phase !== 'aim' || !G.actions.isHumanTurn()) return;
      // Aiming keys: arrows for line and weight, Q/E (or A/D) for the bend.
      if (key === 'ArrowLeft') G.actions.nudgeAim(-0.0016);
      else if (key === 'ArrowRight') G.actions.nudgeAim(0.0016);
      else if (key === 'ArrowUp') G.actions.setWeight(G.weight + 0.012);
      else if (key === 'ArrowDown') G.actions.setWeight(G.weight - 0.012);
      else if (lower === 'q' || lower === 'a') G.actions.setCurl(-1);
      else if (lower === 'e' || lower === 'd') G.actions.setCurl(1);
      else if (key === 'Enter') G.actions.deliverHumanShot();
    });

    window.addEventListener('keyup', function onKeyUp(event) {
      if (event.key === ' ') G.sweepKeyHeld = false;
    });
  }

  return { attach: attach };
})();

// ui.js — canvas UI primitives: the button registry (buttons are re-registered
// every frame by the renderer, so what you see is exactly what is clickable),
// panels, and the weight-meter geometry shared by rendering and input.
var HOF = typeof HOF !== 'undefined' ? HOF : {};

HOF.UI = (function buildUI() {
  var buttons = [];

  function resetButtons() { buttons = []; }

  // Register a clickable rectangle for this frame. opts: {fill, textColor,
  // fontSize, disabled, hold} — hold buttons report press/release separately
  // (the sweep button), normal buttons fire on click.
  function addButton(id, x, y, w, h, label, opts) {
    opts = opts || {};
    var button = {
      id: id, x: x, y: y, w: w, h: h, label: label,
      fill: opts.fill || '#1d4e63',
      textColor: opts.textColor || '#ffffff',
      fontSize: opts.fontSize || 15,
      disabled: !!opts.disabled,
      hold: !!opts.hold,
      selected: !!opts.selected,
    };
    buttons.push(button);
    return button;
  }

  function buttonAt(x, y) {
    // Later registrations are on top (overlays register after the panel).
    for (var i = buttons.length - 1; i >= 0; i--) {
      var b = buttons[i];
      if (!b.disabled && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) return b;
    }
    return null;
  }

  function roundRect(ctx, x, y, w, h, r) {
    var radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function drawPanel(ctx, x, y, w, h, fill, stroke) {
    roundRect(ctx, x, y, w, h, 14);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawButton(ctx, button, hovered, pressed) {
    var lift = pressed ? 1 : 0;
    ctx.save();
    if (button.disabled) ctx.globalAlpha = 0.45;
    // Drop shadow, then the face; selected buttons get a gold rim.
    roundRect(ctx, button.x, button.y + 3, button.w, button.h, 10);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fill();
    roundRect(ctx, button.x, button.y + lift, button.w, button.h, 10);
    ctx.fillStyle = button.fill;
    ctx.fill();
    if (hovered && !button.disabled) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fill();
    }
    ctx.strokeStyle = button.selected ? '#ffd34d' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = button.selected ? 3 : 1.2;
    ctx.stroke();
    ctx.fillStyle = button.textColor;
    ctx.font = '700 ' + button.fontSize + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // Allow two-line labels with \n.
    var lines = String(button.label).split('\n');
    var lineHeight = button.fontSize * 1.18;
    var startY = button.y + lift + button.h / 2 - (lines.length - 1) * lineHeight / 2;
    lines.forEach(function drawLine(line, i) {
      ctx.fillText(line, button.x + button.w / 2, startY + i * lineHeight);
    });
    ctx.restore();
  }

  function drawText(ctx, text, x, y, size, color, align, weight) {
    ctx.fillStyle = color;
    ctx.font = (weight || 700) + ' ' + size + 'px "Segoe UI", Arial, sans-serif';
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }

  // The vertical weight meter in the right panel. Weight 0 is the bottom,
  // weight 1 the top; zones are placed by launch speed so the meter, the
  // keyboard and the AI all speak the same language.
  var WEIGHT_METER = { x: 1202, y: 252, w: 34, h: 222 };
  function meterYForWeight(weight) {
    return WEIGHT_METER.y + WEIGHT_METER.h * (1 - HOF.clamp(weight, 0, 1));
  }
  function meterYForSpeed(speed) { return meterYForWeight(HOF.weightForSpeed(speed)); }
  function weightForMeterY(y) {
    return HOF.clamp(1 - (y - WEIGHT_METER.y) / WEIGHT_METER.h, 0, 1);
  }
  function pointOnMeter(x, y) {
    return x >= WEIGHT_METER.x - 46 && x <= WEIGHT_METER.x + WEIGHT_METER.w + 10 &&
           y >= WEIGHT_METER.y - 8 && y <= WEIGHT_METER.y + WEIGHT_METER.h + 8;
  }

  return {
    resetButtons: resetButtons,
    addButton: addButton,
    buttonAt: buttonAt,
    roundRect: roundRect,
    drawPanel: drawPanel,
    drawButton: drawButton,
    drawText: drawText,
    WEIGHT_METER: WEIGHT_METER,
    meterYForWeight: meterYForWeight,
    meterYForSpeed: meterYForSpeed,
    weightForMeterY: weightForMeterY,
    pointOnMeter: pointOnMeter,
  };
})();

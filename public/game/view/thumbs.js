// Små bilder till korten i Fjällräddaren-menyn: en scen med fjäll och helikopter och
// det som övningen handlar om. Ritas en gång: himmel och fjäll, med den platta helikoptern
// och band, pilar och linjer som förklaring.

import { drawHelicopter, drawCloud } from './heli-draw.js';
import { mix, alpha } from './color.js';
import { rand } from './mountains.js';

const W = 320;
const H = 200;
const GROUND = 172;
const STILL = { blur: 0.8, angle: 0.4, tailAngle: 0.3 };
const DUSK_IDS = ['exam', 'mission', 'late-catch'];

/**
 * @param {HTMLCanvasElement} canvas
 * @param {string} id      övningens id, 'lesson-1'…, 'exam', 'mission' eller 'free'
 * @param {object} c       scenens färger (render.js)
 * @param {object} livery  helikopterns utseende
 */
export function drawThumb(canvas, id, c, livery) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const seed = seedOf(id);
  backdrop(ctx, c, seed, DUSK_IDS.includes(id) ? 1 : 0);
  const motif = MOTIFS[motifOf(id)] ?? MOTIFS.free;
  motif(ctx, c, livery);
}

const seedOf = (id) => [...id].reduce((a, ch) => a + ch.charCodeAt(0), 0);

function motifOf(id) {
  const lesson = /^lesson-(\d)/.exec(id);
  return lesson ? LESSON_MOTIF[lesson[1]] : id;
}

/** Himmel, två fjällkedjor och mark. */
function backdrop(ctx, c, seed, dusk) {
  const sky = ctx.createLinearGradient(0, 0, 0, GROUND);
  sky.addColorStop(0, mix('#2a5d9a', c.duskTop, dusk));
  sky.addColorStop(1, mix('#b9d6ee', c.duskBottom, dusk));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  for (const [base, amp, color, snow] of [
    [GROUND - 40, 60, mix('#8090ae', c.duskMid, dusk * 0.6), true],
    [GROUND - 8, 34, mix('#4c6680', c.duskTop, dusk * 0.5), false],
  ]) {
    ctx.beginPath();
    ctx.moveTo(0, H);
    const pts = [];
    for (let x = -20, k = 0; x <= W + 40; x += 34 + 30 * rand(seed + k), k++) {
      pts.push([x, base - amp * (0.35 + 0.65 * rand(seed * 1.7 + k * 3.1))]);
    }
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    if (!snow) continue;
    ctx.save();
    ctx.clip();
    ctx.fillStyle = mix('#f2f6fb', '#ffc58f', dusk * 0.4);
    ctx.fillRect(0, 0, W, base - amp * 0.62);
    ctx.restore();
  }
  ctx.fillStyle = mix('#3e5a3a', '#1a2430', dusk * 0.4);
  ctx.fillRect(0, GROUND, W, H - GROUND);
}

function heli(ctx, c, livery, x, y, s = 0.42) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  drawHelicopter(ctx, STILL, c, livery);
  ctx.restore();
}

function pad(ctx, x) {
  ctx.fillStyle = '#2f343c';
  ctx.beginPath();
  ctx.ellipse(x, GROUND + 4, 46, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f2c230';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.ellipse(x, GROUND + 4, 36, 4.5, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
}

function band(ctx, c, top, bottom) {
  ctx.fillStyle = alpha(c.guide, 0.18);
  ctx.fillRect(0, top, W, bottom - top);
  dashedLine(ctx, top, c.guide);
  dashedLine(ctx, bottom, c.guide);
}

function dashedLine(ctx, y, color, x0 = 0, x1 = W) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(x0, y);
  ctx.lineTo(x1, y);
  ctx.stroke();
  ctx.setLineDash([]);
}

function arrow(ctx, x, y0, y1, color) {
  const dir = Math.sign(y1 - y0);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1 - dir * 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 11, y1 - dir * 12);
  ctx.lineTo(x + 11, y1 - dir * 12);
  ctx.lineTo(x, y1 + dir * 4);
  ctx.closePath();
  ctx.fill();
}

function glowRing(ctx, c, x, y, rx, ry) {
  ctx.save();
  ctx.strokeStyle = c.guide;
  ctx.shadowColor = c.guide;
  ctx.shadowBlur = 10;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function text(ctx, str, x, y, size = 20, color = '#ffffff') {
  ctx.font = `800 ${size}px "Barlow Condensed", system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgb(0 0 0 / 0.6)';
  ctx.shadowBlur = 4;
  ctx.fillText(str, x, y);
  ctx.shadowBlur = 0;
}

const LESSON_MOTIF = { 1: 'stairs', 2: 'freefall', 3: 'sandbag' };

// Motiven håller sig mellan rubriken upptill (y < 50) och stjärnorna nedtill (y > 150).
const MOTIFS = {
  'first-lift'(ctx, c, l) {
    pad(ctx, 160);
    dashedLine(ctx, 66, c.guide);
    text(ctx, '50 m', 262, 80, 18);
    arrow(ctx, 236, 150, 92, c.guide);
    heli(ctx, c, l, 140, 128, 0.5);
  },
  hover(ctx, c, l) {
    band(ctx, c, 66, 126);
    glowRing(ctx, c, 160, 126, 78, 11);
    heli(ctx, c, l, 160, 98, 0.5);
  },
  stairs(ctx, c, l) {
    ctx.strokeStyle = c.guide;
    ctx.lineWidth = 4;
    ctx.beginPath();
    let y = 160;
    ctx.moveTo(10, y);
    for (let x = 10; x < 220; x += 55) {
      ctx.lineTo(x + 55, y);
      y -= 22;
      ctx.lineTo(x + 55, y);
    }
    ctx.lineTo(310, y);
    ctx.stroke();
    heli(ctx, c, l, 262, y - 18, 0.44);
  },
  freefall(ctx, c, l) {
    band(ctx, c, 134, 158);
    arrow(ctx, 200, 104, 132, '#ff6b5e');
    heli(ctx, c, l, 200, 82, 0.44);
  },
  'late-catch'(ctx, c, l) {
    dashedLine(ctx, 160, '#ff6b5e');
    band(ctx, c, 128, 156);
    arrow(ctx, 110, 62, 126, '#ff6b5e');
    heli(ctx, c, l, 220, 118, 0.44);
  },
  sandbag(ctx, c, l) {
    band(ctx, c, 66, 108);
    ctx.strokeStyle = '#2f343c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(160, 104);
    ctx.lineTo(160, 128);
    ctx.stroke();
    ctx.fillStyle = '#c8a26a';
    ctx.strokeStyle = '#7a5a2e';
    ctx.beginPath();
    ctx.roundRect(149, 128, 22, 20, 5);
    ctx.fill();
    ctx.stroke();
    heli(ctx, c, l, 160, 82, 0.46);
  },
  exam(ctx, c, l) {
    pad(ctx, 112);
    heli(ctx, c, l, 112, 150, 0.46);
    // Guldmedalj med stjärna
    ctx.fillStyle = '#f6c744';
    ctx.strokeStyle = '#a37a14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(250, 98, 32, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '800 38px system-ui, sans-serif';
    ctx.fillStyle = '#a37a14';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 250, 100);
  },
  mission(ctx, c, l) {
    // En topp med en skadad skidåkare, räddningshelikoptern med vinschen nere.
    ctx.fillStyle = mix('#6e7d93', c.duskTop, 0.4);
    ctx.beginPath();
    ctx.moveTo(140, GROUND);
    ctx.lineTo(236, 122);
    ctx.lineTo(330, GROUND);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#f4f7fb';
    ctx.beginPath();
    ctx.moveTo(236, 122);
    ctx.lineTo(216, 136);
    ctx.lineTo(256, 136);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2f343c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(236, 92);
    ctx.lineTo(236, 116);
    ctx.stroke();
    ctx.fillStyle = '#d7263d';
    ctx.fillRect(229, 114, 14, 8);
    heli(ctx, c, l, 236, 76, 0.4);
  },
  free(ctx, c, l) {
    heli(ctx, c, l, 160, 100, 0.5);
  },
};

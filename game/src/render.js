// Rendering for Emberkeep: a hand-painted 2D island, amber firelight against deep
// blue night, a camera that follows the keeper and leans ahead toward danger.

import { WORLD_W, WORLD_H } from './world.js';
import { fireRadius, fireBreath } from './fire.js';
import { darknessOf, sunPosition, moonPosition, isNight } from './weather.js';
import { GATHER_TIME } from './player.js';

const VIEW_W = 1280;
const VIEW_H = 720;

let lightCanvas = null;
let lightCtx = null;

/** The camera: follow the keeper, lean ahead in the direction of travel. */
export function updateCamera(cam, player) {
  const lookX = player.x + player.vx * 0.42;
  const lookY = player.y + player.vy * 0.42;
  const tx = Math.max(0, Math.min(WORLD_W - VIEW_W, lookX - VIEW_W / 2));
  const ty = Math.max(0, Math.min(WORLD_H - VIEW_H, lookY - VIEW_H / 2));
  cam.x += (tx - cam.x) * 0.12;
  cam.y += (ty - cam.y) * 0.12;
  cam.w = VIEW_W;
  cam.h = VIEW_H;
}

function groundPatches(seed) {
  const patches = [];
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 130; i++) {
    patches.push({
      x: 90 + rnd() * (WORLD_W - 180),
      y: 90 + rnd() * (WORLD_H - 180),
      r: 26 + rnd() * 70,
      tone: rnd(),
    });
  }
  return patches;
}
const PATCHES = groundPatches(1234567);

function ellipsePath(ctx, x, y, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

function drawTree(ctx, node, time) {
  const sway = Math.sin(time * 0.9 + node.sway) * 2.5;
  if (node.amount <= 0) {
    ctx.fillStyle = '#6b4a2f';
    ctx.beginPath();
    ctx.arc(node.x, node.y, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a6844';
    ctx.beginPath();
    ctx.arc(node.x - 3, node.y - 3, 8, 0, Math.PI * 2);
    ctx.fill();
    return;
  }
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(node.x - 5, node.y - 6, 10, 26);
  const s = node.size;
  const layers = [
    { dx: 0, dy: -34, r: 30, c: '#2e5d33' },
    { dx: -16, dy: -18, r: 24, c: '#356b3a' },
    { dx: 16, dy: -18, r: 24, c: '#2a5230' },
    { dx: 0, dy: -48, r: 22, c: '#3f7a44' },
  ];
  for (const l of layers) {
    ctx.fillStyle = l.c;
    ctx.beginPath();
    ctx.arc(node.x + l.dx * s + sway, node.y + l.dy * s, l.r * s, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 230, 150, 0.10)';
  ctx.beginPath();
  ctx.arc(node.x - 8 * s + sway, node.y - 44 * s, 12 * s, 0, Math.PI * 2);
  ctx.fill();
}

function drawRock(ctx, node) {
  ctx.fillStyle = node.amount <= 0 ? '#5a5a60' : '#7d7d88';
  ctx.beginPath();
  ctx.ellipse(node.x, node.y, 30 * node.size, 22 * node.size, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#9a9aa5';
  ctx.beginPath();
  ctx.ellipse(node.x - 7, node.y - 7, 16 * node.size, 11 * node.size, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#5f5f68';
  ctx.beginPath();
  ctx.ellipse(node.x + 8, node.y + 6, 12 * node.size, 8 * node.size, 0.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawBush(ctx, node, time) {
  const sway = Math.sin(time * 1.3 + node.x) * 1.5;
  ctx.fillStyle = '#2c5227';
  ctx.beginPath();
  ctx.arc(node.x - 12 + sway, node.y, 16, 0, Math.PI * 2);
  ctx.arc(node.x + 12 + sway, node.y, 16, 0, Math.PI * 2);
  ctx.arc(node.x + sway, node.y - 10, 18, 0, Math.PI * 2);
  ctx.fill();
  if (node.amount > 0) {
    ctx.fillStyle = '#e5484d';
    const spots = [[-14, -8], [4, -14], [14, -2], [-2, 2], [10, 6]];
    for (let i = 0; i < Math.min(node.amount, spots.length); i++) {
      const [dx, dy] = spots[i];
      ctx.beginPath();
      ctx.arc(node.x + dx + sway, node.y + dy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawMushroom(ctx, node, time) {
  const glow = 0.5 + 0.5 * Math.sin(time * 2.4 + node.glow);
  ctx.fillStyle = `rgba(110, 240, 210, ${0.25 + glow * 0.35})`;
  ctx.beginPath();
  ctx.arc(node.x, node.y, 16 + glow * 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e8e0c8';
  ctx.fillRect(node.x - 2.5, node.y - 2, 5, 12);
  ctx.fillStyle = '#5ec8a8';
  ctx.beginPath();
  ctx.arc(node.x, node.y - 4, 10, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#d9f7ec';
  ctx.beginPath();
  ctx.arc(node.x - 4, node.y - 7, 2, 0, Math.PI * 2);
  ctx.arc(node.x + 4, node.y - 6, 2, 0, Math.PI * 2);
  ctx.fill();
}

function drawFence(ctx, fence) {
  ctx.save();
  if (fence.broken) {
    ctx.translate(fence.x, fence.y);
    ctx.rotate(0.5);
    ctx.translate(-fence.x, -fence.y);
    ctx.globalAlpha = 0.75;
  }
  ctx.strokeStyle = '#7a5230';
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(fence.x - 26, fence.y - 12);
  ctx.lineTo(fence.x + 26, fence.y - 12);
  ctx.moveTo(fence.x - 26, fence.y + 8);
  ctx.lineTo(fence.x + 26, fence.y + 8);
  ctx.stroke();
  ctx.fillStyle = '#5d3d22';
  ctx.fillRect(fence.x - 30, fence.y - 22, 8, 44);
  ctx.fillRect(fence.x + 22, fence.y - 22, 8, 44);
  ctx.restore();
}

function drawTrap(ctx, trap, time) {
  ctx.strokeStyle = trap.armed ? '#c9a86a' : '#6b6b6b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(trap.x, trap.y, 20, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#8a8a8a';
  ctx.lineWidth = 2;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.moveTo(trap.x + Math.cos(a) * 12, trap.y + Math.sin(a) * 12);
    ctx.lineTo(trap.x + Math.cos(a) * 20, trap.y + Math.sin(a) * 20);
    ctx.stroke();
  }
  if (trap.armed) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3 + trap.x);
    ctx.fillStyle = `rgba(220, 190, 110, ${0.25 + pulse * 0.25})`;
    ctx.beginPath();
    ctx.arc(trap.x, trap.y, 13, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawWoodpile(ctx, pile) {
  ctx.fillStyle = '#6e4525';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(pile.x + (i - 1) * 16, pile.y, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#8a5a30';
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.ellipse(pile.x + (i - 1) * 16, pile.y - 3, 13, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawFire(ctx, fire, time) {
  const breath = fireBreath(fire, time);
  ctx.fillStyle = '#6f6f76';
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.beginPath();
    ctx.arc(fire.x + Math.cos(a) * 34, fire.y + Math.sin(a) * 26, 9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4a3220';
  ctx.save();
  ctx.translate(fire.x, fire.y + 4);
  ctx.rotate(0.5);
  ctx.fillRect(-26, -5, 52, 10);
  ctx.rotate(-1.0);
  ctx.fillRect(-26, -5, 52, 10);
  ctx.restore();
  if (fire.out) return;
  const flames = [
    { r: 30, c: 'rgba(255, 122, 26, 0.85)', h: 52 },
    { r: 21, c: 'rgba(255, 190, 60, 0.9)', h: 40 },
    { r: 12, c: 'rgba(255, 240, 160, 0.95)', h: 28 },
  ];
  for (const f of flames) {
    const wob = Math.sin(time * 7 + f.r) * 3;
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.moveTo(fire.x - f.r * breath, fire.y + 6);
    ctx.quadraticCurveTo(fire.x - f.r * 0.7 + wob, fire.y - f.h * 0.6 * breath, fire.x + wob * 0.5, fire.y - f.h * breath);
    ctx.quadraticCurveTo(fire.x + f.r * 0.7 + wob, fire.y - f.h * 0.6 * breath, fire.x + f.r * breath, fire.y + 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = 'rgba(255, 220, 120, 0.9)';
  for (let i = 0; i < 5; i++) {
    const t = (time * 0.7 + i * 0.37) % 1;
    const ex = fire.x + Math.sin(i * 12.9) * 22 * (1 - t * 0.4);
    const ey = fire.y - 10 - t * 66;
    ctx.globalAlpha = 0.9 * (1 - t);
    ctx.fillRect(ex, ey, 2.5, 2.5);
  }
  ctx.globalAlpha = 1;
}

function drawPlayer(ctx, player, time) {
  ctx.save();
  ctx.translate(player.x, player.y);
  if (player.hurtTimer > 0 && Math.floor(time * 14) % 2 === 0) ctx.globalAlpha = 0.45;
  const bob = player.moving ? Math.sin(player.walkPhase) * 2.5 : 0;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 16, 18, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(player.dir + Math.PI / 2);
  ctx.translate(0, bob);
  ctx.fillStyle = '#c98a3d';
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.quadraticCurveTo(15, -6, 13, 14);
  ctx.lineTo(-13, 14);
  ctx.quadraticCurveTo(-15, -6, 0, -20);
  ctx.fill();
  ctx.fillStyle = '#8a5a24';
  ctx.beginPath();
  ctx.arc(0, -8, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.beginPath();
  ctx.arc(0, -7, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffd27a';
  ctx.beginPath();
  ctx.arc(-2.8, -8, 1.6, 0, Math.PI * 2);
  ctx.arc(2.8, -8, 1.6, 0, Math.PI * 2);
  ctx.fill();
  if (player.attackTimer > 0) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 34, -0.9, 0.9);
    ctx.stroke();
  }
  ctx.restore();

  if (player.gather) {
    const p = player.gather.t / GATHER_TIME;
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(player.x, player.y - 34, 12, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    ctx.stroke();
  }
}

function drawWolf(ctx, wolf, time) {
  ctx.save();
  ctx.translate(wolf.x, wolf.y);
  const scale = wolf.alpha ? 1.45 : 1;
  ctx.scale(scale, scale);
  if (wolf.flash > 0) ctx.globalAlpha = 0.9;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 12, 22, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const body = wolf.flash > 0 ? '#e8e8e8' : '#0d0d14';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-18, -8, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-24, -16);
  ctx.lineTo(-20, -26);
  ctx.lineTo(-15, -16);
  ctx.moveTo(-13, -17);
  ctx.lineTo(-10, -26);
  ctx.lineTo(-6, -15);
  ctx.fill();
  const eyeColor = wolf.alpha ? '#ff4040' : '#ffb347';
  const blink = Math.sin(time * 1.7 + wolf.x) > -0.86;
  if (blink) {
    ctx.fillStyle = eyeColor;
    ctx.shadowColor = eyeColor;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(-21, -9, 2.4, 0, Math.PI * 2);
    ctx.arc(-14, -9, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
  ctx.restore();
  if (wolf.trapped > 0) {
    ctx.strokeStyle = 'rgba(201, 247, 178, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(wolf.x, wolf.y - 6, 26 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** A faint cold rim light on a night wolf's silhouette. It is drawn after the
    darkness overlay (see drawScene) so the body stays readable at thumbnail
    size; the lit eyes are untouched. Two passes: a soft halo, then the edge. */
function drawWolfRim(ctx, wolf, cam) {
  ctx.save();
  ctx.translate(wolf.x - cam.x, wolf.y - cam.y);
  const scale = wolf.alpha ? 1.45 : 1;
  ctx.scale(scale, scale);
  ctx.lineJoin = 'round';
  const trace = () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, 24, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-18, -8, 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-24, -16);
    ctx.lineTo(-20, -26);
    ctx.lineTo(-15, -16);
    ctx.moveTo(-13, -17);
    ctx.lineTo(-10, -26);
    ctx.lineTo(-6, -15);
    ctx.stroke();
  };
  ctx.strokeStyle = 'rgba(150, 182, 226, 0.10)';
  ctx.lineWidth = 6;
  trace();
  ctx.strokeStyle = 'rgba(150, 182, 226, 0.38)';
  ctx.lineWidth = 2.6;
  trace();
  ctx.restore();
}

/** The whole scene: sky, island, things, creatures, light and weather. */
export function drawScene(ctx, state, cam, time) {
  const { weather, world, fire, player } = state;
  const dark = darknessOf(weather);
  const night = isNight(weather);

  const sky = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (!night) {
    const warm = Math.max(0, 1 - Math.abs(weather.cycleTime - 78) / 40);
    sky.addColorStop(0, warm > 0.4 ? '#e8a35c' : '#a8c8e0');
    sky.addColorStop(0.45, warm > 0.4 ? '#f2c078' : '#cfe0ea');
    sky.addColorStop(1, warm > 0.4 ? '#d98a4a' : '#b8d0dc');
  } else {
    sky.addColorStop(0, '#060a24');
    sky.addColorStop(0.6, '#0a1233');
    sky.addColorStop(1, '#101a3e');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  ctx.save();
  ctx.translate(-cam.x, -cam.y);

  const water = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  water.addColorStop(0, night ? '#0d2038' : '#2e6f8e');
  water.addColorStop(1, night ? '#081426' : '#1d4e6b');
  ctx.fillStyle = water;
  ctx.fillRect(cam.x - 40, cam.y - 40, VIEW_W + 80, VIEW_H + 80);

  ctx.strokeStyle = night ? 'rgba(160, 200, 240, 0.10)' : 'rgba(255, 255, 255, 0.22)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const wy = 200 + i * 320 + Math.sin(time * 0.5 + i * 2) * 8;
    ctx.beginPath();
    for (let x = 0; x <= WORLD_W; x += 90) {
      const yy = wy + Math.sin(x * 0.01 + i * 1.7 + time * 0.8) * 5;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }

  const sand = ctx.createRadialGradient(1300, 900, 300, 1300, 900, 1250);
  sand.addColorStop(0, night ? '#3d4a2e' : '#7fae62');
  sand.addColorStop(0.86, night ? '#33402a' : '#6f9e55');
  sand.addColorStop(0.97, '#c9b183');
  sand.addColorStop(1, '#c9b183');
  ctx.fillStyle = sand;
  ellipsePath(ctx, 1300, 900, 1250, 850);
  ctx.fill();

  for (const p of PATCHES) {
    if (p.x < cam.x - 120 || p.x > cam.x + VIEW_W + 120 || p.y < cam.y - 120 || p.y > cam.y + VIEW_H + 120) continue;
    ctx.fillStyle = p.tone < 0.5 ? 'rgba(60, 110, 60, 0.16)' : 'rgba(190, 180, 110, 0.12)';
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const pile of world.woodpiles) drawWoodpile(ctx, pile);
  for (const trap of world.traps) drawTrap(ctx, trap, time);
  for (const fence of world.fences) drawFence(ctx, fence);
  for (const node of world.trees) drawTree(ctx, node, time);
  for (const node of world.rocks) drawRock(ctx, node);
  for (const node of world.bushes) drawBush(ctx, node, time);
  for (const node of world.mushrooms) drawMushroom(ctx, node, time);
  drawFire(ctx, fire, time);

  for (const wolf of state.wolves) drawWolf(ctx, wolf, time);
  drawPlayer(ctx, player, time);

  if (state.placing) {
    const mx = state.placeX;
    const my = state.placeY;
    ctx.globalAlpha = 0.65;
    if (state.placing === 'fence') drawFence(ctx, { x: mx, y: my, broken: false });
    else drawTrap(ctx, { x: mx, y: my, armed: true }, time);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(255, 210, 122, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 34, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const f of state.floats) {
    const a = Math.max(0, 1 - f.t / f.life);
    ctx.globalAlpha = a;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
    ctx.globalAlpha = 1;
  }

  ctx.restore();

  const glowR = fireRadius(fire);
  if (!fire.out && glowR > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gx = fire.x - cam.x;
    const gy = fire.y - cam.y;
    const glow = ctx.createRadialGradient(gx, gy, 10, gx, gy, glowR * 1.15);
    glow.addColorStop(0, 'rgba(255, 166, 50, 0.34)');
    glow.addColorStop(0.55, 'rgba(255, 120, 30, 0.13)');
    glow.addColorStop(1, 'rgba(255, 120, 30, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(gx - glowR * 1.2, gy - glowR * 1.2, glowR * 2.4, glowR * 2.4);
    ctx.restore();
  }

  if (!lightCanvas) {
    lightCanvas = document.createElement('canvas');
    lightCanvas.width = VIEW_W;
    lightCanvas.height = VIEW_H;
    lightCtx = lightCanvas.getContext('2d');
  }
  const lc = lightCtx;
  lc.clearRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'source-over';
  lc.fillStyle = `rgba(5, 9, 28, ${dark.toFixed(3)})`;
  lc.fillRect(0, 0, VIEW_W, VIEW_H);
  lc.globalCompositeOperation = 'destination-out';
  const punch = (x, y, r, strength) => {
    if (r <= 0) return;
    const g = lc.createRadialGradient(x, y, r * 0.12, x, y, r);
    g.addColorStop(0, `rgba(0, 0, 0, ${strength})`);
    g.addColorStop(0.7, `rgba(0, 0, 0, ${strength * 0.55})`);
    g.addColorStop(1, 'rgba(0, 0, 0, 0)');
    lc.fillStyle = g;
    lc.beginPath();
    lc.arc(x, y, r, 0, Math.PI * 2);
    lc.fill();
  };
  if (!fire.out) punch(fire.x - cam.x, fire.y - cam.y, glowR * 1.05, 0.96);
  if (player.torchLit && state.inv.torch > 0) {
    punch(player.x - cam.x, player.y - cam.y, 92, 0.85);
  }
  punch(VIEW_W / 2, VIEW_H / 2, 700, 0.16);
  ctx.drawImage(lightCanvas, 0, 0);

  if (night) {
    for (const wolf of state.wolves) drawWolfRim(ctx, wolf, cam);
  }

  if (night) {
    ctx.save();
    const pos = moonPosition(weather);
    const mx = pos.x * VIEW_W;
    const my = 52 + pos.y * 110;
    const mg = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    mg.addColorStop(0, 'rgba(230, 235, 255, 0.5)');
    mg.addColorStop(1, 'rgba(230, 235, 255, 0)');
    ctx.fillStyle = mg;
    ctx.fillRect(mx - 90, my - 90, 180, 180);
    ctx.fillStyle = '#e8ecff';
    ctx.beginPath();
    ctx.arc(mx, my, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190, 198, 230, 0.7)';
    ctx.beginPath();
    ctx.arc(mx - 7, my - 5, 5, 0, Math.PI * 2);
    ctx.arc(mx + 8, my + 7, 4, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 46; i++) {
      const sx = (i * 271.7) % VIEW_W;
      const sy = (i * 137.3) % 260;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(time * 0.8 + i));
      ctx.fillStyle = `rgba(255, 255, 255, ${(tw * 0.75).toFixed(2)})`;
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.restore();
  } else {
    const pos = sunPosition(weather);
    const sx = pos.x * VIEW_W;
    const sy = 46 + pos.y * 120;
    ctx.save();
    const sg = ctx.createRadialGradient(sx, sy, 6, sx, sy, 130);
    sg.addColorStop(0, 'rgba(255, 214, 120, 0.75)');
    sg.addColorStop(1, 'rgba(255, 214, 120, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(sx - 130, sy - 130, 260, 260);
    ctx.fillStyle = '#ffd76e';
    ctx.beginPath();
    ctx.arc(sx, sy, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (night) {
    for (const fly of weather.fireflies) {
      const fx = fly.x - cam.x;
      const fy = fly.y - cam.y;
      if (fx < -20 || fx > VIEW_W + 20 || fy < -20 || fy > VIEW_H + 20) continue;
      const blink = Math.max(0, Math.sin(fly.phase * 2.2));
      if (blink < 0.15) continue;
      ctx.fillStyle = `rgba(190, 255, 170, ${(blink * 0.85).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (weather.rain > 0) {
    ctx.strokeStyle = `rgba(180, 205, 235, ${0.34 * weather.rain})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (const drop of weather.drops) {
      const dx = drop.x - cam.x;
      const dy = drop.y - cam.y;
      ctx.moveTo(dx, dy);
      ctx.lineTo(dx - 7, dy + 20);
    }
    ctx.stroke();
  }

  for (const blob of weather.fog) {
    const fx = blob.x - cam.x;
    const fy = blob.y - cam.y;
    if (fx < -360 || fx > VIEW_W + 360 || fy < -360 || fy > VIEW_H + 360) continue;
    const fg = ctx.createRadialGradient(fx, fy, 10, fx, fy, blob.r);
    fg.addColorStop(0, `rgba(210, 220, 235, ${night ? 0.05 : 0.08})`);
    fg.addColorStop(1, 'rgba(210, 220, 235, 0)');
    ctx.fillStyle = fg;
    ctx.fillRect(fx - blob.r, fy - blob.r, blob.r * 2, blob.r * 2);
  }

  const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.78);
  vg.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vg.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
}

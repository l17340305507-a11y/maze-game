// Canvas renderer for Lantern of the Sunken Court. Everything is drawn
// with paths and gradients — no images, no fonts, no network — so the
// court can flood, glow and fog entirely offline. The renderer only reads
// world state; particles and screen shake live here as pure decoration.

import { PALETTE, PLAYER, VIEW } from './config.js';
import { tileHash } from './random.js';
import { formatTime } from './world.js';

const SERIF = 'Georgia, "Times New Roman", serif';
const SANS = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.particles = [];
    this.shake = 0;
    this.camera = { x: 0, y: 0, tile: 48 };
    this.playRect = { x: 0, y: 0, w: 0, h: 0 };
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
  }

  // ---- particles & feedback -------------------------------------------------

  burst(tileX, tileY, colour, count = 14, speed = 2.2) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x: tileX + 0.5, y: tileY + 0.5,
        vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 0.7,
        life: 0, maxLife: 0.55 + Math.random() * 0.6,
        size: 0.05 + Math.random() * 0.09, colour,
      });
    }
  }

  addShake(amount) {
    this.shake = Math.min(0.35, this.shake + amount);
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.life += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 2.6 * dt; // gentle gravity, like sparks settling on water
    }
    this.particles = this.particles.filter((p) => p.life < p.maxLife);
    this.shake = Math.max(0, this.shake - dt * 1.4);
  }

  // ---- layout -----------------------------------------------------------------

  layout(world) {
    const hud = VIEW.hudHeight;
    const side = Math.min(VIEW.sidePanelWidth, Math.max(210, this.width * 0.22));
    this.playRect = { x: 0, y: hud, w: this.width - side, h: this.height - hud };
    this.sideRect = { x: this.width - side, y: hud, w: side, h: this.height - hud };

    const fit = Math.min(this.playRect.w / world.maze.width, this.playRect.h / world.maze.height);
    const tile = Math.max(VIEW.minTileSize, Math.min(VIEW.maxTileSize, fit));
    this.camera.tile = tile;

    // Centre on the player, clamped so we never show beyond the court;
    // small courts simply centre whole.
    const mazeW = world.maze.width * tile;
    const mazeH = world.maze.height * tile;
    const focusX = (world.player.x + 0.5) * tile;
    const focusY = (world.player.y + 0.5) * tile;
    const clampAxis = (focus, view, total) => (total <= view
      ? (view - total) / 2
      : Math.min(0, Math.max(view - total, view / 2 - focus)));
    this.camera.x = this.playRect.x + clampAxis(focusX, this.playRect.w, mazeW);
    this.camera.y = this.playRect.y + clampAxis(focusY, this.playRect.h, mazeH);
  }

  tileToScreen(tx, ty) {
    const t = this.camera.tile;
    return { x: this.camera.x + tx * t, y: this.camera.y + ty * t, size: t };
  }

  screenToTile(px, py) {
    const t = this.camera.tile;
    return {
      x: Math.floor((px - this.camera.x) / t),
      y: Math.floor((py - this.camera.y) / t),
    };
  }

  // ---- main draw ----------------------------------------------------------------

  draw(world, now, dt) {
    this.updateParticles(dt);
    this.layout(world);
    const ctx = this.ctx;
    const shakeX = this.shake ? (Math.random() - 0.5) * this.shake * 26 : 0;
    const shakeY = this.shake ? (Math.random() - 0.5) * this.shake * 26 : 0;

    const backdrop = ctx.createLinearGradient(0, 0, 0, this.height);
    backdrop.addColorStop(0, '#0b2a3d');
    backdrop.addColorStop(1, PALETTE.ink);
    ctx.fillStyle = backdrop;
    ctx.fillRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.beginPath();
    ctx.rect(this.playRect.x, this.playRect.y, this.playRect.w, this.playRect.h);
    ctx.clip();
    ctx.translate(shakeX, shakeY);
    this.drawCourt(world, now);
    this.drawItems(world, now);
    for (const shade of world.shades) this.drawShade(world, shade, now);
    this.drawPlayer(world, now);
    this.drawFogAndGlow(world, now);
    this.drawParticles();
    this.drawFloaters(world);
    this.drawObjectiveArrow(world, now);
    ctx.restore();

    this.drawHud(world);
    this.drawSidePanel(world, now);
    if (world.banner && world.phase === 'playing') this.drawBanner(world);
    if (world.phase === 'title') this.drawTitle(world, now);
    if (world.phase === 'paused') this.drawOverlay(world, 'Paused', 'The water holds its breath.', 'P / Esc — resume    R — restart level    M — mute');
    if (world.phase === 'levelclear') this.drawLevelClear(world);
    if (world.phase === 'victory') this.drawVictory(world);
    if (world.phase === 'gameover') this.drawGameOver(world);
  }

  // ---- the court ------------------------------------------------------------------

  drawCourt(world, now) {
    const ctx = this.ctx;
    const { maze } = world;
    const t = this.camera.tile;
    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        const sx = this.camera.x + x * t;
        const sy = this.camera.y + y * t;
        if (sx + t < this.playRect.x || sy + t < this.playRect.y
          || sx > this.playRect.x + this.playRect.w || sy > this.playRect.y + this.playRect.h) continue;
        if (!world.isExplored(x, y)) {
          ctx.fillStyle = '#04101a';
          ctx.fillRect(sx, sy, t + 1, t + 1);
          if (tileHash(x, y, 9) > 0.86) { // faint drowned stars in the dark
            ctx.fillStyle = 'rgba(120,180,205,0.13)';
            ctx.fillRect(sx + t * tileHash(x, y, 3), sy + t * tileHash(x, y, 5), 2, 2);
          }
          continue;
        }
        if (maze.isFloor(x, y)) this.drawFloorTile(x, y, sx, sy, t, now);
        else this.drawWallTile(world, x, y, sx, sy, t);
      }
    }
    // Click-to-walk path preview.
    ctx.fillStyle = 'rgba(255,233,168,0.75)';
    for (const step of world.clickPath) {
      const p = this.tileToScreen(step.x, step.y);
      ctx.beginPath();
      ctx.arc(p.x + t / 2, p.y + t / 2, Math.max(2.5, t * 0.07), 0, Math.PI * 2);
      ctx.fill();
    }
    if (world.waypoint) {
      const p = this.tileToScreen(world.waypoint.x, world.waypoint.y);
      ctx.strokeStyle = PALETTE.goldBright;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(p.x + t / 2, p.y + t / 2, t * (0.3 + 0.05 * Math.sin(now * 6)), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawFloorTile(x, y, sx, sy, t, now) {
    const ctx = this.ctx;
    ctx.fillStyle = (x + y) % 2 === 0 ? PALETTE.floorA : PALETTE.floorB;
    ctx.fillRect(sx, sy, t + 1, t + 1);
    // Water sheen drifting across the flooded flagstones.
    const sheen = 0.05 + 0.045 * Math.sin(now * 1.7 + (x * 0.9 + y * 1.3));
    ctx.fillStyle = `rgba(140,220,235,${sheen.toFixed(3)})`;
    ctx.fillRect(sx + t * 0.12, sy + t * 0.62, t * 0.76, Math.max(2, t * 0.07));
    ctx.strokeStyle = 'rgba(10,34,48,0.55)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sx + 0.5, sy + 0.5, t - 1, t - 1);
    if (tileHash(x, y, 1) > 0.78) { // a crack in the stone
      ctx.strokeStyle = 'rgba(6,24,36,0.7)';
      ctx.beginPath();
      ctx.moveTo(sx + t * 0.2, sy + t * (0.3 + tileHash(x, y, 2) * 0.3));
      ctx.lineTo(sx + t * 0.55, sy + t * 0.55);
      ctx.lineTo(sx + t * 0.82, sy + t * (0.4 + tileHash(x, y, 4) * 0.35));
      ctx.stroke();
    }
  }

  drawWallTile(world, x, y, sx, sy, t) {
    const ctx = this.ctx;
    const openBelow = world.maze.isFloor(x, y + 1);
    const grad = ctx.createLinearGradient(sx, sy, sx, sy + t);
    grad.addColorStop(0, PALETTE.wallTop);
    grad.addColorStop(0.55, PALETTE.wallFace);
    grad.addColorStop(1, PALETTE.wallShadow);
    ctx.fillStyle = grad;
    ctx.fillRect(sx, sy, t + 1, t + 1);
    // Lit top edge and brick seams give the walls their cut-stone read.
    ctx.fillStyle = 'rgba(190,230,240,0.35)';
    ctx.fillRect(sx, sy, t + 1, Math.max(2, t * 0.09));
    ctx.strokeStyle = 'rgba(8,28,40,0.6)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy + t * 0.5);
    ctx.lineTo(sx + t, sy + t * 0.5);
    const seam = tileHash(x, y, 6) > 0.5 ? 0.32 : 0.68;
    ctx.moveTo(sx + t * seam, sy);
    ctx.lineTo(sx + t * seam, sy + t * 0.5);
    ctx.moveTo(sx + t * (1 - seam), sy + t * 0.5);
    ctx.lineTo(sx + t * (1 - seam), sy + t);
    ctx.stroke();
    if (tileHash(x, y, 7) > 0.62) { // moss creeping over the stone
      ctx.fillStyle = 'rgba(63,158,122,0.55)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(sx + t * tileHash(x, y, 10 + i), sy + t * (0.15 + tileHash(x, y, 20 + i) * 0.5),
          t * (0.06 + tileHash(x, y, 30 + i) * 0.08), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (openBelow) { // shadow the wall casts onto the flooded floor
      ctx.fillStyle = 'rgba(3,14,22,0.45)';
      ctx.fillRect(sx, sy + t, t + 1, t * 0.22);
    }
  }

  // ---- items, gate, key --------------------------------------------------------------

  drawItems(world, now) {
    const ctx = this.ctx;
    const t = this.camera.tile;
    for (const trap of world.traps) {
      if (!world.isExplored(trap.x, trap.y)) continue;
      const p = this.tileToScreen(trap.x, trap.y);
      ctx.fillStyle = '#1a2f3d';
      ctx.fillRect(p.x + t * 0.08, p.y + t * 0.08, t * 0.84, t * 0.84);
      ctx.fillStyle = '#c8d6dd';
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) {
          const bx = p.x + t * (0.24 + i * 0.26);
          const by = p.y + t * (0.78 - j * 0.24);
          ctx.beginPath();
          ctx.moveTo(bx - t * 0.09, by);
          ctx.lineTo(bx, by - t * 0.3);
          ctx.lineTo(bx + t * 0.09, by);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = PALETTE.danger;
      ctx.beginPath();
      ctx.arc(p.x + t / 2, p.y + t * 0.3, Math.max(2, t * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ember of world.embers) {
      if (ember.taken || !world.isExplored(ember.x, ember.y)) continue;
      const p = this.tileToScreen(ember.x, ember.y);
      const bob = Math.sin(now * 3.4 + ember.x * 1.7 + ember.y) * t * 0.05;
      const cx = p.x + t / 2;
      const cy = p.y + t / 2 + bob;
      const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, t * 0.55);
      glow.addColorStop(0, 'rgba(255,154,60,0.55)');
      glow.addColorStop(1, 'rgba(255,154,60,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(cx - t * 0.55, cy - t * 0.55, t * 1.1, t * 1.1);
      ctx.fillStyle = PALETTE.ember;
      ctx.beginPath(); // a little flame-diamond
      ctx.moveTo(cx, cy - t * 0.24);
      ctx.quadraticCurveTo(cx + t * 0.16, cy, cx, cy + t * 0.2);
      ctx.quadraticCurveTo(cx - t * 0.16, cy, cx, cy - t * 0.24);
      ctx.fill();
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.arc(cx, cy + t * 0.02, t * 0.07, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const oil of world.oils) {
      if (oil.taken || !world.isExplored(oil.x, oil.y)) continue;
      const p = this.tileToScreen(oil.x, oil.y);
      const cx = p.x + t / 2;
      const cy = p.y + t / 2 + Math.sin(now * 2.6 + oil.x) * t * 0.04;
      ctx.fillStyle = '#7a4a21';
      ctx.fillRect(cx - t * 0.07, cy - t * 0.3, t * 0.14, t * 0.16);
      ctx.fillStyle = '#2e8f86';
      ctx.beginPath();
      ctx.ellipse(cx, cy + t * 0.08, t * 0.2, t * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.goldBright;
      ctx.beginPath();
      ctx.ellipse(cx - t * 0.06, cy, t * 0.06, t * 0.12, -0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!world.hasKey) this.drawKey(world, now);
    this.drawGate(world, now);
  }

  drawKey(world, now) {
    const ctx = this.ctx;
    const t = this.camera.tile;
    const p = this.tileToScreen(world.keyTile.x, world.keyTile.y);
    const cx = p.x + t / 2;
    const cy = p.y + t / 2 + Math.sin(now * 3) * t * 0.06;
    // The key glints through the dark so the hunt always has a bearing.
    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, t * (world.isExplored(world.keyTile.x, world.keyTile.y) ? 0.85 : 0.5));
    glow.addColorStop(0, 'rgba(255,201,77,0.75)');
    glow.addColorStop(1, 'rgba(255,201,77,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - t, cy - t, t * 2, t * 2);
    ctx.strokeStyle = PALETTE.gold;
    ctx.lineWidth = Math.max(3, t * 0.09);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx - t * 0.16, cy - t * 0.1, t * 0.17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - t * 0.04, cy + t * 0.02);
    ctx.lineTo(cx + t * 0.3, cy + t * 0.3);
    ctx.moveTo(cx + t * 0.16, cy + t * 0.16);
    ctx.lineTo(cx + t * 0.16, cy + t * 0.34);
    ctx.moveTo(cx + t * 0.3, cy + t * 0.3);
    ctx.lineTo(cx + t * 0.3, cy + t * 0.46);
    ctx.stroke();
    this.label(cx, cy - t * 0.62, 'KEY', PALETTE.gold, Math.max(13, t * 0.3));
  }

  drawGate(world, now) {
    const ctx = this.ctx;
    const t = this.camera.tile;
    const p = this.tileToScreen(world.exitTile.x, world.exitTile.y);
    const cx = p.x + t / 2;
    const explored = world.isExplored(world.exitTile.x, world.exitTile.y);
    // Dawn light leaks through the gate even in unexplored dark: the exit
    // is always marked, the challenge is reaching it alive.
    const pulse = 0.75 + 0.25 * Math.sin(now * 2.4);
    const glow = ctx.createRadialGradient(cx, p.y + t / 2, 0, cx, p.y + t / 2, t * 1.5);
    glow.addColorStop(0, `rgba(82,255,168,${(0.5 * pulse).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(82,255,168,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(cx - t * 1.5, p.y - t, t * 3, t * 3);
    if (!explored) {
      this.label(cx, p.y + t * 0.42, 'EXIT', PALETTE.exitGreen, Math.max(14, t * 0.34));
      return;
    }
    // Stone arch with twin doors.
    ctx.fillStyle = '#2c5a4a';
    ctx.fillRect(p.x + t * 0.04, p.y + t * 0.02, t * 0.92, t * 0.98);
    ctx.fillStyle = world.gateOpen ? '#b8ffd9' : '#17493a';
    ctx.beginPath();
    ctx.moveTo(p.x + t * 0.18, p.y + t);
    ctx.lineTo(p.x + t * 0.18, p.y + t * 0.42);
    ctx.quadraticCurveTo(cx, p.y - t * 0.08, p.x + t * 0.82, p.y + t * 0.42);
    ctx.lineTo(p.x + t * 0.82, p.y + t);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = PALETTE.exitGreen;
    ctx.lineWidth = Math.max(2.5, t * 0.06);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx, p.y + t * 0.2);
    ctx.lineTo(cx, p.y + t);
    ctx.stroke();
    if (!world.hasKey && !world.gateOpen) {
      // A heavy chain and padlock while the key is missing.
      ctx.strokeStyle = '#d7e3e8';
      ctx.lineWidth = Math.max(2.5, t * 0.07);
      ctx.beginPath();
      ctx.moveTo(p.x + t * 0.16, p.y + t * 0.52);
      ctx.lineTo(p.x + t * 0.84, p.y + t * 0.66);
      ctx.stroke();
      ctx.fillStyle = PALETTE.gold;
      ctx.fillRect(cx - t * 0.13, p.y + t * 0.52, t * 0.26, t * 0.24);
      ctx.fillStyle = '#5c4300';
      ctx.beginPath();
      ctx.arc(cx, p.y + t * 0.64, t * 0.05, 0, Math.PI * 2);
      ctx.fill();
    }
    this.label(cx, p.y - t * 0.14, 'EXIT — DAWN GATE', PALETTE.exitGreen, Math.max(14, t * 0.32));
  }

  label(x, y, text, colour, size) {
    const ctx = this.ctx;
    ctx.font = `800 ${size}px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size * 0.22);
    ctx.strokeStyle = 'rgba(4,16,26,0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = colour;
    ctx.fillText(text, x, y);
  }

  // ---- actors ---------------------------------------------------------------------------

  drawPlayer(world, now) {
    const ctx = this.ctx;
    const t = this.camera.tile;
    const player = world.player;
    if (world.invulnerable > 0 && Math.floor(now * 14) % 2 === 0 && world.phase === 'playing') {
      ctx.globalAlpha = 0.45; // hurt flicker
    }
    const cx = this.camera.x + (player.x + 0.5) * t;
    const cy = this.camera.y + (player.y + 0.5) * t;
    const moving = player.moveT < 1;
    const bob = moving ? Math.abs(Math.sin(now * 11)) * t * 0.07 : Math.sin(now * 2.2) * t * 0.02;
    const flip = player.facing.dx < 0 ? -1 : 1;

    ctx.fillStyle = 'rgba(2,10,16,0.5)'; // reflection-shadow on the water
    ctx.beginPath();
    ctx.ellipse(cx, cy + t * 0.4, t * 0.34, t * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // Teal cloak, hood and scarf — Wren the lantern-keeper.
    const cloak = ctx.createLinearGradient(cx, cy - t * 0.5, cx, cy + t * 0.45);
    cloak.addColorStop(0, '#2fa8a0');
    cloak.addColorStop(1, '#14565e');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(cx, cy - t * 0.52 - bob);
    ctx.quadraticCurveTo(cx + t * 0.34, cy - t * 0.3 - bob, cx + t * 0.3, cy + t * 0.38);
    ctx.quadraticCurveTo(cx, cy + t * 0.5, cx - t * 0.3, cy + t * 0.38);
    ctx.quadraticCurveTo(cx - t * 0.34, cy - t * 0.3 - bob, cx, cy - t * 0.52 - bob);
    ctx.fill();
    ctx.fillStyle = '#f2c99a'; // face in the hood's shadow
    ctx.beginPath();
    ctx.arc(cx, cy - t * 0.3 - bob, t * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#17323e';
    ctx.beginPath();
    ctx.arc(cx + flip * t * 0.06, cy - t * 0.31 - bob, t * 0.035, 0, Math.PI * 2);
    ctx.arc(cx + flip * t * 0.15, cy - t * 0.31 - bob, t * 0.035, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.ember; // scarf
    ctx.fillRect(cx - t * 0.18, cy - t * 0.16 - bob, t * 0.36, t * 0.11);

    // The lantern, swinging from an outstretched hand.
    const swing = Math.sin(now * (moving ? 8 : 2.4)) * t * 0.06;
    const lx = cx + flip * t * 0.42;
    const ly = cy + t * 0.05 - bob + swing;
    const halo = ctx.createRadialGradient(lx, ly, 0, lx, ly, t * 1.15);
    halo.addColorStop(0, 'rgba(255,214,110,0.85)');
    halo.addColorStop(0.35, 'rgba(255,170,60,0.32)');
    halo.addColorStop(1, 'rgba(255,170,60,0)');
    ctx.fillStyle = halo;
    ctx.fillRect(lx - t * 1.15, ly - t * 1.15, t * 2.3, t * 2.3);
    ctx.strokeStyle = '#3a2c14';
    ctx.lineWidth = Math.max(2, t * 0.05);
    ctx.strokeRect(lx - t * 0.11, ly - t * 0.14, t * 0.22, t * 0.3);
    ctx.fillStyle = PALETTE.goldBright;
    ctx.beginPath();
    ctx.ellipse(lx, ly + t * 0.01, t * 0.07, t * 0.11 + Math.sin(now * 13) * t * 0.012, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  drawShade(world, shade, now) {
    if (!world.isExplored(Math.round(shade.x), Math.round(shade.y))) return;
    const ctx = this.ctx;
    const t = this.camera.tile;
    const cx = this.camera.x + (shade.x + 0.5) * t;
    const cy = this.camera.y + (shade.y + 0.5) * t + Math.sin(now * 3 + shade.id * 2) * t * 0.05;
    const stunned = shade.stunSeconds > 0;
    const body = ctx.createRadialGradient(cx, cy - t * 0.15, t * 0.05, cx, cy, t * 0.55);
    body.addColorStop(0, stunned ? '#6d5aa8' : PALETTE.shade);
    body.addColorStop(1, 'rgba(59,42,110,0.15)');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - t * 0.34, cy + t * 0.42);
    ctx.quadraticCurveTo(cx - t * 0.4, cy - t * 0.45, cx, cy - t * 0.5);
    ctx.quadraticCurveTo(cx + t * 0.4, cy - t * 0.45, cx + t * 0.34, cy + t * 0.42);
    for (let i = 0; i < 4; i++) { // tattered hem
      const hx = cx + t * (0.34 - (i + 0.5) * 0.17);
      ctx.lineTo(hx, cy + t * (0.42 - (i % 2) * 0.16 - 0.05 * Math.sin(now * 6 + i + shade.id)));
    }
    ctx.closePath();
    ctx.fill();
    // Eyes: white when drifting, burning red on the hunt.
    ctx.fillStyle = shade.alerted ? PALETTE.danger : '#e8e2ff';
    const eyeY = cy - t * 0.18;
    const look = shade.facing.dx * t * 0.05;
    ctx.beginPath();
    ctx.ellipse(cx - t * 0.13 + look, eyeY, t * 0.055, t * (stunned ? 0.02 : 0.09), 0, 0, Math.PI * 2);
    ctx.ellipse(cx + t * 0.13 + look, eyeY, t * 0.055, t * (stunned ? 0.02 : 0.09), 0, 0, Math.PI * 2);
    ctx.fill();
    if (shade.alerted && !stunned) this.label(cx, cy - t * 0.68, '!', PALETTE.danger, Math.max(16, t * 0.4));
  }

  drawFogAndGlow(world, now) {
    const ctx = this.ctx;
    const t = this.camera.tile;
    const radius = world.lanternRadius();
    // Explored-but-not-lit tiles sink into blue gloom; the lantern's disc
    // stays warm and readable.
    for (let y = 0; y < world.maze.height; y++) {
      for (let x = 0; x < world.maze.width; x++) {
        if (!world.isExplored(x, y)) continue;
        const dx = x - world.player.x;
        const dy = y - world.player.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= radius - 0.6) continue;
        const alpha = Math.min(0.62, 0.16 + (dist - radius + 0.6) * 0.16);
        ctx.fillStyle = `rgba(5,22,38,${alpha.toFixed(3)})`;
        ctx.fillRect(this.camera.x + x * t, this.camera.y + y * t, t + 1, t + 1);
      }
    }
    const px = this.camera.x + (world.player.x + 0.5) * t;
    const py = this.camera.y + (world.player.y + 0.5) * t;
    const flicker = 1 + Math.sin(now * 9.3) * 0.012 + Math.sin(now * 23.7) * 0.008;
    const glow = ctx.createRadialGradient(px, py, 0, px, py, radius * t * flicker);
    glow.addColorStop(0, 'rgba(255,196,92,0.20)');
    glow.addColorStop(0.55, 'rgba(255,170,70,0.08)');
    glow.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(this.playRect.x, this.playRect.y, this.playRect.w, this.playRect.h);
    // Vignette to deepen the flooded dark at the edges.
    const vig = ctx.createRadialGradient(
      this.playRect.x + this.playRect.w / 2, this.playRect.y + this.playRect.h / 2,
      Math.min(this.playRect.w, this.playRect.h) * 0.42,
      this.playRect.x + this.playRect.w / 2, this.playRect.y + this.playRect.h / 2,
      Math.max(this.playRect.w, this.playRect.h) * 0.78);
    vig.addColorStop(0, 'rgba(2,10,17,0)');
    vig.addColorStop(1, 'rgba(2,10,17,0.5)');
    ctx.fillStyle = vig;
    ctx.fillRect(this.playRect.x, this.playRect.y, this.playRect.w, this.playRect.h);
  }

  drawParticles() {
    const ctx = this.ctx;
    const t = this.camera.tile;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.life / p.maxLife);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(this.camera.x + p.x * t, this.camera.y + p.y * t, Math.max(1.6, p.size * t), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawFloaters(world) {
    for (const floater of world.floaters) {
      const p = this.tileToScreen(floater.x, floater.y - floater.age * 0.7);
      this.ctx.globalAlpha = Math.max(0, 1 - floater.age / 1.4);
      this.label(p.x + this.camera.tile / 2, p.y, floater.text, floater.colour, 19);
      this.ctx.globalAlpha = 1;
    }
  }

  drawObjectiveArrow(world, now) {
    if (world.phase !== 'playing') return;
    const target = world.hasKey ? world.exitTile : world.keyTile;
    const t = this.camera.tile;
    const sx = this.camera.x + (target.x + 0.5) * t;
    const sy = this.camera.y + (target.y + 0.5) * t;
    const { x, y, w, h } = this.playRect;
    if (sx > x + 30 && sx < x + w - 30 && sy > y + 30 && sy < y + h - 30) return;
    const cx = Math.min(x + w - 44, Math.max(x + 44, sx));
    const cy = Math.min(y + h - 44, Math.max(y + 44, sy));
    const angle = Math.atan2(sy - cy, sx - cx);
    const colour = world.hasKey ? PALETTE.exitGreen : PALETTE.gold;
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(16 + Math.sin(now * 5) * 3, 0);
    ctx.lineTo(-8, -10);
    ctx.lineTo(-8, 10);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    this.label(cx, cy + 26, world.hasKey ? 'EXIT' : 'KEY', colour, 14);
  }

  // ---- HUD and side panel -----------------------------------------------------------------

  drawHud(world) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,24,36,0.96)';
    ctx.fillRect(0, 0, this.width, VIEW.hudHeight);
    ctx.fillStyle = 'rgba(255,201,77,0.5)';
    ctx.fillRect(0, VIEW.hudHeight - 2, this.width, 2);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 21px ${SERIF}`;
    ctx.fillText(`Level ${world.levelIndex + 1}/5 · ${world.spec.name}`, 18, 24);
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 14px ${SANS}`;
    ctx.fillText(world.hasKey ? 'Key held — reach the Dawn Gate (green EXIT)'
      : 'Find the brass KEY, then escape through the Dawn Gate', 18, 50);

    // Hearts.
    for (let i = 0; i < PLAYER.hearts; i++) {
      this.drawHeart(this.width * 0.44 + i * 34, 26, 13, i < world.hearts ? PALETTE.danger : 'rgba(255,93,108,0.22)');
    }
    // Stamina (dash) bar under the hearts.
    const barX = this.width * 0.44;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fillRect(barX, 46, 92, 9);
    ctx.fillStyle = world.stamina > 25 ? '#57d9c5' : PALETTE.ember;
    ctx.fillRect(barX, 46, 92 * (world.stamina / PLAYER.staminaMax), 9);
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `700 11px ${SANS}`;
    ctx.fillText('DASH', barX + 98, 51);

    const stats = [
      ['TIME', formatTime(world.levelTime)],
      ['STEPS', String(world.levelSteps)],
      ['SCORE', String(world.score)],
      ['EMBERS', String(world.embersCollected)],
    ];
    stats.forEach(([name, value], i) => {
      const sx = this.width - 452 + i * 112;
      ctx.fillStyle = PALETTE.mutedText;
      ctx.font = `700 12px ${SANS}`;
      ctx.textAlign = 'center';
      ctx.fillText(name, sx, 18);
      ctx.fillStyle = PALETTE.parchment;
      ctx.font = `800 26px ${SANS}`;
      ctx.fillText(value, sx, 44);
    });
    ctx.textAlign = 'left';
  }

  drawHeart(cx, cy, size, colour) {
    const ctx = this.ctx;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(cx, cy + size * 0.85);
    ctx.bezierCurveTo(cx - size * 1.25, cy, cx - size * 0.72, cy - size, cx, cy - size * 0.32);
    ctx.bezierCurveTo(cx + size * 0.72, cy - size, cx + size * 1.25, cy, cx, cy + size * 0.85);
    ctx.fill();
  }

  drawSidePanel(world, now) {
    const ctx = this.ctx;
    const { x, y, w, h } = this.sideRect;
    ctx.fillStyle = 'rgba(7,27,40,0.97)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255,201,77,0.35)';
    ctx.fillRect(x, y, 2, h);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 16px ${SANS}`;
    ctx.fillText('MAP — fills as you explore', x + 16, y + 24);

    // Minimap: only explored tiles are inked in.
    const mapW = w - 32;
    const cell = Math.min(mapW / world.maze.width, (h * 0.42) / world.maze.height);
    const mapX = x + 16 + (mapW - cell * world.maze.width) / 2;
    const mapY = y + 44;
    ctx.fillStyle = '#04101a';
    ctx.fillRect(mapX - 4, mapY - 4, cell * world.maze.width + 8, cell * world.maze.height + 8);
    for (let ty = 0; ty < world.maze.height; ty++) {
      for (let tx = 0; tx < world.maze.width; tx++) {
        if (!world.isExplored(tx, ty)) continue;
        ctx.fillStyle = world.maze.isFloor(tx, ty) ? '#2b7d96' : '#17394c';
        ctx.fillRect(mapX + tx * cell, mapY + ty * cell, Math.max(1, cell - 0.5), Math.max(1, cell - 0.5));
      }
    }
    const dot = (tile, colour, r) => {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(mapX + (tile.x + 0.5) * cell, mapY + (tile.y + 0.5) * cell, r, 0, Math.PI * 2);
      ctx.fill();
    };
    dot(world.exitTile, PALETTE.exitGreen, Math.max(4, cell * 0.62)); // gate light always shows
    if (!world.hasKey) dot(world.keyTile, PALETTE.gold, Math.max(3.5, cell * 0.55));
    for (const shade of world.shades) {
      if (world.isExplored(Math.round(shade.x), Math.round(shade.y))) {
        dot({ x: shade.x, y: shade.y }, PALETTE.shade, Math.max(3, cell * 0.45));
      }
    }
    dot({ x: world.player.x, y: world.player.y }, '#ffffff', Math.max(3.5, cell * 0.55));
    dot({ x: world.player.x, y: world.player.y }, PALETTE.gold, Math.max(2.2, cell * 0.36));

    let ly = mapY + cell * world.maze.height + 30;
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 14px ${SANS}`;
    ctx.fillText(`Explored ${Math.round(world.exploredFraction() * 100)}% of this court`, x + 16, ly);
    ly += 34;
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `800 15px ${SANS}`;
    ctx.fillText('LEGEND', x + 16, ly);
    ly += 24;
    const legend = [
      [PALETTE.gold, world.hasKey ? 'Brass key — held' : 'Brass key (opens gate)'],
      [PALETTE.exitGreen, 'Dawn Gate — EXIT'],
      [PALETTE.ember, 'Ember +100'],
      ['#2e8f86', 'Lamp oil — flare + stamina'],
      [PALETTE.shade, 'Shade — avoid its touch'],
      ['#c8d6dd', 'Flooded spikes — walk around'],
    ];
    ctx.font = `600 14.5px ${SANS}`;
    for (const [colour, text] of legend) {
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(x + 24, ly, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText(text, x + 40, ly);
      ly += 25;
    }
    ly += 12;
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `800 15px ${SANS}`;
    ctx.fillText('CONTROLS', x + 16, ly);
    ly += 24;
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 14px ${SANS}`;
    for (const line of [
      'WASD / arrows — move',
      'Shift / Space — dash',
      'Click a tile — walk there',
      'P pause · R restart · M mute',
      `Par time ${formatTime(world.spec.parSeconds)} for bonus`,
    ]) {
      ctx.fillText(line, x + 16, ly);
      ly += 23;
    }
    // A breathing lantern dot keeps the panel alive in screenshots.
    ctx.fillStyle = `rgba(255,201,77,${0.55 + 0.35 * Math.sin(now * 2.6)})`;
    ctx.beginPath();
    ctx.arc(x + w - 22, y + 24, 5, 0, Math.PI * 2);
    ctx.fill();
  }

  drawBanner(world) {
    const ctx = this.ctx;
    const alpha = Math.min(1, world.banner.secondsLeft / 0.6);
    const cx = this.playRect.x + this.playRect.w / 2;
    const cy = this.playRect.y + 64;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(5,22,34,0.82)';
    const w = Math.min(this.playRect.w - 60, 640);
    ctx.beginPath();
    ctx.roundRect(cx - w / 2, cy - 36, w, 74, 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,201,77,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 25px ${SERIF}`;
    ctx.fillText(world.banner.text, cx, cy - 12);
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 15.5px ${SANS}`;
    ctx.fillText(world.banner.sub, cx, cy + 17);
    ctx.globalAlpha = 1;
  }

  // ---- full-screen states ----------------------------------------------------------------------

  dimCourt(alpha = 0.72) {
    this.ctx.fillStyle = `rgba(3,13,21,${alpha})`;
    this.ctx.fillRect(this.playRect.x, this.playRect.y, this.playRect.w, this.playRect.h);
  }

  drawTitle(world, now) {
    this.dimCourt(0.66);
    const ctx = this.ctx;
    const cx = this.playRect.x + this.playRect.w / 2;
    let y = this.playRect.y + this.playRect.h * 0.16;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 19px ${SANS}`;
    ctx.fillText('A  M A Z E  O F  F I V E  F L O O D E D  C O U R T S', cx, y);
    y += 62;
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 64px ${SERIF}`;
    ctx.fillText('Lantern of the', cx, y);
    y += 70;
    ctx.fillStyle = PALETTE.goldBright;
    ctx.font = `700 76px ${SERIF}`;
    ctx.fillText('Sunken Court', cx, y);
    y += 62;
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 19px ${SANS}`;
    ctx.fillText('You are Wren, lantern-keeper. The court below the tide holds five dawn gates —', cx, y);
    y += 28;
    ctx.fillText('find each brass key, gather embers, and do not let the shades snuff your light.', cx, y);
    y += 58;
    const lines = [
      ['WASD / Arrow keys', 'move through the maze'],
      ['Shift / Space', 'dash (watch the stamina bar)'],
      ['Mouse click', 'walk to a tile'],
      ['P · R · M', 'pause · restart · mute'],
    ];
    ctx.font = `600 18px ${SANS}`;
    for (const [keys, what] of lines) {
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(keys, cx - 18, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText(what, cx + 18, y);
      y += 31;
    }
    y += 34;
    const pulse = 0.72 + 0.28 * Math.sin(now * 3.2);
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(82,255,168,${pulse.toFixed(3)})`;
    ctx.font = `800 27px ${SANS}`;
    ctx.fillText('Press ENTER or click to descend', cx, y);
  }

  drawOverlay(world, title, sub, hint) {
    this.dimCourt();
    const ctx = this.ctx;
    const cx = this.playRect.x + this.playRect.w / 2;
    const cy = this.playRect.y + this.playRect.h / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 58px ${SERIF}`;
    ctx.fillText(title, cx, cy - 52);
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 20px ${SANS}`;
    ctx.fillText(sub, cx, cy + 6);
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 18px ${SANS}`;
    ctx.fillText(hint, cx, cy + 58);
  }

  statLines(world, rows) {
    const ctx = this.ctx;
    const cx = this.playRect.x + this.playRect.w / 2;
    let y = this.playRect.y + this.playRect.h * 0.46;
    ctx.font = `600 21px ${SANS}`;
    for (const [name, value] of rows) {
      ctx.textAlign = 'right';
      ctx.fillStyle = PALETTE.mutedText;
      ctx.fillText(name, cx - 20, y);
      ctx.textAlign = 'left';
      ctx.fillStyle = PALETTE.parchment;
      ctx.fillText(value, cx + 20, y);
      y += 36;
    }
    return y;
  }

  drawLevelClear(world) {
    this.dimCourt(0.68);
    const ctx = this.ctx;
    const cx = this.playRect.x + this.playRect.w / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.exitGreen;
    ctx.font = `800 22px ${SANS}`;
    ctx.fillText('T H E   D A W N   G A T E   O P E N S', cx, this.playRect.y + this.playRect.h * 0.2);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 54px ${SERIF}`;
    ctx.fillText(`${world.lastClear.levelName} cleared`, cx, this.playRect.y + this.playRect.h * 0.2 + 58);
    const y = this.statLines(world, [
      ['Level time', `${formatTime(world.lastClear.time)}  (par ${formatTime(world.spec.parSeconds)})`],
      ['Steps', String(world.lastClear.steps)],
      ['Clear bonus', `+${world.lastClear.clearBonus}`],
      ['Par bonus', `+${world.lastClear.parBonus}`],
      ['Score', String(world.score)],
    ]);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText(`Press ENTER for Level ${world.levelIndex + 2}`, cx, y + 34);
  }

  drawVictory(world) {
    this.dimCourt(0.62);
    const ctx = this.ctx;
    const cx = this.playRect.x + this.playRect.w / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 22px ${SANS}`;
    ctx.fillText('A L L   F I V E   G A T E S   O P E N', cx, this.playRect.y + this.playRect.h * 0.17);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 66px ${SERIF}`;
    ctx.fillText('Dawn over the Court', cx, this.playRect.y + this.playRect.h * 0.17 + 64);
    ctx.fillStyle = PALETTE.mutedText;
    ctx.font = `600 20px ${SANS}`;
    ctx.fillText('Wren climbs into morning, lantern still burning. The tide lets go.', cx,
      this.playRect.y + this.playRect.h * 0.17 + 118);
    const y = this.statLines(world, [
      ['Total time', formatTime(world.totalTime)],
      ['Total steps', String(world.totalSteps)],
      ['Embers gathered', String(world.embersCollected)],
      ['Hearts remaining', String(world.hearts)],
      ['Final score', String(world.score)],
    ]);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.exitGreen;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText('Press ENTER to descend again', cx, y + 34);
  }

  drawGameOver(world) {
    this.dimCourt(0.78);
    const ctx = this.ctx;
    const cx = this.playRect.x + this.playRect.w / 2;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.danger;
    ctx.font = `800 22px ${SANS}`;
    ctx.fillText('T H E   L A N T E R N   G O E S   O U T', cx, this.playRect.y + this.playRect.h * 0.24);
    ctx.fillStyle = PALETTE.parchment;
    ctx.font = `700 60px ${SERIF}`;
    ctx.fillText('Lost in the Sunken Court', cx, this.playRect.y + this.playRect.h * 0.24 + 62);
    const y = this.statLines(world, [
      ['Reached', `Level ${world.levelIndex + 1} — ${world.spec.name}`],
      ['Time survived', formatTime(world.totalTime)],
      ['Steps', String(world.totalSteps)],
      ['Score', String(world.score)],
    ]);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `800 24px ${SANS}`;
    ctx.fillText('Press ENTER to relight and retry this level', cx, y + 34);
  }
}

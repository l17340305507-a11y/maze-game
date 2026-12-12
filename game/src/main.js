// Shell for Lantern of the Sunken Court: owns the canvas, the clock and
// the wiring between input, world, renderer and sound. All rules live in
// world.js; this file only translates between the browser and the game.

import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';
import { World } from './world.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const runSeed = Number.isFinite(seedParam) ? seedParam : 20261212;
const shot = params.get('shot');
const shotMode = ['start', 'play', 'deep', 'end'].includes(shot);

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const sound = new SoundBank();
const world = new World(runSeed);
if (shotMode) applyShot(world, shot);

function resizeCanvas() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = Math.round(width * dpr);
  canvas.height = Math.round(height * dpr);
  canvas.style.width = `${width}px`;
  canvas.style.height = `${height}px`;
  renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  renderer.resize(width, height);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

function confirm() {
  sound.unlock();
  if (world.phase === 'title' || world.phase === 'victory') world.startRun();
  else if (world.phase === 'levelclear') world.nextLevel();
  else if (world.phase === 'gameover') world.restartLevel();
  else if (world.phase === 'paused') world.phase = 'playing';
}

const input = new Input(canvas, (action) => {
  sound.unlock();
  if (action === 'confirm') confirm();
  else if (action === 'pause') {
    if (world.phase === 'playing') world.phase = 'paused';
    else if (world.phase === 'paused') world.phase = 'playing';
  } else if (action === 'restart') {
    if (world.phase === 'playing' || world.phase === 'paused' || world.phase === 'gameover') {
      world.restartLevel();
    }
  } else if (action === 'mute') {
    const muted = sound.toggleMute();
    world.showBanner(muted ? 'Sound off' : 'Sound on', '', 1.2);
  }
}, (px, py) => {
  sound.unlock();
  if (world.phase !== 'playing') {
    confirm();
    return;
  }
  renderer.layout(world);
  world.setWaypoint(renderer.screenToTile(px, py));
});

// World events become sound, particles and screen shake here, keeping the
// rules module free of presentation concerns.
function consumeEvents() {
  for (const event of world.events.splice(0)) {
    switch (event.type) {
      case 'step': sound.step(); break;
      case 'bump': sound.bump(); renderer.addShake(0.05); break;
      case 'dash': sound.dash(); break;
      case 'dashTrail': renderer.burst(event.x, event.y, 'rgba(140,220,235,0.8)', 1, 0.5); break;
      case 'ember': sound.ember(); renderer.burst(event.x, event.y, '#ff9a3c', 16, 2.4); break;
      case 'oil': sound.oil(); renderer.burst(event.x, event.y, '#ffe9a8', 20, 2.6); break;
      case 'key': sound.key(); renderer.burst(event.x, event.y, '#ffc94d', 30, 3.2); break;
      case 'gateOpen': sound.gateOpen(); renderer.burst(event.x, event.y, '#52ffa8', 42, 3.6); break;
      case 'locked': sound.locked(); renderer.addShake(0.08); break;
      case 'hurt':
        sound.hurt();
        renderer.addShake(0.22);
        renderer.burst(event.x, event.y, '#ff5d6c', 22, 3);
        break;
      case 'shadeNear': sound.shadeNear(); break;
      case 'levelClear': sound.levelClear(); break;
      case 'victory': sound.victory(); break;
      case 'gameOver': sound.gameOver(); break;
      case 'waypoint': renderer.burst(event.x, event.y, '#ffe9a8', 6, 1.2); break;
      default: break;
    }
  }
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  // Screenshot mode poses a fixed state: light and water still animate,
  // but the run itself does not advance.
  if (!shotMode) world.update(dt, input.state());
  consumeEvents();
  renderer.draw(world, timestamp / 1000, shotMode ? 0 : dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

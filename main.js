import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  SKINS,
  RARITY_META,
  UPGRADES,
  getUpgradeCost,
  getEffectiveClickPower,
  getEffectivePassivePerSec,
  getEffectiveCritChance,
  formatNum,
  loadProgress,
  saveProgress,
} from './skins-data.js';
import { initAuthGate } from './cloud.js';
initAuthGate(() => location.reload());

// ============================================================================
// 1. STATE & CAMERA PRESETS
// ============================================================================
const progress = loadProgress();
const state = {
  combo: 1,
  lastClickTime: 0,
  lastHitAt: 0,
  lastFlipAt: 0,
  skinBurstCounter: 0,
  autoSpin: true,
  soundEnabled: true,
  spinBoostY: 0,
  spinBoostX: 0,
  coinScalePulse: 1,
  activeEvent: null, // { id, title, sub, icon, endsAt, mult, forceCrit, autoMult }
  nextEventAt: performance.now() + 18000,
};

const CAM_PRESETS = {
  hero: { pos: new THREE.Vector3(0.4, 3.3, 6.6), target: new THREE.Vector3(0, 0.05, 0) },
  emblem: { pos: new THREE.Vector3(0.0, 4.6, 1.3), target: new THREE.Vector3(0, 0.35, 0) },
  edge: { pos: new THREE.Vector3(5.6, 1.6, 3.2), target: new THREE.Vector3(0, 0.05, 0) },
  dramatic: { pos: new THREE.Vector3(-3.8, -1.6, 5.8), target: new THREE.Vector3(0, 0.1, 0) },
};

function getResponsiveHeroPose() {
  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  if (aspect < 0.85) {
    // Portrait phone framing: zoom out smoothly so full 3D Gold Bar + Crown + Rings fit cleanly above HUD
    const zoomOut = Math.min(5.2, (0.95 - aspect) * 9.5);
    return {
      pos: new THREE.Vector3(0.3, 3.6 + zoomOut * 0.25, 6.8 + zoomOut),
      target: new THREE.Vector3(0, -0.55, 0),
    };
  }
  return { pos: CAM_PRESETS.hero.pos.clone(), target: CAM_PRESETS.hero.target.clone() };
}

// ============================================================================
// 2. UNIQUE PER-SKIN PROCEDURAL SOUND ENGINE (NON-REPETITIVE!)
// ============================================================================
let audioCtx = null;
function getAudioCtx() {
  if (!state.soundEnabled) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

// Pentatonic combo scale ratios so rapid clicks play a satisfying rising melody
const PENTATONIC = [1.0, 1.122, 1.26, 1.498, 1.682, 2.0, 2.245, 2.52, 2.997, 3.36];

function playSkinClickSfx(profile, combo = 1, isCrit = false, isBurst = false) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const scaleStep = PENTATONIC[Math.min(PENTATONIC.length - 1, combo - 1)];
  // Micro-variation so no two clicks ever sound identical
  const jitter = 0.975 + Math.random() * 0.05;
  const mult = scaleStep * jitter;

  if (profile === 'crystal') {
    // Shimmering glassy ice chime (Dragon Glass / Cyber Cobalt)
    [1320, 1980, 3120].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * mult, now + i * 0.012);
      o.frequency.exponentialRampToValueAtTime(f * mult * 1.03, now + 0.24);
      g.gain.setValueAtTime(0.0001, now + i * 0.012);
      g.gain.linearRampToValueAtTime(0.075 / (i + 1), now + i * 0.012 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
      o.connect(g); g.connect(ctx.destination);
      o.start(now + i * 0.012); o.stop(now + 0.38);
    });
  } else if (profile === 'synth') {
    // Deep neon synth zap (Venom / Amethyst)
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(220 * mult, now);
    o.frequency.exponentialRampToValueAtTime(440 * mult, now + 0.09);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(2600, now);
    f.frequency.exponentialRampToValueAtTime(420, now + 0.16);
    g.gain.setValueAtTime(0.085, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    o.connect(f); f.connect(g); g.connect(ctx.destination);
    o.start(now); o.stop(now + 0.2);
  } else if (profile === 'inferno' || profile === 'hell') {
    // Sub-bass punch + molten metallic ring (Inferno / Ruby / Hell Boss)
    const sub = ctx.createOscillator(), sg = ctx.createGain();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(profile === 'hell' ? 145 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    sg.gain.setValueAtTime(profile === 'hell' ? 0.18 : 0.13, now);
    sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);
    sub.connect(sg); sg.connect(ctx.destination); sub.start(now); sub.stop(now + 0.2);

    const hi = ctx.createOscillator(), hg = ctx.createGain();
    hi.type = 'sawtooth';
    hi.frequency.setValueAtTime((profile === 'hell' ? 680 : 540) * mult, now);
    hi.frequency.exponentialRampToValueAtTime(310 * mult, now + 0.15);
    hg.gain.setValueAtTime(0.055, now);
    hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
    hi.connect(hg); hg.connect(ctx.destination); hi.start(now); hi.stop(now + 0.19);
  } else if (profile === 'cosmic') {
    // Cosmic choir-bell harmonic sweep (Arcane / Nameless)
    [523.25, 783.99, 1046.5, 1567.98].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i % 2 === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f * (0.75 + scaleStep * 0.25) * jitter, now + i * 0.015);
      g.gain.setValueAtTime(0.0001, now + i * 0.015);
      g.gain.linearRampToValueAtTime(0.055 / (i * 0.4 + 1), now + i * 0.015 + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      o.connect(g); g.connect(ctx.destination);
      o.start(now + i * 0.015); o.stop(now + 0.45);
    });
  } else if (profile === 'steel') {
    // Heavy tactical titanium clack
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square';
    o.frequency.setValueAtTime(360 * mult, now);
    o.frequency.exponentialRampToValueAtTime(140, now + 0.08);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.1);
  } else {
    // Warm solid 24K gold bullion clink + soft low thud
    const body = ctx.createOscillator(), bg = ctx.createGain();
    body.type = 'sine';
    body.frequency.setValueAtTime(190, now);
    body.frequency.exponentialRampToValueAtTime(75, now + 0.08);
    bg.gain.setValueAtTime(0.09, now);
    bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
    body.connect(bg); bg.connect(ctx.destination); body.start(now); body.stop(now + 0.1);

    [987, 1480].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = i === 0 ? 'triangle' : 'sine';
      o.frequency.setValueAtTime(f * mult, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.07 : 0.035, now + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.28);
    });
  }

  // Extra punchy overtone on CRIT or SKIN BURST!
  if (isCrit || isBurst) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(isBurst ? 1760 : 1318, now);
    o.frequency.exponentialRampToValueAtTime(isBurst ? 2637 : 1975, now + 0.16);
    g.gain.setValueAtTime(0.1, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    o.connect(g); g.connect(ctx.destination); o.start(now); o.stop(now + 0.28);
  }
}

function playEventSfx(isEquip = false) {
  const ctx = getAudioCtx();
  if (!ctx) return;
  const now = ctx.currentTime;
  const notes = isEquip ? [440, 554.37, 659.25, 880] : [587.33, 880, 1174.66];
  notes.forEach((f, i) => {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = now + i * 0.06;
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.46);
  });
}

// ============================================================================
// 3. THREE.JS SCENE, RENDERER & STUDIO LIGHTING
// ============================================================================
const canvas = document.getElementById('gold-canvas');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.24;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 1.35;
pmrem.dispose();

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
const initHero = getResponsiveHeroPose();
camera.position.copy(initHero.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.06; controls.enablePan = false;
controls.minDistance = 4.2; controls.maxDistance = 16.5; controls.target.copy(initHero.target);

function createGlowTexture() {
  const s = 256, c = document.createElement('canvas'); c.width = s; c.height = s;
  const ctx = c.getContext('2d'), g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.28, 'rgba(255,255,255,0.45)');
  g.addColorStop(0.62, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
  return new THREE.CanvasTexture(c);
}

const glowSpriteMat = new THREE.SpriteMaterial({
  map: createGlowTexture(), color: SKINS.classic.accentLightColor,
  transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false,
});
const glowSprite = new THREE.Sprite(glowSpriteMat);
glowSprite.scale.set(9.5, 6.2, 1); glowSprite.position.set(0, 0.1, -1.6);
scene.add(glowSprite);

scene.add(new THREE.HemisphereLight(0xfff4d4, 0x15120d, 0.65));
const keyLight = new THREE.DirectionalLight(0xfff1cc, 3.2); keyLight.position.set(5.5, 6.5, 7.5); scene.add(keyLight);
const rimLight = new THREE.DirectionalLight(0xffb830, 2.9); rimLight.position.set(-6.5, 3.0, -5.5); scene.add(rimLight);
const accentLight = new THREE.PointLight(0xff9e1b, 14, 18, 1.6); accentLight.position.set(0, -3.5, 3.2); scene.add(accentLight);

// ============================================================================
// 4. PROCEDURAL SKIN TEXTURES, SHADERS & 3D STANDOFF 2 GOLD BAR
// ============================================================================
const patternCache = {};
function getSkinPatternMaps(pattern = 'brushed') {
  if (patternCache[pattern]) return patternCache[pattern];
  const size = 512;
  const cMap = document.createElement('canvas'); cMap.width = size; cMap.height = size;
  const ctx = cMap.getContext('2d');
  const cEmi = document.createElement('canvas'); cEmi.width = size; cEmi.height = size;
  const ectx = cEmi.getContext('2d');

  // Base metallic neutral (white multiplies with material.color cleanly)
  ctx.fillStyle = '#dcdcdc';
  ctx.fillRect(0, 0, size, size);
  ectx.fillStyle = '#080808';
  ectx.fillRect(0, 0, size, size);

  if (pattern === 'brushed') {
    for (let y = 0; y < size; y += 2) {
      const v = 215 + Math.floor(Math.sin(y * 0.25) * 18 + (Math.random() - 0.5) * 24);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 2);
    }
    ectx.fillStyle = '#181818';
    ectx.fillRect(0, 0, size, size);
  } else if (pattern === 'carbon') {
    ctx.fillStyle = '#8b93a0';
    ctx.fillRect(0, 0, size, size);
    const step = 16;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const alt = ((x / step) + (y / step)) % 2 === 0;
        const g = ctx.createLinearGradient(x, y, x + step, y + step);
        g.addColorStop(0, alt ? '#f0f4f8' : '#525b68');
        g.addColorStop(1, alt ? '#677282' : '#d2dbe6');
        ctx.fillStyle = g;
        ctx.fillRect(x + 1, y + 1, step - 2, step - 2);
      }
    }
    ectx.fillStyle = '#161616';
    ectx.fillRect(0, 0, size, size);
  } else if (pattern === 'venom') {
    ctx.fillStyle = '#7a9e8b';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 28; i++) {
      let x = Math.random() * size, y = Math.random() * size;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2 + Math.random() * 4;
      ectx.strokeStyle = '#ffffff'; ectx.lineWidth = 3 + Math.random() * 5;
      ctx.beginPath(); ectx.beginPath();
      ctx.moveTo(x, y); ectx.moveTo(x, y);
      for (let s = 0; s < 7; s++) {
        x += (Math.random() - 0.5) * 110;
        y += (Math.random() - 0.5) * 110;
        ctx.lineTo(x, y); ectx.lineTo(x, y);
      }
      ctx.stroke(); ectx.stroke();
    }
  } else if (pattern === 'circuit') {
    ctx.fillStyle = '#8a9bb8';
    ctx.fillRect(0, 0, size, size);
    ectx.strokeStyle = '#ffffff';
    ctx.strokeStyle = '#ffffff';
    for (let i = 0; i < 48; i++) {
      let x = Math.floor(Math.random() * 16) * 32;
      let y = Math.floor(Math.random() * 16) * 32;
      const lw = i % 3 === 0 ? 4 : 2;
      ctx.lineWidth = lw; ectx.lineWidth = lw + 1;
      ctx.beginPath(); ectx.beginPath();
      ctx.moveTo(x, y); ectx.moveTo(x, y);
      for (let s = 0; s < 4; s++) {
        if (Math.random() < 0.5) x += (Math.random() < 0.5 ? 1 : -1) * 64;
        else y += (Math.random() < 0.5 ? 1 : -1) * 64;
        ctx.lineTo(x, y); ectx.lineTo(x, y);
      }
      ctx.stroke(); ectx.stroke();
      ectx.fillStyle = '#ffffff';
      ectx.beginPath(); ectx.arc(x, y, 5, 0, Math.PI * 2); ectx.fill();
    }
  } else if (pattern === 'crystal') {
    const pts = Array.from({ length: 42 }, () => [Math.random() * size, Math.random() * size]);
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = pts[i];
      const rad = 45 + Math.random() * 75;
      const sides = 5 + Math.floor(Math.random() * 3);
      const shade = 150 + Math.floor(Math.random() * 105);
      ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ectx.strokeStyle = '#d8d8d8';
      ectx.lineWidth = 2.5;
      ctx.beginPath(); ectx.beginPath();
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2 + i;
        const vx = px + Math.cos(a) * rad, vy = py + Math.sin(a) * rad;
        if (k === 0) { ctx.moveTo(vx, vy); ectx.moveTo(vx, vy); }
        else { ctx.lineTo(vx, vy); ectx.lineTo(vx, vy); }
      }
      ctx.closePath(); ectx.closePath();
      ctx.fill(); ctx.stroke(); ectx.stroke();
    }
  } else if (pattern === 'magma' || pattern === 'hell') {
    ctx.fillStyle = pattern === 'hell' ? '#4a3538' : '#5a4a48';
    ctx.fillRect(0, 0, size, size);
    const cracks = pattern === 'hell' ? 38 : 28;
    for (let i = 0; i < cracks; i++) {
      let x = Math.random() * size, y = Math.random() * size;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3 + Math.random() * 5;
      ectx.strokeStyle = '#ffffff'; ectx.lineWidth = 5 + Math.random() * 7;
      ctx.beginPath(); ectx.beginPath();
      ctx.moveTo(x, y); ectx.moveTo(x, y);
      for (let s = 0; s < 6; s++) {
        x += (Math.random() - 0.5) * 130;
        y += (Math.random() - 0.5) * 130;
        ctx.lineTo(x, y); ectx.lineTo(x, y);
      }
      ctx.stroke(); ectx.stroke();
    }
    if (pattern === 'hell') {
      // Glowing demonic concentric rune circles
      ectx.strokeStyle = '#ffffff'; ectx.lineWidth = 4;
      for (let k = 0; k < 5; k++) {
        const rx = 64 + k * 96, ry = 90 + ((k * 137) % 340);
        ectx.beginPath(); ectx.arc(rx, ry, 28, 0, Math.PI * 2); ectx.stroke();
        ectx.beginPath(); ectx.moveTo(rx - 20, ry - 20); ectx.lineTo(rx + 20, ry + 20); ectx.stroke();
        ectx.beginPath(); ectx.moveTo(rx + 20, ry - 20); ectx.lineTo(rx - 20, ry + 20); ectx.stroke();
      }
    }
  } else if (pattern === 'dragon') {
    ctx.fillStyle = '#9c8660';
    ctx.fillRect(0, 0, size, size);
    const r = 28;
    for (let row = -1; row < size / (r * 0.85) + 2; row++) {
      for (let col = -1; col < size / (r * 1.6) + 2; col++) {
        const cx = col * r * 1.6 + (row % 2 === 0 ? 0 : r * 0.8);
        const cy = row * r * 0.85;
        const g = ctx.createRadialGradient(cx, cy - 6, 3, cx, cy, r);
        g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#b8a070'); g.addColorStop(1, '#4a3818');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#fff5d0'; ctx.lineWidth = 2; ctx.stroke();
        ectx.strokeStyle = '#c0c0c0'; ectx.lineWidth = 2.2;
        ectx.beginPath(); ectx.arc(cx, cy, r - 2, 0.2, Math.PI - 0.2); ectx.stroke();
      }
    }
  } else if (pattern === 'prism') {
    for (let i = -size; i < size * 2; i += 32) {
      ctx.fillStyle = (i / 32) % 2 === 0 ? '#ffffff' : '#9aa0b8';
      ctx.beginPath();
      ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0); ctx.lineTo(i + 16 - size, size); ctx.lineTo(i - size, size);
      ctx.closePath(); ctx.fill();
      ectx.fillStyle = (i / 32) % 2 === 0 ? '#c8c8c8' : '#242424';
      ectx.beginPath();
      ectx.moveTo(i, 0); ectx.lineTo(i + 8, 0); ectx.lineTo(i + 8 - size, size); ectx.lineTo(i - size, size);
      ectx.closePath(); ectx.fill();
    }
  } else if (pattern === 'nameless') {
    const bg = ctx.createRadialGradient(size / 2, size / 2, 10, size / 2, size / 2, size * 0.7);
    bg.addColorStop(0, '#ffffff'); bg.addColorStop(0.55, '#9d8ec4'); bg.addColorStop(1, '#3b2b5c');
    ctx.fillStyle = bg; ctx.fillRect(0, 0, size, size);
    ectx.fillStyle = '#141414'; ectx.fillRect(0, 0, size, size);
    for (let i = 0; i < 160; i++) {
      const sx = Math.random() * size, sy = Math.random() * size, sr = 1 + Math.random() * 2.8;
      ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
      ectx.fillStyle = '#ffffff'; ectx.beginPath(); ectx.arc(sx, sy, sr * 1.3, 0, Math.PI * 2); ectx.fill();
    }
    ectx.strokeStyle = '#e8e8e8'; ectx.lineWidth = 3;
    for (let k = 0; k < 4; k++) {
      ectx.beginPath(); ectx.arc(size / 2, size / 2, 70 + k * 55, 0, Math.PI * 2); ectx.stroke();
    }
  }

  const map = new THREE.CanvasTexture(cMap);
  map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1.5, 1.5); map.colorSpace = THREE.SRGBColorSpace;
  const emissiveMap = new THREE.CanvasTexture(cEmi);
  emissiveMap.wrapS = emissiveMap.wrapT = THREE.RepeatWrapping; emissiveMap.repeat.set(1.5, 1.5);
  patternCache[pattern] = { map, emissiveMap };
  return patternCache[pattern];
}

function createCastGoldBumpTexture() {
  const size = 512, c = document.createElement('canvas'); c.width = size; c.height = size;
  const ctx = c.getContext('2d'), img = ctx.createImageData(size, size), d = img.data;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const idx = (y * size + x) * 4;
    const v = Math.max(0, Math.min(255, 128 + Math.sin(x * 0.045 + y * 0.02) * 14 + Math.cos(y * 0.07 - x * 0.03) * 10 + (Math.random() - 0.5) * 18));
    d[idx] = d[idx + 1] = d[idx + 2] = v; d[idx + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 2);
  return tex;
}
const castGoldBump = createCastGoldBumpTexture();

const materials = {
  rim: new THREE.MeshPhysicalMaterial({
    color: SKINS.classic.rimColor, metalness: 0.96, roughness: 0.13, clearcoat: 0.55,
    clearcoatRoughness: 0.09, bumpMap: castGoldBump, bumpScale: 0.012,
    emissive: SKINS.classic.emissive, emissiveIntensity: 0.16,
  }),
  face: new THREE.MeshStandardMaterial({
    color: SKINS.classic.faceColor, metalness: 0.92, roughness: 0.34,
    bumpMap: castGoldBump, bumpScale: 0.02, emissive: SKINS.classic.emissive, emissiveIntensity: 0.09,
  }),
  emblem: new THREE.MeshPhysicalMaterial({
    color: SKINS.classic.emblemColor, metalness: 0.98, roughness: 0.10, clearcoat: 0.72,
    clearcoatRoughness: 0.07, emissive: SKINS.classic.emissive, emissiveIntensity: 0.16,
  }),
};

// Custom Fresnel Holographic Energy Shield Shader
const fresnelMat = new THREE.ShaderMaterial({
  uniforms: {
    uColor: { value: new THREE.Color(0x38bdf8) },
    uTime: { value: 0 },
    uIntensity: { value: 0.85 },
  },
  vertexShader: `
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
      vNormal = normalize(normalMatrix * normal);
      vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
      vViewPos = -mvPos.xyz;
      gl_Position = projectionMatrix * mvPos;
    }
  `,
  fragmentShader: `
    uniform vec3 uColor;
    uniform float uTime;
    uniform float uIntensity;
    varying vec3 vNormal;
    varying vec3 vViewPos;
    void main() {
      vec3 viewDir = normalize(vViewPos);
      float fresnel = pow(1.0 - abs(dot(normalize(vNormal), viewDir)), 2.6);
      float scan = 0.78 + 0.22 * sin(uTime * 4.5 + vViewPos.y * 5.0);
      float alpha = clamp(fresnel * uIntensity * scan, 0.0, 0.92);
      gl_FragColor = vec4(uColor * (1.25 + fresnel * 0.8), alpha);
    }
  `,
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
  side: THREE.FrontSide,
});

function createRoundedRectShape(w, h, r) {
  const s = new THREE.Shape(), hw = w / 2, hh = h / 2;
  s.moveTo(-hw + r, -hh); s.lineTo(hw - r, -hh); s.quadraticCurveTo(hw, -hh, hw, -hh + r);
  s.lineTo(hw, hh - r); s.quadraticCurveTo(hw, hh, hw - r, hh); s.lineTo(-hw + r, hh);
  s.quadraticCurveTo(-hw, hh, -hw, hh - r); s.lineTo(-hw, -hh + r); s.quadraticCurveTo(-hw, -hh, -hw + r, -hh);
  return s;
}

function createStandoffBarGPath() {
  const path = new THREE.Path(), rOut = 0.60, rIn = 0.42, startAng = 0.62, endAng = Math.PI * 2 - 0.14, steps = 44;
  for (let i = 0; i <= steps; i++) {
    const a = startAng + (endAng - startAng) * (i / steps);
    if (i === 0) path.moveTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
    else path.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
  }
  path.lineTo(rOut + 0.11, 0.04); path.lineTo(0.06, 0.04); path.lineTo(0.06, -0.138); path.lineTo(rIn * 0.94, -0.138);
  for (let i = 0; i <= steps; i++) {
    const a = -0.34 - (-0.34 + (Math.PI * 2 - (startAng + 0.04))) * (i / steps);
    path.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
  }
  path.closePath();
  return path;
}

let wireframeMesh = null;
let fresnelMesh = null;
const fxRings = [];
const fxShardsGroup = new THREE.Group();
const fxShardsData = [];
const fxCrownGroup = new THREE.Group();
const fxLightningGroup = new THREE.Group();
const fxLightningBolts = [];
let lightningTimer = 0;

function rebuildBoltGeometry(line, seedIdx) {
  const segs = 12;
  const arr = line.geometry.attributes.position.array;
  const a0 = (seedIdx / 4) * Math.PI * 2 + Math.random() * 0.8;
  const a1 = a0 + 1.4 + Math.random() * 1.4;
  const y0 = (Math.random() - 0.5) * 1.3;
  const y1 = (Math.random() - 0.5) * 1.3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = THREE.MathUtils.lerp(a0, a1, t);
    const rad = (i === 0 || i === segs) ? 2.15 : (2.45 + (Math.random() - 0.5) * 0.95);
    const jitterY = (i === 0 || i === segs) ? 0 : (Math.random() - 0.5) * 0.55;
    arr[i * 3] = Math.cos(ang) * rad;
    arr[i * 3 + 1] = THREE.MathUtils.lerp(y0, y1, t) + jitterY;
    arr[i * 3 + 2] = Math.sin(ang) * rad * 0.68;
  }
  line.geometry.attributes.position.needsUpdate = true;
}

function buildStandoffGoldBar() {
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(2, 2, 2, 56, 24, 36);
  const pos = geo.attributes.position, cornerR = 0.16;
  const botHalfX = 2.65, topHalfX = 2.12, botHalfZ = 1.44, topHalfZ = 0.96, halfY = 0.66;

  for (let i = 0; i < pos.count; i++) {
    const ux = pos.getX(i), uy = pos.getY(i), uz = pos.getZ(i);
    const ix = Math.max(-1 + cornerR, Math.min(1 - cornerR, ux));
    const iy = Math.max(-1 + cornerR, Math.min(1 - cornerR, uy));
    const iz = Math.max(-1 + cornerR, Math.min(1 - cornerR, uz));
    const dx = ux - ix, dy = uy - iy, dz = uz - iz, len = Math.hypot(dx, dy, dz);
    let rx = ix, ry = iy, rz = iz;
    if (len > 1e-6) { rx += (dx / len) * cornerR; ry += (dy / len) * cornerR; rz += (dz / len) * cornerR; }
    const t = (ry + 1) * 0.5;
    pos.setXYZ(i, rx * THREE.MathUtils.lerp(botHalfX, topHalfX, t), ry * halfY, rz * THREE.MathUtils.lerp(botHalfZ, topHalfZ, t));
  }
  geo.computeVertexNormals();
  root.add(new THREE.Mesh(geo, materials.rim));

  // Fresnel energy aura shell
  fresnelMesh = new THREE.Mesh(geo, fresnelMat);
  fresnelMesh.scale.setScalar(1.036);
  fresnelMesh.visible = false;
  root.add(fresnelMesh);

  wireframeMesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    color: 0x60a5fa, wireframe: true, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  wireframeMesh.scale.setScalar(1.022); wireframeMesh.visible = false;
  root.add(wireframeMesh);

  const floorGeo = new THREE.PlaneGeometry(1.75, 1.55); floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, materials.face); floorMesh.position.set(0, halfY + 0.004, 0);
  root.add(floorMesh);

  const topCapShape = createRoundedRectShape(topHalfX * 1.72, topHalfZ * 1.66, 0.14);
  topCapShape.holes.push(createStandoffBarGPath());
  const capGeo = new THREE.ExtrudeGeometry(topCapShape, {
    depth: 0.048, bevelEnabled: true, bevelThickness: 0.016, bevelSize: 0.015, bevelSegments: 4, curveSegments: 32,
  });
  capGeo.rotateX(-Math.PI / 2);
  const capMesh = new THREE.Mesh(capGeo, materials.emblem); capMesh.position.set(0, halfY - 0.006, 0);
  root.add(capMesh);

  [
    { r: 3.15, tube: 0.032, tx: 1.15, tz: 0.25 },
    { r: 3.45, tube: 0.024, tx: -1.1, tz: -0.45 },
    { r: 3.75, tube: 0.02, tx: 0.45, tz: 1.2 },
  ].forEach((cfg) => {
    const rm = new THREE.Mesh(new THREE.TorusGeometry(cfg.r, cfg.tube, 16, 96), new THREE.MeshBasicMaterial({
      color: 0xffd740, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    rm.rotation.set(cfg.tx, 0, cfg.tz); rm.visible = false;
    root.add(rm); fxRings.push(rm);
  });

  const shardGeo = new THREE.OctahedronGeometry(0.18, 0);
  const shardMat = new THREE.MeshStandardMaterial({ color: 0x7be8ff, emissive: 0x38bdf8, emissiveIntensity: 0.85, metalness: 0.85, roughness: 0.12 });
  for (let i = 0; i < 10; i++) {
    const m = new THREE.Mesh(shardGeo, shardMat);
    m.scale.set(0.7, 1.55, 0.7); fxShardsGroup.add(m);
    fxShardsData.push({ mesh: m, angle: (i / 10) * Math.PI * 2, radius: 3.05 + (i % 3) * 0.38, yOff: (Math.random() - 0.5) * 1.3, speed: 0.55 + (i % 4) * 0.15 });
  }
  fxShardsGroup.visible = false;
  root.add(fxShardsGroup);

  // Floating 3D Sovereign Crown Halo above the Gold Bar
  const crownMat = new THREE.MeshStandardMaterial({
    color: 0xffe266, emissive: 0xffaa00, emissiveIntensity: 0.9, metalness: 0.92, roughness: 0.12,
  });
  const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.038, 12, 48), crownMat);
  crownRing.rotation.x = Math.PI / 2;
  fxCrownGroup.add(crownRing);
  const spikeGeo = new THREE.ConeGeometry(0.11, 0.42, 4);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sp = new THREE.Mesh(spikeGeo, crownMat);
    sp.position.set(Math.cos(a) * 0.95, 0.22 + (i % 2 === 0 ? 0.09 : 0), Math.sin(a) * 0.95);
    sp.scale.setScalar(i % 2 === 0 ? 1.15 : 0.82);
    fxCrownGroup.add(sp);
  }
  fxCrownGroup.position.set(0, 1.48, 0);
  fxCrownGroup.visible = false;
  root.add(fxCrownGroup);

  // 3D Crackling Lightning Arcs
  const boltMat = new THREE.LineBasicMaterial({
    color: 0x60a5fa, transparent: true, opacity: 0.92, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  for (let i = 0; i < 4; i++) {
    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(13 * 3), 3));
    const line = new THREE.Line(bGeo, boltMat);
    rebuildBoltGeometry(line, i);
    fxLightningGroup.add(line);
    fxLightningBolts.push(line);
  }
  fxLightningGroup.visible = false;
  root.add(fxLightningGroup);

  root.rotation.set(0.22, -0.45, -0.05);
  return root;
}

const coinGroup = buildStandoffGoldBar();
coinGroup.position.set(0, 0.12, 0);
scene.add(coinGroup);

// Dust & Sparks
const dustCount = 220, dustPositions = new Float32Array(dustCount * 3), dustSpeeds = new Float32Array(dustCount);
for (let i = 0; i < dustCount; i++) {
  const r = 3.2 + Math.random() * 6.5, th = Math.random() * Math.PI * 2;
  dustPositions[i * 3] = Math.cos(th) * r; dustPositions[i * 3 + 1] = (Math.random() - 0.5) * 9.5; dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 7.0;
  dustSpeeds[i] = 0.18 + Math.random() * 0.35;
}
const dustGeo = new THREE.BufferGeometry(); dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
const dustMat = new THREE.PointsMaterial({ color: SKINS.classic.sparkColor, size: 0.055, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false });
const dustPoints = new THREE.Points(dustGeo, dustMat); scene.add(dustPoints);

const MAX_SPARKS = 160, sparkPos = new Float32Array(MAX_SPARKS * 3), sparkVel = Array.from({ length: MAX_SPARKS }, () => new THREE.Vector3()), sparkLife = new Float32Array(MAX_SPARKS);
let sparkCursor = 0; for (let i = 0; i < MAX_SPARKS; i++) sparkPos[i * 3 + 1] = -999;
const sparkGeo = new THREE.BufferGeometry(); sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
const sparkMat = new THREE.PointsMaterial({ color: 0xffe88c, size: 0.12, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
scene.add(new THREE.Points(sparkGeo, sparkMat));

// 3D Skin Vortex Particle Stream (Fire embers / Snowflakes / Plasma Helix / Bio Rise)
const VORTEX_COUNT = 130;
const vortexPos = new Float32Array(VORTEX_COUNT * 3);
const vortexMeta = Array.from({ length: VORTEX_COUNT }, (_, i) => ({
  angle: (i / VORTEX_COUNT) * Math.PI * 2 * 3,
  radius: 1.9 + Math.random() * 2.1,
  y: (Math.random() - 0.5) * 4.6,
  speed: 0.8 + Math.random() * 1.4,
  strand: i % 2,
}));
const vortexGeo = new THREE.BufferGeometry();
vortexGeo.setAttribute('position', new THREE.BufferAttribute(vortexPos, 3));
const vortexMat = new THREE.PointsMaterial({
  color: 0xff8800, size: 0.11, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false,
});
const vortexPoints = new THREE.Points(vortexGeo, vortexMat);
vortexPoints.visible = false;
scene.add(vortexPoints);

// 3D Click Shockwave Rings Pool
const shockwaves = [];
const shockGeo = new THREE.RingGeometry(0.85, 1.0, 48);
function spawnShockwave(hexColor, maxScale = 5.4, speed = 2.6) {
  const mat = new THREE.MeshBasicMaterial({
    color: hexColor, transparent: true, opacity: 0.85, side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const mesh = new THREE.Mesh(shockGeo, mat);
  mesh.position.copy(coinGroup.position);
  mesh.lookAt(camera.position);
  mesh.scale.setScalar(0.8);
  scene.add(mesh);
  shockwaves.push({ mesh, life: 1.0, maxScale, speed });
}

function spawnSparks(count = 36, power = 1) {
  for (let i = 0; i < count; i++) {
    const idx = sparkCursor; sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
    const a = Math.random() * Math.PI * 2, r = 0.4 + Math.random() * 2.2, spd = (2.4 + Math.random() * 4.5) * power;
    sparkPos[idx * 3] = coinGroup.position.x + Math.cos(a) * r;
    sparkPos[idx * 3 + 1] = coinGroup.position.y + Math.sin(a) * r;
    sparkPos[idx * 3 + 2] = coinGroup.position.z + (Math.random() - 0.5) * 0.6;
    sparkVel[idx].set(Math.cos(a) * spd + (Math.random() - 0.5) * 1.4, Math.sin(a) * spd + 1.2 * power, (Math.random() - 0.5) * spd * 1.1);
    sparkLife[idx] = 0.75 + Math.random() * 0.55;
  }
  sparkGeo.attributes.position.needsUpdate = true;
}

// ============================================================================
// 5. RANDOM LIVE GAMEPLAY EVENTS
// ============================================================================
const elEventBanner = document.getElementById('event-banner');
const elEventIcon = document.getElementById('event-icon');
const elEventTitle = document.getElementById('event-title');
const elEventSub = document.getElementById('event-sub');
const elEventTimer = document.getElementById('event-timer');
const elFlyingDrop = document.getElementById('flying-drop');

function triggerRandomEvent() {
  const skin = getActiveSkin();
  const durMult = skin.perk?.eventDurMult || 1.0;
  const roll = Math.random();

  if (roll < 0.34) {
    // Event 1: Gold Rush x5
    const dur = Math.round(10 * durMult);
    state.activeEvent = { id: 'rush', icon: '⚡', title: 'ЗОЛОТАЯ ЛИХОРАДКА x2.5', sub: 'Все клики приносят в 2.5× больше Голды!', mult: 2.5, endsAt: performance.now() + dur * 1000 };
    playEventSfx(false);
  } else if (roll < 0.66) {
    // Event 2: 100% Crit Meteor Shower
    const dur = Math.round(10 * durMult);
    state.activeEvent = { id: 'crit', icon: '🔥', title: 'ДОЖДЬ КРИТОВ (100%)', sub: 'Каждый клик по слитку — критический!', forceCrit: true, endsAt: performance.now() + dur * 1000 };
    playEventSfx(false);
  } else {
    // Event 3: Catchable Flying Golden Supply Drop
    spawnFlyingDrop();
    state.activeEvent = { id: 'drop', icon: '📦', title: 'ЛЕТЯЩИЙ ЗОЛОТОЙ ДРОП!', sub: 'Успей кликнуть по летящему ящику и забрать куш!', endsAt: performance.now() + 9500 };
    playEventSfx(false);
  }
  updateEventBanner();
}

let dropTimeout = null;
function spawnFlyingDrop() {
  elFlyingDrop.classList.remove('hidden');
  elFlyingDrop.style.top = `${22 + Math.random() * 44}vh`;
  elFlyingDrop.classList.remove('fly-anim');
  void elFlyingDrop.offsetWidth;
  elFlyingDrop.classList.add('fly-anim');
  clearTimeout(dropTimeout);
  dropTimeout = setTimeout(() => elFlyingDrop.classList.add('hidden'), 9200);
}

elFlyingDrop.addEventListener('click', (e) => {
  e.stopPropagation();
  elFlyingDrop.classList.add('hidden');
  clearTimeout(dropTimeout);
  const jackpot = Math.max(120, getEffectiveClickPower(progress) * 10);
  progress.balance += jackpot;
  progress.totalEarned = (progress.totalEarned || 0) + jackpot;
  saveProgress(progress);
  spawnSparks(75, 1.5);
  playEventSfx(true);
  spawnFloatingText(`ДРОП +${formatNum(jackpot)} G!`, e.clientX, e.clientY, '#ffe07d');
  state.activeEvent = null;
  updateEventBanner();
  updateStatsUI();
});

function updateEventBanner() {
  if (!state.activeEvent) {
    elEventBanner.classList.add('hidden');
    return;
  }
  const rem = Math.max(0, (state.activeEvent.endsAt - performance.now()) / 1000);
  if (rem <= 0) {
    state.activeEvent = null;
    elEventBanner.classList.add('hidden');
    state.nextEventAt = performance.now() + (22000 + Math.random() * 14000);
    return;
  }
  elEventBanner.classList.remove('hidden');
  elEventIcon.textContent = state.activeEvent.icon;
  elEventTitle.textContent = state.activeEvent.title;
  elEventSub.textContent = state.activeEvent.sub;
  elEventTimer.textContent = `${Math.ceil(rem)}s`;
}

// ============================================================================
// 6. UI, UPGRADES SHOP & SKIN EQUIP CEREMONY
// ============================================================================
const elBalance = document.getElementById('gold-balance');
const elVaultBalance = document.getElementById('vault-balance');
const elBalancePill = document.getElementById('balance-pill');
const elClickCount = document.getElementById('click-count');
const elComboMult = document.getElementById('combo-mult');
const elSkinsUnlocked = document.getElementById('skins-unlocked');
const elStatClickPower = document.getElementById('stat-click-power');
const elStatPassive = document.getElementById('stat-passive');
const elStatCrit = document.getElementById('stat-crit');
const elStatSkinPerk = document.getElementById('stat-skin-perk');
const elFloatingLayer = document.getElementById('floating-layer');

const elEquippedDot = document.getElementById('equipped-dot');
const elEquippedName = document.getElementById('equipped-name');
const elEquippedPerk = document.getElementById('equipped-perk');
const elEquippedPower = document.getElementById('equipped-power');
const elSkinSwitcher = document.getElementById('skin-switcher');
const elUpgradesGrid = document.getElementById('upgrades-grid');

function getActiveSkin() {
  return SKINS[progress.equippedSkin] || SKINS.classic;
}

function updateStatsUI() {
  const skin = getActiveSkin();
  const rMeta = RARITY_META[skin.rarity];
  const clickPow = getEffectiveClickPower(progress);
  const passive = getEffectivePassivePerSec(progress);
  const critPct = Math.round(getEffectiveCritChance(progress) * 100);

  elBalance.textContent = formatNum(progress.balance);
  elVaultBalance.textContent = `${formatNum(progress.balance)} G`;
  elClickCount.textContent = formatNum(progress.clicks);
  elComboMult.textContent = String(state.combo);
  elSkinsUnlocked.textContent = `${progress.ownedSkins.length} / ${Object.keys(SKINS).length}`;
  elStatClickPower.textContent = `+${formatNum(clickPow)} G`;
  elStatPassive.textContent = `${formatNum(passive)} G/сек`;
  elStatCrit.textContent = `${critPct}%`;
  elStatSkinPerk.textContent = skin.perkLabel;

  elEquippedDot.style.background = rMeta.color;
  elEquippedDot.style.boxShadow = `0 0 10px ${rMeta.color}`;
  elEquippedName.textContent = skin.name;
  elEquippedPerk.textContent = skin.perkLabel;
  elEquippedPower.textContent = `+${formatNum(clickPow)} G / клик`;

  elBalancePill.classList.remove('bump');
  void elBalancePill.offsetWidth;
  elBalancePill.classList.add('bump');

  renderUpgradesShop();
}

function renderUpgradesShop() {
  if (!elUpgradesGrid) return;
  elUpgradesGrid.innerHTML = '';
  UPGRADES.forEach((upg) => {
    const lvl = progress.upgrades[upg.id] || 0;
    const isMax = lvl >= upg.maxLevel;
    const cost = getUpgradeCost(upg, lvl);
    const canBuy = !isMax && progress.balance >= cost;

    const card = document.createElement('div');
    card.className = 'upgrade-card';
    card.innerHTML = `
      <div class="upgrade-top">
        <strong>${upg.name}</strong>
        <span class="upgrade-lvl">Ур. ${lvl} / ${upg.maxLevel}</span>
      </div>
      <p>${upg.desc}</p>
      <button type="button" class="${canBuy ? 'btn-primary' : 'btn-ghost'} upgrade-buy-btn" ${canBuy ? '' : 'disabled'}>
        ${isMax ? 'МАКСИМУМ ✓' : `Купить за ${formatNum(cost)} G`}
      </button>
    `;
    const btn = card.querySelector('button');
    if (canBuy) {
      btn.addEventListener('click', () => {
        if (progress.balance < cost) return;
        progress.balance -= cost;
        progress.upgrades[upg.id] = lvl + 1;
        saveProgress(progress);
        playEventSfx(true);
        spawnSparks(32, 1.0);
        updateStatsUI();
      });
    }
    elUpgradesGrid.appendChild(card);
  });
}

function renderSkinSwitcher() {
  elSkinSwitcher.innerHTML = '';
  progress.ownedSkins.forEach((skinId) => {
    const sk = SKINS[skinId];
    if (!sk) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `skin-btn${progress.equippedSkin === skinId ? ' active' : ''}`;
    btn.title = `${sk.name} • ${sk.perkLabel}`;
    btn.innerHTML = `<span class="swatch" style="background:${sk.swatch}"></span><span>${sk.name}</span>`;
    btn.addEventListener('click', () => {
      progress.equippedSkin = skinId;
      saveProgress(progress);
      applySkin(skinId, true);
      renderSkinSwitcher();
      updateStatsUI();
    });
    elSkinSwitcher.appendChild(btn);
  });

  const moreLink = document.createElement('a');
  moreLink.href = './cases.html';
  moreLink.className = 'skin-btn skin-btn-more';
  moreLink.textContent = '+ Кейсы';
  elSkinSwitcher.appendChild(moreLink);
}

function applySkin(skinKey, withCeremony = false) {
  const skin = SKINS[skinKey] || SKINS.classic;
  const fx = skin.fx || {};
  const maps = getSkinPatternMaps(fx.pattern || 'brushed');

  materials.rim.color.setHex(skin.rimColor);
  materials.rim.map = maps.map;
  materials.rim.emissiveMap = maps.emissiveMap;
  materials.rim.roughness = skin.roughness;
  materials.rim.clearcoat = skin.clearcoat;
  materials.rim.emissive.setHex(skin.emissive);
  materials.rim.emissiveIntensity = skin.emissiveIntensity;
  materials.rim.needsUpdate = true;

  materials.face.color.setHex(skin.faceColor);
  materials.face.emissive.setHex(skin.emissive);
  materials.face.emissiveIntensity = skin.emissiveIntensity * 0.55;

  materials.emblem.color.setHex(skin.emblemColor);
  materials.emblem.map = maps.map;
  materials.emblem.emissiveMap = maps.emissiveMap;
  materials.emblem.roughness = Math.max(0.05, skin.roughness - 0.02);
  materials.emblem.clearcoat = Math.min(1, skin.clearcoat + 0.1);
  materials.emblem.emissive.setHex(skin.emissive);
  materials.emblem.emissiveIntensity = skin.emissiveIntensity;
  materials.emblem.needsUpdate = true;

  keyLight.color.setHex(skin.keyColor);
  rimLight.color.setHex(skin.rimLightColor);
  accentLight.color.setHex(skin.accentLightColor);
  dustMat.color.setHex(skin.sparkColor);
  sparkMat.color.setHex(skin.sparkColor);
  glowSpriteMat.color.setHex(skin.accentLightColor);
  glowSpriteMat.opacity = Math.min(0.84, 0.28 + skin.bloomStrength * 0.54);

  document.body.classList.toggle('theme-hell', Boolean(fx.hellTheme));
  document.documentElement.style.setProperty('--skin-aura', fx.auraCss || 'rgba(246, 189, 54, 0.16)');

  if (fresnelMesh) {
    fresnelMesh.visible = Boolean(fx.fresnel);
    if (fx.fresnel) fresnelMat.uniforms.uColor.value.setHex(fx.fresnel);
  }
  if (wireframeMesh) {
    wireframeMesh.visible = Boolean(fx.wireframe);
    if (fx.wireframe) wireframeMesh.material.color.setHex(fx.wireframe);
  }
  fxRings.forEach((ring, i) => {
    ring.visible = i < (fx.rings || 0);
    if (fx.ringColor) ring.material.color.setHex(fx.ringColor);
  });
  fxShardsGroup.visible = Boolean(fx.shards);
  if (fx.shards && fxShardsData.length) {
    fxShardsData[0].mesh.material.color.setHex(fx.shards);
    fxShardsData[0].mesh.material.emissive.setHex(fx.shards);
  }
  fxCrownGroup.visible = Boolean(fx.crown);
  if (fx.crown && fxCrownGroup.children.length) {
    fxCrownGroup.children[0].material.color.setHex(fx.crown);
    fxCrownGroup.children[0].material.emissive.setHex(fx.crown);
  }
  fxLightningGroup.visible = Boolean(fx.lightning);
  if (fx.lightning && fxLightningBolts.length) {
    fxLightningBolts[0].material.color.setHex(fx.lightning);
  }
  vortexPoints.visible = Boolean(fx.vortex);
  if (fx.vortex) {
    vortexMat.color.setHex(fx.vortex.color);
    vortexMat.size = fx.vortex.style === 'snow' ? 0.13 : 0.11;
  }

  if (withCeremony) {
    // Triumphant 3D upgrade ceremony so equipping a new skin FEELS awesome!
    state.spinBoostY += 15;
    state.coinScalePulse = 1.18;
    spawnSparks(85, 1.55);
    spawnShockwave(fx.shockColor || skin.rimColor, 6.8, 2.2);
    setTimeout(() => spawnShockwave(skin.sparkColor, 8.2, 2.0), 110);
    playEventSfx(true);
    spawnFloatingText(`${skin.name} • ${skin.perkLabel}`, window.innerWidth * 0.5, window.innerHeight * 0.34, RARITY_META[skin.rarity].color);
  }
}

function spawnFloatingText(text, x, y, color) {
  const el = document.createElement('div');
  el.className = 'float-pop';
  el.textContent = text;
  if (color) el.style.color = color;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  elFloatingLayer.appendChild(el);
  setTimeout(() => el.remove(), 980);
}

function triggerGoldHit(clientX, clientY, isFlip = false) {
  const now = performance.now();
  // Anti-spam / Space-hold protection
  if (isFlip) {
    if (now - state.lastFlipAt < 1600) return;
    state.lastFlipAt = now;
  } else {
    if (now - state.lastHitAt < 75) return;
    state.lastHitAt = now;
  }

  const skin = getActiveSkin();
  const perk = skin.perk || {};
  const comboWin = 850 * (perk.comboWindowMult || 1.0);
  const maxCombo = perk.maxCombo || 5;

  if (now - state.lastClickTime < comboWin) {
    state.combo = Math.min(maxCombo, state.combo + 1);
  } else {
    state.combo = 1;
  }
  state.lastClickTime = now;

  // Check Crit & Skin Special Burst (balanced multipliers so economy stays tight!)
  const critChance = state.activeEvent?.forceCrit ? 1.0 : getEffectiveCritChance(progress);
  const isCrit = Math.random() < critChance;
  const critMult = isCrit ? (perk.critMult || 2.5) : 1;

  state.skinBurstCounter += 1;
  const isBurst = Boolean(perk.burstEvery && state.skinBurstCounter % perk.burstEvery === 0);
  const burstMult = isBurst ? perk.burstMult : 1;
  const eventMult = state.activeEvent?.mult || 1;
  const comboFactor = 1 + (state.combo - 1) * 0.20;

  const baseClick = getEffectiveClickPower(progress);
  const reward = Math.max(1, Math.round(baseClick * (isFlip ? 1.5 : 1) * comboFactor * critMult * burstMult * eventMult));

  progress.balance += reward;
  progress.totalEarned = (progress.totalEarned || 0) + reward;
  progress.clicks += 1;
  progress.xp = (progress.xp || 0) + (isBurst || isCrit ? 6 : 2);
  saveProgress(progress);

  state.spinBoostY += isFlip ? 12.5 : (isBurst || isCrit ? 8.5 : 4.8);
  if (isFlip || isBurst) state.spinBoostX += 6.28;
  state.coinScalePulse = isBurst ? 1.15 : (isCrit ? 1.11 : 1.055);

  spawnSparks(isBurst ? 78 : (isCrit ? 52 : 28), isBurst ? 1.55 : 1.05);
  const shockHex = skin.fx?.shockColor || skin.rimColor;
  spawnShockwave(isBurst ? 0x7be8ff : (isCrit ? 0xff4d5e : shockHex), isBurst ? 7.2 : (isCrit ? 6.0 : 4.6), isBurst ? 2.1 : 2.8);
  if (isBurst || isCrit) {
    setTimeout(() => spawnShockwave(skin.sparkColor, 7.6, 2.2), 90);
  }
  playSkinClickSfx(skin.soundProfile, state.combo, isCrit, isBurst);

  let label = `+${formatNum(reward)} G`;
  if (isBurst) label = `${perk.burstName} +${formatNum(reward)} G`;
  else if (isCrit) label = `КРИТ! +${formatNum(reward)} G`;
  else if (state.combo > 1) label += ` x${state.combo}`;

  spawnFloatingText(label, clientX, clientY, isBurst ? '#7be8ff' : (isCrit ? '#ff4d5e' : RARITY_META[skin.rarity].color));
  updateStatsUI();
}

// Passive Auto-Miner tick (every 1s)
setInterval(() => {
  const passive = getEffectivePassivePerSec(progress);
  if (passive > 0) {
    progress.balance += passive;
    progress.totalEarned = (progress.totalEarned || 0) + passive;
    saveProgress(progress);
    elBalance.textContent = formatNum(progress.balance);
    elVaultBalance.textContent = `${formatNum(progress.balance)} G`;
  }
}, 1000);

// Raycaster & Controls
let camLerp = null;
function flyCameraTo(presetKey) {
  const p = presetKey === 'hero' ? getResponsiveHeroPose() : CAM_PRESETS[presetKey];
  if (!p) return;
  camLerp = { startPos: camera.position.clone(), endPos: p.pos.clone(), startTarget: controls.target.clone(), endTarget: p.target.clone(), progress: 0 };
}

const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

canvas.addEventListener('pointerdown', (e) => { pointerDownPos = { x: e.clientX, y: e.clientY }; camLerp = null; });
canvas.addEventListener('pointerup', (e) => {
  if (Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y) > 8) return;
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (raycaster.intersectObject(coinGroup, true).length > 0) triggerGoldHit(e.clientX, e.clientY, false);
});

document.getElementById('btn-flip').addEventListener('click', () => triggerGoldHit(window.innerWidth * 0.5, window.innerHeight * 0.42, true));
const btnAutospin = document.getElementById('btn-autospin');
btnAutospin.addEventListener('click', () => {
  state.autoSpin = !state.autoSpin;
  btnAutospin.setAttribute('aria-pressed', String(state.autoSpin));
  btnAutospin.textContent = `Авто-вращение: ${state.autoSpin ? 'ВКЛ' : 'ВЫКЛ'}`;
});

document.querySelectorAll('.preset-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll('.preset-card').forEach((c) => c.classList.remove('active'));
    card.classList.add('active');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    flyCameraTo(card.dataset.cam);
  });
});

const btnSound = document.getElementById('sound-toggle');
btnSound.addEventListener('click', () => {
  state.soundEnabled = !state.soundEnabled;
  document.getElementById('icon-sound-on').classList.toggle('hidden', !state.soundEnabled);
  document.getElementById('icon-sound-off').classList.toggle('hidden', state.soundEnabled);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && e.target === document.body) {
    e.preventDefault();
    triggerGoldHit(window.innerWidth * 0.5, window.innerHeight * 0.42, true);
  }
});

window.addEventListener('storage', () => {
  Object.assign(progress, loadProgress());
  applySkin(progress.equippedSkin, false);
  renderSkinSwitcher();
  updateStatsUI();
});

// Animation Loop
let scrollProgress = 0;
window.addEventListener('scroll', () => {
  const m = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  scrollProgress = Math.min(1, Math.max(0, window.scrollY / m));
}, { passive: true });
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  const hp = getResponsiveHeroPose();
  if (!camLerp) {
    camera.position.copy(hp.pos);
    controls.target.copy(hp.target);
  }
});

const timer = new THREE.Timer();
timer.connect(document);
let elapsed = 0;
const tmpColor = new THREE.Color();

renderer.setAnimationLoop(() => {
  timer.update();
  const dt = Math.min(Math.max(timer.getDelta(), 0), 0.1);
  elapsed += dt;

  // Random events scheduler
  if (state.activeEvent) {
    updateEventBanner();
  } else if (performance.now() >= state.nextEventAt) {
    triggerRandomEvent();
  }

  if (camLerp) {
    camLerp.progress = Math.min(1, camLerp.progress + dt * 1.45);
    const ease = 1 - Math.pow(1 - camLerp.progress, 3);
    camera.position.lerpVectors(camLerp.startPos, camLerp.endPos, ease);
    controls.target.lerpVectors(camLerp.startTarget, camLerp.endTarget, ease);
    if (camLerp.progress >= 1) camLerp = null;
  }

  const rushBoost = state.activeEvent?.id === 'rush' ? 1.45 : 0;
  coinGroup.rotation.y += ((state.autoSpin ? 0.48 : 0) + rushBoost + state.spinBoostY) * dt;
  coinGroup.rotation.x += state.spinBoostX * dt;
  state.spinBoostY *= Math.pow(0.08, dt);
  state.spinBoostX *= Math.pow(0.04, dt);
  if (Math.abs(state.spinBoostX) < 0.01) {
    coinGroup.rotation.x = THREE.MathUtils.lerp(coinGroup.rotation.x, 0.22 + Math.sin(elapsed * 0.9) * 0.06 + scrollProgress * 0.2, dt * 3.0);
  }

  coinGroup.position.y = THREE.MathUtils.lerp(coinGroup.position.y, 0.12 + Math.sin(elapsed * 1.6) * 0.11 - scrollProgress * 0.55, dt * 4);
  coinGroup.position.z = THREE.MathUtils.lerp(coinGroup.position.z, -scrollProgress * 2.1, dt * 4);
  state.coinScalePulse = THREE.MathUtils.lerp(state.coinScalePulse, 1.0, dt * 7.5);
  coinGroup.scale.setScalar(state.coinScalePulse);

  const activeSkin = getActiveSkin(), fx = activeSkin.fx || {};
  if (fx.pulseGlow || state.activeEvent?.id === 'rush') {
    const pulse = 0.72 + Math.sin(elapsed * 3.6) * 0.38;
    materials.rim.emissiveIntensity = activeSkin.emissiveIntensity * pulse;
    materials.emblem.emissiveIntensity = activeSkin.emissiveIntensity * pulse;
    accentLight.intensity = 12 + pulse * 10;
  } else {
    accentLight.intensity = 14;
  }

  if (fx.rainbowShift) {
    const hue = (elapsed * 0.14) % 1;
    tmpColor.setHSL(hue, 0.88, 0.58); materials.rim.color.copy(tmpColor); rimLight.color.copy(tmpColor);
    tmpColor.setHSL((hue + 0.35) % 1, 0.9, 0.62); accentLight.color.copy(tmpColor); glowSpriteMat.color.copy(tmpColor);
    if (fresnelMesh && fresnelMesh.visible) fresnelMat.uniforms.uColor.value.copy(tmpColor);
  }
  if (fresnelMesh && fresnelMesh.visible) {
    fresnelMat.uniforms.uTime.value = elapsed;
  }

  glowSprite.position.set(coinGroup.position.x, coinGroup.position.y, coinGroup.position.z - 1.6);

  fxRings.forEach((ring, i) => {
    if (!ring.visible) return;
    ring.rotation.z += dt * (0.65 + i * 0.32) * (i % 2 === 0 ? 1 : -1);
    ring.rotation.x += dt * (0.28 + i * 0.14);
  });

  if (fxShardsGroup.visible) {
    for (const s of fxShardsData) {
      s.angle += dt * s.speed;
      s.mesh.position.set(Math.cos(s.angle) * s.radius, s.yOff + Math.sin(elapsed * 2.2 + s.angle) * 0.22, Math.sin(s.angle) * s.radius * 0.72);
      s.mesh.rotation.y += dt * 1.6; s.mesh.rotation.x += dt * 0.9;
    }
  }

  if (fxCrownGroup.visible) {
    fxCrownGroup.rotation.y = elapsed * 0.95;
    fxCrownGroup.position.y = 1.48 + Math.sin(elapsed * 2.6) * 0.12;
  }

  if (fxLightningGroup.visible) {
    lightningTimer += dt;
    if (lightningTimer >= 0.065) {
      lightningTimer = 0;
      fxLightningBolts.forEach((b, idx) => rebuildBoltGeometry(b, idx));
    }
  }

  if (vortexPoints.visible && fx.vortex) {
    const vArr = vortexGeo.attributes.position.array;
    const style = fx.vortex.style;
    for (let i = 0; i < VORTEX_COUNT; i++) {
      const m = vortexMeta[i];
      if (style === 'fire' || style === 'rise') {
        m.angle += dt * (style === 'fire' ? 1.5 : 0.9) * m.speed;
        m.y += dt * (style === 'fire' ? 1.9 : 1.1) * m.speed;
        if (m.y > 2.7) m.y = -2.3;
        const rShrink = m.radius * (1 - (m.y + 2.3) * 0.08);
        vArr[i * 3] = coinGroup.position.x + Math.cos(m.angle) * rShrink;
        vArr[i * 3 + 1] = coinGroup.position.y + m.y;
        vArr[i * 3 + 2] = coinGroup.position.z + Math.sin(m.angle) * rShrink * 0.75;
      } else if (style === 'snow') {
        m.angle += dt * 0.45 * m.speed;
        m.y -= dt * 0.85 * m.speed;
        if (m.y < -2.6) m.y = 2.8;
        vArr[i * 3] = coinGroup.position.x + Math.cos(m.angle) * (m.radius + 0.5);
        vArr[i * 3 + 1] = coinGroup.position.y + m.y;
        vArr[i * 3 + 2] = coinGroup.position.z + Math.sin(m.angle) * (m.radius + 0.5) * 0.8;
      } else {
        // Double-helix plasma spiral
        m.angle += dt * 1.65 * m.speed;
        m.y += dt * 0.95;
        if (m.y > 2.4) m.y = -2.4;
        const phase = m.strand * Math.PI + m.y * 1.35 + elapsed * 1.8;
        const rad = 2.55 + Math.sin(m.y * 1.2) * 0.55;
        vArr[i * 3] = coinGroup.position.x + Math.cos(phase) * rad;
        vArr[i * 3 + 1] = coinGroup.position.y + m.y;
        vArr[i * 3 + 2] = coinGroup.position.z + Math.sin(phase) * rad * 0.75;
      }
    }
    vortexGeo.attributes.position.needsUpdate = true;
  }

  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt * sw.speed;
    if (sw.life <= 0) {
      scene.remove(sw.mesh);
      sw.mesh.material.dispose();
      shockwaves.splice(i, 1);
      continue;
    }
    const prog = 1 - sw.life;
    const sc = THREE.MathUtils.lerp(0.8, sw.maxScale, 1 - Math.pow(1 - prog, 2));
    sw.mesh.scale.setScalar(sc);
    sw.mesh.material.opacity = sw.life * 0.78;
    sw.mesh.lookAt(camera.position);
  }

  const dPos = dustGeo.attributes.position.array;
  for (let i = 0; i < dustCount; i++) {
    dPos[i * 3 + 1] += dustSpeeds[i] * dt;
    if (dPos[i * 3 + 1] > 4.8) dPos[i * 3 + 1] = -4.8;
  }
  dustGeo.attributes.position.needsUpdate = true; dustPoints.rotation.y = elapsed * 0.04;

  let spAct = false;
  for (let i = 0; i < MAX_SPARKS; i++) {
    if (sparkLife[i] > 0) {
      spAct = true; sparkLife[i] -= dt; sparkVel[i].y -= 6.5 * dt;
      sparkPos[i * 3] += sparkVel[i].x * dt; sparkPos[i * 3 + 1] += sparkVel[i].y * dt; sparkPos[i * 3 + 2] += sparkVel[i].z * dt;
      if (sparkLife[i] <= 0) sparkPos[i * 3 + 1] = -999;
    }
  }
  if (spAct) sparkGeo.attributes.position.needsUpdate = true;

  controls.update();
  renderer.render(scene, camera);
});

// Boot with optional URL preview params
const urlParams = new URLSearchParams(window.location.search);
const paramSkin = urlParams.get('skin');
const paramCam = urlParams.get('cam');
if (paramSkin && SKINS[paramSkin]) {
  progress.equippedSkin = paramSkin;
  if (!progress.ownedSkins.includes(paramSkin)) progress.ownedSkins.push(paramSkin);
}
if (paramCam && CAM_PRESETS[paramCam]) {
  camera.position.copy(CAM_PRESETS[paramCam].pos);
  controls.target.copy(CAM_PRESETS[paramCam].target);
  controls.update();
}
applySkin(progress.equippedSkin, false);
renderSkinSwitcher();
updateStatsUI();

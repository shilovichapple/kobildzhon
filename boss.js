import {
  SKINS,
  BOSS_LEVELS,
  formatNum,
  loadProgress,
  saveProgress,
} from './skins-data.js';
import { initAuthGate } from './cloud.js';
initAuthGate(() => location.reload());

const progress = loadProgress();
if (SKINS[progress.equippedSkin]?.fx?.hellTheme) {
  document.body.classList.add('theme-hell');
}

let selectedLevelId = BOSS_LEVELS[0].id;

const elBal = document.getElementById('gold-balance');
const elTiersGrid = document.getElementById('boss-tiers-grid');
const elBossHpBar = document.getElementById('boss-hp-bar');
const elBossHpText = document.getElementById('boss-hp-text');
const elPhaseTitle = document.getElementById('boss-phase-title');
const elPlayerHpBar = document.getElementById('player-hp-bar');
const elPlayerHpText = document.getElementById('player-hp-text');
const elUltBar = document.getElementById('ult-bar');
const elUltText = document.getElementById('ult-text');
const btnUlt = document.getElementById('btn-ult');
const overlay = document.getElementById('boss-overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayDesc = document.getElementById('overlay-desc');
const overlayReq = document.getElementById('overlay-req');
const btnStart = document.getElementById('btn-start-boss');
const btnGoReward = document.getElementById('btn-go-reward');

elBal.textContent = formatNum(progress.balance);

// Audio
let actx = null;
function getAudio() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  if (!actx) actx = new C();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
function playHitSfx(crit = false) {
  const c = getAudio(); if (!c) return;
  const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = crit ? 'sawtooth' : 'triangle';
  o.frequency.setValueAtTime(crit ? 880 : 520, now);
  o.frequency.exponentialRampToValueAtTime(crit ? 220 : 160, now + 0.12);
  g.gain.setValueAtTime(crit ? 0.1 : 0.06, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
  o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + 0.14);
}
function playHurtSfx() {
  const c = getAudio(); if (!c) return;
  const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(175, now); o.frequency.exponentialRampToValueAtTime(55, now + 0.24);
  g.gain.setValueAtTime(0.13, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
  o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + 0.28);
}
function playVictorySfx() {
  const c = getAudio(); if (!c) return;
  const now = c.currentTime;
  [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain(), t = now + i * 0.08;
    o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.75);
  });
}

function getLevel() {
  return BOSS_LEVELS.find((l) => l.id === selectedLevelId) || BOSS_LEVELS[0];
}

function renderTiers() {
  elTiersGrid.innerHTML = '';
  BOSS_LEVELS.forEach((lvl) => {
    const unlocked = lvl.checkReq(progress);
    const cleared = (progress.bossCleared || []).includes(lvl.id);
    const rSkin = SKINS[lvl.rewardSkin];

    const card = document.createElement('button');
    card.type = 'button';
    card.className = `boss-tier-card${lvl.id === selectedLevelId ? ' active' : ''}${unlocked ? '' : ' locked'}`;
    card.style.setProperty('--tier-col', lvl.color);
    card.innerHTML = `
      <div class="tier-top">
        <span class="tier-badge">${lvl.badge}</span>
        <span class="tier-status">${cleared ? 'ПРОЙДЕНО ✓' : (unlocked ? 'ДОСТУПНО' : 'ЗАКРЫТО 🔒')}</span>
      </div>
      <h3>${lvl.name}</h3>
      <div class="tier-meta">${formatNum(lvl.hp)} HP • Награда: +${formatNum(lvl.rewardGold)} G</div>
      <div class="tier-reward">
        <span class="swatch" style="background:${rSkin.swatch}"></span>
        <span>${rSkin.name} (+${formatNum(rSkin.clickPower)} G/клик)</span>
      </div>
      <div class="tier-req">${lvl.reqText}</div>
    `;
    card.onclick = () => {
      if (game.running) return;
      selectedLevelId = lvl.id;
      renderTiers();
      syncOverlayForSelected();
    };
    elTiersGrid.appendChild(card);
  });
}

function syncOverlayForSelected() {
  const lvl = getLevel();
  const rSkin = SKINS[lvl.rewardSkin];
  const unlocked = lvl.checkReq(progress);

  elPhaseTitle.textContent = lvl.name;
  elBossHpText.textContent = `${formatNum(lvl.hp)} / ${formatNum(lvl.hp)} HP`;
  elBossHpBar.style.width = '100%';

  overlayTitle.textContent = lvl.name.toUpperCase();
  overlayDesc.innerHTML = `HP Босса: <strong>${formatNum(lvl.hp)}</strong> • Награда: <strong style="color:${lvl.color}">${rSkin.name} (+${formatNum(rSkin.clickPower)} G/клик)</strong> и +${formatNum(lvl.rewardGold)} G!`;
  overlayReq.innerHTML = unlocked
    ? `<span style="color:#34d399">✓ Порог входа выполнен! Готов к бою.</span>`
    : `<span style="color:#ff6b81">🔒 ${lvl.reqText}</span>`;

  btnStart.disabled = !unlocked;
  btnStart.textContent = unlocked ? `НАЧАТЬ: ${lvl.badge}` : 'ПОРОГ ВХОДА НЕ ВЫПОЛНЕН';
  btnGoReward.classList.add('hidden');
  overlay.classList.remove('hidden');
}

// Canvas Boss Engine (HARDCORE 3-TIER AI + ANTI-SPAM)
const umkaImg = new Image(); umkaImg.src = './assets/umka.jpg';
const heroImg = new Image(); heroImg.src = './assets/kobildzhon.jpg';

const canvas = document.getElementById('boss-canvas');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;

const game = {
  running: false,
  level: BOSS_LEVELS[0],
  bossMaxHp: 18000,
  bossHp: 18000,
  bossX: W / 2,
  bossY: 130,
  bossR: 66,
  bossFlash: 0,
  bossPhase: 1,
  attackTimer: 0.7,
  ringTimer: 2.8,
  laserTimer: 3.8,
  playerX: W / 2,
  playerY: H - 62,
  playerHp: 100,
  invuln: 0,
  ult: 0,
  shake: 0,
  t: 0,
  lastShotAt: 0,
  orbs: [],
  lasers: [], // { x, warnTime, fireTime }
  shots: [],
  sparks: [],
  floats: [],
};

function startBoss() {
  const lvl = getLevel();
  if (!lvl.checkReq(progress)) return;
  game.level = lvl;
  game.running = true;
  game.bossMaxHp = lvl.hp;
  game.bossHp = lvl.hp;
  game.bossX = W / 2;
  game.bossY = 130;
  game.bossFlash = 0;
  game.bossPhase = 1;
  game.attackTimer = 0.65;
  game.ringTimer = 2.6;
  game.laserTimer = 3.2;
  game.playerX = W / 2;
  game.playerHp = 100;
  game.invuln = 0;
  game.ult = 0;
  game.shake = 0;
  game.orbs = [];
  game.lasers = [];
  game.shots = [];
  game.sparks = [];
  game.floats = [];
  overlay.classList.add('hidden');
  btnGoReward.classList.add('hidden');
  syncHud();
}

function syncHud() {
  const pct = Math.max(0, (game.bossHp / game.bossMaxHp) * 100);
  elBossHpBar.style.width = `${pct}%`;
  elBossHpText.textContent = `${formatNum(Math.max(0, game.bossHp))} / ${formatNum(game.bossMaxHp)} HP`;
  elPhaseTitle.textContent = `${game.level.name} — ФАЗА ${game.bossPhase}/3`;
  elPlayerHpBar.style.width = `${Math.max(0, game.playerHp)}%`;
  elPlayerHpText.textContent = String(Math.max(0, Math.round(game.playerHp)));
  elUltBar.style.width = `${Math.min(100, game.ult)}%`;
  elUltText.textContent = `${Math.floor(Math.min(100, game.ult))}%`;
  btnUlt.disabled = !game.running || game.ult < 100;
}

function spawnSparks(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2, s = 90 + Math.random() * 260;
    game.sparks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.45 + Math.random() * 0.35, color, r: 2 + Math.random() * 3.5 });
  }
}

function damageBoss(baseDmg, x, y, crit = false) {
  if (!game.running) return;
  const dmgBonus = SKINS[progress.equippedSkin]?.perk?.bossDmgBonus || 0;
  const finalDmg = Math.round(baseDmg * (1 + dmgBonus));
  game.bossHp = Math.max(0, game.bossHp - finalDmg);
  game.bossFlash = 1;
  game.ult = Math.min(100, game.ult + (crit ? 15 : 8));
  game.shake = Math.max(game.shake, crit ? 14 : 6);
  playHitSfx(crit);
  spawnSparks(x, y, crit ? '#ff3b5c' : '#ffe27d', crit ? 24 : 12);
  game.floats.push({ x, y: y - 20, text: crit ? `КРИТ -${finalDmg}!` : `-${finalDmg}`, color: crit ? '#ff4d5e' : '#ffe27d', life: 0.85 });

  if (game.bossHp <= game.bossMaxHp * 0.32) game.bossPhase = 3;
  else if (game.bossHp <= game.bossMaxHp * 0.66) game.bossPhase = 2;

  syncHud();
  if (game.bossHp <= 0) onVictory();
}

function hurtPlayer(rawDmg) {
  if (game.invuln > 0 || !game.running) return;
  const armor = SKINS[progress.equippedSkin]?.perk?.bossArmor || 0;
  const dmg = Math.max(6, Math.round(rawDmg * (1 - armor)));
  game.playerHp -= dmg;
  game.invuln = 0.85;
  game.shake = 16;
  playHurtSfx();
  spawnSparks(game.playerX, game.playerY, '#ff3b5c', 22);
  syncHud();
  if (game.playerHp <= 0) {
    game.running = false;
    overlayTitle.textContent = 'УМКА ТЕБЯ РАЗНЁС!';
    overlayDesc.textContent = 'На высоких сложностях следи за красными полосами лазеров и используй Ульту [E], чтобы счищать все сферы с экрана!';
    overlayReq.innerHTML = `<span style="color:#ffe07d">Совет: надень скин с перком на урон по боссу (Рубин или Северный Шпиц)</span>`;
    btnStart.disabled = false;
    btnStart.textContent = 'ПОПРОБОВАТЬ СНОВА';
    btnGoReward.classList.add('hidden');
    overlay.classList.remove('hidden');
  }
}

function triggerUlt() {
  if (!game.running || game.ult < 100) return;
  game.ult = 0;
  game.orbs = [];
  game.lasers = [];
  game.playerHp = Math.min(100, game.playerHp + 15);
  damageBoss(3800, game.bossX, game.bossY, true);
  spawnSparks(game.bossX, game.bossY, '#ff4500', 65);
}

function onVictory() {
  game.running = false;
  playVictorySfx();
  const lvl = game.level;
  const rewardSkin = SKINS[lvl.rewardSkin];

  if (!progress.bossCleared.includes(lvl.id)) progress.bossCleared.push(lvl.id);
  if (!progress.ownedSkins.includes(rewardSkin.id)) progress.ownedSkins.push(rewardSkin.id);
  progress.equippedSkin = rewardSkin.id;
  progress.balance += lvl.rewardGold;
  progress.totalEarned = (progress.totalEarned || 0) + lvl.rewardGold;
  progress.xp = (progress.xp || 0) + 350;
  saveProgress(progress);

  elBal.textContent = formatNum(progress.balance);
  document.body.classList.toggle('theme-hell', Boolean(rewardSkin.fx?.hellTheme));

  overlayTitle.textContent = `ПОБЕДА! ${lvl.badge} ПРОЙДЕН!`;
  overlayDesc.innerHTML = `Ты выбил эксклюзивный скин <strong style="color:${lvl.color}">${rewardSkin.name} (+${formatNum(rewardSkin.clickPower)} G/клик)</strong> и <strong>+${formatNum(lvl.rewardGold)} G</strong>! Скин уже надет на твою 3D-Голду.`;
  overlayReq.innerHTML = `<span style="color:#34d399">✓ Перк скина: ${rewardSkin.perkLabel}</span>`;
  btnStart.disabled = false;
  btnStart.textContent = 'СЫГРАТЬ ЕЩЁ РАЗ';
  btnGoReward.classList.remove('hidden');
  overlay.classList.remove('hidden');
  renderTiers();
}

function getCanvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
}

function tryPlayerAttack(targetX, targetY, isDirectClick) {
  const now = performance.now();
  // Anti-spam fire-rate cooldown (165ms) — responsive, still blocks Space-hold!
  if (now - game.lastShotAt < 165) return;
  game.lastShotAt = now;

  if (isDirectClick && Math.hypot(targetX - game.bossX, targetY - game.bossY) <= game.bossR + 28) {
    const isCrit = Math.random() < 0.28;
    damageBoss(isCrit ? 780 : 420, targetX, targetY, isCrit);
  } else {
    game.shots.push({ x: game.playerX, y: game.playerY - 28, vy: -860 });
  }
}

canvas.addEventListener('pointermove', (e) => {
  if (!game.running) return;
  game.playerX = Math.max(46, Math.min(W - 46, getCanvasPos(e).x));
});

canvas.addEventListener('pointerdown', (e) => {
  if (!game.running) return;
  const p = getCanvasPos(e);
  game.playerX = Math.max(46, Math.min(W - 46, p.x));
  tryPlayerAttack(p.x, p.y, true);
});

window.addEventListener('keydown', (e) => {
  if (!game.running || e.repeat) return; // BLOCKS SPACE-HOLD EXPLOIT!
  if (e.code === 'KeyE') triggerUlt();
  if (e.code === 'Space') {
    e.preventDefault();
    tryPlayerAttack(game.playerX, game.playerY, false);
  }
});

btnStart.addEventListener('click', startBoss);
btnUlt.addEventListener('click', triggerUlt);

// Mobile Touch Controls (smooth hold-to-move + responsive fire/ult)
const touchInput = { left: false, right: false };
const btpLeft = document.getElementById('btp-left');
const btpRight = document.getElementById('btp-right');
const btpFire = document.getElementById('btp-fire');
const btpUlt = document.getElementById('btp-ult');

function bindHoldBtn(el, key) {
  if (!el) return;
  const on = (e) => { e.preventDefault(); touchInput[key] = true; el.classList.add('pressed'); };
  const off = (e) => { e.preventDefault(); touchInput[key] = false; el.classList.remove('pressed'); };
  el.addEventListener('pointerdown', on);
  el.addEventListener('pointerup', off);
  el.addEventListener('pointerleave', off);
  el.addEventListener('pointercancel', off);
}
bindHoldBtn(btpLeft, 'left');
bindHoldBtn(btpRight, 'right');

if (btpFire) {
  btpFire.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (game.running) tryPlayerAttack(game.playerX, game.playerY, false);
  });
}
if (btpUlt) {
  btpUlt.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    triggerUlt();
  });
}

// Direct finger drag on canvas moves player smoothly on phones
canvas.addEventListener('touchmove', (e) => {
  if (!game.running || !e.touches.length) return;
  e.preventDefault();
  const t = e.touches[0];
  game.playerX = Math.max(46, Math.min(W - 46, getCanvasPos(t).x));
}, { passive: false });

// 60 FPS Game Loop
let lastT = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  game.t += dt;

  if (game.running) {
    if (touchInput.left) game.playerX = Math.max(46, game.playerX - 540 * dt);
    if (touchInput.right) game.playerX = Math.min(W - 46, game.playerX + 540 * dt);
    if (btpUlt) btpUlt.disabled = game.ult < 100;
    const lvl = game.level;
    const spd = lvl.speedMult * (game.bossPhase === 1 ? 1.0 : game.bossPhase === 2 ? 1.38 : 1.75);
    game.bossX = W / 2 + Math.sin(game.t * spd) * (W * 0.36);
    game.bossY = 124 + Math.cos(game.t * spd * 1.45) * 34;
    game.bossFlash = Math.max(0, game.bossFlash - dt * 6);
    game.invuln = Math.max(0, game.invuln - dt);
    game.shake = Math.max(0, game.shake - dt * 28);

    // 1) Aimed spread burst (balanced gaps so player can dodge cleanly)
    game.attackTimer -= dt * lvl.fireRateMult;
    if (game.attackTimer <= 0) {
      const cnt = game.bossPhase === 1 ? 3 : game.bossPhase === 2 ? 4 : 5;
      const spread = game.bossPhase === 3 ? 1.55 : 1.15;
      const baseAng = Math.atan2(game.playerY - game.bossY, game.playerX - game.bossX);
      const speed = (225 + lvl.tier * 35) * (game.bossPhase === 3 ? 1.12 : 1);
      for (let i = 0; i < cnt; i++) {
        const off = ((i / (cnt - 1)) - 0.5) * spread;
        game.orbs.push({
          x: game.bossX, y: game.bossY + 34,
          vx: Math.cos(baseAng + off) * speed, vy: Math.sin(baseAng + off) * speed,
          r: 10, homing: Boolean(lvl.hasHoming && i === Math.floor(cnt / 2)),
        });
      }
      game.attackTimer = game.bossPhase === 1 ? 1.35 : game.bossPhase === 2 ? 1.12 : 0.92;
    }

    // 2) 360° Radial Bullet Ring (Phase 2+ or Tier 2+)
    game.ringTimer -= dt * lvl.fireRateMult;
    if (game.ringTimer <= 0 && (game.bossPhase >= 2 || lvl.tier >= 2)) {
      const ringN = 8 + lvl.tier * 2;
      const offsetA = game.t * 2.1;
      for (let i = 0; i < ringN; i++) {
        const a = offsetA + (i / ringN) * Math.PI * 2;
        game.orbs.push({ x: game.bossX, y: game.bossY, vx: Math.cos(a) * 205, vy: Math.sin(a) * 205, r: 9, homing: false });
      }
      game.ringTimer = game.bossPhase === 3 ? 2.9 : 3.8;
    }

    // 3) Telegraphed Crimson Lasers (Tier 2 & 3)
    if (lvl.hasLasers) {
      game.laserTimer -= dt;
      if (game.laserTimer <= 0) {
        game.lasers.push({ x: game.playerX, warn: 1.15, fire: 0.32 });
        if (lvl.tier === 3 && game.bossPhase >= 2) {
          game.lasers.push({ x: Math.max(80, Math.min(W - 80, game.playerX + (Math.random() < 0.5 ? -165 : 165))), warn: 1.25, fire: 0.32 });
        }
        game.laserTimer = game.bossPhase === 3 ? 2.7 : 3.6;
      }
    }

    for (let i = game.lasers.length - 1; i >= 0; i--) {
      const lz = game.lasers[i];
      if (lz.warn > 0) { lz.warn -= dt; }
      else {
        lz.fire -= dt;
        if (Math.abs(game.playerX - lz.x) < 34) hurtPlayer(lvl.orbDmg + 8);
        if (lz.fire <= 0) game.lasers.splice(i, 1);
      }
    }

    // Player shots
    for (let i = game.shots.length - 1; i >= 0; i--) {
      const s = game.shots[i];
      s.y += s.vy * dt;
      if (s.y < -30) { game.shots.splice(i, 1); continue; }
      if (Math.hypot(s.x - game.bossX, s.y - game.bossY) < game.bossR + 18) {
        game.shots.splice(i, 1);
        damageBoss(360, s.x, s.y, false);
      }
    }

    // Orbs
    for (let i = game.orbs.length - 1; i >= 0; i--) {
      const o = game.orbs[i];
      if (o.homing && o.y < game.playerY - 40) {
        const dx = game.playerX - o.x;
        o.vx += Math.sign(dx) * 260 * dt;
      }
      o.x += o.vx * dt; o.y += o.vy * dt;
      if (o.x < -40 || o.x > W + 40 || o.y < -40 || o.y > H + 40) { game.orbs.splice(i, 1); continue; }
      if (Math.hypot(o.x - game.playerX, o.y - game.playerY) < o.r + 22) {
        game.orbs.splice(i, 1);
        hurtPlayer(lvl.orbDmg);
      }
    }
  }

  for (let i = game.sparks.length - 1; i >= 0; i--) {
    const sp = game.sparks[i]; sp.life -= dt;
    if (sp.life <= 0) { game.sparks.splice(i, 1); continue; }
    sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 300 * dt;
  }
  for (let i = game.floats.length - 1; i >= 0; i--) {
    const fl = game.floats[i]; fl.life -= dt; fl.y -= 55 * dt;
    if (fl.life <= 0) game.floats.splice(i, 1);
  }

  // DRAW
  ctx.save();
  if (game.shake > 0.5) ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);

  const bgGrad = ctx.createRadialGradient(W / 2, H * 0.35, 30, W / 2, H / 2, W * 0.7);
  if (game.bossPhase === 3 || game.level.tier === 3) {
    bgGrad.addColorStop(0, 'rgba(130, 12, 24, 0.94)'); bgGrad.addColorStop(1, 'rgba(10, 3, 7, 0.97)');
  } else if (game.level.tier === 2) {
    bgGrad.addColorStop(0, 'rgba(42, 16, 74, 0.92)'); bgGrad.addColorStop(1, 'rgba(8, 6, 16, 0.96)');
  } else {
    bgGrad.addColorStop(0, 'rgba(16, 32, 52, 0.9)'); bgGrad.addColorStop(1, 'rgba(7, 8, 13, 0.96)');
  }
  ctx.fillStyle = bgGrad; ctx.fillRect(0, 0, W, H);

  // Lasers
  for (const lz of game.lasers) {
    if (lz.warn > 0) {
      ctx.strokeStyle = `rgba(255, 42, 60, ${0.4 + Math.sin(game.t * 32) * 0.35})`;
      ctx.lineWidth = 4; ctx.setLineDash([12, 10]);
      ctx.beginPath(); ctx.moveTo(lz.x, 0); ctx.lineTo(lz.x, H); ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = 'rgba(255, 30, 56, 0.85)';
      ctx.fillRect(lz.x - 24, 0, 48, H);
      ctx.fillStyle = '#fff';
      ctx.fillRect(lz.x - 8, 0, 16, H);
    }
  }

  // Boss Umka
  ctx.save();
  ctx.beginPath(); ctx.arc(game.bossX, game.bossY, game.bossR, 0, Math.PI * 2); ctx.clip();
  if (umkaImg.complete && umkaImg.naturalWidth > 0) ctx.drawImage(umkaImg, game.bossX - game.bossR, game.bossY - game.bossR, game.bossR * 2, game.bossR * 2);
  if (game.bossFlash > 0.1) { ctx.fillStyle = `rgba(255,255,255,${game.bossFlash * 0.65})`; ctx.fillRect(game.bossX - game.bossR, game.bossY - game.bossR, game.bossR * 2, game.bossR * 2); }
  ctx.restore();
  ctx.strokeStyle = game.level.color; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(game.bossX, game.bossY, game.bossR, 0, Math.PI * 2); ctx.stroke();

  // Shots & Orbs
  for (const s of game.shots) { ctx.fillStyle = '#ffe07d'; ctx.fillRect(s.x - 9, s.y - 16, 18, 32); }
  for (const o of game.orbs) {
    ctx.fillStyle = o.homing ? '#ff0044' : game.level.color;
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(o.x, o.y, o.r * 0.42, 0, Math.PI * 2); ctx.fill();
  }

  // Player
  ctx.save();
  if (game.invuln > 0 && Math.floor(game.t * 20) % 2 === 0) ctx.globalAlpha = 0.35;
  ctx.beginPath(); ctx.arc(game.playerX, game.playerY, 26, 0, Math.PI * 2); ctx.clip();
  if (heroImg.complete && heroImg.naturalWidth > 0) ctx.drawImage(heroImg, game.playerX - 26, game.playerY - 26, 52, 52);
  ctx.restore();
  ctx.strokeStyle = '#ffe07d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(game.playerX, game.playerY, 26, 0, Math.PI * 2); ctx.stroke();

  for (const sp of game.sparks) { ctx.globalAlpha = Math.max(0, sp.life); ctx.fillStyle = sp.color; ctx.beginPath(); ctx.arc(sp.x, sp.y, sp.r, 0, Math.PI * 2); ctx.fill(); }
  ctx.globalAlpha = 1; ctx.font = '900 19px Unbounded, sans-serif'; ctx.textAlign = 'center';
  for (const fl of game.floats) { ctx.globalAlpha = Math.max(0, fl.life); ctx.fillStyle = fl.color; ctx.fillText(fl.text, fl.x, fl.y); }
  ctx.globalAlpha = 1;
  ctx.restore();

  requestAnimationFrame(loop);
}

renderTiers();
syncOverlayForSelected();
requestAnimationFrame(loop);

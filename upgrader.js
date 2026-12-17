import {
  SKINS,
  RARITY_META,
  getUpgraderBonusChance,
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

// State
let selectedSourceId = null; // null = pure Gold stake, or skinId
let selectedTargetId = 'tactical_steel';
let extraGoldBet = 0;
let isSpinning = false;
let pointerAngle = -Math.PI / 2; // top 12 o'clock

// Audio
let actx = null;
function getAudio() {
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return null;
  if (!actx) actx = new C();
  if (actx.state === 'suspended') actx.resume().catch(() => {});
  return actx;
}
function playTick(pitch = 1) {
  const c = getAudio(); if (!c) return;
  const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(860 * pitch, now);
  o.frequency.exponentialRampToValueAtTime(300, now + 0.025);
  g.gain.setValueAtTime(0.05, now); g.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
  o.connect(g); g.connect(c.destination); o.start(now); o.stop(now + 0.035);
}
function playOutcome(win) {
  const c = getAudio(); if (!c) return;
  const now = c.currentTime;
  const notes = win ? [523.25, 659.25, 783.99, 1046.5, 1318.5] : [220, 185, 146.83];
  notes.forEach((f, i) => {
    const o = c.createOscillator(), g = c.createGain(), t = now + i * (win ? 0.07 : 0.1);
    o.type = win ? 'triangle' : 'sawtooth'; o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.1, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g); g.connect(c.destination); o.start(t); o.stop(t + 0.55);
  });
}

// DOM
const elBal = document.getElementById('gold-balance');
const elSrcSwatch = document.getElementById('src-swatch');
const elSrcName = document.getElementById('src-name');
const elSrcVal = document.getElementById('src-val');
const elDstSwatch = document.getElementById('dst-swatch');
const elDstName = document.getElementById('dst-name');
const elDstVal = document.getElementById('dst-val');
const elDstPerk = document.getElementById('dst-perk');
const elBetRange = document.getElementById('gold-bet-range');
const elBetVal = document.getElementById('gold-bet-val');
const elChanceText = document.getElementById('upg-chance-text');
const elBonusText = document.getElementById('upg-bonus-text');
const elResultMsg = document.getElementById('upg-result-msg');
const btnRun = document.getElementById('btn-run-upgrade');
const elOwnedList = document.getElementById('upg-owned-list');
const elTargetList = document.getElementById('upg-target-list');
const elStage = document.getElementById('upgrader-stage');
const elHistory = document.getElementById('upg-history-strip');
const wheelCanvas = document.getElementById('upg-wheel-canvas');
const wCtx = wheelCanvas.getContext('2d');
const historyLog = [];
let wheelTickTime = 0;

function getStakeValue() {
  const skinVal = selectedSourceId && SKINS[selectedSourceId] ? SKINS[selectedSourceId].value : 0;
  return skinVal + extraGoldBet;
}

function getWinChancePct() {
  const dst = SKINS[selectedTargetId];
  if (!dst) return 0;
  const stake = getStakeValue();
  if (stake <= 0) return 0;
  const raw = (stake / dst.value) * 92; // fair 92% base return
  const bonus = getUpgraderBonusChance(progress);
  return Math.max(3, Math.min(88, raw + bonus));
}

function drawWheel(angleRad, chancePct, outcomeColor = null) {
  const W = wheelCanvas.width, H = wheelCanvas.height;
  const cx = W / 2, cy = H / 2, R = 128;
  wCtx.clearRect(0, 0, W, H);

  // Subtle ambient cyber halo behind wheel
  const haloCol = outcomeColor || (chancePct >= 50 ? '#10e58a' : chancePct >= 25 ? '#f6bd36' : '#ff3b5c');
  const bgHalo = wCtx.createRadialGradient(cx, cy, 40, cx, cy, R + 32);
  bgHalo.addColorStop(0, 'rgba(10, 14, 24, 0.95)');
  bgHalo.addColorStop(0.75, 'rgba(10, 14, 24, 0.35)');
  bgHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  wCtx.fillStyle = bgHalo;
  wCtx.beginPath(); wCtx.arc(cx, cy, R + 32, 0, Math.PI * 2); wCtx.fill();

  // Outer dark track
  wCtx.lineWidth = 24;
  wCtx.strokeStyle = 'rgba(255, 255, 255, 0.07)';
  wCtx.beginPath(); wCtx.arc(cx, cy, R, 0, Math.PI * 2); wCtx.stroke();

  // Glowing Win Arc
  const startA = -Math.PI / 2;
  const sweepA = (chancePct / 100) * Math.PI * 2;
  wCtx.save();
  wCtx.shadowColor = haloCol;
  wCtx.shadowBlur = 22;
  wCtx.lineWidth = 24;
  const grad = wCtx.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, outcomeColor || (chancePct < 20 ? '#ff3b5c' : '#10e58a'));
  grad.addColorStop(1, outcomeColor || '#ffe07d');
  wCtx.strokeStyle = grad;
  wCtx.beginPath(); wCtx.arc(cx, cy, R, startA, startA + sweepA); wCtx.stroke();
  wCtx.restore();

  // Inner rotating radar ring
  wCtx.save();
  wCtx.translate(cx, cy);
  wCtx.rotate(wheelTickTime * 0.6);
  wCtx.strokeStyle = 'rgba(125, 211, 252, 0.24)';
  wCtx.lineWidth = 2;
  wCtx.setLineDash([14, 10]);
  wCtx.beginPath(); wCtx.arc(0, 0, R - 26, 0, Math.PI * 2); wCtx.stroke();
  wCtx.setLineDash([]);
  wCtx.restore();

  // Outer degree ticks
  wCtx.lineWidth = 2;
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2;
    const isMajor = i % 4 === 0;
    wCtx.strokeStyle = isMajor ? 'rgba(255,224,125,0.42)' : 'rgba(255,255,255,0.14)';
    wCtx.beginPath();
    wCtx.moveTo(cx + Math.cos(a) * (R - 18), cy + Math.sin(a) * (R - 18));
    wCtx.lineTo(cx + Math.cos(a) * (R - (isMajor ? 9 : 13)), cy + Math.sin(a) * (R - (isMajor ? 9 : 13)));
    wCtx.stroke();
  }

  // Spinning Neon Pointer
  const px = cx + Math.cos(angleRad) * (R + 20);
  const py = cy + Math.sin(angleRad) * (R + 20);
  wCtx.save();
  wCtx.translate(px, py);
  wCtx.rotate(angleRad + Math.PI);
  wCtx.fillStyle = '#fff3b0';
  wCtx.shadowColor = '#f6bd36';
  wCtx.shadowBlur = 18;
  wCtx.beginPath();
  wCtx.moveTo(18, 0);
  wCtx.lineTo(-9, -11);
  wCtx.lineTo(-5, 0);
  wCtx.lineTo(-9, 11);
  wCtx.closePath();
  wCtx.fill();
  wCtx.restore();
}

function pushHistory(win, skinName, pct) {
  historyLog.unshift({ win, skinName, pct });
  if (historyLog.length > 6) historyLog.pop();
  elHistory.innerHTML = historyLog.map((h) =>
    `<span class="upg-hist-pill ${h.win ? 'win' : 'lose'}">${h.win ? '✓' : '✕'} ${h.skinName} (${h.pct.toFixed(0)}%)</span>`
  ).join('');
}

document.querySelectorAll('#upg-mult-group [data-mult]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (isSpinning) return;
    const mult = Number(btn.dataset.mult);
    const stake = Math.max(500, getStakeValue());
    const desired = stake * mult;
    const candidates = Object.values(SKINS).filter((s) => s.id !== 'classic' && !s.bossExclusive && !s.bpExclusive && !s.promoExclusive);
    candidates.sort((a, b) => Math.abs(a.value - desired) - Math.abs(b.value - desired));
    if (candidates[0]) {
      selectedTargetId = candidates[0].id;
      renderLists();
      syncUpgraderUI();
    }
  });
});

// Gentle idle radar animation
setInterval(() => {
  if (!isSpinning) {
    wheelTickTime += 0.05;
    drawWheel(pointerAngle, getWinChancePct());
  }
}, 50);

function syncUpgraderUI() {
  elBal.textContent = formatNum(progress.balance);

  // Clamp gold bet slider to user's balance
  const maxBet = Math.min(progress.balance, 200000);
  elBetRange.max = String(Math.floor(maxBet / 100) * 100);
  if (extraGoldBet > maxBet) {
    extraGoldBet = Math.floor(maxBet / 100) * 100;
    elBetRange.value = String(extraGoldBet);
  }
  elBetVal.textContent = `${formatNum(extraGoldBet)} G`;

  // Source preview
  if (selectedSourceId && SKINS[selectedSourceId]) {
    const src = SKINS[selectedSourceId];
    elSrcSwatch.style.background = src.swatch;
    elSrcName.textContent = src.name;
    elSrcVal.textContent = `${formatNum(src.value)} G${extraGoldBet > 0 ? ` + ${formatNum(extraGoldBet)} G` : ''}`;
  } else {
    elSrcSwatch.style.background = 'linear-gradient(135deg, #ffe284, #c9830b)';
    elSrcName.textContent = 'Ставка Голдой';
    elSrcVal.textContent = `${formatNum(extraGoldBet)} G`;
  }

  // Target preview
  const dst = SKINS[selectedTargetId];
  if (dst) {
    elDstSwatch.style.background = dst.swatch;
    elDstName.textContent = dst.name;
    elDstVal.textContent = `${formatNum(dst.value)} G • +${formatNum(dst.clickPower)} G/клик`;
    elDstPerk.textContent = `Перк: ${dst.perkLabel}`;
  }

  const chance = getWinChancePct();
  const bonus = getUpgraderBonusChance(progress);
  elChanceText.textContent = `${chance.toFixed(1)}%`;
  elBonusText.textContent = `Бонус удачи: +${bonus.toFixed(1)}%`;

  const canRun = !isSpinning && dst && getStakeValue() > 0 && extraGoldBet <= progress.balance;
  btnRun.disabled = !canRun;
  drawWheel(pointerAngle, chance);
}

function renderLists() {
  // 1) Owned skins (exclude classic & bossExclusive from burning, plus pure Gold option)
  elOwnedList.innerHTML = '';

  const goldOpt = document.createElement('button');
  goldOpt.type = 'button';
  goldOpt.className = `upg-item-card${selectedSourceId === null ? ' active' : ''}`;
  goldOpt.innerHTML = `
    <span class="swatch" style="background:linear-gradient(135deg,#ffe284,#c9830b)"></span>
    <div><strong>Чистая Голда</strong><small>Выбери сумму ползунком выше</small></div>
  `;
  goldOpt.onclick = () => {
    if (isSpinning) return;
    selectedSourceId = null;
    if (extraGoldBet === 0 && progress.balance >= 300) {
      extraGoldBet = Math.min(progress.balance, 500);
      elBetRange.value = String(extraGoldBet);
    }
    renderLists(); syncUpgraderUI();
  };
  elOwnedList.appendChild(goldOpt);

  progress.ownedSkins.filter((id) => id !== 'classic' && !SKINS[id]?.bossExclusive && !SKINS[id]?.bpExclusive && !SKINS[id]?.promoExclusive).forEach((id) => {
    const sk = SKINS[id], rm = RARITY_META[sk.rarity];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `upg-item-card${selectedSourceId === id ? ' active' : ''}`;
    b.style.setProperty('--u-col', rm.color);
    b.innerHTML = `
      <span class="swatch" style="background:${sk.swatch}"></span>
      <div><strong>${sk.name}</strong><small>${formatNum(sk.value)} G • ${rm.label}</small></div>
    `;
    b.onclick = () => {
      if (isSpinning) return;
      selectedSourceId = id;
      renderLists(); syncUpgraderUI();
    };
    elOwnedList.appendChild(b);
  });

  // 2) Target skins (all upgradable skins except classic, bossExclusive, bpExclusive & promoExclusive)
  elTargetList.innerHTML = '';
  Object.values(SKINS).filter((s) => s.id !== 'classic' && !s.bossExclusive && !s.bpExclusive && !s.promoExclusive).forEach((sk) => {
    const rm = RARITY_META[sk.rarity];
    const owned = progress.ownedSkins.includes(sk.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `upg-item-card${selectedTargetId === sk.id ? ' active' : ''}`;
    b.style.setProperty('--u-col', rm.color);
    b.innerHTML = `
      <span class="swatch" style="background:${sk.swatch}"></span>
      <div><strong>${sk.name}${owned ? ' ✓' : ''}</strong><small>${formatNum(sk.value)} G • +${formatNum(sk.clickPower)} G/клик</small></div>
    `;
    b.onclick = () => {
      if (isSpinning) return;
      selectedTargetId = sk.id;
      renderLists(); syncUpgraderUI();
    };
    elTargetList.appendChild(b);
  });
}

elBetRange.addEventListener('input', () => {
  if (isSpinning) return;
  extraGoldBet = Number(elBetRange.value) || 0;
  syncUpgraderUI();
});

btnRun.addEventListener('click', () => {
  const dst = SKINS[selectedTargetId];
  const chance = getWinChancePct();
  if (isSpinning || !dst || getStakeValue() <= 0 || extraGoldBet > progress.balance) return;

  isSpinning = true;
  // Deduct extra Gold immediately
  progress.balance -= extraGoldBet;
  saveProgress(progress);
  syncUpgraderUI();

  elResultMsg.textContent = 'Колесо удачи крутится...';
  const rollPct = Math.random() * 100;
  const didWin = rollPct < chance;

  // Target final angle in [0..2PI) relative to top (-PI/2)
  const finalOffset = (rollPct / 100) * Math.PI * 2;
  const totalSpin = Math.PI * 2 * (5 + Math.floor(Math.random() * 2)) + finalOffset;
  const startAngle = -Math.PI / 2;
  const duration = 3800;
  const t0 = performance.now();
  let lastTick = -1;

  function step(now) {
    const u = Math.min(1, (now - t0) / duration);
    const eased = 1 - Math.pow(1 - u, 4.1);
    pointerAngle = startAngle + eased * totalSpin;

    const tick = Math.floor((eased * totalSpin) / (Math.PI / 9));
    if (tick !== lastTick) {
      lastTick = tick;
      playTick(0.85 + u * 0.35);
    }

    drawWheel(pointerAngle, chance);

    if (u < 1) {
      requestAnimationFrame(step);
    } else {
      isSpinning = false;
      const rm = RARITY_META[dst.rarity];

      if (didWin) {
        // Burn old skin (if any), grant & equip target skin!
        if (selectedSourceId && selectedSourceId !== dst.id) {
          progress.ownedSkins = progress.ownedSkins.filter((id) => id !== selectedSourceId);
        }
        if (!progress.ownedSkins.includes(dst.id)) {
          progress.ownedSkins.push(dst.id);
        } else {
          // If already owned target, pay full value refund!
          progress.balance += dst.value;
        }
        progress.equippedSkin = dst.id;
        progress.upgradesWon = (progress.upgradesWon || 0) + 1;
        selectedSourceId = null;
        extraGoldBet = 0;
        elBetRange.value = '0';
        saveProgress(progress);

        playOutcome(true);
        drawWheel(pointerAngle, chance, '#10e58a');
        pushHistory(true, dst.name, chance);
        elStage.classList.remove('upg-flash-lose'); elStage.classList.add('upg-flash-win');
        setTimeout(() => elStage.classList.remove('upg-flash-win'), 900);
        elResultMsg.innerHTML = `АПГРЕЙД ЗАШЁЛ! Выбит <strong style="color:${rm.color}">${dst.name} (+${formatNum(dst.clickPower)} G/клик)</strong> — уже надет!`;
      } else {
        // Burn risked skin (if any)
        if (selectedSourceId) {
          progress.ownedSkins = progress.ownedSkins.filter((id) => id !== selectedSourceId);
          if (progress.equippedSkin === selectedSourceId) progress.equippedSkin = 'classic';
          selectedSourceId = null;
        }
        extraGoldBet = 0;
        elBetRange.value = '0';
        saveProgress(progress);

        playOutcome(false);
        drawWheel(pointerAngle, chance, '#ff3b5c');
        pushHistory(false, dst.name, chance);
        elStage.classList.remove('upg-flash-win'); elStage.classList.add('upg-flash-lose');
        setTimeout(() => elStage.classList.remove('upg-flash-lose'), 900);
        elResultMsg.innerHTML = `<span style="color:#ff6b81">СГОРЕЛО!</span> Стрелка остановилась на ${rollPct.toFixed(1)}% (нужно было до ${chance.toFixed(1)}%). Попробуй ещё!`;
      }

      renderLists();
      syncUpgraderUI();
    }
  }

  requestAnimationFrame(step);
});

// Boot with sensible default bet so wheel is immediately live
if (progress.balance >= 300) {
  extraGoldBet = Math.min(progress.balance, 500);
  elBetRange.value = String(extraGoldBet);
}
renderLists();
syncUpgraderUI();

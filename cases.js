import {
  SKINS,
  CASES,
  RARITY_META,
  formatNum,
  loadProgress,
  saveProgress,
} from './skins-data.js';
import { initAuthGate } from './cloud.js';
initAuthGate(() => location.reload());

const progress = loadProgress();
let selectedCaseId = CASES[0].id;
let isSpinning = false;
let soundEnabled = true;

// ============================================================================
// WEB AUDIO FX
// ============================================================================
let audioCtx = null;
function getAudio() {
  if (!soundEnabled) return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

function playTick() {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(960, now);
  osc.frequency.exponentialRampToValueAtTime(320, now + 0.032);
  g.gain.setValueAtTime(0.055, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + 0.036);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + 0.04);
}

function playWin(rarity) {
  const ctx = getAudio();
  if (!ctx) return;
  const now = ctx.currentTime;
  const isHigh = rarity === 'legendary' || rarity === 'arcane' || rarity === 'nameless';
  const notes = isHigh
    ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
    : [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const t = now + i * 0.07;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.11, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.58);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.62);
  });
}

// ============================================================================
// DOM REFS
// ============================================================================
const elBalance = document.getElementById('gold-balance');
const elBalancePill = document.getElementById('balance-pill');
const elCasesGrid = document.getElementById('cases-grid');
const elCaseBadge = document.getElementById('active-case-badge');
const elCaseTitle = document.getElementById('active-case-title');
const elCaseSub = document.getElementById('active-case-sub');
const elCasePrice = document.getElementById('active-case-price');
const elRouletteTrack = document.getElementById('roulette-track');
const elRouletteViewport = document.getElementById('roulette-viewport');
const elCaseResult = document.getElementById('case-result');
const btnOpenCase = document.getElementById('btn-open-case');
const btnEquipGo = document.getElementById('btn-equip-go');
const elContentsGrid = document.getElementById('case-contents-grid');
const elInventoryGrid = document.getElementById('inventory-grid');
const elInvCount = document.getElementById('inv-count');

function getSelectedCase() {
  return CASES.find((c) => c.id === selectedCaseId) || CASES[0];
}

function syncHellTheme() {
  document.body.classList.toggle('theme-hell', Boolean(SKINS[progress.equippedSkin]?.fx?.hellTheme));
}

function updateBalanceUI() {
  syncHellTheme();
  elBalance.textContent = formatNum(progress.balance);
  elBalancePill.classList.remove('bump');
  void elBalancePill.offsetWidth;
  elBalancePill.classList.add('bump');

  const c = getSelectedCase();
  const canAfford = progress.balance >= c.price;
  btnOpenCase.textContent = isSpinning
    ? 'Крутим кейс...'
    : `Открыть за ${formatNum(c.price)} G`;
  btnOpenCase.disabled = isSpinning || !canAfford;
}

function renderCasesGrid() {
  elCasesGrid.innerHTML = '';
  CASES.forEach((c) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `case-select-card${c.id === selectedCaseId ? ' active' : ''}`;
    btn.style.setProperty('--case-accent', c.accent);
    btn.innerHTML = `
      <div class="case-card-top">
        <span class="case-badge">${c.badge}</span>
        <span class="case-card-price">${formatNum(c.price)} G</span>
      </div>
      <div class="case-bar-preview" style="background: linear-gradient(135deg, ${c.accent}, rgba(10,12,18,0.85));">
        <span class="case-bar-g">G</span>
      </div>
      <h3>${c.name}</h3>
      <p>${c.subtitle}</p>
    `;
    btn.addEventListener('click', () => {
      if (isSpinning) return;
      selectedCaseId = c.id;
      btnEquipGo.classList.add('hidden');
      renderCasesGrid();
      renderActiveCase();
    });
    elCasesGrid.appendChild(btn);
  });
}

function pickFromCase(caseObj) {
  const total = caseObj.pool.reduce((s, p) => s + p.weight, 0);
  let r = Math.random() * total;
  for (const item of caseObj.pool) {
    r -= item.weight;
    if (r <= 0) return SKINS[item.skinId];
  }
  return SKINS[caseObj.pool[0].skinId];
}

function buildRouletteDOM(skinsList) {
  elRouletteTrack.innerHTML = '';
  elRouletteTrack.style.transform = 'translate3d(0,0,0)';
  const frag = document.createDocumentFragment();
  skinsList.forEach((sk) => {
    const rMeta = RARITY_META[sk.rarity];
    const el = document.createElement('div');
    el.className = 'roulette-item';
    el.style.setProperty('--item-color', rMeta.color);
    el.style.setProperty('--item-glow', rMeta.glow);
    el.innerHTML = `
      <div class="roulette-ingot" style="background:${sk.swatch}">G</div>
      <div class="roulette-amount">${sk.name}</div>
      <div class="roulette-tier">${rMeta.label} &bull; +${formatNum(sk.clickPower)} G</div>
    `;
    frag.appendChild(el);
  });
  elRouletteTrack.appendChild(frag);
}

function renderActiveCase() {
  const c = getSelectedCase();
  elCaseBadge.textContent = `${c.badge} // КЕЙС`;
  elCaseBadge.style.color = c.accent;
  elCaseTitle.textContent = c.name;
  elCaseSub.textContent = c.subtitle;
  elCasePrice.textContent = `${formatNum(c.price)} G`;

  const totalW = c.pool.reduce((s, p) => s + p.weight, 0);
  elContentsGrid.innerHTML = '';
  c.pool.forEach((entry) => {
    const sk = SKINS[entry.skinId];
    const rMeta = RARITY_META[sk.rarity];
    const pct = ((entry.weight / totalW) * 100).toFixed(1);
    const owned = progress.ownedSkins.includes(sk.id);
    const card = document.createElement('div');
    card.className = 'content-skin-chip';
    card.style.setProperty('--chip-color', rMeta.color);
    card.innerHTML = `
      <span class="swatch" style="background:${sk.swatch}"></span>
      <div class="chip-info">
        <strong>${sk.name}${owned ? ' ✓' : ''}</strong>
        <span>+${formatNum(sk.clickPower)} G/клик &bull; ${sk.fxLabel}</span>
      </div>
      <span class="chip-odds">${pct}%</span>
    `;
    elContentsGrid.appendChild(card);
  });

  // Idle roulette preview
  buildRouletteDOM(Array.from({ length: 18 }, () => pickFromCase(c)));
  updateBalanceUI();
}

function findCasesForSkin(skinId) {
  return CASES.filter((c) => c.pool.some((p) => p.skinId === skinId)).map((c) => c.name);
}

function renderInventory() {
  const allSkins = Object.values(SKINS);
  elInvCount.textContent = `${progress.ownedSkins.length} / ${allSkins.length}`;
  elInventoryGrid.innerHTML = '';

  allSkins.forEach((sk) => {
    const owned = progress.ownedSkins.includes(sk.id);
    const equipped = progress.equippedSkin === sk.id;
    const rMeta = RARITY_META[sk.rarity];
    const card = document.createElement('article');
    card.className = `inv-card${owned ? ' owned' : ' locked'}${equipped ? ' equipped' : ''}`;
    card.style.setProperty('--inv-color', rMeta.color);
    card.style.setProperty('--inv-glow', rMeta.glow);

    const sourceCases = findCasesForSkin(sk.id);
    const footerHtml = owned
      ? `<button type="button" class="${equipped ? 'btn-ghost' : 'btn-primary'} inv-equip-btn" data-equip="${sk.id}" ${equipped ? 'disabled' : ''}>
           ${equipped ? 'Надето на 3D Голду ✓' : 'Надеть скин'}
         </button>`
      : sk.bossExclusive
        ? `<a href="./boss.html" class="btn-primary inv-equip-btn" style="text-decoration:none;text-align:center;">Победить Босса Умку &rarr;</a>`
        : `<div class="inv-locked-hint">Выпадает в: ${sourceCases.join(', ') || 'Базовый'}</div>`;

    card.innerHTML = `
      <div class="inv-card-head">
        <span class="inv-rarity">${rMeta.label}</span>
        <span class="inv-power">+${formatNum(sk.clickPower)} G/клик</span>
      </div>
      <div class="inv-ingot-preview" style="background:${sk.swatch}">
        <span>G</span>
      </div>
      <h3>${sk.name}</h3>
      <p class="inv-desc">${sk.desc}</p>
      <div class="inv-fx-tag">Эффект: ${sk.fxLabel}</div>
      ${footerHtml}
    `;
    elInventoryGrid.appendChild(card);
  });

  elInventoryGrid.querySelectorAll('[data-equip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.equip;
      if (!progress.ownedSkins.includes(id)) return;
      progress.equippedSkin = id;
      saveProgress(progress);
      renderInventory();
    });
  });
}

// ============================================================================
// OPEN CASE ROULETTE
// ============================================================================
btnOpenCase.addEventListener('click', () => {
  const c = getSelectedCase();
  if (isSpinning || progress.balance < c.price) return;

  isSpinning = true;
  progress.balance -= c.price;
  progress.casesOpened += 1;
  saveProgress(progress);
  updateBalanceUI();
  btnEquipGo.classList.add('hidden');
  elCaseResult.textContent = `Открываем «${c.name}»...`;

  const totalItems = 58;
  const winIndex = 46;
  const items = Array.from({ length: totalItems }, () => pickFromCase(c));
  const winner = items[winIndex];
  buildRouletteDOM(items);

  const itemStride = 160;
  const viewportWidth = elRouletteViewport.clientWidth;
  const jitter = (Math.random() - 0.5) * 86;
  const targetX = winIndex * itemStride + 12 + 74 - viewportWidth / 2 + jitter;

  const duration = 4300;
  const startTime = performance.now();
  let lastSlot = -1;

  function step(now) {
    const t = Math.min(1, (now - startTime) / duration);
    const eased = 1 - Math.pow(1 - t, 4.3);
    const currentX = eased * targetX;
    elRouletteTrack.style.transform = `translate3d(${-currentX}px, 0, 0)`;

    const slot = Math.floor((currentX + viewportWidth / 2) / itemStride);
    if (slot !== lastSlot) {
      lastSlot = slot;
      playTick();
    }

    if (t < 1) {
      requestAnimationFrame(step);
    } else {
      isSpinning = false;
      const rMeta = RARITY_META[winner.rarity];
      const alreadyOwned = progress.ownedSkins.includes(winner.id);

      if (!alreadyOwned) {
        progress.ownedSkins.push(winner.id);
        progress.equippedSkin = winner.id;
        saveProgress(progress);
        elCaseResult.innerHTML = `НОВЫЙ СКИН: <strong style="color:${rMeta.color}">${winner.name} (${rMeta.label})</strong> — +${formatNum(winner.clickPower)} G/клик • Уже надет на 3D Голду!`;
        btnEquipGo.classList.remove('hidden');
      } else {
        const equippedBonus = SKINS[progress.equippedSkin]?.perk?.refundBonus || 0;
        const refund = Math.round(rMeta.sellRefund * (1 + equippedBonus));
        progress.balance += refund;
        saveProgress(progress);
        elCaseResult.innerHTML = `Повторка <strong style="color:${rMeta.color}">${winner.name}</strong> — начислен кэшбэк <strong>+${formatNum(refund)} G</strong>!`;
      }

      playWin(winner.rarity);
      updateBalanceUI();
      renderActiveCase();
      renderInventory();
    }
  }

  requestAnimationFrame(step);
});

// Sound toggle
const btnSound = document.getElementById('sound-toggle');
const iconOn = document.getElementById('icon-sound-on');
const iconOff = document.getElementById('icon-sound-off');
btnSound.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  iconOn.classList.toggle('hidden', !soundEnabled);
  iconOff.classList.toggle('hidden', soundEnabled);
});

// Boot (support optional ?case=... param)
const caseParam = new URLSearchParams(window.location.search).get('case');
if (caseParam && CASES.some((c) => c.id === caseParam)) {
  selectedCaseId = caseParam;
}
renderCasesGrid();
renderActiveCase();
renderInventory();
updateBalanceUI();

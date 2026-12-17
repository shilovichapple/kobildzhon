import {
  SKINS,
  RARITY_META,
  BATTLE_PASS_TIERS,
  QUESTS,
  ACHIEVEMENTS,
  getBattlePassLevel,
  getPrestigeMultiplier,
  getPrestigeCost,
  formatNum,
  loadProgress,
  saveProgress,
} from './skins-data.js';
import { initAuthGate } from './cloud.js';
initAuthGate(() => location.reload());

let progress = loadProgress();
const elBalance = document.getElementById('gold-balance');
const elBalancePill = document.getElementById('balance-pill');

function syncTheme() {
  const sk = SKINS[progress.equippedSkin] || SKINS.classic;
  document.body.classList.toggle('theme-hell', Boolean(sk.fx?.hellTheme));
  document.documentElement.style.setProperty('--skin-aura', sk.fx?.auraCss || 'rgba(246, 189, 54, 0.16)');
}

function updateBalanceUI() {
  elBalance.textContent = formatNum(progress.balance);
  elBalancePill.classList.remove('bump');
  void elBalancePill.offsetWidth;
  elBalancePill.classList.add('bump');
}

function playClaimSfx() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [523, 659, 784, 1046].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + i * 0.055;
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.25);
      o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + 0.28);
    });
  } catch { /* ignore */ }
}

// Tabs
document.querySelectorAll('.hub-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.hub-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.hub-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add('active');
  });
});

// ============================================================================
// 1. BATTLE PASS
// ============================================================================
function renderBattlePass() {
  const xp = progress.xp || 0;
  const lvl = getBattlePassLevel(xp);
  const nextTier = BATTLE_PASS_TIERS.find((t) => t.lvl === lvl + 1);
  const prevXp = lvl > 0 ? BATTLE_PASS_TIERS[lvl - 1].xp : 0;

  document.getElementById('bp-lvl-title').textContent = `Уровень ${lvl} / ${BATTLE_PASS_TIERS.length}`;
  document.getElementById('bp-xp-sub').textContent = `${formatNum(xp)} XP • Получай XP за клики, кейсы, мини-игры, контракты и квесты!`;

  if (nextTier) {
    const pct = Math.min(100, Math.max(0, ((xp - prevXp) / (nextTier.xp - prevXp)) * 100));
    document.getElementById('bp-progress-fill').style.width = `${pct}%`;
    document.getElementById('bp-progress-text').textContent = `${formatNum(xp)} / ${formatNum(nextTier.xp)} XP`;
  } else {
    document.getElementById('bp-progress-fill').style.width = '100%';
    document.getElementById('bp-progress-text').textContent = 'МАКСИМАЛЬНЫЙ УРОВЕНЬ ✓';
  }

  const grid = document.getElementById('bp-grid');
  grid.innerHTML = '';
  BATTLE_PASS_TIERS.forEach((tier) => {
    const unlocked = xp >= tier.xp;
    const claimed = (progress.passClaimed || []).includes(tier.lvl);
    const isSkin = tier.type === 'skin';
    const sk = isSkin ? SKINS[tier.skinId] : null;

    const card = document.createElement('div');
    card.className = `bp-tier-card${unlocked ? ' unlocked' : ''}${claimed ? ' claimed' : ''}${isSkin ? ' bp-skin-tier' : ''}`;
    card.innerHTML = `
      <div class="bp-tier-top">
        <span class="bp-lvl-pill">LVL ${tier.lvl}</span>
        <span class="bp-xp-req">${formatNum(tier.xp)} XP</span>
      </div>
      ${isSkin ? `<div class="bp-skin-swatch" style="background:${sk.swatch}"></div>` : `<div class="bp-gold-icon">G</div>`}
      <div class="bp-reward-label">${tier.label}</div>
      <button type="button" class="${unlocked && !claimed ? 'btn-primary' : 'btn-ghost'} bp-claim-btn" ${unlocked && !claimed ? '' : 'disabled'}>
        ${claimed ? 'ПОЛУЧЕНО ✓' : unlocked ? 'ЗАБРАТЬ' : 'ЗАКРЫТО'}
      </button>
    `;
    const btn = card.querySelector('button');
    if (unlocked && !claimed) {
      btn.addEventListener('click', () => {
        if (!progress.passClaimed.includes(tier.lvl)) progress.passClaimed.push(tier.lvl);
        if (tier.type === 'gold') {
          progress.balance += tier.amount;
          progress.totalEarned += tier.amount;
        } else if (tier.type === 'skin') {
          if (!progress.ownedSkins.includes(tier.skinId)) progress.ownedSkins.push(tier.skinId);
          progress.equippedSkin = tier.skinId;
        }
        saveProgress(progress);
        playClaimSfx();
        renderAll();
      });
    }
    grid.appendChild(card);
  });
}

// ============================================================================
// 2. QUESTS
// ============================================================================
function renderQuests() {
  const grid = document.getElementById('quests-grid');
  grid.innerHTML = '';
  QUESTS.forEach((q) => {
    const cur = Math.min(q.target, q.getVal(progress));
    const done = cur >= q.target;
    const claimed = (progress.questClaimed || []).includes(q.id);
    const pct = Math.min(100, (cur / q.target) * 100);

    const card = document.createElement('div');
    card.className = `qa-card${done && !claimed ? ' qa-ready' : ''}${claimed ? ' qa-claimed' : ''}`;
    card.innerHTML = `
      <div class="qa-head">
        <strong>🎯 ${q.title}</strong>
        <span class="qa-reward">+${formatNum(q.rewardGold)} G • +${q.rewardXp} XP</span>
      </div>
      <p class="qa-desc">${q.desc}</p>
      <div class="qa-bar-wrap">
        <div class="qa-bar"><div class="qa-bar-fill" style="width:${pct}%"></div></div>
        <span class="qa-count">${formatNum(cur)} / ${formatNum(q.target)}</span>
      </div>
      <button type="button" class="${done && !claimed ? 'btn-primary' : 'btn-ghost'} qa-btn" ${done && !claimed ? '' : 'disabled'}>
        ${claimed ? 'ВЫПОЛНЕНО ✓' : done ? 'ЗАБРАТЬ НАГРАДУ' : 'В ПРОЦЕССЕ'}
      </button>
    `;
    const btn = card.querySelector('button');
    if (done && !claimed) {
      btn.addEventListener('click', () => {
        progress.questClaimed.push(q.id);
        progress.balance += q.rewardGold;
        progress.totalEarned += q.rewardGold;
        progress.xp += q.rewardXp;
        saveProgress(progress);
        playClaimSfx();
        renderAll();
      });
    }
    grid.appendChild(card);
  });
}

// ============================================================================
// 3. ACHIEVEMENTS
// ============================================================================
function renderAchievements() {
  const grid = document.getElementById('ach-grid');
  grid.innerHTML = '';
  ACHIEVEMENTS.forEach((a) => {
    const done = a.check(progress);
    const claimed = (progress.achClaimed || []).includes(a.id);

    const card = document.createElement('div');
    card.className = `qa-card${done && !claimed ? ' qa-ready' : ''}${claimed ? ' qa-claimed' : ''}`;
    card.innerHTML = `
      <div class="qa-head">
        <strong>${a.icon} ${a.title}</strong>
        <span class="qa-reward">+${formatNum(a.rewardGold)} G • +${a.rewardXp} XP</span>
      </div>
      <p class="qa-desc">${a.desc}</p>
      <button type="button" class="${done && !claimed ? 'btn-primary' : 'btn-ghost'} qa-btn" ${done && !claimed ? '' : 'disabled'}>
        ${claimed ? 'ПОЛУЧЕНО ✓' : done ? 'ЗАБРАТЬ ДОСТИЖЕНИЕ' : 'ЕЩЁ НЕ ОТКРЫТО'}
      </button>
    `;
    const btn = card.querySelector('button');
    if (done && !claimed) {
      btn.addEventListener('click', () => {
        progress.achClaimed.push(a.id);
        progress.balance += a.rewardGold;
        progress.totalEarned += a.rewardGold;
        progress.xp += a.rewardXp;
        saveProgress(progress);
        playClaimSfx();
        renderAll();
      });
    }
    grid.appendChild(card);
  });
}

// ============================================================================
// 4. PRESTIGE (REBIRTH)
// ============================================================================
function renderPrestige() {
  const p = progress.prestige || 0;
  const req = getPrestigeCost(p);
  const have = progress.totalEarned || 0;
  const canDo = have >= req;
  const curMult = getPrestigeMultiplier(progress);
  const nextMult = 1 + (p + 1) * 0.5;

  document.getElementById('prestige-title').textContent = `ПРЕСТИЖ ${p}`;
  document.getElementById('prestige-orb').textContent = `★ ${p}`;
  document.getElementById('pr-cur-mult').textContent = `x${curMult.toFixed(2)}`;
  document.getElementById('pr-next-mult').textContent = `x${nextMult.toFixed(2)} (+50%)`;
  document.getElementById('pr-luck').textContent = `+${p * 3}% → +${(p + 1) * 3}%`;
  document.getElementById('pr-crit').textContent = `+${p * 2}% → +${(p + 1) * 2}%`;
  document.getElementById('pr-req').textContent = `${formatNum(req)} G`;
  document.getElementById('pr-have').textContent = `${formatNum(have)} G`;

  const btn = document.getElementById('btn-prestige-do');
  btn.disabled = !canDo;
  document.getElementById('pr-hint').textContent = canDo
    ? 'Ты готов к Перерождению! Нажми кнопку, чтобы получить вечный множитель.'
    : `Осталось заработать ещё ${formatNum(Math.max(0, req - have))} G.`;
}

document.getElementById('btn-prestige-do').addEventListener('click', () => {
  const p = progress.prestige || 0;
  const req = getPrestigeCost(p);
  if ((progress.totalEarned || 0) < req) return;
  if (!confirm(`Переродиться на ПРЕСТИЖ ${p + 1}? Баланс и базовые апгрейды сбросятся, но ты получишь вечный множитель x${(1 + (p + 1) * 0.5).toFixed(2)} к доходу, +3% удачи и +2% крита навсегда!`)) return;

  progress.prestige = p + 1;
  progress.balance = 500 * (p + 2);
  progress.upgrades = { clickMult: 0, critChance: 0, autoMiner: 0, upgraderLuck: 0 };
  progress.xp = (progress.xp || 0) + 1200;
  saveProgress(progress);
  playClaimSfx();
  renderAll();
});

function renderAll() {
  syncTheme();
  updateBalanceUI();
  renderBattlePass();
  renderQuests();
  renderAchievements();
  renderPrestige();
}

renderAll();

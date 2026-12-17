import {
  SKINS,
  RARITY_META,
  getPlayerRank,
  getEffectiveClickPower,
  getEffectivePassivePerSec,
  getEffectiveCritChance,
  formatNum,
  loadProgress,
  saveProgress,
  STORAGE_KEY,
} from './skins-data.js';
import { isSupabaseConfigured } from './supabase-config.js';
import {
  getAuthUser,
  signUpAccount,
  signInAccount,
  signOutAccount,
  pushProgressToCloud,
  fetchLeaderboard,
  redeemPromoCode,
  initAuthGate,
} from './cloud.js';

let progress = loadProgress();
let currentFilter = 'all';
let lbSort = 'total_earned';

function syncTheme() {
  const sk = SKINS[progress.equippedSkin] || SKINS.classic;
  document.body.classList.toggle('theme-hell', Boolean(sk.fx?.hellTheme));
  document.documentElement.style.setProperty('--skin-aura', sk.fx?.auraCss || 'rgba(246, 189, 54, 0.16)');
}

function renderProfile() {
  syncTheme();
  const rank = getPlayerRank(progress);
  const skin = SKINS[progress.equippedSkin] || SKINS.classic;
  const clickPow = getEffectiveClickPower(progress);
  const passive = getEffectivePassivePerSec(progress);
  const critPct = Math.round(getEffectiveCritChance(progress) * 100);
  const prestige = progress.prestige || 0;

  document.getElementById('gold-balance').textContent = formatNum(progress.balance);
  const elRank = document.getElementById('prof-rank');
  elRank.textContent = prestige > 0 ? `${rank.name} • ★ ПРЕСТИЖ ${prestige}` : rank.name;
  elRank.style.color = rank.color;
  elRank.style.borderColor = rank.color;

  document.getElementById('prof-nick-input').value = progress.nickname || 'КОБИЛДЖОН';
  document.getElementById('prof-equipped-line').textContent = `Надет: ${skin.name} • +${formatNum(clickPow)} G/клик • Перк: ${skin.perkLabel}`;

  document.getElementById('p-balance').textContent = `${formatNum(progress.balance)} G`;
  document.getElementById('p-earned').textContent = `${formatNum(progress.totalEarned || 0)} G`;
  document.getElementById('p-click').textContent = `+${formatNum(clickPow)} G/клик`;
  document.getElementById('p-passive').textContent = `${formatNum(passive)} G/сек`;
  document.getElementById('p-crit').textContent = `${critPct}%`;
  document.getElementById('p-clicks').textContent = `${formatNum(progress.clicks)} кликов`;
  document.getElementById('p-cases').textContent = formatNum(progress.casesOpened);
  document.getElementById('p-upg').textContent = formatNum(progress.upgradesWon || 0);
  document.getElementById('p-boss').textContent = `${(progress.bossCleared || []).length} / 3`;
}

function renderInventory() {
  const all = Object.values(SKINS);
  document.getElementById('inv-count').textContent = `${progress.ownedSkins.length} / ${all.length}`;

  const filtered = all.filter((sk) => {
    const owned = progress.ownedSkins.includes(sk.id);
    if (sk.promoExclusive && !owned) return false; // Secret promo skins stay hidden until unlocked!
    if (currentFilter === 'owned') return owned;
    if (currentFilter === 'locked') return !owned;
    if (currentFilter === 'boss') return Boolean(sk.bossExclusive);
    return true;
  });

  const grid = document.getElementById('inventory-grid');
  grid.innerHTML = '';

  filtered.forEach((sk) => {
    const owned = progress.ownedSkins.includes(sk.id);
    const equipped = progress.equippedSkin === sk.id;
    const rm = RARITY_META[sk.rarity];
    const sellPrice = Math.round(sk.value * 0.6);

    const card = document.createElement('article');
    card.className = `inv-card${owned ? ' owned' : ' locked'}${equipped ? ' equipped' : ''}`;
    card.style.setProperty('--inv-color', rm.color);
    card.style.setProperty('--inv-glow', rm.glow);

    let actionsHtml = '';
    if (owned) {
      const canSell = sk.id !== 'classic' && !sk.bossExclusive && !sk.bpExclusive && !sk.promoExclusive;
      actionsHtml = `
        <div class="inv-btn-row">
          <button type="button" class="${equipped ? 'btn-ghost' : 'btn-primary'} inv-equip-btn" data-equip="${sk.id}" ${equipped ? 'disabled' : ''}>
            ${equipped ? 'Надето ✓' : 'Надеть'}
          </button>
          ${canSell ? `<button type="button" class="btn-ghost inv-sell-btn" data-sell="${sk.id}">Продать +${formatNum(sellPrice)} G</button>` : ''}
        </div>
      `;
    } else if (sk.bossExclusive) {
      actionsHtml = `<a href="./boss.html" class="btn-primary inv-equip-btn" style="text-decoration:none;text-align:center;">Босс Умка: ${sk.bossExclusive} &rarr;</a>`;
    } else if (sk.bpExclusive) {
      actionsHtml = `<a href="./pass.html" class="btn-primary inv-equip-btn" style="text-decoration:none;text-align:center;">${sk.bpExclusive} &rarr;</a>`;
    } else {
      actionsHtml = `<div class="inv-locked-hint">Выбей в кейсах, Контрактах или Апгрейдере • Цена: ${formatNum(sk.value)} G</div>`;
    }

    card.innerHTML = `
      <div class="inv-card-head">
        <span class="inv-rarity">${rm.label}</span>
        <span class="inv-power">+${formatNum(sk.clickPower)} G/клик</span>
      </div>
      <div class="inv-ingot-preview" style="background:${sk.swatch}"><span>G</span></div>
      <h3>${sk.name}</h3>
      <p class="inv-desc">${sk.desc}</p>
      <div class="inv-fx-tag">Перк: ${sk.perkLabel}</div>
      ${actionsHtml}
    `;
    grid.appendChild(card);
  });

  grid.querySelectorAll('[data-equip]').forEach((btn) => {
    btn.addEventListener('click', () => {
      progress.equippedSkin = btn.dataset.equip;
      saveProgress(progress);
      renderProfile();
      renderInventory();
    });
  });

  grid.querySelectorAll('[data-sell]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.sell;
      const sk = SKINS[id];
      if (!sk || !progress.ownedSkins.includes(id)) return;
      const sellVal = Math.round(sk.value * 0.6);
      progress.ownedSkins = progress.ownedSkins.filter((s) => s !== id);
      if (progress.equippedSkin === id) progress.equippedSkin = 'classic';
      progress.balance += sellVal;
      saveProgress(progress);
      renderProfile();
      renderInventory();
    });
  });
}

// ============================================================================
// ONLINE AUTH, PROMOS, LEADERBOARD & PUBLIC PROFILE MODAL
// ============================================================================
const elCloudPill = document.getElementById('cloud-status-pill');
const elAuthOut = document.getElementById('auth-logged-out');
const elAuthIn = document.getElementById('auth-logged-in');
const elAuthEmailText = document.getElementById('auth-user-email');
const elAuthMsg = document.getElementById('auth-msg');

async function refreshAuthUI() {
  const user = await getAuthUser();
  if (user) {
    elCloudPill.textContent = isSupabaseConfigured() ? '🟢 Облако Supabase' : '🟢 Аккаунт активен';
    elCloudPill.classList.add('online');
    elAuthOut.classList.add('hidden');
    elAuthIn.classList.remove('hidden');
    elAuthEmailText.textContent = user.email;
  } else {
    elCloudPill.textContent = '🔒 Требуется вход';
    elCloudPill.classList.remove('online');
    elAuthOut.classList.remove('hidden');
    elAuthIn.classList.add('hidden');
  }
}

document.getElementById('btn-auth-signup').addEventListener('click', async () => {
  const email = document.getElementById('auth-email').value.trim();
  const pass = document.getElementById('auth-pass').value;
  const nick = document.getElementById('auth-nick').value.trim() || progress.nickname;
  if (!email || pass.length < 6) {
    elAuthMsg.textContent = 'Введи корректный Email и пароль от 6 символов!';
    return;
  }
  elAuthMsg.textContent = 'Создаём аккаунт...';
  const res = await signUpAccount(email, pass, nick);
  if (res.error) {
    elAuthMsg.textContent = `Ошибка: ${res.error}`;
  } else {
    elAuthMsg.textContent = '✅ Аккаунт создан! Прогресс сохранён в облако.';
    progress = loadProgress();
    renderProfile();
    await refreshAuthUI();
    await renderLeaderboard();
  }
});

document.getElementById('btn-auth-login').addEventListener('click', async () => {
  const email = document.getElementById('auth-email').value.trim();
  const pass = document.getElementById('auth-pass').value;
  if (!email || !pass) {
    elAuthMsg.textContent = 'Введи Email и пароль!';
    return;
  }
  elAuthMsg.textContent = 'Входим в аккаунт...';
  const res = await signInAccount(email, pass);
  if (res.error) {
    elAuthMsg.textContent = `Ошибка входа: ${res.error}`;
  } else {
    elAuthMsg.textContent = '✅ Вход выполнен! Прогресс загружен из облака.';
    progress = loadProgress();
    renderProfile();
    renderInventory();
    await refreshAuthUI();
    await renderLeaderboard();
  }
});

document.getElementById('btn-cloud-sync').addEventListener('click', async () => {
  const res = await pushProgressToCloud(progress);
  elAuthMsg.textContent = res.ok ? '☁ Прогресс синхронизирован с Supabase!' : `Ошибка синхронизации: ${res.error}`;
  await renderLeaderboard();
});

document.getElementById('btn-auth-logout').addEventListener('click', async () => {
  await signOutAccount();
  elAuthMsg.textContent = 'Ты вышел из аккаунта.';
  await refreshAuthUI();
  initAuthGate(() => location.reload());
});

// Promo Codes (async global Supabase RPC + fallback)
document.getElementById('btn-promo-redeem').addEventListener('click', async () => {
  const inp = document.getElementById('promo-input');
  const msg = document.getElementById('promo-msg');
  msg.textContent = 'Проверяем промокод...';
  msg.style.color = '#ffe07d';
  const res = await redeemPromoCode(inp.value, progress);
  msg.textContent = res.msg;
  msg.style.color = res.ok ? '#4ade80' : '#ff8fa0';
  if (res.ok) {
    inp.value = '';
    renderProfile();
    renderInventory();
    renderLeaderboard();
  }
});

// Leaderboard & Public Profile Modal
const elLbList = document.getElementById('lb-list');
const elPubModal = document.getElementById('pub-modal');

function openPublicProfile(row) {
  const sk = SKINS[row.equipped_skin] || SKINS.classic;
  const rnk = getPlayerRank({ totalEarned: row.total_earned || 0 });
  document.getElementById('pub-skin-orb').style.background = sk.swatch;
  const elR = document.getElementById('pub-rank');
  elR.textContent = rnk.name;
  elR.style.color = rnk.color;
  elR.style.borderColor = rnk.color;
  document.getElementById('pub-nick').textContent = row.nickname || 'ИГРОК';
  document.getElementById('pub-skin-name').textContent = `Надет скин: ${sk.name} (${RARITY_META[sk.rarity].label})`;
  document.getElementById('pub-earned').textContent = `${formatNum(row.total_earned || 0)} G`;
  document.getElementById('pub-prestige').textContent = `★ ${row.prestige || 0}`;
  document.getElementById('pub-boss').textContent = `${row.boss_cleared_count || 0} / 3`;
  document.getElementById('pub-skins').textContent = `${row.owned_skins_count || 1} • ${formatNum(row.clicks || 0)}`;
  elPubModal.classList.remove('hidden');
}

document.getElementById('pub-modal-close').addEventListener('click', () => elPubModal.classList.add('hidden'));
elPubModal.addEventListener('click', (e) => { if (e.target === elPubModal) elPubModal.classList.add('hidden'); });

async function renderLeaderboard() {
  const { rows, error } = await fetchLeaderboard(lbSort);
  elLbList.innerHTML = '';
  if (error) {
    elLbList.innerHTML = `<div class="ctrl-hint" style="color:#ff8fa0;">Ошибка загрузки топа: ${error}</div>`;
    return;
  }
  if (!rows.length) {
    elLbList.innerHTML = `<div class="ctrl-hint">В базе пока нет игроков. Нажми «☁ Синхронизировать», чтобы появиться в топе!</div>`;
    return;
  }
  rows.forEach((row, idx) => {
    const sk = SKINS[row.equipped_skin] || SKINS.classic;
    const item = document.createElement('button');
    item.type = 'button';
    item.className = 'lb-row';
    const metric = lbSort === 'prestige'
      ? `★ Престиж ${row.prestige || 0}`
      : lbSort === 'boss_cleared_count'
        ? `Умка ${row.boss_cleared_count || 0}/3`
        : `${formatNum(row.total_earned || 0)} G`;
    item.innerHTML = `
      <span class="lb-pos">#${idx + 1}</span>
      <span class="swatch" style="background:${sk.swatch};flex-shrink:0;"></span>
      <span class="lb-name">${row.nickname || 'ИГРОК'}</span>
      <span class="lb-val">${metric}</span>
    `;
    item.addEventListener('click', () => openPublicProfile(row));
    elLbList.appendChild(item);
  });
}

document.querySelectorAll('.lb-sort-btn').forEach((b) => {
  b.addEventListener('click', () => {
    document.querySelectorAll('.lb-sort-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    lbSort = b.dataset.sort;
    renderLeaderboard();
  });
});

document.querySelectorAll('#inv-filters [data-filter]').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#inv-filters [data-filter]').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    currentFilter = btn.dataset.filter;
    renderInventory();
  });
});

document.getElementById('btn-save-nick').addEventListener('click', () => {
  const val = document.getElementById('prof-nick-input').value.trim();
  if (!val) return;
  progress.nickname = val.slice(0, 20);
  saveProgress(progress);
  pushProgressToCloud(progress);
  renderProfile();
  renderLeaderboard();
});

document.getElementById('btn-reset-progress').addEventListener('click', () => {
  if (!confirm('Точно обнулить весь свой прогресс, баланс, скины и боссов?')) return;
  localStorage.removeItem(STORAGE_KEY);
  location.reload();
});

renderProfile();
renderInventory();
(async () => {
  await refreshAuthUI();
  await pushProgressToCloud(progress);
  await renderLeaderboard();
  initAuthGate(() => location.reload());
})();

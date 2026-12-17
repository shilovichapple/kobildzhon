import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from './supabase-config.js';
import { loadProgress, saveProgress } from './skins-data.js';

const SB_SESSION_KEY = 'kobildzhon_sb_session_v1';
let syncTimer = null;

export const PROMO_CODES = {
  KOBILDZHON: { gold: 1500, xp: 200, label: '+1 500 G и +200 XP' },
  SO2GOLD:    { gold: 2500, xp: 300, label: '+2 500 G и +300 XP' },
  UMKA2026:   { gold: 4000, xp: 450, label: '+4 000 G и +450 XP' },
  GITHUB:     { gold: 3000, xp: 350, label: '+3 000 G и +350 XP' },
};

// ============================================================================
// DIRECT NATIVE FETCH SUPABASE CLIENT (ZERO CDN DEPENDENCIES!)
// ============================================================================
function readSession() {
  try { return JSON.parse(localStorage.getItem(SB_SESSION_KEY) || 'null'); } catch { return null; }
}
function writeSession(sess) {
  try {
    if (sess) localStorage.setItem(SB_SESSION_KEY, JSON.stringify(sess));
    else localStorage.removeItem(SB_SESSION_KEY);
  } catch { /* ignore */ }
}

function sbHeaders(token = null, extra = {}) {
  return {
    'Content-Type': 'application/json',
    apikey: SUPABASE_ANON_KEY,
    Authorization: `Bearer ${token || SUPABASE_ANON_KEY}`,
    ...extra,
  };
}

async function ensureValidSession() {
  const sess = readSession();
  if (!sess || !sess.access_token || !sess.user) return null;
  // Refresh token if within 90s of expiry
  if (sess.expires_at && Date.now() / 1000 > sess.expires_at - 90 && sess.refresh_token) {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: 'POST',
        headers: sbHeaders(),
        body: JSON.stringify({ refresh_token: sess.refresh_token }),
      });
      if (res.ok) {
        const d = await res.json();
        const updated = {
          access_token: d.access_token,
          refresh_token: d.refresh_token,
          expires_at: Math.floor(Date.now() / 1000) + (d.expires_in || 3600),
          user: d.user || sess.user,
        };
        writeSession(updated);
        return updated;
      }
    } catch { /* keep existing */ }
  }
  return sess;
}

export async function getAuthUser() {
  if (!isSupabaseConfigured()) return null;
  const sess = await ensureValidSession();
  return sess ? sess.user : null;
}

export async function signUpAccount(email, password, nickname) {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanNick = (nickname || '').trim().slice(0, 20);
  if (!cleanEmail || !cleanEmail.includes('@')) return { error: 'Введи корректный Email!' };
  if (!password || password.length < 6) return { error: 'Пароль должен быть не короче 6 символов!' };
  if (!cleanNick || cleanNick.length < 2) return { error: 'Придумай игровой ник (от 2 символов)!' };
  if (!isSupabaseConfigured()) return { error: 'Ключи Supabase не прописаны в supabase-config.js' };

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/signup`, {
      method: 'POST',
      headers: sbHeaders(),
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { error: data.msg || data.error_description || data.message || `Ошибка регистрации (${res.status})` };
    }
    if (!data.access_token) {
      return { error: 'В Supabase включён Confirm email! Выключи его в Authentication → Providers → Email (или подтверди письмо) и войди.' };
    }
    const sess = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user,
    };
    writeSession(sess);

    const prog = loadProgress();
    prog.nickname = cleanNick;
    saveProgress(prog);
    const pushRes = await pushProgressToCloud(prog);
    if (!pushRes.ok) return { error: `Аккаунт создан, но ошибка записи профиля: ${pushRes.error}` };
    return { user: sess.user };
  } catch (e) {
    return { error: `Ошибка сети при регистрации: ${e.message}` };
  }
}

export async function signInAccount(email, password) {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) return { error: 'Введи Email и пароль!' };
  if (!isSupabaseConfigured()) return { error: 'Ключи Supabase не прописаны в supabase-config.js' };

  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: sbHeaders(),
      body: JSON.stringify({ email: cleanEmail, password }),
    });
    const data = await res.json();
    if (!res.ok) {
      return { error: data.error_description || data.msg || 'Неверный Email или пароль!' };
    }
    const sess = {
      access_token: data.access_token,
      refresh_token: data.refresh_token,
      expires_at: Math.floor(Date.now() / 1000) + (data.expires_in || 3600),
      user: data.user,
    };
    writeSession(sess);
    await pullProgressFromCloud();
    return { user: sess.user };
  } catch (e) {
    return { error: `Ошибка сети при входе: ${e.message}` };
  }
}

export async function signOutAccount() {
  const sess = readSession();
  if (sess?.access_token && isSupabaseConfigured()) {
    fetch(`${SUPABASE_URL}/auth/v1/logout`, {
      method: 'POST',
      headers: sbHeaders(sess.access_token),
    }).catch(() => {});
  }
  writeSession(null);
}

export async function pushProgressToCloud(prog) {
  if (!isSupabaseConfigured()) return { ok: false, error: 'Supabase не настроен' };
  const sess = await ensureValidSession();
  if (!sess) return { ok: false, error: 'Нет активной сессии — войди в аккаунт!' };

  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?on_conflict=id`, {
      method: 'POST',
      headers: sbHeaders(sess.access_token, { Prefer: 'resolution=merge-duplicates,return=minimal' }),
      body: JSON.stringify({
        id: sess.user.id,
        nickname: prog.nickname || 'ИГРОК',
        balance: Math.floor(prog.balance || 0),
        total_earned: Math.floor(prog.totalEarned || 0),
        prestige: prog.prestige || 0,
        boss_cleared_count: (prog.bossCleared || []).length,
        equipped_skin: prog.equippedSkin || 'classic',
        owned_skins_count: (prog.ownedSkins || []).length,
        clicks: prog.clicks || 0,
        save_json: prog,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      const txt = await res.text();
      return { ok: false, error: `HTTP ${res.status}: ${txt}` };
    }
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

export function scheduleCloudSync(prog) {
  if (!isSupabaseConfigured()) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    pushProgressToCloud(prog);
  }, 1500);
}

// Auto-sync to Supabase whenever ANY page calls saveProgress()
if (typeof window !== 'undefined') {
  window.addEventListener('kobildzhon-save', (e) => {
    if (e.detail) scheduleCloudSync(e.detail);
  });
}

export async function pullProgressFromCloud() {
  if (!isSupabaseConfigured()) return null;
  const sess = await ensureValidSession();
  if (!sess) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${sess.user.id}&select=*`, {
      headers: sbHeaders(sess.access_token),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    const row = Array.isArray(rows) ? rows[0] : null;
    if (!row || !row.save_json) return null;
    const merged = { ...loadProgress(), ...row.save_json, nickname: row.nickname || row.save_json.nickname };
    saveProgress(merged);
    return merged;
  } catch {
    return null;
  }
}

export async function fetchLeaderboard(sortBy = 'total_earned') {
  if (!isSupabaseConfigured()) return { online: false, rows: [], error: 'Supabase не настроен' };
  const col = ['total_earned', 'prestige', 'boss_cleared_count'].includes(sortBy) ? sortBy : 'total_earned';
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/profiles?select=id,nickname,balance,total_earned,prestige,boss_cleared_count,equipped_skin,owned_skins_count,clicks,save_json&order=${col}.desc&limit=50`,
      { headers: sbHeaders() }
    );
    if (!res.ok) {
      return { online: true, rows: [], error: `HTTP ${res.status}` };
    }
    const data = await res.json();
    return { online: true, rows: Array.isArray(data) ? data : [] };
  } catch (e) {
    return { online: true, rows: [], error: e.message };
  }
}

// Secret Promo Codes — Supabase global limited promos (e.g. FEDYA max 2 uses) + fallback, ZERO hints!
export async function redeemPromoCode(codeRaw, prog) {
  const code = (codeRaw || '').trim().toUpperCase();
  if (!code) return { ok: false, msg: 'Введи промокод.' };

  // 1) Check global Supabase RPC promo_codes (supports max_uses & secret skins!)
  if (isSupabaseConfigured()) {
    const sess = await ensureValidSession();
    if (sess) {
      try {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/redeem_promo_code`, {
          method: 'POST',
          headers: sbHeaders(sess.access_token),
          body: JSON.stringify({ p_code: code }),
        });
        if (res.ok) {
          const data = await res.json();
          if (data && data.ok) {
            const parts = [];
            if (data.gold > 0) {
              prog.balance += Number(data.gold);
              prog.totalEarned = (prog.totalEarned || 0) + Number(data.gold);
              parts.push(`+${Number(data.gold).toLocaleString('ru-RU')} G`);
            }
            if (data.xp > 0) {
              prog.xp = (prog.xp || 0) + Number(data.xp);
              parts.push(`+${data.xp} XP`);
            }
            if (data.skin_id) {
              if (!prog.ownedSkins.includes(data.skin_id)) prog.ownedSkins.push(data.skin_id);
              prog.equippedSkin = data.skin_id;
              parts.push('СЕКРЕТНЫЙ 3D-СКИН!');
            }
            const used = Array.isArray(prog.usedPromos) ? prog.usedPromos : [];
            if (!used.includes(code)) prog.usedPromos = [...used, code];
            saveProgress(prog);
            await pushProgressToCloud(prog);
            return { ok: true, msg: `✅ Промокод активирован! Получено: ${parts.join(' • ')}` };
          }
          if (data && data.msg && data.msg !== 'NOT_FOUND') {
            return { ok: false, msg: data.msg };
          }
        }
      } catch { /* fall through to static codes */ }
    }
  }

  // 2) Static promo codes fallback
  const entry = PROMO_CODES[code];
  if (!entry) return { ok: false, msg: 'Неверный промокод или срок его действия истёк.' };
  const used = Array.isArray(prog.usedPromos) ? prog.usedPromos : [];
  if (used.includes(code)) return { ok: false, msg: 'Этот промокод уже был активирован на твоём аккаунте.' };

  prog.usedPromos = [...used, code];
  prog.balance += entry.gold;
  prog.totalEarned = (prog.totalEarned || 0) + entry.gold;
  prog.xp = (prog.xp || 0) + entry.xp;
  saveProgress(prog);
  scheduleCloudSync(prog);
  return { ok: true, msg: `✅ Промокод активирован! Начислено ${entry.label}` };
}

// Live Crash Bets DB Helpers (Direct REST)
export async function postCrashBet(roundId, nickname, bet) {
  if (!isSupabaseConfigured()) return null;
  const sess = await ensureValidSession();
  if (!sess) return null;
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/crash_bets`, {
      method: 'POST',
      headers: sbHeaders(sess.access_token, { Prefer: 'return=representation' }),
      body: JSON.stringify({ round_id: roundId, user_id: sess.user.id, nickname, bet, status: 'playing' }),
    });
    if (!res.ok) return null;
    const rows = await res.json();
    return rows?.[0]?.id || null;
  } catch {
    return null;
  }
}

export async function updateCrashBet(betId, status, cashoutMult = null, payout = 0) {
  if (!isSupabaseConfigured() || !betId) return;
  const sess = await ensureValidSession();
  if (!sess) return;
  fetch(`${SUPABASE_URL}/rest/v1/crash_bets?id=eq.${betId}`, {
    method: 'PATCH',
    headers: sbHeaders(sess.access_token),
    body: JSON.stringify({ status, cashout_mult: cashoutMult, payout }),
  }).catch(() => {});
}

export async function fetchCrashBets(roundId) {
  if (!isSupabaseConfigured()) return [];
  try {
    const res = await fetch(
      `${SUPABASE_URL}/rest/v1/crash_bets?round_id=eq.${roundId}&select=id,nickname,bet,status,cashout_mult,payout&order=bet.desc&limit=25`,
      { headers: sbHeaders() }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

// ============================================================================
// MANDATORY FULLSCREEN AUTH GATE (BLOCKS SITE UNTIL LOGIN OR REGISTER)
// ============================================================================
export async function initAuthGate(onAuthSuccess) {
  const user = await getAuthUser();
  if (user) return user;

  if (document.getElementById('mandatory-auth-gate')) return null;

  const gate = document.createElement('div');
  gate.id = 'mandatory-auth-gate';
  gate.className = 'auth-gate-overlay';
  gate.innerHTML = `
    <div class="auth-gate-card">
      <div class="auth-gate-brand">
        <img src="./assets/kobildzhon.jpg" alt="Кобилджон" class="auth-gate-avatar" />
        <div>
          <span class="eyebrow">STANDOFF 2 // 3D GOLD</span>
          <h2>Вход в аккаунт</h2>
        </div>
      </div>
      <p class="auth-gate-sub">Для игры, сохранения скинов, таблицы лидеров и Краша требуется вход или регистрация.</p>

      <div class="auth-gate-tabs">
        <button type="button" class="ag-tab active" data-mode="register">Регистрация</button>
        <button type="button" class="ag-tab" data-mode="login">Войти</button>
      </div>

      <form id="ag-form" class="auth-gate-form">
        <div id="ag-nick-wrap">
          <label class="ctrl-label">Игровой никнейм</label>
          <input type="text" id="ag-nick" class="ctrl-input" placeholder="Придумай ник (напр. SNIPER_SO2)" maxlength="20" />
        </div>
        <div>
          <label class="ctrl-label">Email</label>
          <input type="email" id="ag-email" class="ctrl-input" placeholder="player@mail.ru" required />
        </div>
        <div>
          <label class="ctrl-label">Пароль</label>
          <input type="password" id="ag-pass" class="ctrl-input" placeholder="Минимум 6 символов" required />
        </div>
        <p class="auth-gate-err" id="ag-err"></p>
        <button type="submit" id="ag-submit" class="btn-primary game-big-btn">Создать аккаунт и играть →</button>
      </form>
    </div>
  `;
  document.body.appendChild(gate);
  document.body.classList.add('auth-locked');

  let mode = 'register';
  const nickWrap = gate.querySelector('#ag-nick-wrap');
  const submitBtn = gate.querySelector('#ag-submit');
  const errEl = gate.querySelector('#ag-err');

  gate.querySelectorAll('.ag-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      mode = tab.dataset.mode;
      gate.querySelectorAll('.ag-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      nickWrap.classList.toggle('hidden', mode === 'login');
      submitBtn.textContent = mode === 'login' ? 'Войти в аккаунт →' : 'Создать аккаунт и играть →';
      errEl.textContent = '';
    });
  });

  gate.querySelector('#ag-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = gate.querySelector('#ag-email').value.trim();
    const pass = gate.querySelector('#ag-pass').value;
    const nick = gate.querySelector('#ag-nick').value.trim();
    submitBtn.disabled = true;
    errEl.textContent = mode === 'login' ? 'Проверяем данные...' : 'Создаём аккаунт...';

    const res = mode === 'login'
      ? await signInAccount(email, pass)
      : await signUpAccount(email, pass, nick);

    submitBtn.disabled = false;
    if (res.error) {
      errEl.textContent = res.error;
      return;
    }

    gate.remove();
    document.body.classList.remove('auth-locked');
    if (typeof onAuthSuccess === 'function') onAuthSuccess(res.user);
    else location.reload();
  });

  return null;
}

// ============================================================================
// MOBILE NATIVE-APP BOTTOM NAVIGATION BAR (AUTO-MOUNTED ON ALL 7 PAGES)
// ============================================================================
function mountMobileBottomNav() {
  if (typeof document === 'undefined' || document.getElementById('mobile-bottom-nav')) return;
  const path = (window.location.pathname || '').toLowerCase();
  const activeKey =
    path.includes('cases') ? 'cases' :
    path.includes('upgrader') ? 'upgrader' :
    path.includes('games') ? 'games' :
    path.includes('pass') ? 'pass' :
    path.includes('boss') ? 'boss' :
    path.includes('profile') ? 'profile' : 'index';

  const items = [
    { key: 'index',    href: './index.html',    label: 'Голда',  icon: '<path d="M4 17l3-10h10l3 10H4z"/><path d="M8 12h8"/>' },
    { key: 'cases',    href: './cases.html',    label: 'Кейсы',  icon: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M3 12h18"/><path d="M12 7v13"/>' },
    { key: 'upgrader', href: './upgrader.html', label: 'Апгр.',  icon: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>' },
    { key: 'games',    href: './games.html',    label: 'Игры',   icon: '<path d="M12 2l3 7h7l-5.5 4.5L18.5 21 12 16.8 5.5 21l2-7.5L2 9h7z"/>' },
    { key: 'pass',     href: './pass.html',     label: 'Пасс',   icon: '<path d="M6 3h12l2 6-8 12L4 9z"/>' },
    { key: 'boss',     href: './boss.html',     label: 'Босс',   icon: '<path d="M12 2c3 4 7 6 7 11a7 7 0 1 1-14 0c0-3 1.5-5.5 3.5-7.5 0 2 1.5 3.5 3.5 3.5 0-3 0-5 0-7z"/>' },
    { key: 'profile',  href: './profile.html',  label: 'Проф.',  icon: '<circle cx="12" cy="8" r="4"/><path d="M4 20c0-4 3.6-6 8-6s8 2 8 6"/>' },
  ];

  const nav = document.createElement('nav');
  nav.id = 'mobile-bottom-nav';
  nav.className = 'mobile-bottom-nav';
  nav.setAttribute('aria-label', 'Мобильная навигация');
  nav.innerHTML = items.map((it) => `
    <a href="${it.href}" class="mbn-item${it.key === activeKey ? ' active' : ''}" data-key="${it.key}">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${it.icon}</svg>
      <span>${it.label}</span>
    </a>
  `).join('');
  document.body.appendChild(nav);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountMobileBottomNav);
  else mountMobileBottomNav();
}

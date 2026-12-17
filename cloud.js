import { SUPABASE_URL, SUPABASE_ANON_KEY, isSupabaseConfigured } from './supabase-config.js';
import { loadProgress, saveProgress } from './skins-data.js';

const LOCAL_ACCOUNTS_KEY = 'kobildzhon_local_accounts_v1';
const LOCAL_SESSION_KEY = 'kobildzhon_local_session_v1';

let sbClient = null;
let currentUser = null;
let syncTimer = null;

export const PROMO_CODES = {
  KOBILDZHON: { gold: 1500, xp: 200, label: '+1 500 G и +200 XP' },
  SO2GOLD:    { gold: 2500, xp: 300, label: '+2 500 G и +300 XP' },
  UMKA2026:   { gold: 4000, xp: 450, label: '+4 000 G и +450 XP' },
  GITHUB:     { gold: 3000, xp: 350, label: '+3 000 G и +350 XP' },
};

function getLocalAccounts() {
  try { return JSON.parse(localStorage.getItem(LOCAL_ACCOUNTS_KEY) || '{}'); } catch { return {}; }
}
function saveLocalAccounts(accs) {
  try { localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(accs)); } catch { /* ignore */ }
}
function getLocalSession() {
  try { return JSON.parse(localStorage.getItem(LOCAL_SESSION_KEY) || 'null'); } catch { return null; }
}
function setLocalSession(sess) {
  try {
    if (sess) localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(sess));
    else localStorage.removeItem(LOCAL_SESSION_KEY);
  } catch { /* ignore */ }
}

export async function getSupabase() {
  if (!isSupabaseConfigured()) return null;
  if (sbClient) return sbClient;
  try {
    const mod = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sbClient = mod.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    const { data } = await sbClient.auth.getUser();
    currentUser = data?.user || null;
    return sbClient;
  } catch (err) {
    console.warn('Supabase init failed, using local mode:', err);
    return null;
  }
}

export async function getAuthUser() {
  const sb = await getSupabase();
  if (sb) {
    const { data } = await sb.auth.getUser();
    currentUser = data?.user || null;
    return currentUser;
  }
  const sess = getLocalSession();
  return sess ? { id: sess.email, email: sess.email, nickname: sess.nickname, local: true } : null;
}

export async function signUpAccount(email, password, nickname) {
  const cleanEmail = (email || '').trim().toLowerCase();
  const cleanNick = (nickname || '').trim().slice(0, 20);
  if (!cleanEmail || !cleanEmail.includes('@')) return { error: 'Введи корректный Email!' };
  if (!password || password.length < 6) return { error: 'Пароль должен быть не короче 6 символов!' };
  if (!cleanNick || cleanNick.length < 2) return { error: 'Придумай игровой ник (от 2 символов)!' };

  const sb = await getSupabase();
  if (sb) {
    const { data, error } = await sb.auth.signUp({ email: cleanEmail, password });
    if (error) return { error: error.message };
    if (!data.session) {
      return { error: 'В Supabase включено подтверждение почты! Выключи "Confirm email" в Authentication → Providers → Email (или подтверди письмо на почте) и войди снова.' };
    }
    currentUser = data.user;
    if (currentUser) {
      const prog = loadProgress();
      prog.nickname = cleanNick;
      saveProgress(prog);
      const pushRes = await pushProgressToCloud(prog);
      if (pushRes?.error) return { error: `Аккаунт создан, но ошибка записи в таблицу profiles: ${pushRes.error}` };
    }
    return { user: currentUser };
  }

  // Local account registration fallback (until Supabase keys are added)
  const accs = getLocalAccounts();
  if (accs[cleanEmail]) return { error: 'Аккаунт с таким Email уже зарегистрирован! Нажми «Войти».' };
  accs[cleanEmail] = { email: cleanEmail, password, nickname: cleanNick };
  saveLocalAccounts(accs);
  setLocalSession({ email: cleanEmail, nickname: cleanNick });
  const prog = loadProgress();
  prog.nickname = cleanNick;
  saveProgress(prog);
  return { user: { id: cleanEmail, email: cleanEmail, nickname: cleanNick, local: true } };
}

export async function signInAccount(email, password) {
  const cleanEmail = (email || '').trim().toLowerCase();
  if (!cleanEmail || !password) return { error: 'Введи Email и пароль!' };

  const sb = await getSupabase();
  if (sb) {
    const { data, error } = await sb.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) return { error: error.message };
    currentUser = data.user;
    if (currentUser) await pullProgressFromCloud();
    return { user: currentUser };
  }

  // Local account login fallback
  const accs = getLocalAccounts();
  const rec = accs[cleanEmail];
  if (!rec || rec.password !== password) return { error: 'Неверный Email или пароль!' };
  setLocalSession({ email: rec.email, nickname: rec.nickname });
  const prog = loadProgress();
  prog.nickname = rec.nickname;
  saveProgress(prog);
  return { user: { id: rec.email, email: rec.email, nickname: rec.nickname, local: true } };
}

export async function signOutAccount() {
  const sb = await getSupabase();
  if (sb) {
    await sb.auth.signOut();
    currentUser = null;
  }
  setLocalSession(null);
}

export async function pushProgressToCloud(prog) {
  const sb = await getSupabase();
  if (!sb) return { ok: false, error: 'Supabase не настроен' };
  const { data: sessData } = await sb.auth.getSession();
  const user = sessData?.session?.user || currentUser;
  if (!user) return { ok: false, error: 'Нет активной сессии — войди в аккаунт!' };
  currentUser = user;
  try {
    const { error } = await sb.from('profiles').upsert({
      id: user.id,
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
    });
    if (error) {
      console.warn('Cloud push error:', error);
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (e) {
    console.warn('Cloud push exception:', e);
    return { ok: false, error: String(e) };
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
  const sb = await getSupabase();
  if (!sb || !currentUser) return null;
  const { data, error } = await sb.from('profiles').select('*').eq('id', currentUser.id).maybeSingle();
  if (error || !data || !data.save_json) return null;
  const merged = { ...loadProgress(), ...data.save_json, nickname: data.nickname || data.save_json.nickname };
  saveProgress(merged);
  return merged;
}

export async function fetchLeaderboard(sortBy = 'total_earned') {
  const sb = await getSupabase();
  if (sb) {
    const col = ['total_earned', 'prestige', 'boss_cleared_count'].includes(sortBy) ? sortBy : 'total_earned';
    const { data, error } = await sb
      .from('profiles')
      .select('id, nickname, balance, total_earned, prestige, boss_cleared_count, equipped_skin, owned_skins_count, clicks, save_json')
      .order(col, { ascending: false })
      .limit(50);
    if (!error && Array.isArray(data)) {
      return { online: true, rows: data };
    }
    return { online: true, rows: [], error: error?.message };
  }

  // Local mode (only real local player, NO bots)
  const localProg = loadProgress();
  return {
    online: false,
    rows: [{
      id: 'local_self',
      nickname: `${localProg.nickname} (ТЫ)`,
      balance: localProg.balance,
      total_earned: localProg.totalEarned,
      prestige: localProg.prestige || 0,
      boss_cleared_count: (localProg.bossCleared || []).length,
      equipped_skin: localProg.equippedSkin,
      owned_skins_count: (localProg.ownedSkins || []).length,
      clicks: localProg.clicks || 0,
      save_json: localProg,
    }],
  };
}

// Secret Promo Codes — NO hints revealed on error!
export function redeemPromoCode(codeRaw, prog) {
  const code = (codeRaw || '').trim().toUpperCase();
  if (!code) return { ok: false, msg: 'Введи промокод.' };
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

// Live Crash Bets DB Helpers
export async function postCrashBet(roundId, nickname, bet) {
  const sb = await getSupabase();
  if (!sb || !currentUser) return null;
  const { data } = await sb
    .from('crash_bets')
    .insert({ round_id: roundId, user_id: currentUser.id, nickname, bet, status: 'playing' })
    .select('id')
    .single();
  return data?.id || null;
}

export async function updateCrashBet(betId, status, cashoutMult = null, payout = 0) {
  const sb = await getSupabase();
  if (!sb || !betId) return;
  await sb.from('crash_bets').update({ status, cashout_mult: cashoutMult, payout }).eq('id', betId);
}

export async function fetchCrashBets(roundId) {
  const sb = await getSupabase();
  if (!sb) return [];
  const { data } = await sb
    .from('crash_bets')
    .select('id, nickname, bet, status, cashout_mult, payout')
    .eq('round_id', roundId)
    .order('bet', { ascending: false })
    .limit(25);
  return data || [];
}

// ============================================================================
// MANDATORY FULLSCREEN AUTH GATE (BLOCKS SITE UNTIL LOGIN OR REGISTER)
// ============================================================================
export async function initAuthGate(onAuthSuccess) {
  const user = await getAuthUser();
  if (user) return user;

  // Prevent duplicate overlay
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

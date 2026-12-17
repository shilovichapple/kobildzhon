import {
  SKINS,
  RARITY_META,
  CONTRACT_RECIPES,
  formatNum,
  loadProgress,
  saveProgress,
} from './skins-data.js';
import { postCrashBet, updateCrashBet, fetchCrashBets, initAuthGate } from './cloud.js';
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

// Simple Web Audio SFX
let audioCtx = null;
function playTone(freq, dur = 0.12, type = 'triangle', vol = 0.08) {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    o.connect(g); g.connect(audioCtx.destination);
    o.start(now); o.stop(now + dur + 0.02);
  } catch { /* ignore */ }
}

function playWinSfx() {
  [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => playTone(f, 0.22, 'triangle', 0.08), i * 65));
}
function playLoseSfx() {
  playTone(170, 0.25, 'sawtooth', 0.09);
  setTimeout(() => playTone(95, 0.35, 'sawtooth', 0.09), 110);
}

// Tab switching
document.querySelectorAll('.hub-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.hub-tab').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.hub-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`panel-${btn.dataset.tab}`).classList.add('active');
    if (btn.dataset.tab === 'wheel') drawWheel(wheelAngle);
    if (btn.dataset.tab === 'contracts') renderContracts();
  });
});

// Bet preset chips
document.querySelectorAll('.bet-chip').forEach((chip) => {
  chip.addEventListener('click', () => {
    const inp = document.getElementById(chip.dataset.target);
    let val = Math.max(50, Math.floor(Number(inp.value) || 100));
    if (chip.dataset.op === 'half') val = Math.max(50, Math.floor(val / 2));
    else if (chip.dataset.op === 'double') val = Math.min(Math.max(50, Math.floor(progress.balance)), val * 2);
    else if (chip.dataset.op === 'max') val = Math.max(50, Math.floor(progress.balance));
    inp.value = val;
  });
});

// ============================================================================
// 1. AUTO-15s SYNCHRONIZED CRASH GAME + LIVE PLAYERS FEED
// ============================================================================
const crashCanvas = document.getElementById('crash-canvas');
const cCtx = crashCanvas.getContext('2d');
const elCrashMult = document.getElementById('crash-mult');
const elCrashStatus = document.getElementById('crash-status');
const elCrashBet = document.getElementById('crash-bet');
const elCrashPotential = document.getElementById('crash-potential');
const elCrashBtn = document.getElementById('btn-crash-action');
const elCrashHistory = document.getElementById('crash-history');
const elCrashRoundBadge = document.getElementById('crash-round-badge');
const elCrashFeedList = document.getElementById('crash-feed-list');
const elCrashFeedSummary = document.getElementById('crash-feed-summary');

const CRASH_CYCLE_MS = 15000;
const CRASH_BET_SEC = 5.0; // first 5 seconds: betting countdown

// Deterministic hash PRNG so ALL players on GitHub Pages get the EXACT same crash round!
function seededRand(seed) {
  let x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function getCrashPointForRound(roundId) {
  const r = seededRand(roundId * 7 + 13);
  if (r < 0.08) return 1.03 + seededRand(roundId * 11) * 0.1;
  // Max flight ~8.2s => max mult ~8.8x so it always finishes nicely inside the 15s cycle
  const raw = 0.96 / (1 - r * 0.91);
  return Math.min(8.8, Math.max(1.06, Number(raw.toFixed(2))));
}

const RIVAL_NICKS = ['KOBILDZHON_PRO', 'SNIPER_SO2', 'UMKA_BOSS', 'DRAGON_GOLD', 'ARCANIST', 'NAMELESS_777', 'CYBER_FOX', 'VORTEX_GG'];
function buildRivalsForRound(roundId) {
  const count = 4 + Math.floor(seededRand(roundId * 3) * 3);
  const list = [];
  for (let i = 0; i < count; i++) {
    const nick = RIVAL_NICKS[(roundId + i * 3) % RIVAL_NICKS.length];
    const bet = (1 + Math.floor(seededRand(roundId * 19 + i * 5) * 18)) * 100;
    const targetCashout = Number((1.18 + seededRand(roundId * 29 + i * 7) * 3.8).toFixed(2));
    list.push({ id: `r_${i}`, nickname: nick, bet, targetCashout, isSelf: false });
  }
  return list;
}

let crashHistory = [];
let activeRoundId = -1;
let roundCrashPoint = 2.0;
let roundRivals = [];
let dbCrashBets = [];
let myCrashBet = null; // { roundId, bet, cashedOut, cashoutMult, payout, dbId, busted }
let lastDbPoll = 0;

function seedInitialHistory(nowRoundId) {
  crashHistory = [];
  for (let i = 1; i <= 8; i++) crashHistory.push(getCrashPointForRound(nowRoundId - i));
  renderCrashHistory();
}

function renderCrashHistory() {
  elCrashHistory.innerHTML = crashHistory.slice(0, 8).map((m) => {
    const cls = m >= 4 ? 'ch-gold' : m >= 2 ? 'ch-green' : 'ch-red';
    return `<span class="crash-chip ${cls}">${m.toFixed(2)}x</span>`;
  }).join('');
}

function drawCrashGraph(flightSec, mult, crashed, bettingLeft = 0) {
  const w = crashCanvas.width, h = crashCanvas.height;
  cCtx.clearRect(0, 0, w, h);

  cCtx.strokeStyle = 'rgba(255,255,255,0.06)';
  cCtx.lineWidth = 1;
  for (let i = 1; i < 6; i++) {
    const y = (h / 6) * i;
    cCtx.beginPath(); cCtx.moveTo(0, y); cCtx.lineTo(w, y); cCtx.stroke();
  }

  if (bettingLeft > 0) {
    // Countdown progress bar on canvas
    const barW = (w - 120) * (bettingLeft / CRASH_BET_SEC);
    cCtx.fillStyle = 'rgba(246, 189, 54, 0.25)';
    cCtx.fillRect(60, h - 34, w - 120, 8);
    cCtx.fillStyle = '#f6bd36';
    cCtx.fillRect(60, h - 34, barW, 8);
    return;
  }

  const progX = Math.min(0.88, flightSec / 8.5);
  const progY = Math.min(0.82, Math.log(Math.max(1, mult)) / Math.log(9.5));
  const endX = 40 + progX * (w - 80);
  const endY = h - 36 - progY * (h - 70);

  const grad = cCtx.createLinearGradient(40, h - 36, endX, endY);
  if (crashed) {
    grad.addColorStop(0, 'rgba(255, 42, 60, 0.2)');
    grad.addColorStop(1, '#ff2a3c');
  } else {
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.35)');
    grad.addColorStop(0.55, '#f6bd36');
    grad.addColorStop(1, '#4ade80');
  }

  cCtx.save();
  cCtx.shadowColor = crashed ? '#ff2a3c' : '#f6bd36';
  cCtx.shadowBlur = 18;
  cCtx.beginPath();
  cCtx.moveTo(40, h - 36);
  cCtx.quadraticCurveTo(40 + (endX - 40) * 0.55, h - 36, endX, endY);
  cCtx.strokeStyle = grad;
  cCtx.lineWidth = 5.5;
  cCtx.stroke();
  cCtx.restore();

  cCtx.lineTo(endX, h - 36);
  cCtx.closePath();
  const fillGrad = cCtx.createLinearGradient(0, endY, 0, h - 36);
  fillGrad.addColorStop(0, crashed ? 'rgba(255, 42, 60, 0.28)' : 'rgba(246, 189, 54, 0.24)');
  fillGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  cCtx.fillStyle = fillGrad;
  cCtx.fill();

  // Outer pulse / explosion shockwave ring
  cCtx.beginPath();
  cCtx.arc(endX, endY, crashed ? 24 : (13 + Math.sin(performance.now() * 0.012) * 3), 0, Math.PI * 2);
  cCtx.strokeStyle = crashed ? 'rgba(255, 42, 60, 0.72)' : 'rgba(255, 224, 125, 0.55)';
  cCtx.lineWidth = 2.5;
  cCtx.stroke();

  cCtx.beginPath();
  cCtx.arc(endX, endY, crashed ? 10 : 7.5, 0, Math.PI * 2);
  cCtx.fillStyle = crashed ? '#ff2a3c' : '#fff8d6';
  cCtx.fill();
}

function renderCrashFeed(curMult, isCrashed, isBetting) {
  const rows = [];

  // 1) Self bet (always on top!)
  if (myCrashBet && myCrashBet.roundId === activeRoundId) {
    let status = 'playing';
    if (myCrashBet.cashedOut) status = 'cashed';
    else if (isCrashed) status = 'busted';
    rows.push({
      nickname: `${progress.nickname} (ТЫ)`,
      bet: myCrashBet.bet,
      status,
      cashout_mult: myCrashBet.cashoutMult,
      payout: myCrashBet.payout,
      isSelf: true,
    });
  }

  // 2) Live DB bets from other online Supabase players
  dbCrashBets.forEach((b) => {
    if (myCrashBet && b.id === myCrashBet.dbId) return;
    rows.push({
      nickname: b.nickname,
      bet: b.bet,
      status: isCrashed && b.status === 'playing' ? 'busted' : b.status,
      cashout_mult: b.cashout_mult,
      payout: b.payout,
      isSelf: false,
    });
  });

  // 3) Live rival players so the feed is always active & dramatic
  roundRivals.forEach((rv) => {
    let status = 'playing', cMult = null, payout = 0;
    if (!isBetting) {
      if (curMult >= rv.targetCashout && rv.targetCashout < roundCrashPoint) {
        status = 'cashed';
        cMult = rv.targetCashout;
        payout = Math.floor(rv.bet * rv.targetCashout);
      } else if (isCrashed) {
        status = 'busted';
      }
    }
    rows.push({ nickname: rv.nickname, bet: rv.bet, status, cashout_mult: cMult, payout, isSelf: false });
  });

  const totalBet = rows.reduce((s, r) => s + r.bet, 0);
  elCrashFeedSummary.textContent = `${rows.length} игроков • Банк ${formatNum(totalBet)} G`;

  elCrashFeedList.innerHTML = rows.map((r) => {
    let badge = '<span class="cf-tag cf-fly">В полёте</span>';
    if (isBetting) badge = '<span class="cf-tag cf-wait">Ждёт старт</span>';
    else if (r.status === 'cashed') badge = `<span class="cf-tag cf-win">ВЫВЕЛ ${Number(r.cashout_mult).toFixed(2)}x (+${formatNum(r.payout)} G)</span>`;
    else if (r.status === 'busted') badge = `<span class="cf-tag cf-lose">СЛИЛ (-${formatNum(r.bet)} G)</span>`;
    return `
      <div class="crash-feed-row${r.isSelf ? ' cf-self' : ''}${r.status === 'cashed' ? ' cf-row-win' : r.status === 'busted' ? ' cf-row-lose' : ''}">
        <span class="cf-nick">${r.nickname}</span>
        <span class="cf-bet">${formatNum(r.bet)} G</span>
        ${badge}
      </div>
    `;
  }).join('');
}

let crashPushedHistoryFor = -1;
function crashAutoLoop() {
  const now = Date.now();
  const roundId = Math.floor(now / CRASH_CYCLE_MS);
  const secInCycle = (now % CRASH_CYCLE_MS) / 1000;

  if (roundId !== activeRoundId) {
    if (activeRoundId === -1) seedInitialHistory(roundId);
    activeRoundId = roundId;
    roundCrashPoint = getCrashPointForRound(roundId);
    roundRivals = buildRivalsForRound(roundId);
    dbCrashBets = [];
    if (myCrashBet && myCrashBet.roundId !== roundId) myCrashBet = null;
    elCrashRoundBadge.textContent = `РАУНД #${roundId % 10000} • КАЖДЫЕ 15с`;
    fetchCrashBets(roundId).then((res) => { dbCrashBets = res; });
  }

  // Poll live online bets every 2s
  if (now - lastDbPoll > 2000) {
    lastDbPoll = now;
    fetchCrashBets(roundId).then((res) => { dbCrashBets = res; });
  }

  const hasMyBet = Boolean(myCrashBet && myCrashBet.roundId === roundId);

  if (secInCycle < CRASH_BET_SEC) {
    // PHASE 1: BETTING COUNTDOWN
    const left = CRASH_BET_SEC - secInCycle;
    elCrashMult.textContent = `${left.toFixed(1)}с`;
    elCrashMult.style.color = '#38bdf8';
    elCrashStatus.textContent = hasMyBet
      ? `✅ Ставка ${formatNum(myCrashBet.bet)} G принята! Старт ракеты через ${left.toFixed(1)}с...`
      : `Приём ставок! Ракета взлетит через ${left.toFixed(1)}с`;
    elCrashPotential.textContent = `${formatNum(hasMyBet ? myCrashBet.bet : (Number(elCrashBet.value) || 0))} G`;
    elCrashBtn.disabled = hasMyBet;
    elCrashBtn.classList.remove('btn-cashout');
    elCrashBtn.textContent = hasMyBet ? `✅ СТАВКА ${formatNum(myCrashBet.bet)} G ПРИНЯТА` : '🚀 ПОСТАВИТЬ В РАУНД';
    drawCrashGraph(0, 1, false, left);
    renderCrashFeed(1, false, true);
  } else {
    // PHASE 2: FLIGHT OR CRASHED
    const flightSec = secInCycle - CRASH_BET_SEC;
    const rawMult = Math.pow(Math.E, flightSec * 0.27);
    const isCrashed = rawMult >= roundCrashPoint;
    const curMult = isCrashed ? roundCrashPoint : rawMult;

    if (isCrashed) {
      if (crashPushedHistoryFor !== roundId) {
        crashPushedHistoryFor = roundId;
        crashHistory.unshift(roundCrashPoint);
        renderCrashHistory();
        if (hasMyBet && !myCrashBet.cashedOut && !myCrashBet.busted) {
          myCrashBet.busted = true;
          updateCrashBet(myCrashBet.dbId, 'busted', null, 0);
          playLoseSfx();
        }
      }
      const nextIn = Math.max(0, 15 - secInCycle);
      elCrashMult.textContent = `${roundCrashPoint.toFixed(2)}x`;
      elCrashMult.style.color = '#ff3b5c';
      elCrashStatus.textContent = `💥 ВЗРЫВ НА ${roundCrashPoint.toFixed(2)}x! Новый раунд через ${nextIn.toFixed(1)}с`;
      elCrashBtn.disabled = true;
      elCrashBtn.classList.remove('btn-cashout');
      elCrashBtn.textContent = `⏳ НОВЫЙ РАУНД (${nextIn.toFixed(0)}с)`;
      drawCrashGraph(flightSec, roundCrashPoint, true, 0);
      renderCrashFeed(roundCrashPoint, true, false);
    } else {
      elCrashMult.textContent = `${curMult.toFixed(2)}x`;
      elCrashMult.style.color = '#ffe07d';
      if (hasMyBet && !myCrashBet.cashedOut) {
        const pot = Math.floor(myCrashBet.bet * curMult);
        elCrashPotential.textContent = `${formatNum(pot)} G`;
        elCrashStatus.textContent = 'Ракета летит! Жми «ЗАБРАТЬ», пока не взорвалась!';
        elCrashBtn.disabled = false;
        elCrashBtn.classList.add('btn-cashout');
        elCrashBtn.textContent = `💰 ЗАБРАТЬ ${formatNum(pot)} G`;
      } else if (hasMyBet && myCrashBet.cashedOut) {
        elCrashStatus.textContent = `✅ Ты вывел +${formatNum(myCrashBet.payout)} G на ${myCrashBet.cashoutMult.toFixed(2)}x!`;
        elCrashBtn.disabled = true;
        elCrashBtn.classList.remove('btn-cashout');
        elCrashBtn.textContent = `✅ ВЫВЕДЕНО ${myCrashBet.cashoutMult.toFixed(2)}x`;
      } else {
        elCrashStatus.textContent = 'Ракета в полёте! Жди следующий раунд через пару секунд.';
        elCrashBtn.disabled = true;
        elCrashBtn.classList.remove('btn-cashout');
        elCrashBtn.textContent = '⏳ ИДЁТ ПОЛЁТ...';
      }
      drawCrashGraph(flightSec, curMult, false, 0);
      renderCrashFeed(curMult, false, false);
    }
  }

  requestAnimationFrame(crashAutoLoop);
}

elCrashBtn.addEventListener('click', async () => {
  const now = Date.now();
  const roundId = Math.floor(now / CRASH_CYCLE_MS);
  const secInCycle = (now % CRASH_CYCLE_MS) / 1000;

  // Case A: Betting phase -> Place bet
  if (secInCycle < CRASH_BET_SEC) {
    if (myCrashBet && myCrashBet.roundId === roundId) return;
    const bet = Math.floor(Number(elCrashBet.value) || 0);
    if (bet < 50 || bet > progress.balance) {
      elCrashStatus.textContent = bet < 50 ? 'Минимальная ставка — 50 G!' : 'Недостаточно Голды на балансе!';
      return;
    }
    progress.balance -= bet;
    progress.gamesPlayed += 1;
    progress.xp += 15;
    saveProgress(progress);
    updateBalanceUI();
    playTone(360, 0.12, 'triangle', 0.08);
    myCrashBet = { roundId, bet, cashedOut: false, cashoutMult: null, payout: 0, dbId: null, busted: false };
    const dbId = await postCrashBet(roundId, progress.nickname || 'ИГРОК', bet);
    if (myCrashBet && myCrashBet.roundId === roundId) myCrashBet.dbId = dbId;
    return;
  }

  // Case B: Flight phase -> Cashout!
  if (myCrashBet && myCrashBet.roundId === roundId && !myCrashBet.cashedOut && !myCrashBet.busted) {
    const flightSec = secInCycle - CRASH_BET_SEC;
    const curMult = Math.pow(Math.E, flightSec * 0.27);
    if (curMult >= roundCrashPoint) return;
    const payout = Math.floor(myCrashBet.bet * curMult);
    myCrashBet.cashedOut = true;
    myCrashBet.cashoutMult = Number(curMult.toFixed(2));
    myCrashBet.payout = payout;

    progress.balance += payout;
    progress.totalEarned += Math.max(0, payout - myCrashBet.bet);
    progress.gamesWon += 1;
    progress.xp += 45;
    if (curMult > (progress.maxCrashWin || 0)) progress.maxCrashWin = Number(curMult.toFixed(2));
    saveProgress(progress);
    updateBalanceUI();
    playWinSfx();
    await updateCrashBet(myCrashBet.dbId, 'cashed', myCrashBet.cashoutMult, payout);
  }
});

requestAnimationFrame(crashAutoLoop);

// ============================================================================
// 2. MINES GAME (5x5)
// ============================================================================
const elMinesGrid = document.getElementById('mines-grid');
const elMinesBet = document.getElementById('mines-bet');
const elMinesMult = document.getElementById('mines-mult');
const elMinesNext = document.getElementById('mines-next');
const elMinesPayout = document.getElementById('mines-payout');
const elMinesStatus = document.getElementById('mines-status');
const btnMinesStart = document.getElementById('btn-mines-start');
const btnMinesCashout = document.getElementById('btn-mines-cashout');

let minesState = { active: false, bombsCount: 3, bet: 0, mines: new Set(), revealed: new Set(), mult: 1.0 };

function calcMinesMult(bombs, safeOpened) {
  let m = 0.97;
  for (let i = 0; i < safeOpened; i++) {
    m *= (25 - i) / (25 - bombs - i);
  }
  return safeOpened === 0 ? 1.0 : Math.max(1.05, Number(m.toFixed(2)));
}

document.querySelectorAll('.bomb-btn').forEach((b) => {
  b.addEventListener('click', () => {
    if (minesState.active) return;
    document.querySelectorAll('.bomb-btn').forEach((x) => x.classList.remove('active'));
    b.classList.add('active');
    minesState.bombsCount = Number(b.dataset.bombs);
    elMinesNext.textContent = `${calcMinesMult(minesState.bombsCount, 1).toFixed(2)}x`;
  });
});

function renderMinesBoard(revealAll = false) {
  elMinesGrid.innerHTML = '';
  for (let i = 0; i < 25; i++) {
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'mine-cell';
    const isMine = minesState.mines.has(i);
    const isRev = minesState.revealed.has(i);
    if (isRev) {
      cell.classList.add(isMine ? 'mine-boom' : 'mine-safe');
      cell.textContent = isMine ? '💣' : 'G';
      cell.disabled = true;
    } else if (revealAll) {
      cell.classList.add(isMine ? 'mine-revealed-bomb' : 'mine-revealed-dim');
      cell.textContent = isMine ? '💣' : '·';
      cell.disabled = true;
    } else {
      cell.textContent = '?';
      cell.disabled = !minesState.active;
      cell.addEventListener('click', () => onMineClick(i));
    }
    elMinesGrid.appendChild(cell);
  }
}

function onMineClick(idx) {
  if (!minesState.active || minesState.revealed.has(idx)) return;
  minesState.revealed.add(idx);

  if (minesState.mines.has(idx)) {
    minesState.active = false;
    elMinesStatus.textContent = '💥 БУМ! Ты нарвался на мину. Попробуй ещё раз!';
    btnMinesStart.classList.remove('hidden');
    btnMinesCashout.classList.add('hidden');
    renderMinesBoard(true);
    playLoseSfx();
    return;
  }

  const opened = minesState.revealed.size;
  minesState.mult = calcMinesMult(minesState.bombsCount, opened);
  const nextM = calcMinesMult(minesState.bombsCount, opened + 1);
  const payout = Math.floor(minesState.bet * minesState.mult);
  elMinesMult.textContent = `${minesState.mult.toFixed(2)}x`;
  elMinesNext.textContent = opened < 25 - minesState.bombsCount ? `${nextM.toFixed(2)}x` : 'MAX';
  elMinesPayout.textContent = `${formatNum(payout)} G`;
  btnMinesCashout.textContent = `💰 ЗАБРАТЬ ${formatNum(payout)} G`;
  elMinesStatus.textContent = `Чисто! Открыто ${opened} слитков. Можно забрать или рискнуть дальше!`;
  playTone(480 + opened * 45, 0.12, 'triangle', 0.08);
  renderMinesBoard(false);

  if (opened >= 25 - minesState.bombsCount) {
    cashoutMines();
  }
}

function cashoutMines() {
  if (!minesState.active || minesState.revealed.size === 0) return;
  minesState.active = false;
  const win = Math.floor(minesState.bet * minesState.mult);
  progress.balance += win;
  progress.totalEarned += Math.max(0, win - minesState.bet);
  progress.gamesWon += 1;
  progress.xp += 45;
  saveProgress(progress);
  updateBalanceUI();
  elMinesStatus.textContent = `✅ ПОБЕДА! Забрано +${formatNum(win)} G (${minesState.mult.toFixed(2)}x, +45 XP)!`;
  btnMinesStart.classList.remove('hidden');
  btnMinesCashout.classList.add('hidden');
  renderMinesBoard(true);
  playWinSfx();
}

btnMinesStart.addEventListener('click', () => {
  const bet = Math.floor(Number(elMinesBet.value) || 0);
  if (bet < 50 || bet > progress.balance) {
    elMinesStatus.textContent = bet < 50 ? 'Минимальная ставка — 50 G!' : 'Недостаточно Голды!';
    return;
  }
  progress.balance -= bet;
  progress.gamesPlayed += 1;
  progress.xp += 15;
  saveProgress(progress);
  updateBalanceUI();

  const mines = new Set();
  while (mines.size < minesState.bombsCount) mines.add(Math.floor(Math.random() * 25));
  minesState = { active: true, bombsCount: minesState.bombsCount, bet, mines, revealed: new Set(), mult: 1.0 };
  elMinesMult.textContent = '1.00x';
  elMinesNext.textContent = `${calcMinesMult(minesState.bombsCount, 1).toFixed(2)}x`;
  elMinesPayout.textContent = `${formatNum(bet)} G`;
  elMinesStatus.textContent = 'Поле заминировано! Нажимай на ячейки и собирай Голду.';
  btnMinesStart.classList.add('hidden');
  btnMinesCashout.classList.remove('hidden');
  btnMinesCashout.textContent = `💰 ЗАБРАТЬ ${formatNum(bet)} G`;
  renderMinesBoard(false);
});

btnMinesCashout.addEventListener('click', cashoutMines);
renderMinesBoard(false);

// ============================================================================
// 3. JACKPOT WHEEL
// ============================================================================
const wheelCanvas = document.getElementById('wheel-canvas');
const wCtx = wheelCanvas.getContext('2d');
const elWheelBet = document.getElementById('wheel-bet');
const elWheelRes = document.getElementById('wheel-result');
const btnWheelSpin = document.getElementById('btn-wheel-spin');

const WHEEL_SECTORS = [
  { mult: 0,    label: '0x',   color: '#1e293b' },
  { mult: 1.5,  label: '1.5x', color: '#059669' },
  { mult: 0.5,  label: '0.5x', color: '#1d4ed8' },
  { mult: 3,    label: '3x',   color: '#7c3aed' },
  { mult: 0,    label: '0x',   color: '#1e293b' },
  { mult: 2,    label: '2x',   color: '#10b981' },
  { mult: 1.2,  label: '1.2x', color: '#2563eb' },
  { mult: 10,   label: '10x',  color: '#d97706' },
  { mult: 0,    label: '0x',   color: '#1e293b' },
  { mult: 1.5,  label: '1.5x', color: '#059669' },
  { mult: 5,    label: '5x',   color: '#9333ea' },
  { mult: 25,   label: '25x',  color: '#e11d48' },
];

let wheelAngle = 0;
let wheelSpinning = false;

function drawWheel(angle) {
  const cx = 210, cy = 210, r = 196;
  const arc = (Math.PI * 2) / WHEEL_SECTORS.length;
  wCtx.clearRect(0, 0, 420, 420);

  WHEEL_SECTORS.forEach((sec, i) => {
    const a0 = angle + i * arc;
    const a1 = a0 + arc;
    wCtx.beginPath();
    wCtx.moveTo(cx, cy);
    wCtx.arc(cx, cy, r, a0, a1);
    wCtx.closePath();
    wCtx.fillStyle = sec.color;
    wCtx.fill();
    wCtx.strokeStyle = 'rgba(255,255,255,0.22)';
    wCtx.lineWidth = 2;
    wCtx.stroke();

    wCtx.save();
    wCtx.translate(cx, cy);
    wCtx.rotate(a0 + arc / 2);
    wCtx.textAlign = 'right';
    wCtx.fillStyle = sec.mult >= 10 ? '#fff7ad' : '#f8fafc';
    wCtx.font = '800 18px Unbounded, sans-serif';
    wCtx.fillText(sec.label, r - 20, 7);
    wCtx.restore();
  });

  // Center hub
  wCtx.beginPath();
  wCtx.arc(cx, cy, 34, 0, Math.PI * 2);
  wCtx.fillStyle = '#0b0d14';
  wCtx.fill();
  wCtx.strokeStyle = '#f6bd36';
  wCtx.lineWidth = 4;
  wCtx.stroke();
  wCtx.fillStyle = '#ffe07d';
  wCtx.font = '900 20px Unbounded, sans-serif';
  wCtx.textAlign = 'center';
  wCtx.fillText('G', cx, cy + 7);
}

btnWheelSpin.addEventListener('click', () => {
  if (wheelSpinning) return;
  const bet = Math.floor(Number(elWheelBet.value) || 0);
  if (bet < 50 || bet > progress.balance) {
    elWheelRes.textContent = bet < 50 ? 'Минимальная ставка — 50 G!' : 'Недостаточно Голды!';
    return;
  }
  progress.balance -= bet;
  progress.gamesPlayed += 1;
  progress.xp += 35;
  saveProgress(progress);
  updateBalanceUI();

  wheelSpinning = true;
  btnWheelSpin.disabled = true;
  elWheelRes.textContent = 'Колесо крутится...';

  const startAngle = wheelAngle;
  const extraSpins = Math.PI * 2 * (6 + Math.floor(Math.random() * 4)) + Math.random() * Math.PI * 2;
  const targetAngle = startAngle + extraSpins;
  const duration = 4200;
  const t0 = performance.now();
  let lastTickIdx = -1;

  function anim(now) {
    const p = Math.min(1, (now - t0) / duration);
    const ease = 1 - Math.pow(1 - p, 4);
    wheelAngle = startAngle + (targetAngle - startAngle) * ease;
    drawWheel(wheelAngle);

    const arc = (Math.PI * 2) / WHEEL_SECTORS.length;
    const norm = (((-Math.PI / 2 - wheelAngle) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    const idx = Math.floor(norm / arc) % WHEEL_SECTORS.length;
    if (idx !== lastTickIdx) {
      lastTickIdx = idx;
      playTone(620 + (idx % 3) * 80, 0.03, 'square', 0.03);
    }

    if (p < 1) {
      requestAnimationFrame(anim);
    } else {
      wheelSpinning = false;
      btnWheelSpin.disabled = false;
      const winSec = WHEEL_SECTORS[idx];
      const payout = Math.floor(bet * winSec.mult);
      if (payout > 0) {
        progress.balance += payout;
        if (payout > bet) {
          progress.totalEarned += payout - bet;
          progress.gamesWon += 1;
          progress.xp += 25;
        }
        saveProgress(progress);
        updateBalanceUI();
        elWheelRes.textContent = `🎉 ВЫПАЛО ${winSec.label}! Выигрыш: +${formatNum(payout)} G!`;
        playWinSfx();
      } else {
        elWheelRes.textContent = '💀 Выпало 0x — повезёт в следующем спине!';
        playLoseSfx();
      }
    }
  }
  requestAnimationFrame(anim);
});
drawWheel(0);

// ============================================================================
// 4. STANDOFF 2 TRADE-UP CONTRACTS
// ============================================================================
let activeRecipe = CONTRACT_RECIPES[0];
let contractSlots = []; // array of skinIds (up to 5)

const elContractTiers = document.getElementById('contract-tiers');
const elContractSlots = document.getElementById('contract-slots');
const elContractPicker = document.getElementById('contract-picker');
const elContractOutputs = document.getElementById('contract-outputs');
const elContractFee = document.getElementById('contract-fee');
const elContractRes = document.getElementById('contract-result');
const btnContractForge = document.getElementById('btn-contract-forge');

function renderContracts() {
  // Tier buttons
  elContractTiers.innerHTML = '';
  CONTRACT_RECIPES.forEach((rec) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `contract-tier-btn${activeRecipe.id === rec.id ? ' active' : ''}`;
    b.style.setProperty('--tc', RARITY_META[rec.toRarity].color);
    b.textContent = rec.label;
    b.addEventListener('click', () => {
      activeRecipe = rec;
      contractSlots = [];
      elContractRes.classList.add('hidden');
      renderContracts();
    });
    elContractTiers.appendChild(b);
  });

  // 5 Slots
  elContractSlots.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const sid = contractSlots[i];
    const slot = document.createElement('div');
    slot.className = `contract-slot${sid ? ' filled' : ''}`;
    if (sid) {
      const sk = SKINS[sid];
      slot.innerHTML = `<span class="swatch" style="background:${sk.swatch}"></span><span>${sk.name}</span><small>убрать ×</small>`;
      slot.addEventListener('click', () => {
        contractSlots.splice(i, 1);
        renderContracts();
      });
    } else {
      slot.innerHTML = `<span class="slot-empty-plus">+</span><small>Доплата ${formatNum(activeRecipe.slotFee)} G</small>`;
    }
    elContractSlots.appendChild(slot);
  }

  // Owned eligible skins
  const eligible = progress.ownedSkins.filter((id) => SKINS[id]?.rarity === activeRecipe.fromRarity && !contractSlots.includes(id));
  elContractPicker.innerHTML = '';
  if (eligible.length === 0) {
    elContractPicker.innerHTML = `<div class="ctrl-hint">Нет свободных скинов редкости «${RARITY_META[activeRecipe.fromRarity].label}» — можешь скрафтить за Голду или выбить в Кейсах!</div>`;
  } else {
    eligible.forEach((id) => {
      const sk = SKINS[id];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'contract-pick-btn';
      chip.innerHTML = `<span class="swatch" style="background:${sk.swatch}"></span><span>${sk.name}</span>`;
      chip.addEventListener('click', () => {
        if (contractSlots.length < 5) {
          contractSlots.push(id);
          renderContracts();
        }
      });
      elContractPicker.appendChild(chip);
    });
  }

  // Outputs preview
  elContractOutputs.innerHTML = activeRecipe.outputs.map((id) => {
    const sk = SKINS[id];
    return `<div class="contract-out-chip"><span class="swatch" style="background:${sk.swatch}"></span><span>${sk.name}</span></div>`;
  }).join('');

  const missingSlots = 5 - contractSlots.length;
  const fee = missingSlots * activeRecipe.slotFee;
  elContractFee.textContent = `${formatNum(fee)} G`;
  btnContractForge.disabled = progress.balance < fee;
}

btnContractForge.addEventListener('click', () => {
  const missingSlots = 5 - contractSlots.length;
  const fee = missingSlots * activeRecipe.slotFee;
  if (progress.balance < fee) return;

  progress.balance -= fee;
  // Consume placed skins (keep classic safe, update equipped if consumed)
  contractSlots.forEach((sid) => {
    const idx = progress.ownedSkins.indexOf(sid);
    if (idx !== -1 && sid !== 'classic') progress.ownedSkins.splice(idx, 1);
  });
  if (!progress.ownedSkins.includes(progress.equippedSkin)) {
    progress.equippedSkin = progress.ownedSkins[0] || 'classic';
  }

  // Roll output skin
  const outId = activeRecipe.outputs[Math.floor(Math.random() * activeRecipe.outputs.length)];
  const outSkin = SKINS[outId];
  const isNew = !progress.ownedSkins.includes(outId);
  if (isNew) {
    progress.ownedSkins.push(outId);
    progress.equippedSkin = outId;
  } else {
    const refund = Math.round((outSkin.value || 10000) * 0.55);
    progress.balance += refund;
    progress.totalEarned += refund;
  }
  progress.contractsDone = (progress.contractsDone || 0) + 1;
  progress.xp = (progress.xp || 0) + 180;
  contractSlots = [];
  saveProgress(progress);
  updateBalanceUI();
  syncTheme();
  playWinSfx();

  elContractRes.classList.remove('hidden');
  elContractRes.innerHTML = `
    <div style="display:flex;align-items:center;gap:12px;">
      <span class="swatch" style="width:28px;height:28px;border-radius:50%;background:${outSkin.swatch}"></span>
      <div>
        <strong>${isNew ? 'НОВЫЙ СКИН ИЗ КОНТРАКТА!' : 'ДУБЛИКАТ (КЭШБЭК +55%)!'}</strong>
        <div>${outSkin.name} • +${formatNum(outSkin.clickPower)} G/клик • +180 XP</div>
      </div>
    </div>
  `;
  renderContracts();
});

syncTheme();
updateBalanceUI();
renderContracts();

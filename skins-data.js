// Shared Skins, Fixed Case Odds, Ranks, Upgrades, Boss Difficulties & Storage v4 (Full Reset)

export const STORAGE_KEY = 'kobildzhon_gold_v5';

// Clean up legacy storage keys so everyone starts completely fresh on v5
try {
  ['kobildzhon_gold_v2', 'kobildzhon_gold_v3', 'kobildzhon_gold_v4'].forEach((k) => localStorage.removeItem(k));
} catch {
  // ignore
}

export const RARITY_META = {
  base:      { label: 'Базовый',        color: '#a1a6b4', glow: 'rgba(161, 166, 180, 0.25)', value: 500,     sellRefund: 250 },
  rare:      { label: 'Редкий',         color: '#4b8bff', glow: 'rgba(75, 139, 255, 0.30)',  value: 5000,    sellRefund: 1200 },
  epic:      { label: 'Эпик',           color: '#a855f7', glow: 'rgba(168, 85, 247, 0.34)',  value: 30000,   sellRefund: 6500 },
  legendary: { label: 'Легендарный',    color: '#f6bd36', glow: 'rgba(246, 189, 54, 0.38)',  value: 140000,  sellRefund: 28000 },
  arcane:    { label: 'Аркана',         color: '#ff3b5c', glow: 'rgba(255, 59, 92, 0.44)',   value: 600000,  sellRefund: 110000 },
  nameless:  { label: 'NAMELESS',       color: '#ffe875', glow: 'rgba(255, 232, 117, 0.55)', value: 2000000, sellRefund: 350000 },
  boss:      { label: 'БОСС-ЭКСКЛЮЗИВ', color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.55)',  value: 450000,  sellRefund: 90000 },
  hellgod:   { label: 'АДСКИЙ МИФИК',   color: '#ff2a3c', glow: 'rgba(255, 42, 60, 0.72)',   value: 5000000, sellRefund: 900000 },
};

export const RANKS = [
  { name: 'Bronze I', minEarned: 0, color: '#cd7f32' },
  { name: 'Silver II', minEarned: 2500, color: '#cbd5e1' },
  { name: 'Gold III', minEarned: 12000, color: '#f6bd36' },
  { name: 'Phoenix', minEarned: 45000, color: '#fb923c' },
  { name: 'Ranger', minEarned: 120000, color: '#38bdf8' },
  { name: 'Champion', minEarned: 350000, color: '#a855f7' },
  { name: 'Master', minEarned: 900000, color: '#f43f5e' },
  { name: 'Elite', minEarned: 2500000, color: '#ffe07d' },
  { name: 'THE LEGEND', minEarned: 6000000, color: '#ff2a3c' },
];

export function getPlayerRank(prog) {
  const total = prog.totalEarned || 0;
  let current = RANKS[0];
  for (const r of RANKS) {
    if (total >= r.minEarned) current = r;
  }
  return current;
}

export const UPGRADES = [
  { id: 'clickMult', name: 'Усилитель клика', desc: '+15% к доходу с каждого клика за уровень', baseCost: 900, costScale: 2.15, maxLevel: 15 },
  { id: 'critChance', name: 'Крит-удар (x2.5)', desc: '+3% шанс выбить критический x2.5 клик', baseCost: 1600, costScale: 2.25, maxLevel: 10 },
  { id: 'autoMiner', name: 'Авто-майнер Голды', desc: 'Пассивно приносит +8% от силы клика в сек', baseCost: 3000, costScale: 2.15, maxLevel: 12 },
  { id: 'upgraderLuck', name: 'Удача Апгрейдера', desc: '+1.5% к шансу успеха в Апгрейдере скинов', baseCost: 6500, costScale: 2.35, maxLevel: 8 },
];

export function getUpgradeCost(upg, level) {
  return Math.round(upg.baseCost * Math.pow(upg.costScale, level));
}

export const BOSS_LEVELS = [
  {
    id: 'normal',
    tier: 1,
    name: 'Уровень 1: Умка Страж',
    badge: 'НОРМАЛЬНЫЙ',
    color: '#38bdf8',
    hp: 8500,
    orbDmg: 14,
    speedMult: 1.0,
    fireRateMult: 0.85,
    rewardGold: 7500,
    rewardSkin: 'boss_frost_umka',
    reqText: 'Порог входа: ≥ 2 открытых скина И ≥ 2 000 G заработано',
    checkReq: (p) => p.ownedSkins.length >= 2 && (p.totalEarned || 0) >= 2000,
  },
  {
    id: 'hardcore',
    tier: 2,
    name: 'Уровень 2: Кибер-Умка',
    badge: 'ХАРДКОР',
    color: '#a855f7',
    hp: 16500,
    orbDmg: 18,
    speedMult: 1.25,
    fireRateMult: 1.05,
    hasLasers: true,
    rewardGold: 22000,
    rewardSkin: 'boss_cyber_omega',
    reqText: 'Порог входа: победить Уровень 1 И иметь ≥ 4 скинов',
    checkReq: (p) => (p.bossCleared || []).includes('normal') && p.ownedSkins.length >= 4,
  },
  {
    id: 'nightmare',
    tier: 3,
    name: 'Уровень 3: Адский Кошмар',
    badge: 'КОШМАР',
    color: '#ff2a3c',
    hp: 28000,
    orbDmg: 22,
    speedMult: 1.5,
    fireRateMult: 1.25,
    hasLasers: true,
    hasHoming: true,
    rewardGold: 60000,
    rewardSkin: 'hell_rainbow',
    reqText: 'Порог входа: победить Уровень 2 И иметь ≥ 6 скинов (или Усилитель клика 5+ ур.)',
    checkReq: (p) => (p.bossCleared || []).includes('hardcore') && (p.ownedSkins.length >= 6 || (p.upgrades?.clickMult || 0) >= 5),
  },
];

export const SKINS = {
  classic: {
    id: 'classic', name: 'Классик 24K', rarity: 'base', clickPower: 2, value: 500, soundProfile: 'bullion',
    perkLabel: 'Базовый стандарт', perk: {},
    desc: 'Чистый золотой слиток 999.9 пробы из Standoff 2.', fxLabel: 'Шлифованное золото + Пыль',
    swatch: 'linear-gradient(135deg, #fff0a0, #e89e14)',
    rimColor: 0xffcf40, faceColor: 0x9e6308, emblemColor: 0xffd952, edgeColor: 0xf4b62a,
    emissive: 0x2a1800, emissiveIntensity: 0.16, roughness: 0.13, clearcoat: 0.62, bloomStrength: 0.38,
    keyColor: 0xfff1cc, rimLightColor: 0xffb830, accentLightColor: 0xff9e1b, sparkColor: 0xffdf70,
    fx: { pattern: 'brushed', shockColor: 0xffd740, auraCss: 'rgba(246, 189, 54, 0.16)' },
  },
  tactical_steel: {
    id: 'tactical_steel', name: 'Сталь «Тактик»', rarity: 'rare', clickPower: 5, value: 4500, soundProfile: 'steel',
    perkLabel: '+10% шанс крит-клика', perk: { critBonus: 0.10 },
    desc: 'Оружейный карбон-титан с тактической решёткой и холодным стальным блеском.', fxLabel: 'Карбон-текстура + Стальной блик',
    swatch: 'linear-gradient(135deg, #d4deec, #4a5568)',
    rimColor: 0x9aa8bd, faceColor: 0x333c4a, emblemColor: 0xd0dced, edgeColor: 0x718096,
    emissive: 0x0e1826, emissiveIntensity: 0.24, roughness: 0.20, clearcoat: 0.55, bloomStrength: 0.36,
    keyColor: 0xe6f0ff, rimLightColor: 0x8bb4e8, accentLightColor: 0x64748b, sparkColor: 0xcbd5e1,
    fx: { pattern: 'carbon', fresnel: 0x94a3b8, shockColor: 0xcbd5e1, auraCss: 'rgba(148, 163, 184, 0.16)' },
  },
  venom_emerald: {
    id: 'venom_emerald', name: 'Изумруд «Веном»', rarity: 'rare', clickPower: 9, value: 7500, soundProfile: 'synth',
    perkLabel: '+35% к пассивному авто-доходу', perk: { autoBonus: 0.35 },
    desc: 'Ядовито-изумрудный сплав с кислотными прожилками и био-аурой.', fxLabel: 'Кислотные вены + Био-вихрь',
    swatch: 'linear-gradient(135deg, #6ee7b7, #059669)',
    rimColor: 0x10e58a, faceColor: 0x05402a, emblemColor: 0x4dffb2, edgeColor: 0x059669,
    emissive: 0x055932, emissiveIntensity: 0.48, roughness: 0.14, clearcoat: 0.72, bloomStrength: 0.54,
    keyColor: 0xd1fae5, rimLightColor: 0x34d399, accentLightColor: 0x10b981, sparkColor: 0x5effb8,
    fx: { pattern: 'venom', pulseGlow: true, fresnel: 0x10ff88, vortex: { color: 0x34d399, style: 'rise' }, shockColor: 0x34d399, auraCss: 'rgba(16, 229, 138, 0.20)' },
  },
  cyber_cobalt: {
    id: 'cyber_cobalt', name: 'Кобальт «Кибер»', rarity: 'rare', clickPower: 15, value: 12000, soundProfile: 'crystal',
    perkLabel: 'Комбо держится в 2× дольше', perk: { comboWindowMult: 2.0 },
    desc: 'Электро-синий слиток с микросхемами, голо-сеткой и 3D-молниями.', fxLabel: 'Микросхемы + 3D Молнии + Сетка',
    swatch: 'linear-gradient(135deg, #60a5fa, #1d4ed8)',
    rimColor: 0x2f7dff, faceColor: 0x0c2154, emblemColor: 0x7cb3ff, edgeColor: 0x1d4ed8,
    emissive: 0x0a2e85, emissiveIntensity: 0.52, roughness: 0.13, clearcoat: 0.78, bloomStrength: 0.58,
    keyColor: 0xdbeafe, rimLightColor: 0x3b82f6, accentLightColor: 0x2563eb, sparkColor: 0x7cb3ff,
    fx: { pattern: 'circuit', wireframe: 0x60a5fa, fresnel: 0x38bdf8, lightning: 0x60a5fa, shockColor: 0x60a5fa, auraCss: 'rgba(59, 130, 246, 0.22)' },
  },
  neon_amethyst: {
    id: 'neon_amethyst', name: 'Неон «Аметист»', rarity: 'epic', clickPower: 26, value: 28000, soundProfile: 'synth',
    perkLabel: 'Криты дают x3.2 вместо x2.5', perk: { critMult: 3.2 },
    desc: 'Ультрафиолетовый кристалл с неоновым щитом и орбитой осколков.', fxLabel: 'Грани кристалла + Неон-щит + Осколки',
    swatch: 'linear-gradient(135deg, #e879f9, #6d28d9)',
    rimColor: 0xb94dff, faceColor: 0x2d0b59, emblemColor: 0xe699ff, edgeColor: 0x9333ea,
    emissive: 0x4c0b85, emissiveIntensity: 0.62, roughness: 0.10, clearcoat: 0.88, bloomStrength: 0.68,
    keyColor: 0xf5d0fe, rimLightColor: 0xc084fc, accentLightColor: 0xa855f7, sparkColor: 0xe879f9,
    fx: { pattern: 'crystal', shards: 0xd946ef, pulseGlow: true, fresnel: 0xe879f9, vortex: { color: 0xd946ef, style: 'helix' }, shockColor: 0xe879f9, auraCss: 'rgba(192, 132, 252, 0.24)' },
  },
  crimson_ruby: {
    id: 'crimson_ruby', name: 'Рубин «Кровавый Тигр»', rarity: 'epic', clickPower: 42, value: 48000, soundProfile: 'inferno',
    perkLabel: '+25% урон по Боссу Умке', perk: { bossDmgBonus: 0.25 },
    desc: 'Алый рубиновый слиток с раскалёнными трещинами и огненным вихрем.', fxLabel: 'Алые трещины + Кольцо + Искры',
    swatch: 'linear-gradient(135deg, #fb7185, #9f1239)',
    rimColor: 0xe11d48, faceColor: 0x450514, emblemColor: 0xff5c7c, edgeColor: 0xbe123c,
    emissive: 0x630720, emissiveIntensity: 0.66, roughness: 0.12, clearcoat: 0.82, bloomStrength: 0.70,
    keyColor: 0xffe4e6, rimLightColor: 0xf43f5e, accentLightColor: 0xe11d48, sparkColor: 0xfb7185,
    fx: { pattern: 'magma', rings: 1, ringColor: 0xff4d6d, pulseGlow: true, fresnel: 0xff3b5c, vortex: { color: 0xff4d6d, style: 'fire' }, shockColor: 0xff4d6d, auraCss: 'rgba(244, 63, 94, 0.24)' },
  },
  dragon_glass: {
    id: 'dragon_glass', name: 'Драгон Гласс', rarity: 'legendary', clickPower: 75, value: 110000, soundProfile: 'crystal',
    perkLabel: 'Каждый 6-й клик — Ледяной Взрыв (x3.5 G)', perk: { burstEvery: 6, burstMult: 3.5, burstName: 'ЛЕДЯНОЙ ВЗРЫВ!' },
    desc: 'Культовый ледяной кристалл Standoff 2 с морозными молниями и гранями.', fxLabel: 'Ледяные грани + Молнии + Кристаллы',
    swatch: 'linear-gradient(135deg, #7be3ff, #2349ff)',
    rimColor: 0x5be2ff, faceColor: 0x0d2e5c, emblemColor: 0xa8f3ff, edgeColor: 0x2c8dff,
    emissive: 0x0b4b94, emissiveIntensity: 0.68, roughness: 0.08, clearcoat: 0.96, bloomStrength: 0.78,
    keyColor: 0xe0f8ff, rimLightColor: 0x38bdf8, accentLightColor: 0x2563eb, sparkColor: 0x7be8ff,
    fx: { pattern: 'crystal', shards: 0x7be8ff, wireframe: 0x38bdf8, fresnel: 0x7be8ff, lightning: 0xa8f3ff, vortex: { color: 0xbae6fd, style: 'snow' }, shockColor: 0x7be8ff, auraCss: 'rgba(56, 189, 248, 0.26)' },
  },
  inferno_magma: {
    id: 'inferno_magma', name: 'Инферно «Магма»', rarity: 'legendary', clickPower: 115, value: 165000, soundProfile: 'inferno',
    perkLabel: 'Случайные события длятся на 50% дольше', perk: { eventDurMult: 1.5 },
    desc: 'Вулканический обсидиан с кипящей лавой, пламенем и двойными кольцами.', fxLabel: 'Трещины лавы + Огненный вихрь + Кольца',
    swatch: 'linear-gradient(135deg, #ff9933, #d91c36)',
    rimColor: 0xff7b1a, faceColor: 0x3b0b07, emblemColor: 0xffc34d, edgeColor: 0xff3b1a,
    emissive: 0x851b05, emissiveIntensity: 0.82, roughness: 0.15, clearcoat: 0.70, bloomStrength: 0.84,
    keyColor: 0xffe0b8, rimLightColor: 0xff4c24, accentLightColor: 0xff2238, sparkColor: 0xff8838,
    fx: { pattern: 'magma', rings: 2, ringColor: 0xff5e1a, pulseGlow: true, shards: 0xff9a3c, fresnel: 0xff6a00, vortex: { color: 0xff8800, style: 'fire' }, shockColor: 0xff6a00, auraCss: 'rgba(255, 94, 26, 0.28)' },
  },
  platinum_emperor: {
    id: 'platinum_emperor', name: 'Платина «Император»', rarity: 'legendary', clickPower: 165, value: 240000, soundProfile: 'bullion',
    perkLabel: '+30% кэшбэк за повторки в кейсах', perk: { refundBonus: 0.30 },
    desc: 'Зеркальное белое золото с императорской короной и двойным ореолом.', fxLabel: 'Императорская корона + Двойной ореол',
    swatch: 'linear-gradient(135deg, #ffffff, #94a3b8)',
    rimColor: 0xf4f7ff, faceColor: 0x64748b, emblemColor: 0xffffff, edgeColor: 0xcbd5e1,
    emissive: 0x2a3b52, emissiveIntensity: 0.42, roughness: 0.05, clearcoat: 1.0, bloomStrength: 0.72,
    keyColor: 0xffffff, rimLightColor: 0xc7dcff, accentLightColor: 0x93c5fd, sparkColor: 0xf8fafc,
    fx: { pattern: 'brushed', rings: 2, ringColor: 0xe2ecff, fresnel: 0xffffff, crown: 0xf8fafc, vortex: { color: 0xe2ecff, style: 'helix' }, shockColor: 0xffffff, auraCss: 'rgba(226, 236, 255, 0.22)' },
  },
  arcane_prism: {
    id: 'arcane_prism', name: 'Аркана «Призма»', rarity: 'arcane', clickPower: 300, value: 550000, soundProfile: 'cosmic',
    perkLabel: '+8% к шансу успеха в Апгрейдере', perk: { upgraderLuckBonus: 8 },
    desc: 'Голографический хамелеон с призматическим щитом и плазменными молниями.', fxLabel: 'Голо-призма + Радуга + Молнии',
    swatch: 'linear-gradient(135deg, #ff3b5c, #facc15, #38bdf8, #a855f7)',
    rimColor: 0xff4d8d, faceColor: 0x2c0a38, emblemColor: 0xffffff, edgeColor: 0xff3b5c,
    emissive: 0x5c0e4e, emissiveIntensity: 0.72, roughness: 0.07, clearcoat: 1.0, bloomStrength: 0.88,
    keyColor: 0xffffff, rimLightColor: 0xff4d8d, accentLightColor: 0x38bdf8, sparkColor: 0xff80bf,
    fx: { pattern: 'prism', rainbowShift: true, rings: 2, ringColor: 0xff70a6, wireframe: 0xffffff, fresnel: 0xff70a6, lightning: 0x38bdf8, vortex: { color: 0xff70a6, style: 'helix' }, shockColor: 0xff70a6, auraCss: 'rgba(255, 77, 141, 0.28)' },
  },
  arcane_dragon: {
    id: 'arcane_dragon', name: 'Аркана «Золотой Дракон»', rarity: 'arcane', clickPower: 460, value: 850000, soundProfile: 'cosmic',
    perkLabel: 'Каждый 5-й клик — Залп Дракона (x4 G)', perk: { burstEvery: 5, burstMult: 4, burstName: 'ЗАЛП ДРАКОНА!' },
    desc: 'Императорское золото с чешуёй дракона, короной и огненным вихрем.', fxLabel: 'Чешуя дракона + Корона + Пламя',
    swatch: 'linear-gradient(135deg, #fff7ad, #ff9900, #ff2244)',
    rimColor: 0xffd738, faceColor: 0x5c1f00, emblemColor: 0xfff099, edgeColor: 0xff6a00,
    emissive: 0x853200, emissiveIntensity: 0.86, roughness: 0.07, clearcoat: 1.0, bloomStrength: 0.92,
    keyColor: 0xfff6d6, rimLightColor: 0xff7700, accentLightColor: 0xff2a3c, sparkColor: 0xffe46b,
    fx: { pattern: 'dragon', rings: 2, ringColor: 0xffb703, shards: 0xffe066, pulseGlow: true, fresnel: 0xffc83d, crown: 0xffe066, vortex: { color: 0xffb703, style: 'fire' }, shockColor: 0xffd738, auraCss: 'rgba(255, 183, 3, 0.30)' },
  },
  nameless_kobildzhon: {
    id: 'nameless_kobildzhon', name: 'NAMELESS «Кобилджон»', rarity: 'nameless', clickPower: 900, value: 2000000, soundProfile: 'cosmic',
    perkLabel: 'Комбо до x8 + x2 пассивный доход', perk: { maxCombo: 8, autoBonus: 1.0 },
    desc: 'Мифический артефакт Кобилджона: звёздная туманность, корона, молнии и тройные орбиты.', fxLabel: 'Космос + Корона + Молнии + 3 Орбиты',
    swatch: 'linear-gradient(135deg, #fff5a8, #f59e0b, #a855f7, #090a12)',
    rimColor: 0xffe266, faceColor: 0x1b0b38, emblemColor: 0xfff6bd, edgeColor: 0xf59e0b,
    emissive: 0x5c3400, emissiveIntensity: 0.92, roughness: 0.05, clearcoat: 1.0, bloomStrength: 0.98,
    keyColor: 0xfff8dc, rimLightColor: 0xfbbf24, accentLightColor: 0xa855f7, sparkColor: 0xfff099,
    fx: { pattern: 'nameless', rings: 3, ringColor: 0xffe266, shards: 0xc084fc, wireframe: 0xffe266, pulseGlow: true, fresnel: 0xffe266, crown: 0xffe266, lightning: 0xc084fc, vortex: { color: 0xffe266, style: 'helix' }, shockColor: 0xffe266, auraCss: 'rgba(255, 226, 102, 0.30)' },
  },
  // 3 UNIQUE BOSS DIFFICULTY EXCLUSIVE SKINS
  boss_frost_umka: {
    id: 'boss_frost_umka', name: 'СЕВЕРНЫЙ ШПИЦ «УМКА»', rarity: 'boss', clickPower: 550, value: 450000, bossExclusive: 'Уровень 1 (Нормальный)', soundProfile: 'crystal',
    perkLabel: '+25% урон по боссам + Щит (-20% урона)', perk: { bossDmgBonus: 0.25, bossArmor: 0.20 },
    desc: 'Награда за 1-й уровень Босса Умки: арктический кристалл, снежный буран и ледяная корона.', fxLabel: 'Снежный буран + Ледяная корона + Орбита',
    swatch: 'linear-gradient(135deg, #ffffff, #bae6fd, #0284c7)',
    rimColor: 0xe0f7ff, faceColor: 0x0c4a6e, emblemColor: 0xffffff, edgeColor: 0x38bdf8,
    emissive: 0x0f4d78, emissiveIntensity: 0.68, roughness: 0.06, clearcoat: 1.0, bloomStrength: 0.84,
    keyColor: 0xffffff, rimLightColor: 0x7dd3fc, accentLightColor: 0x38bdf8, sparkColor: 0xe0f2fe,
    fx: { pattern: 'crystal', rings: 2, ringColor: 0xbae6fd, shards: 0xffffff, pulseGlow: true, fresnel: 0x7dd3fc, crown: 0xbae6fd, vortex: { color: 0xffffff, style: 'snow' }, shockColor: 0x7dd3fc, auraCss: 'rgba(125, 211, 252, 0.28)' },
  },
  boss_cyber_omega: {
    id: 'boss_cyber_omega', name: 'КИБЕР-ШПИЦ «ОМЕГА»', rarity: 'boss', clickPower: 1100, value: 1100000, bossExclusive: 'Уровень 2 (Хардкор)', soundProfile: 'synth',
    perkLabel: 'Каждый 4-й клик — Омега-Разряд (x4 G)', perk: { burstEvery: 4, burstMult: 4, burstName: 'ОМЕГА-РАЗРЯД!', bossDmgBonus: 0.35 },
    desc: 'Награда за 2-й уровень (Хардкор): квантовая кибер-броня с молниями, сеткой и 3 орбитами.', fxLabel: 'Кибер-плата + Молнии + 3 Орбиты + Корона',
    swatch: 'linear-gradient(135deg, #c084fc, #38bdf8, #1e1b4b)',
    rimColor: 0x9333ea, faceColor: 0x13072e, emblemColor: 0x38bdf8, edgeColor: 0xa855f7,
    emissive: 0x4c0b85, emissiveIntensity: 0.88, roughness: 0.05, clearcoat: 1.0, bloomStrength: 0.94,
    keyColor: 0xf3e8ff, rimLightColor: 0x38bdf8, accentLightColor: 0xa855f7, sparkColor: 0xd8b4fe,
    fx: { pattern: 'circuit', rings: 3, ringColor: 0x38bdf8, shards: 0xc084fc, wireframe: 0x38bdf8, pulseGlow: true, fresnel: 0x38bdf8, crown: 0xc084fc, lightning: 0x38bdf8, vortex: { color: 0xc084fc, style: 'helix' }, shockColor: 0x38bdf8, auraCss: 'rgba(168, 85, 247, 0.30)' },
  },
  hell_rainbow: {
    id: 'hell_rainbow', name: 'АДСКИЙ ПЕРЕЛИВ «БОСС»', rarity: 'hellgod', clickPower: 2200, value: 5000000, bossExclusive: 'Уровень 3 (Кошмар)', soundProfile: 'hell',
    perkLabel: 'АДСКАЯ ТЕМА + Радужный портрет + Комбо x10', perk: { maxCombo: 10, critBonus: 0.25, critMult: 3.5, autoBonus: 1.0, bossDmgBonus: 0.50 },
    desc: 'Высшая награда за 3-й уровень (Адский Кошмар): адские руны, радужный перелив, плазменные молнии, корона и огонь!', fxLabel: 'Адские руны + Радуга + Молнии + Огонь + Корона',
    swatch: 'linear-gradient(135deg, #ff0033, #ff8800, #ffee00, #00ff99, #38bdf8, #d946ef)',
    rimColor: 0xff2244, faceColor: 0x260008, emblemColor: 0xffd700, edgeColor: 0xff3b00,
    emissive: 0x990b1a, emissiveIntensity: 1.0, roughness: 0.04, clearcoat: 1.0, bloomStrength: 1.0,
    keyColor: 0xffd6c2, rimLightColor: 0xff1e38, accentLightColor: 0xff4500, sparkColor: 0xff5522,
    fx: { pattern: 'hell', rings: 3, ringColor: 0xff2a3c, shards: 0xffaa00, wireframe: 0xff4500, pulseGlow: true, rainbowShift: true, hellTheme: true, fresnel: 0xff2a3c, crown: 0xffaa00, lightning: 0xffdd33, vortex: { color: 0xff4500, style: 'fire' }, shockColor: 0xff2a3c, auraCss: 'rgba(255, 34, 58, 0.36)' },
  },
  // 2 EXCLUSIVE BATTLE PASS SKINS
  bp_cyber_samurai: {
    id: 'bp_cyber_samurai', name: 'САМУРАЙ «НЕОН-ПАСС»', rarity: 'epic', clickPower: 140, value: 180000, bpExclusive: 'Батл Пасс • Ур. 8', soundProfile: 'synth',
    perkLabel: '+12% шанс крит-клика + Молнии', perk: { critBonus: 0.12, critMult: 3.2 },
    desc: 'Эксклюзив Батл Пасса (Уровень 8): неоново-бирюзовая кибер-броня с молниями и вихрем.', fxLabel: 'Кибер-плата + Молнии + Неон-вихрь',
    swatch: 'linear-gradient(135deg, #00ffd5, #ff2a85, #140a2b)',
    rimColor: 0x00ffd5, faceColor: 0x0d1c2e, emblemColor: 0xff2a85, edgeColor: 0x00d9ff,
    emissive: 0x005c5c, emissiveIntensity: 0.72, roughness: 0.08, clearcoat: 0.96, bloomStrength: 0.84,
    keyColor: 0xd8fff9, rimLightColor: 0xff2a85, accentLightColor: 0x00ffd5, sparkColor: 0x5effe8,
    fx: { pattern: 'circuit', rings: 2, ringColor: 0x00ffd5, fresnel: 0xff2a85, lightning: 0x00ffd5, vortex: { color: 0xff2a85, style: 'helix' }, shockColor: 0x00ffd5, auraCss: 'rgba(0, 255, 213, 0.28)' },
  },
  bp_void_emperor: {
    id: 'bp_void_emperor', name: 'ПУСТОТА «ИМПЕРАТОР»', rarity: 'nameless', clickPower: 1400, value: 3200000, bpExclusive: 'Батл Пасс • Ур. 15', soundProfile: 'cosmic',
    perkLabel: 'Каждый 4-й клик — Разлом Пустоты (x4.5 G)', perk: { burstEvery: 4, burstMult: 4.5, burstName: 'РАЗЛОМ ПУСТОТЫ!', maxCombo: 9 },
    desc: 'Главная награда Батл Пасса (Уровень 15): космический слиток пустоты с короной, молниями и тройной орбитой.', fxLabel: 'Космос + Корона + Молнии + 3 Орбиты',
    swatch: 'linear-gradient(135deg, #c084fc, #38bdf8, #020617)',
    rimColor: 0xa855f7, faceColor: 0x09041c, emblemColor: 0x38bdf8, edgeColor: 0x7c3aed,
    emissive: 0x3b0764, emissiveIntensity: 0.94, roughness: 0.05, clearcoat: 1.0, bloomStrength: 0.98,
    keyColor: 0xf3e8ff, rimLightColor: 0xc084fc, accentLightColor: 0x38bdf8, sparkColor: 0xc084fc,
    fx: { pattern: 'nameless', rings: 3, ringColor: 0xc084fc, shards: 0x38bdf8, wireframe: 0xa855f7, pulseGlow: true, fresnel: 0xc084fc, crown: 0x38bdf8, lightning: 0xe879f9, vortex: { color: 0xa855f7, style: 'helix' }, shockColor: 0xc084fc, auraCss: 'rgba(168, 85, 247, 0.34)' },
  },
  // ULTRA-SECRET PROMO SKIN (FEDYA — MAX 2 GLOBAL ACTIVATIONS)
  secret_fedya: {
    id: 'secret_fedya', name: 'СЕКРЕТ «ФЕДЯ»', rarity: 'hellgod', clickPower: 1800, value: 4500000, promoExclusive: 'Секретный промокод', soundProfile: 'cosmic',
    perkLabel: 'Каждый 3-й клик — Удар Феди (x5 G) + Комбо x10', perk: { burstEvery: 3, burstMult: 5, burstName: 'УДАР ФЕДИ!', maxCombo: 10, critBonus: 0.22 },
    desc: 'Сверхсекретный лимитированный 3D-слиток (всего 2 копии): радужный перелив, корона, молнии, кристаллы и плазменный вихрь.', fxLabel: 'Лимит 2 шт • Корона + Молнии + Радуга + Вихрь',
    swatch: 'linear-gradient(135deg, #00ffd5, #ffe266, #ff2a85, #7c3aed)',
    rimColor: 0x00ffd5, faceColor: 0x0b0624, emblemColor: 0xffe266, edgeColor: 0xff2a85,
    emissive: 0x2e0b5c, emissiveIntensity: 0.96, roughness: 0.04, clearcoat: 1.0, bloomStrength: 1.0,
    keyColor: 0xffffff, rimLightColor: 0x00ffd5, accentLightColor: 0xff2a85, sparkColor: 0xffe266,
    fx: { pattern: 'prism', rings: 3, ringColor: 0x00ffd5, shards: 0xff2a85, wireframe: 0xffe266, pulseGlow: true, rainbowShift: true, fresnel: 0x00ffd5, crown: 0xffe266, lightning: 0x00ffd5, vortex: { color: 0xff2a85, style: 'helix' }, shockColor: 0x00ffd5, auraCss: 'rgba(0, 255, 213, 0.34)' },
  },
};

// FIXED REALISTIC STANDOFF 2 CASE ODDS (sum = 100%)
export const CASES = [
  {
    id: 'starter',
    name: 'Стартовый кейс',
    subtitle: 'Честные шансы Standoff 2 — собери первые скины и выйди на босса',
    price: 2500,
    accent: '#4b8bff',
    badge: 'СТАРТ',
    pool: [
      { skinId: 'tactical_steel', weight: 42 },
      { skinId: 'venom_emerald', weight: 30 },
      { skinId: 'cyber_cobalt', weight: 18 },
      { skinId: 'neon_amethyst', weight: 7 },
      { skinId: 'crimson_ruby', weight: 2.5 },
      { skinId: 'dragon_glass', weight: 0.5 },
    ],
  },
  {
    id: 'dragon',
    name: 'Кейс Дракона',
    subtitle: 'Охота за Легендарками (17.5% суммарно) и редкой Арканой (0.5%)',
    price: 18000,
    accent: '#38bdf8',
    badge: 'ЛЕГЕНДА',
    pool: [
      { skinId: 'cyber_cobalt', weight: 32 },
      { skinId: 'neon_amethyst', weight: 28 },
      { skinId: 'crimson_ruby', weight: 22 },
      { skinId: 'dragon_glass', weight: 10 },
      { skinId: 'inferno_magma', weight: 5 },
      { skinId: 'platinum_emperor', weight: 2.5 },
      { skinId: 'arcane_prism', weight: 0.5 },
    ],
  },
  {
    id: 'arcane',
    name: 'Аркана Бокс',
    subtitle: 'Гарантированно от Легендарки • 13.5% на Аркану • 0.5% NAMELESS',
    price: 85000,
    accent: '#ff3b5c',
    badge: 'АРКАНА',
    pool: [
      { skinId: 'dragon_glass', weight: 38 },
      { skinId: 'inferno_magma', weight: 28 },
      { skinId: 'platinum_emperor', weight: 20 },
      { skinId: 'arcane_prism', weight: 9 },
      { skinId: 'arcane_dragon', weight: 4.5 },
      { skinId: 'nameless_kobildzhon', weight: 0.5 },
    ],
  },
  {
    id: 'nameless',
    name: 'Кейс Кобилджона',
    subtitle: 'Элитный кейс • 31% на Аркану • 3% на NAMELESS «Кобилджон»',
    price: 350000,
    accent: '#ffe266',
    badge: 'NAMELESS',
    pool: [
      { skinId: 'inferno_magma', weight: 34 },
      { skinId: 'platinum_emperor', weight: 32 },
      { skinId: 'arcane_prism', weight: 19 },
      { skinId: 'arcane_dragon', weight: 12 },
      { skinId: 'nameless_kobildzhon', weight: 3 },
    ],
  },
];

export const CONTRACT_RECIPES = [
  { id: 'rare_to_epic', fromRarity: 'rare', toRarity: 'epic', label: 'Редкий → Эпик', slotFee: 1800, outputs: ['neon_amethyst', 'crimson_ruby'] },
  { id: 'epic_to_legendary', fromRarity: 'epic', toRarity: 'legendary', label: 'Эпик → Легендарный', slotFee: 12000, outputs: ['dragon_glass', 'inferno_magma', 'platinum_emperor'] },
  { id: 'legendary_to_arcane', fromRarity: 'legendary', toRarity: 'arcane', label: 'Легендарный → Аркана', slotFee: 55000, outputs: ['arcane_prism', 'arcane_dragon'] },
  { id: 'arcane_to_nameless', fromRarity: 'arcane', toRarity: 'nameless', label: 'Аркана → NAMELESS', slotFee: 240000, outputs: ['nameless_kobildzhon'] },
];

export const BATTLE_PASS_TIERS = [
  { lvl: 1,  xp: 120,   type: 'gold', amount: 600,    label: '+600 G' },
  { lvl: 2,  xp: 300,   type: 'gold', amount: 1200,   label: '+1 200 G' },
  { lvl: 3,  xp: 550,   type: 'gold', amount: 2200,   label: '+2 200 G' },
  { lvl: 4,  xp: 850,   type: 'gold', amount: 3500,   label: '+3 500 G' },
  { lvl: 5,  xp: 1250,  type: 'gold', amount: 6000,   label: '+6 000 G' },
  { lvl: 6,  xp: 1750,  type: 'gold', amount: 9000,   label: '+9 000 G' },
  { lvl: 7,  xp: 2350,  type: 'gold', amount: 13000,  label: '+13 000 G' },
  { lvl: 8,  xp: 3100,  type: 'skin', skinId: 'bp_cyber_samurai', label: 'Скин: САМУРАЙ «НЕОН-ПАСС»' },
  { lvl: 9,  xp: 4000,  type: 'gold', amount: 20000,  label: '+20 000 G' },
  { lvl: 10, xp: 5100,  type: 'gold', amount: 30000,  label: '+30 000 G' },
  { lvl: 11, xp: 6400,  type: 'gold', amount: 45000,  label: '+45 000 G' },
  { lvl: 12, xp: 7900,  type: 'gold', amount: 65000,  label: '+65 000 G' },
  { lvl: 13, xp: 9600,  type: 'gold', amount: 95000,  label: '+95 000 G' },
  { lvl: 14, xp: 11800, type: 'gold', amount: 140000, label: '+140 000 G' },
  { lvl: 15, xp: 14500, type: 'skin', skinId: 'bp_void_emperor', label: 'Скин: ПУСТОТА «ИМПЕРАТОР»' },
];

export const QUESTS = [
  { id: 'q_clicks_100', title: 'Разогрев пальцев', desc: 'Сделай 100 кликов по 3D Голде', target: 100, getVal: (p) => p.clicks || 0, rewardGold: 800, rewardXp: 160 },
  { id: 'q_cases_3', title: 'Открыватель кейсов', desc: 'Открой 3 любых кейса', target: 3, getVal: (p) => p.casesOpened || 0, rewardGold: 2200, rewardXp: 280 },
  { id: 'q_games_3', title: 'Азартный игрок', desc: 'Выиграй 3 раза в Мини-играх (Краш/Мины/Колесо)', target: 3, getVal: (p) => p.gamesWon || 0, rewardGold: 3500, rewardXp: 360 },
  { id: 'q_contract_1', title: 'Первый контракт', desc: 'Выполни 1 Контракт обмена скинов', target: 1, getVal: (p) => p.contractsDone || 0, rewardGold: 6000, rewardXp: 480 },
  { id: 'q_upg_2', title: 'Мастер Апгрейда', desc: 'Выиграй 2 раза в Апгрейдере скинов', target: 2, getVal: (p) => p.upgradesWon || 0, rewardGold: 9000, rewardXp: 600 },
  { id: 'q_boss_1', title: 'Победитель Умки', desc: 'Победи Босса Умку на любом уровне сложности', target: 1, getVal: (p) => (p.bossCleared || []).length, rewardGold: 14000, rewardXp: 900 },
];

export const ACHIEVEMENTS = [
  { id: 'ach_first_click', icon: '⚡', title: 'Первая Голда', desc: 'Сделай 50 кликов по 3D-слитку', check: (p) => (p.clicks || 0) >= 50, rewardGold: 500, rewardXp: 120 },
  { id: 'ach_collector_5', icon: '🎨', title: 'Коллекционер', desc: 'Открой 5 разных скинов', check: (p) => (p.ownedSkins || []).length >= 5, rewardGold: 4500, rewardXp: 360 },
  { id: 'ach_rich_100k', icon: '💰', title: 'Сотня тысяч', desc: 'Заработай 100 000 G за всё время', check: (p) => (p.totalEarned || 0) >= 100000, rewardGold: 8000, rewardXp: 550 },
  { id: 'ach_million', icon: '👑', title: 'Миллионер SO2', desc: 'Заработай 1 000 000 G за всё время', check: (p) => (p.totalEarned || 0) >= 1000000, rewardGold: 50000, rewardXp: 1200 },
  { id: 'ach_crash_3x', icon: '🚀', title: 'Стальные нервы', desc: 'Забери в Краше множитель 3.0x или выше', check: (p) => (p.maxCrashWin || 0) >= 3, rewardGold: 6000, rewardXp: 420 },
  { id: 'ach_games_10', icon: '🎰', title: 'Король Мини-игр', desc: 'Победи 10 раз в Мини-играх', check: (p) => (p.gamesWon || 0) >= 10, rewardGold: 12000, rewardXp: 750 },
  { id: 'ach_contracts_3', icon: '📜', title: 'Алхимик Контрактов', desc: 'Выполни 3 Контракта обмена', check: (p) => (p.contractsDone || 0) >= 3, rewardGold: 18000, rewardXp: 850 },
  { id: 'ach_boss_all', icon: '🔥', title: 'Повелитель Кошмара', desc: 'Победи Босса Умку на всех 3 уровнях', check: (p) => (p.bossCleared || []).length >= 3, rewardGold: 75000, rewardXp: 2000 },
  { id: 'ach_prestige_1', icon: '⭐', title: 'Перерождение', desc: 'Достигни Престижа I', check: (p) => (p.prestige || 0) >= 1, rewardGold: 20000, rewardXp: 1100 },
  { id: 'ach_skins_12', icon: '💎', title: 'Легенда Инвентаря', desc: 'Собери 12 скинов в коллекции', check: (p) => (p.ownedSkins || []).length >= 12, rewardGold: 95000, rewardXp: 2200 },
];

export function getPrestigeMultiplier(prog) {
  return 1 + (prog.prestige || 0) * 0.5;
}

export function getPrestigeCost(prestigeLevel = 0) {
  return Math.round(250000 * Math.pow(2.4, prestigeLevel));
}

export function getBattlePassLevel(xp = 0) {
  let lvl = 0;
  for (const t of BATTLE_PASS_TIERS) {
    if (xp >= t.xp) lvl = t.lvl;
  }
  return lvl;
}

export function formatNum(n) {
  return Math.floor(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function getEffectiveClickPower(prog) {
  const sk = SKINS[prog.equippedSkin] || SKINS.classic;
  const lvl = prog.upgrades?.clickMult || 0;
  return Math.round(sk.clickPower * (1 + lvl * 0.15) * getPrestigeMultiplier(prog));
}

export function getEffectivePassivePerSec(prog) {
  const lvl = prog.upgrades?.autoMiner || 0;
  if (lvl <= 0) return 0;
  const sk = SKINS[prog.equippedSkin] || SKINS.classic;
  return Math.round(getEffectiveClickPower(prog) * (lvl * 0.08) * (1 + (sk.perk?.autoBonus || 0)));
}

export function getEffectiveCritChance(prog) {
  const sk = SKINS[prog.equippedSkin] || SKINS.classic;
  const lvl = prog.upgrades?.critChance || 0;
  return Math.min(0.75, 0.03 + lvl * 0.03 + (sk.perk?.critBonus || 0) + (prog.prestige || 0) * 0.02);
}

export function getUpgraderBonusChance(prog) {
  const sk = SKINS[prog.equippedSkin] || SKINS.classic;
  const lvl = prog.upgrades?.upgraderLuck || 0;
  return lvl * 1.5 + (sk.perk?.upgraderLuckBonus || 0) + (prog.prestige || 0) * 3.0;
}

export function loadProgress() {
  const defaults = {
    nickname: 'КОБИЛДЖОН',
    balance: 250,
    totalEarned: 250,
    clicks: 0,
    casesOpened: 0,
    upgradesWon: 0,
    ownedSkins: ['classic'],
    equippedSkin: 'classic',
    bossCleared: [],
    upgrades: { clickMult: 0, critChance: 0, autoMiner: 0, upgraderLuck: 0 },
    xp: 0,
    prestige: 0,
    passClaimed: [],
    questClaimed: [],
    achClaimed: [],
    gamesPlayed: 0,
    gamesWon: 0,
    contractsDone: 0,
    maxCrashWin: 0,
    usedPromos: [],
  };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaults;
    const p = JSON.parse(raw);
    const owned = Array.isArray(p.ownedSkins) ? p.ownedSkins.filter((id) => Boolean(SKINS[id])) : ['classic'];
    if (!owned.includes('classic')) owned.unshift('classic');
    const equipped = SKINS[p.equippedSkin] && owned.includes(p.equippedSkin) ? p.equippedSkin : 'classic';
    return {
      nickname: typeof p.nickname === 'string' && p.nickname.trim() ? p.nickname.trim().slice(0, 20) : defaults.nickname,
      balance: typeof p.balance === 'number' && !Number.isNaN(p.balance) ? p.balance : defaults.balance,
      totalEarned: typeof p.totalEarned === 'number' ? p.totalEarned : defaults.totalEarned,
      clicks: typeof p.clicks === 'number' ? p.clicks : 0,
      casesOpened: typeof p.casesOpened === 'number' ? p.casesOpened : 0,
      upgradesWon: typeof p.upgradesWon === 'number' ? p.upgradesWon : 0,
      ownedSkins: owned,
      equippedSkin: equipped,
      bossCleared: Array.isArray(p.bossCleared) ? p.bossCleared : [],
      upgrades: {
        clickMult: p.upgrades?.clickMult || 0,
        critChance: p.upgrades?.critChance || 0,
        autoMiner: p.upgrades?.autoMiner || 0,
        upgraderLuck: p.upgrades?.upgraderLuck || 0,
      },
      xp: typeof p.xp === 'number' ? p.xp : 0,
      prestige: typeof p.prestige === 'number' ? p.prestige : 0,
      passClaimed: Array.isArray(p.passClaimed) ? p.passClaimed : [],
      questClaimed: Array.isArray(p.questClaimed) ? p.questClaimed : [],
      achClaimed: Array.isArray(p.achClaimed) ? p.achClaimed : [],
      gamesPlayed: typeof p.gamesPlayed === 'number' ? p.gamesPlayed : 0,
      gamesWon: typeof p.gamesWon === 'number' ? p.gamesWon : 0,
      contractsDone: typeof p.contractsDone === 'number' ? p.contractsDone : 0,
      maxCrashWin: typeof p.maxCrashWin === 'number' ? p.maxCrashWin : 0,
      usedPromos: Array.isArray(p.usedPromos) ? p.usedPromos : [],
    };
  } catch {
    return defaults;
  }
}

export function saveProgress(prog) {
  try {
    const payload = {
      nickname: prog.nickname || 'КОБИЛДЖОН',
      balance: Math.floor(prog.balance),
      totalEarned: Math.floor(prog.totalEarned || 0),
      clicks: prog.clicks || 0,
      casesOpened: prog.casesOpened || 0,
      upgradesWon: prog.upgradesWon || 0,
      ownedSkins: prog.ownedSkins,
      equippedSkin: prog.equippedSkin,
      bossCleared: prog.bossCleared || [],
      upgrades: prog.upgrades,
      xp: Math.floor(prog.xp || 0),
      prestige: prog.prestige || 0,
      passClaimed: prog.passClaimed || [],
      questClaimed: prog.questClaimed || [],
      achClaimed: prog.achClaimed || [],
      gamesPlayed: prog.gamesPlayed || 0,
      gamesWon: prog.gamesWon || 0,
      contractsDone: prog.contractsDone || 0,
      maxCrashWin: prog.maxCrashWin || 0,
      usedPromos: prog.usedPromos || [],
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('kobildzhon-save', { detail: payload }));
    }
  } catch {
    // ignore
  }
}

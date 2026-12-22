// Core configuration, kart roster, physics tuning, and item definitions for Solaris Drift.

export const CANVAS_WIDTH = 1280;
export const CANVAS_HEIGHT = 720;
export const TOTAL_LAPS = 3;

export const PHYSICS = {
  maxSpeed: 76,
  boostMaxSpeed: 112,
  accel: 46,
  brakeDecel: 68,
  coastDecel: 22,
  offroadDrag: 0.56,
  offroadMaxSpeed: 38,
  steerRate: 2.35,
  driftSteerBase: 1.55,
  driftSteerBonus: 1.15,
  driftMinSpeed: 28,
  driftStage1Time: 0.68,
  driftStage2Time: 1.55,
  miniTurboDuration: 0.95,
  miniTurboBonus: 24,
  superTurboDuration: 1.55,
  superTurboBonus: 36,
  padBoostDuration: 1.15,
  padBoostBonus: 32,
  spinDuration: 0.95,
  kartRadius: 2.1,
  wallPushMargin: 3.8,
};

export const RACERS = [
  { id: 'sol',  name: 'SOL',  tag: 'YOU', body: '#ff4d2e', accent: '#ffd166', helmet: '#ffffff', visor: '#0ea5e9', skill: 1.00, isPlayer: true },
  { id: 'kai',  name: 'KAI',  tag: 'AI',  body: '#1e90ff', accent: '#e0f2fe', helmet: '#38bdf8', visor: '#0f172a', skill: 0.985, isPlayer: false },
  { id: 'zara', name: 'ZARA', tag: 'AI',  body: '#16c768', accent: '#d9f99d', helmet: '#fef08a', visor: '#064e3b', skill: 0.965, isPlayer: false },
  { id: 'rex',  name: 'REX',  tag: 'AI',  body: '#f59e0b', accent: '#1e293b', helmet: '#fb923c', visor: '#1e1b4b', skill: 0.945, isPlayer: false },
  { id: 'nova', name: 'NOVA', tag: 'AI',  body: '#9333ea', accent: '#67e8f9', helmet: '#e9d5ff', visor: '#312e81', skill: 0.925, isPlayer: false },
  { id: 'mira', name: 'MIRA', tag: 'AI',  body: '#ec4899', accent: '#fde68a', helmet: '#fce7f3', visor: '#4c1d95', skill: 0.905, isPlayer: false },
];

export const ITEM_TYPES = {
  BOOST: {
    id: 'BOOST',
    name: 'SOLAR BOOST',
    short: 'BOOST',
    color: '#ff9f1c',
    glow: '#ffe066',
    desc: 'Flame surge that powers through off-road shortcuts',
  },
  BOLT: {
    id: 'BOLT',
    name: 'PULSE BOLT',
    short: 'BOLT',
    color: '#00d4ff',
    glow: '#bae6fd',
    desc: 'Homing plasma orb that spins out the kart ahead',
  },
  MINE: {
    id: 'MINE',
    name: 'STARLIGHT MINE',
    short: 'MINE',
    color: '#f43f5e',
    glow: '#fda4af',
    desc: 'Drops a pulsing hazard pod behind your kart',
  },
  SHIELD: {
    id: 'SHIELD',
    name: 'AEGIS DOME',
    short: 'SHIELD',
    color: '#34d399',
    glow: '#a7f3d0',
    desc: 'Deflects bolts and mines for 5.5 seconds',
  },
  SURGE: {
    id: 'SURGE',
    name: 'TEMPEST SURGE',
    short: 'SURGE',
    color: '#c084fc',
    glow: '#f5d0fe',
    desc: 'Comeback shockwave that jolts leaders and boosts you',
  },
};

export const ITEM_LIST = Object.values(ITEM_TYPES);

export function formatRaceTime(seconds) {
  const clamped = Math.max(0, seconds);
  const mins = Math.floor(clamped / 60);
  const secs = Math.floor(clamped % 60);
  const ms = Math.floor((clamped % 1) * 100);
  return `${mins}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
}

export function ordinalSuffix(rank) {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

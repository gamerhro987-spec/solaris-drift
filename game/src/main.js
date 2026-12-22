// Solaris Drift main entry point: game loop, race state machine, and module wiring.

import { computeAiControls } from './ai.js';
import { createAudioEngine } from './audio.js';
import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';
import { renderFinishOverlay, renderRaceHud, renderTitleOverlay } from './hud.js';
import { createInputController } from './input.js';
import { stepItemBoxes, stepWorldItems, useKartItem } from './items.js';
import {
  createGridKarts,
  resolveKartCollisions,
  stepKartPhysics,
  stepParticlesAndSkids,
  updateRaceStandings,
} from './physics.js';
import { createCameraState, renderWorld, updateCamera } from './renderer.js';
import { parseShotQuery, setupShotScene } from './shots.js';
import { TRACKS } from './tracks.js';

const canvas = document.getElementById('race-canvas');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('ui-overlay');

canvas.width = CANVAS_WIDTH;
canvas.height = CANVAS_HEIGHT;

const input = createInputController();
const audio = createAudioEngine();

const state = {
  selectedTrackIndex: 0,
  track: TRACKS[0],
  phase: 'title', // title | countdown | racing | finish
  karts: [],
  worldItems: [],
  particles: [],
  skidMarks: [],
  cam: null,
  time: 0,
  raceTime: 0,
  countdownValue: 3.2,
  lastCountdownTick: 4,
  bannerText: '',
  bannerTimer: 0,
  muted: false,
  shotMode: parseShotQuery(),
};

function resetTrackItems(track) {
  for (const box of track.itemBoxes) {
    box.respawn = 0;
  }
}

function showBanner(text, duration = 1.4) {
  state.bannerText = text;
  state.bannerTimer = duration;
}

function enterTitleScreen() {
  state.phase = 'title';
  state.track = TRACKS[state.selectedTrackIndex];
  resetTrackItems(state.track);
  state.karts = createGridKarts(state.track);
  state.worldItems.length = 0;
  state.particles.length = 0;
  state.skidMarks.length = 0;
  state.cam = createCameraState(state.karts[0]);
  renderTitleOverlay(
    overlay,
    state.selectedTrackIndex,
    (idx) => {
      state.selectedTrackIndex = idx;
      enterTitleScreen();
    },
    () => startRace()
  );
}

function startRace() {
  audio.unlock();
  overlay.innerHTML = '';
  state.track = TRACKS[state.selectedTrackIndex];
  resetTrackItems(state.track);
  state.karts = createGridKarts(state.track);
  state.worldItems.length = 0;
  state.particles.length = 0;
  state.skidMarks.length = 0;
  state.phase = 'countdown';
  state.raceTime = 0;
  state.countdownValue = 3.0;
  state.lastCountdownTick = 4;
  state.bannerText = '';
  state.bannerTimer = 0;
  state.cam = createCameraState(state.karts[0]);
}

function enterFinishScreen() {
  state.phase = 'finish';
  const standings = updateRaceStandings(state.karts);
  renderFinishOverlay(
    overlay,
    state.track,
    standings,
    () => startRace(),
    () => {
      state.selectedTrackIndex = (state.selectedTrackIndex + 1) % TRACKS.length;
      startRace();
    },
    () => enterTitleScreen()
  );
}

// Allow clicking the canvas during race to fire held item
canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (state.phase === 'racing') {
    input.triggerItemUse();
  }
});

function stepSimulation(dt) {
  state.time += dt;
  if (state.bannerTimer > 0) {
    state.bannerTimer = Math.max(0, state.bannerTimer - dt);
  }

  const controls = input.getControls();
  if (controls.toggleMute) {
    state.muted = audio.toggleMute();
  }
  if (controls.quickRestart && (state.phase === 'racing' || state.phase === 'finish')) {
    startRace();
    input.consumePresses();
    return;
  }

  if (state.phase === 'title') {
    // Live attract-mode race behind the title card
    for (const kart of state.karts) {
      const aiCtrl = computeAiControls(kart, state.track, state.karts, state.worldItems, state.particles, dt, null);
      stepKartPhysics(kart, aiCtrl, state.track, state.time, dt, state.particles, state.skidMarks, null);
    }
    resolveKartCollisions(state.karts);
    stepParticlesAndSkids(state.particles, state.skidMarks, dt);
    updateCamera(state.cam, state.karts[0], dt, 'race');
    audio.updateContinuous(0, false, 0, false, dt);
    input.consumePresses();
    return;
  }

  if (state.phase === 'countdown') {
    state.countdownValue -= dt;
    const tick = Math.ceil(state.countdownValue);
    if (tick < state.lastCountdownTick && tick >= 0) {
      state.lastCountdownTick = tick;
      audio.playCountdown(tick === 0);
    }
    if (state.countdownValue <= 0) {
      state.phase = 'racing';
      showBanner('GO! DRIFT FOR TURBO!', 1.6);
    }
    updateCamera(state.cam, state.karts[0], dt, 'grid');
    audio.updateContinuous(0.12, false, 0, true, dt);
    input.consumePresses();
    return;
  }

  if (state.phase === 'racing' || state.phase === 'finish') {
    if (state.phase === 'racing') {
      state.raceTime += dt;
    }

    const player = state.karts[0];
    if (state.phase === 'racing' && controls.useItem) {
      const res = useKartItem(player, state.karts, state.worldItems, state.particles, audio);
      if (res?.banner) showBanner(res.banner, 1.3);
    }

    for (const kart of state.karts) {
      const prevLap = kart.lap;
      const kartCtrl =
        kart.isPlayer && state.phase === 'racing'
          ? controls
          : computeAiControls(kart, state.track, state.karts, state.worldItems, state.particles, dt, audio);
      stepKartPhysics(kart, kartCtrl, state.track, state.raceTime, dt, state.particles, state.skidMarks, audio);
      if (kart.isPlayer && kart.lap > prevLap) {
        showBanner(kart.lap === 3 ? 'FINAL LAP!' : `LAP ${kart.lap} / 3`, 1.8);
      }
      if (kart.isPlayer && kart.boostTime > 0 && kart.boostLabel && state.bannerTimer <= 0.1) {
        showBanner(kart.boostLabel, 0.85);
      }
    }

    resolveKartCollisions(state.karts);
    stepItemBoxes(state.track, state.karts, dt, audio);
    stepWorldItems(state.worldItems, state.karts, dt, state.particles, audio);
    stepParticlesAndSkids(state.particles, state.skidMarks, dt);
    updateRaceStandings(state.karts);
    updateCamera(state.cam, player, dt, 'race');

    audio.updateContinuous(
      Math.abs(player.speed) / 76,
      player.driftDir !== 0,
      player.driftStage,
      state.phase === 'racing',
      dt
    );

    if (state.phase === 'racing' && player.finished) {
      // Assign realistic finish times to remaining AI karts based on their distance gap
      for (const k of state.karts) {
        if (!k.finished) {
          const gapSegs = Math.max(1, player.totalProgress - k.totalProgress);
          k.finishTime = player.finishTime + gapSegs * 0.14;
          k.finished = true;
        }
      }
      enterFinishScreen();
    }
  }

  input.consumePresses();
}

function renderFrame() {
  renderWorld(ctx, state);
  renderRaceHud(ctx, state);
}

// Initialize either deterministic screenshot mode or interactive title screen
if (state.shotMode) {
  setupShotScene(state.shotMode, state);
  if (state.shotMode === 'start') {
    renderTitleOverlay(overlay, state.selectedTrackIndex, () => {}, () => {});
  } else if (state.shotMode === 'finish') {
    renderFinishOverlay(overlay, state.track, state.karts, () => {}, () => {}, () => {});
  }
  renderFrame();
} else {
  enterTitleScreen();
  let lastTs = performance.now();
  function loop(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    stepSimulation(dt);
    renderFrame();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}

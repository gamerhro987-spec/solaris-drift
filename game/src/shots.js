// Deterministic ?shot=start|grid|drift|finish scene setups for browser screenshot capture.
// Each shot configures real game state and renders through the exact same renderer & HUD.

import { ITEM_TYPES, TOTAL_LAPS } from './config.js';
import { createGridKarts, spawnDriftSparks, updateRaceStandings } from './physics.js';
import { createCameraState } from './renderer.js';

export function parseShotQuery() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot === 'start' || shot === 'grid' || shot === 'drift' || shot === 'finish') {
    return shot;
  }
  return null;
}

export function setupShotScene(shot, state) {
  const track = state.track;
  const segs = track.segments;
  const n = segs.length;

  state.worldItems.length = 0;
  state.particles.length = 0;
  state.skidMarks.length = 0;

  if (shot === 'start') {
    state.phase = 'title';
    state.karts = createGridKarts(track);
    state.time = 2.4;
    // Place karts actively racing into the first sunlit coastal bend for the live title backdrop
    state.karts.forEach((k, idx) => {
      const segIdx = (14 + idx * 4) % n;
      const seg = segs[segIdx];
      const lat = (idx % 2 === 0 ? -1 : 1) * 3.2;
      k.x = seg.x + seg.nx * lat;
      k.z = seg.z + seg.nz * lat;
      k.y = seg.y;
      k.heading = Math.atan2(seg.tx, seg.tz);
      k.speed = 68;
      k.segIndex = segIdx;
      k.boostTime = idx === 0 ? 0.9 : 0;
      k.boostBonus = idx === 0 ? 30 : 0;
    });
    const focus = state.karts[0];
    state.cam = createCameraState(focus);
    state.cam.x = focus.x - Math.sin(focus.heading) * 15;
    state.cam.z = focus.z - Math.cos(focus.heading) * 15;
    state.cam.y = focus.y + 6.8;
    state.cam.yaw = focus.heading;
    return;
  }

  if (shot === 'grid') {
    state.phase = 'countdown';
    state.countdownValue = 1.6;
    state.raceTime = 0;
    state.karts = createGridKarts(track);
    state.time = 1.2;
    // Slight lateral stagger so all 6 karts (SOL, KAI, ZARA, REX, NOVA, MIRA) read clearly!
    const gridOffsets = [-4.6, 4.6, -3.2, 3.2, -4.4, 4.4];
    state.karts.forEach((k, idx) => {
      const seg = segs[k.segIndex];
      k.x = seg.x + seg.nx * gridOffsets[idx];
      k.z = seg.z + seg.nz * gridOffsets[idx];
    });
    const backRowSeg = segs[(n - 15) % n];
    const startSeg = segs[0];
    const yaw = Math.atan2(startSeg.x - backRowSeg.x, startSeg.z - backRowSeg.z);
    state.cam = {
      x: backRowSeg.x - Math.sin(yaw) * 14.5,
      y: backRowSeg.y + 8.6,
      z: backRowSeg.z - Math.cos(yaw) * 14.5,
      yaw,
      pitch: 0.28,
      fov: 680,
    };
    return;
  }

  if (shot === 'drift') {
    state.phase = 'racing';
    state.raceTime = 54.68;
    state.time = 54.68;
    state.karts = createGridKarts(track);
    state.bannerText = 'STAGE 2 SUPER TURBO READY!';
    state.bannerTimer = 1.2;

    // Place player right before the sweeping coastal bend with boost pad and ? item boxes ahead
    const playerSegIdx = 72;
    const pSeg = segs[playerSegIdx];
    const player = state.karts[0];
    player.x = pSeg.x - pSeg.nx * 2.2;
    player.z = pSeg.z - pSeg.nz * 2.2;
    player.y = pSeg.y;
    player.heading = Math.atan2(pSeg.tx, pSeg.tz);
    player.visualYawOffset = 0.42;
    player.speed = 74;
    player.driftDir = 1;
    player.driftTime = 1.72;
    player.driftStage = 2;
    player.lap = 2;
    player.checkpointMask = 2;
    player.segIndex = playerSegIdx;
    player.totalProgress = n + playerSegIdx;
    player.item = ITEM_TYPES.BOLT.id;

    // Emit vivid gold-orange Stage 2 drift sparks and tire skid marks
    for (let s = 0; s < 14; s++) {
      spawnDriftSparks(state.particles, player, 2);
    }
    for (let t = 1; t <= 12; t++) {
      const prevSeg = segs[(playerSegIdx - t + n) % n];
      state.skidMarks.push({ x: prevSeg.x - prevSeg.nx * 3.1, z: prevSeg.z - prevSeg.nz * 3.1, y: prevSeg.y + 0.04, life: 2.5 });
      state.skidMarks.push({ x: prevSeg.x - prevSeg.nx * 1.1, z: prevSeg.z - prevSeg.nz * 1.1, y: prevSeg.y + 0.04, life: 2.5 });
    }

    // Place rivals ahead and close behind so the race pack looks super lively
    const rivalOffsets = [
      { segOff: 7, lat: 3.1, lap: 2, boost: true },
      { segOff: 14, lat: -2.8, lap: 2, boost: false },
      { segOff: -5, lat: 4.0, lap: 2, boost: false },
      { segOff: -13, lat: -3.2, lap: 2, boost: false },
      { segOff: -22, lat: 1.5, lap: 2, boost: false },
    ];
    rivalOffsets.forEach((cfg, idx) => {
      const k = state.karts[idx + 1];
      const si = (playerSegIdx + cfg.segOff + n) % n;
      const sg = segs[si];
      k.x = sg.x + sg.nx * cfg.lat;
      k.z = sg.z + sg.nz * cfg.lat;
      k.y = sg.y;
      k.heading = Math.atan2(sg.tx, sg.tz);
      k.speed = 70;
      k.lap = cfg.lap;
      k.segIndex = si;
      k.totalProgress = (cfg.lap - 1) * n + si;
      if (cfg.boost) {
        k.boostTime = 0.8;
        k.boostBonus = 30;
      }
    });

    // Put a visible homing Pulse Bolt streaking toward KAI ahead!
    const boltSeg = segs[(playerSegIdx + 4) % n];
    state.worldItems.push({
      kind: 'BOLT',
      ownerId: 'sol',
      targetId: 'kai',
      x: boltSeg.x + boltSeg.nx * 1.5,
      z: boltSeg.z + boltSeg.nz * 1.5,
      y: boltSeg.y + 1.0,
      vx: 0,
      vz: 0,
      life: 4,
      pulse: 2,
    });

    // Make sure item boxes near seg 92 are visible ahead
    updateRaceStandings(state.karts);

    state.cam = createCameraState(player);
    state.cam.x = player.x - Math.sin(player.heading) * 13.8;
    state.cam.z = player.z - Math.cos(player.heading) * 13.8;
    state.cam.y = player.y + 6.0;
    state.cam.yaw = player.heading;
    state.cam.fov = 715;
    return;
  }

  if (shot === 'finish') {
    state.phase = 'finish';
    state.raceTime = 87.42;
    state.time = 87.42;
    state.karts = createGridKarts(track);

    const finishTimes = [87.42, 88.95, 90.18, 91.64, 93.02, 94.88];
    const bestLaps = [28.14, 28.76, 29.11, 29.55, 30.08, 30.64];
    state.karts.forEach((k, idx) => {
      const si = (3 - idx * 3 + n) % n;
      const seg = segs[si];
      const lat = (idx % 2 === 0 ? -1 : 1) * 2.8;
      k.x = seg.x + seg.nx * lat;
      k.z = seg.z + seg.nz * lat;
      k.y = seg.y;
      k.heading = Math.atan2(seg.tx, seg.tz);
      k.lap = TOTAL_LAPS;
      k.finished = true;
      k.finishTime = finishTimes[idx];
      k.bestLap = bestLaps[idx];
      k.rank = idx + 1;
      k.boostTime = idx === 0 ? 1.2 : 0;
      k.boostBonus = idx === 0 ? 36 : 0;
      k.speed = idx === 0 ? 84 : 72;
    });

    const winner = state.karts[0];
    state.cam = createCameraState(winner);
    state.cam.x = winner.x - Math.sin(winner.heading) * 15;
    state.cam.z = winner.z - Math.cos(winner.heading) * 15;
    state.cam.y = winner.y + 6.5;
    state.cam.yaw = winner.heading;
  }
}

// Kart state initialization, 2-stage drift-turbo physics, surface/shortcut handling,
// boost pads, kart collisions, and single-spinout hit response.

import { PHYSICS, RACERS, TOTAL_LAPS } from './config.js';
import { findNearestSegment, isOnShortcut } from './tracks.js';

export function createGridKarts(track) {
  const segCount = track.segments.length;
  // Place 6 karts in a clean 2x3 staggered starting grid just behind the start line
  return RACERS.map((racer, idx) => {
    const row = Math.floor(idx / 2); // 0, 1, 2
    const col = idx % 2 === 0 ? -1 : 1;
    const segIdx = (segCount - 4 - row * 4) % segCount;
    const seg = track.segments[segIdx];
    const lateral = col * 3.8;
    const heading = Math.atan2(seg.tx, seg.tz);

    return {
      ...racer,
      index: idx,
      x: seg.x + seg.nx * lateral,
      z: seg.z + seg.nz * lateral,
      y: seg.y,
      heading,
      visualYawOffset: 0,
      speed: 0,
      steerInput: 0,
      driftDir: 0, // -1 left, 0 none, +1 right
      driftTime: 0,
      driftStage: 0, // 0 none, 1 cyan mini-turbo, 2 gold super-turbo
      boostTime: 0,
      boostBonus: 0,
      boostLabel: '',
      spinTime: 0,
      spinAngle: 0,
      shieldTime: 0,
      hopHeight: 0,
      hopVel: 0,
      offroad: false,
      onShortcut: false,
      segIndex: segIdx,
      prevSegIndex: segIdx,
      lap: 1,
      checkpointMask: 0,
      totalProgress: -row * 4 - (col > 0 ? 1 : 0),
      rank: idx + 1,
      item: null,
      rouletteTime: 0,
      pendingItem: null,
      lapStartTime: 0,
      lapTimes: [],
      bestLap: Infinity,
      finished: false,
      finishTime: 0,
      aiLaneOffset: (idx - 2.5) * 1.6,
      aiItemCooldown: 2.5 + idx * 0.6,
      wheelPhase: 0,
    };
  });
}

export function triggerSingleSpinout(kart, audio) {
  if (kart.shieldTime > 0) {
    // Shield absorbs hit and flashes off
    kart.shieldTime = 0;
    return false;
  }
  if (kart.spinTime > 0) {
    // Already spinning: hits spin you exactly once
    return false;
  }
  kart.spinTime = PHYSICS.spinDuration;
  kart.spinAngle = 0;
  kart.driftDir = 0;
  kart.driftTime = 0;
  kart.driftStage = 0;
  kart.boostTime = 0;
  kart.speed *= 0.42;
  if (kart.isPlayer && audio) {
    audio.playSpinout();
  }
  return true;
}

export function applyKartBoost(kart, duration, bonus, label, audio) {
  kart.boostTime = Math.max(kart.boostTime, duration);
  kart.boostBonus = Math.max(kart.boostBonus, bonus);
  kart.boostLabel = label;
  kart.speed = Math.max(kart.speed, PHYSICS.maxSpeed + bonus * 0.85);
  if (kart.isPlayer && audio) {
    audio.playBoost(bonus >= PHYSICS.superTurboBonus);
  }
}

export function stepKartPhysics(kart, controls, track, raceTime, dt, particles, skidMarks, audio) {
  // Timers
  if (kart.shieldTime > 0) kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  if (kart.boostTime > 0) {
    kart.boostTime = Math.max(0, kart.boostTime - dt);
    if (kart.boostTime === 0) {
      kart.boostBonus = 0;
      kart.boostLabel = '';
    }
  }

  // Hop arc (visual pop when initiating drift)
  if (kart.hopHeight > 0 || kart.hopVel !== 0) {
    kart.hopHeight += kart.hopVel * dt;
    kart.hopVel -= 26 * dt;
    if (kart.hopHeight <= 0) {
      kart.hopHeight = 0;
      kart.hopVel = 0;
    }
  }

  // Single 360-degree spinout when hit
  if (kart.spinTime > 0) {
    kart.spinTime = Math.max(0, kart.spinTime - dt);
    const progress = 1 - kart.spinTime / PHYSICS.spinDuration;
    kart.spinAngle = progress * Math.PI * 2;
    kart.speed = Math.max(8, kart.speed - 30 * dt);
  } else {
    kart.spinAngle = 0;
  }

  // Locate track segment and surface
  const nearest = findNearestSegment(track, kart.x, kart.z, kart.segIndex);
  const seg = nearest.seg;
  const halfRoad = track.roadWidth * 0.5;
  const shortcutActive = isOnShortcut(track, kart.x, kart.z);
  kart.onShortcut = shortcutActive;
  kart.offroad = !shortcutActive && nearest.dist > halfRoad + 1.1;

  // Drift state machine (2-stage drift-turbo)
  const canDrift = kart.spinTime <= 0 && kart.speed >= PHYSICS.driftMinSpeed && !kart.offroad;
  if (controls.drift && canDrift) {
    if (kart.driftDir === 0 && Math.abs(controls.steer) > 0.15) {
      kart.driftDir = controls.steer > 0 ? 1 : -1;
      kart.driftTime = 0;
      kart.driftStage = 0;
      kart.hopVel = 6.2;
    }
  } else if (kart.driftDir !== 0) {
    // Release drift -> award Mini-Turbo or Super-Turbo!
    if (kart.driftStage === 2) {
      applyKartBoost(kart, PHYSICS.superTurboDuration, PHYSICS.superTurboBonus, 'SUPER TURBO!', audio);
      spawnBoostBurst(particles, kart, '#fbbf24', 18);
    } else if (kart.driftStage === 1) {
      applyKartBoost(kart, PHYSICS.miniTurboDuration, PHYSICS.miniTurboBonus, 'MINI TURBO!', audio);
      spawnBoostBurst(particles, kart, '#38bdf8', 12);
    }
    kart.driftDir = 0;
    kart.driftTime = 0;
    kart.driftStage = 0;
  }

  // Update drift charge & sparks
  if (kart.driftDir !== 0) {
    const intoTurnBonus = controls.steer * kart.driftDir > 0 ? 1.25 : 0.85;
    kart.driftTime += dt * intoTurnBonus;
    const prevStage = kart.driftStage;
    if (kart.driftTime >= PHYSICS.driftStage2Time) {
      kart.driftStage = 2;
    } else if (kart.driftTime >= PHYSICS.driftStage1Time) {
      kart.driftStage = 1;
    }
    if (kart.driftStage > prevStage && kart.isPlayer && audio) {
      audio.playDriftStage(kart.driftStage);
    }
    // Emit sparks from rear wheels
    spawnDriftSparks(particles, kart, kart.driftStage);
    // Record dark skid marks on road
    if (skidMarks) {
      const sinH = Math.sin(kart.heading);
      const cosH = Math.cos(kart.heading);
      const rx = cosH * 1.1;
      const rz = -sinH * 1.1;
      skidMarks.push({
        x: kart.x - sinH * 1.5 - rx,
        z: kart.z - cosH * 1.5 - rz,
        y: kart.y + 0.04,
        life: 3.0,
      });
      skidMarks.push({
        x: kart.x - sinH * 1.5 + rx,
        z: kart.z - cosH * 1.5 + rz,
        y: kart.y + 0.04,
        life: 3.0,
      });
      if (skidMarks.length > 280) skidMarks.splice(0, 2);
    }
  }

  // Steering & heading
  kart.steerInput = controls.steer;
  if (kart.spinTime <= 0) {
    const speedFactor = Math.min(1, kart.speed / 24);
    if (kart.driftDir !== 0) {
      const turnRate =
        kart.driftDir * PHYSICS.driftSteerBase + controls.steer * PHYSICS.driftSteerBonus;
      kart.heading += turnRate * speedFactor * dt;
      const targetVisual = kart.driftDir * 0.38 + controls.steer * 0.14;
      kart.visualYawOffset += (targetVisual - kart.visualYawOffset) * Math.min(1, dt * 10);
    } else {
      kart.heading += controls.steer * PHYSICS.steerRate * speedFactor * dt;
      const targetVisual = controls.steer * 0.14;
      kart.visualYawOffset += (targetVisual - kart.visualYawOffset) * Math.min(1, dt * 10);
    }
  }

  // Acceleration & top speed
  const skillFactor = kart.isPlayer ? 1.0 : kart.skill;
  let topSpeed = PHYSICS.maxSpeed * skillFactor + kart.boostBonus;
  if (kart.offroad && kart.boostTime <= 0) {
    topSpeed = PHYSICS.offroadMaxSpeed;
  } else if (kart.onShortcut && kart.boostTime <= 0) {
    topSpeed = PHYSICS.maxSpeed * 0.88;
  }

  if (kart.spinTime <= 0) {
    if (controls.accel) {
      const accelBoost = kart.boostTime > 0 ? 1.75 : 1.0;
      kart.speed += PHYSICS.accel * accelBoost * dt;
    } else if (controls.brake) {
      kart.speed -= PHYSICS.brakeDecel * dt;
    } else {
      kart.speed -= PHYSICS.coastDecel * dt;
    }
  }

  if (kart.offroad && kart.boostTime <= 0 && kart.speed > topSpeed) {
    kart.speed -= (kart.speed - topSpeed) * Math.min(1, dt * 4.5);
  }
  kart.speed = Math.max(-14, Math.min(Math.min(PHYSICS.boostMaxSpeed, topSpeed), kart.speed));

  // Integrate world position
  kart.x += Math.sin(kart.heading) * kart.speed * dt;
  kart.z += Math.cos(kart.heading) * kart.speed * dt;
  kart.y += (seg.y - kart.y) * Math.min(1, dt * 10);
  kart.wheelPhase += kart.speed * dt * 0.85;

  // Soft boundary clamp far outside the track so no kart ever drives into the void
  const maxAllowedOffroad = halfRoad + 14;
  if (!shortcutActive && nearest.dist > maxAllowedOffroad) {
    const dx = kart.x - seg.x;
    const dz = kart.z - seg.z;
    const len = Math.hypot(dx, dz) || 1;
    kart.x = seg.x + (dx / len) * maxAllowedOffroad;
    kart.z = seg.z + (dz / len) * maxAllowedOffroad;
    kart.speed *= 0.84;
  }

  // Check boost pads
  for (const pad of track.boostPads) {
    const dx = kart.x - pad.x;
    const dz = kart.z - pad.z;
    if (dx * dx + dz * dz < 16) {
      applyKartBoost(kart, PHYSICS.padBoostDuration, PHYSICS.padBoostBonus, 'BOOST PAD!', audio);
      spawnBoostBurst(particles, kart, '#22d3ee', 10);
    }
  }

  // Emit boost flame trail
  if (kart.boostTime > 0 && Math.random() < 0.75) {
    const sinH = Math.sin(kart.heading);
    const cosH = Math.cos(kart.heading);
    particles.push({
      x: kart.x - sinH * 2.1 + (Math.random() - 0.5) * 0.8,
      y: kart.y + 0.55 + Math.random() * 0.3,
      z: kart.z - cosH * 2.1 + (Math.random() - 0.5) * 0.8,
      vx: -sinH * 8 + (Math.random() - 0.5) * 3,
      vy: 1.5 + Math.random() * 2,
      vz: -cosH * 8 + (Math.random() - 0.5) * 3,
      size: 0.75 + Math.random() * 0.45,
      color: kart.boostBonus >= PHYSICS.superTurboBonus ? '#fbbf24' : '#38bdf8',
      life: 0.28,
      maxLife: 0.28,
    });
  }

  // Track lap & checkpoint progress
  updateLapProgress(kart, nearest.index, track.segments.length, raceTime, audio);
}

function updateLapProgress(kart, newSegIdx, segCount, raceTime, audio) {
  const prev = kart.segIndex;
  const q1 = Math.floor(segCount * 0.25);
  const q2 = Math.floor(segCount * 0.50);
  const q3 = Math.floor(segCount * 0.75);

  if (newSegIdx >= q1 && newSegIdx < q2) kart.checkpointMask |= 1;
  if (newSegIdx >= q2 && newSegIdx < q3) kart.checkpointMask |= 2;
  if (newSegIdx >= q3) kart.checkpointMask |= 4;

  // Detect crossing start/finish line forward (from high segment index to low segment index)
  if (prev > segCount * 0.8 && newSegIdx < segCount * 0.2 && (kart.checkpointMask & 6) === 6) {
    const lapDuration = raceTime - kart.lapStartTime;
    if (lapDuration > 4) {
      kart.lapTimes.push(lapDuration);
      if (lapDuration < kart.bestLap) kart.bestLap = lapDuration;
    }
    kart.lapStartTime = raceTime;
    kart.checkpointMask = 0;

    if (kart.lap < TOTAL_LAPS) {
      kart.lap++;
      if (kart.isPlayer && audio) {
        audio.playLap(kart.lap === TOTAL_LAPS);
      }
    } else if (!kart.finished) {
      kart.finished = true;
      kart.finishTime = raceTime;
      if (kart.isPlayer && audio) {
        audio.playVictory();
      }
    }
  }

  kart.prevSegIndex = prev;
  kart.segIndex = newSegIdx;

  // Continuous progress score for accurate 1st..6th ranking
  const completedLaps = kart.finished ? TOTAL_LAPS + 1 : kart.lap - 1;
  // Handle starting grid behind line (segIndex > 300 on lap 1 before passing 0)
  const effectiveSeg =
    kart.lap === 1 && kart.checkpointMask === 0 && newSegIdx > segCount * 0.8
      ? newSegIdx - segCount
      : newSegIdx;
  kart.totalProgress = completedLaps * segCount + effectiveSeg;
}

export function resolveKartCollisions(karts) {
  const minDist = PHYSICS.kartRadius * 2;
  const minDistSq = minDist * minDist;

  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const d2 = dx * dx + dz * dz;
      if (d2 > 0.0001 && d2 < minDistSq) {
        const dist = Math.sqrt(d2);
        const overlap = (minDist - dist) * 0.52;
        const nx = dx / dist;
        const nz = dz / dist;
        a.x -= nx * overlap;
        a.z -= nz * overlap;
        b.x += nx * overlap;
        b.z += nz * overlap;

        // Shielded kart bumps rival harder
        if (a.shieldTime > 0 && b.shieldTime <= 0) {
          b.speed *= 0.78;
        } else if (b.shieldTime > 0 && a.shieldTime <= 0) {
          a.speed *= 0.78;
        }
      }
    }
  }
}

export function updateRaceStandings(karts) {
  const ordered = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  ordered.forEach((k, idx) => {
    k.rank = idx + 1;
  });
  return ordered;
}

export function spawnDriftSparks(particles, kart, stage) {
  const sinH = Math.sin(kart.heading);
  const cosH = Math.cos(kart.heading);
  const color = stage === 2 ? '#ff8c00' : stage === 1 ? '#38bdf8' : '#e2e8f0';
  const bright = stage === 2 ? '#fef08a' : stage === 1 ? '#bae6fd' : '#ffffff';
  const count = stage === 2 ? 3 : stage === 1 ? 2 : 1;

  for (let i = 0; i < count; i++) {
    const wheelSide = i % 2 === 0 ? -1.15 : 1.15;
    particles.push({
      x: kart.x - sinH * (1.8 + Math.random() * 1.4) + cosH * (wheelSide + (Math.random() - 0.5) * 0.7),
      y: kart.y + 0.25 + Math.random() * 0.55,
      z: kart.z - cosH * (1.8 + Math.random() * 1.4) - sinH * (wheelSide + (Math.random() - 0.5) * 0.7),
      vx: -sinH * 10 + (Math.random() - 0.5) * 9 - cosH * kart.driftDir * 4,
      vy: 2.5 + Math.random() * 4.5,
      vz: -cosH * 10 + (Math.random() - 0.5) * 9 + sinH * kart.driftDir * 4,
      size: stage === 2 ? 0.16 + Math.random() * 0.14 : stage === 1 ? 0.14 + Math.random() * 0.12 : 0.12,
      color: Math.random() < 0.5 ? color : bright,
      life: 0.22 + Math.random() * 0.16,
      maxLife: 0.38,
    });
  }
}

export function spawnBoostBurst(particles, kart, color, count) {
  const sinH = Math.sin(kart.heading);
  const cosH = Math.cos(kart.heading);
  for (let i = 0; i < count; i++) {
    particles.push({
      x: kart.x - sinH * 2.0 + (Math.random() - 0.5) * 1.8,
      y: kart.y + 0.5 + Math.random() * 0.6,
      z: kart.z - cosH * 2.0 + (Math.random() - 0.5) * 1.8,
      vx: -sinH * (12 + Math.random() * 10) + (Math.random() - 0.5) * 6,
      vy: 1.5 + Math.random() * 4,
      vz: -cosH * (12 + Math.random() * 10) + (Math.random() - 0.5) * 6,
      size: 0.55 + Math.random() * 0.45,
      color,
      life: 0.32 + Math.random() * 0.2,
      maxLife: 0.52,
    });
  }
}

export function stepParticlesAndSkids(particles, skidMarks, dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      particles.splice(i, 1);
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= 12 * dt;
    if (p.y < 0.1) p.y = 0.1;
  }

  for (let i = skidMarks.length - 1; i >= 0; i--) {
    skidMarks[i].life -= dt;
    if (skidMarks[i].life <= 0) {
      skidMarks.splice(i, 1);
    }
  }
}

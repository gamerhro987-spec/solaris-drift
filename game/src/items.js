// 5 pickup items, comeback-weighted roulette distribution, homing Pulse Bolts,
// Starlight Mines, Aegis Dome shields, and Tempest Surge comeback shockwaves.

import { ITEM_TYPES, PHYSICS } from './config.js';
import { applyKartBoost, spawnBoostBurst, triggerSingleSpinout } from './physics.js';

export function rollWeightedItem(rank, rng = Math.random) {
  const r = rng();
  if (rank === 1) {
    if (r < 0.38) return ITEM_TYPES.MINE.id;
    if (r < 0.72) return ITEM_TYPES.SHIELD.id;
    return ITEM_TYPES.BOOST.id;
  }
  if (rank <= 3) {
    if (r < 0.34) return ITEM_TYPES.BOOST.id;
    if (r < 0.64) return ITEM_TYPES.BOLT.id;
    if (r < 0.84) return ITEM_TYPES.SHIELD.id;
    return ITEM_TYPES.MINE.id;
  }
  // Comeback items for 4th-6th place
  if (r < 0.34) return ITEM_TYPES.BOOST.id;
  if (r < 0.64) return ITEM_TYPES.BOLT.id;
  if (r < 0.90) return ITEM_TYPES.SURGE.id;
  return ITEM_TYPES.SHIELD.id;
}

export function stepItemBoxes(track, karts, dt, audio) {
  for (const box of track.itemBoxes) {
    box.phase += dt * 3.1;
    if (box.respawn > 0) {
      box.respawn = Math.max(0, box.respawn - dt);
      continue;
    }
    for (const kart of karts) {
      const dx = kart.x - box.x;
      const dz = kart.z - box.z;
      if (dx * dx + dz * dz < 8.5) {
        box.respawn = 3.5;
        if (!kart.item && kart.rouletteTime <= 0) {
          kart.rouletteTime = 0.85;
          kart.pendingItem = rollWeightedItem(kart.rank);
          if (kart.isPlayer && audio) {
            audio.playItemPickup();
          }
        }
        break;
      }
    }
  }

  for (const kart of karts) {
    if (kart.rouletteTime > 0) {
      kart.rouletteTime = Math.max(0, kart.rouletteTime - dt);
      if (kart.rouletteTime === 0 && kart.pendingItem) {
        kart.item = kart.pendingItem;
        kart.pendingItem = null;
      }
    }
  }
}

export function useKartItem(kart, karts, worldItems, particles, audio) {
  if (!kart.item || kart.spinTime > 0) return null;
  const itemId = kart.item;
  kart.item = null;

  if (kart.isPlayer && audio) {
    audio.playItemUse();
  }

  const sinH = Math.sin(kart.heading);
  const cosH = Math.cos(kart.heading);

  if (itemId === ITEM_TYPES.BOOST.id) {
    applyKartBoost(kart, 1.5, 36, 'SOLAR BOOST!', audio);
    spawnBoostBurst(particles, kart, '#ff9f1c', 22);
    return { banner: 'SOLAR BOOST!' };
  }

  if (itemId === ITEM_TYPES.SHIELD.id) {
    kart.shieldTime = 5.5;
    spawnBoostBurst(particles, kart, '#34d399', 14);
    return { banner: 'AEGIS DOME!' };
  }

  if (itemId === ITEM_TYPES.MINE.id) {
    worldItems.push({
      kind: 'MINE',
      ownerId: kart.id,
      x: kart.x - sinH * 4.2,
      z: kart.z - cosH * 4.2,
      y: kart.y + 0.5,
      vx: 0,
      vz: 0,
      life: 18,
      pulse: 0,
    });
    return { banner: 'MINE DROPPED!' };
  }

  if (itemId === ITEM_TYPES.BOLT.id) {
    // Lock onto the closest kart directly ahead in rank
    const target =
      karts.find((k) => k.id !== kart.id && k.rank === kart.rank - 1) ??
      karts.find((k) => k.id !== kart.id && k.rank === 1) ??
      null;
    worldItems.push({
      kind: 'BOLT',
      ownerId: kart.id,
      targetId: target ? target.id : null,
      x: kart.x + sinH * 3.5,
      z: kart.z + cosH * 3.5,
      y: kart.y + 0.9,
      vx: sinH * 108,
      vz: cosH * 108,
      speed: 112,
      life: 6.5,
      pulse: 0,
    });
    return { banner: 'PULSE BOLT!' };
  }

  if (itemId === ITEM_TYPES.SURGE.id) {
    // Comeback shockwave: boosts user and jolts karts ahead in rank
    applyKartBoost(kart, 1.4, 34, 'TEMPEST SURGE!', audio);
    spawnBoostBurst(particles, kart, '#c084fc', 24);
    for (const rival of karts) {
      if (rival.id !== kart.id && rival.rank < kart.rank) {
        triggerSingleSpinout(rival, audio);
        spawnBoostBurst(particles, rival, '#c084fc', 12);
      }
    }
    return { banner: 'TEMPEST SURGE!' };
  }

  return null;
}

export function stepWorldItems(worldItems, karts, dt, particles, audio) {
  for (let i = worldItems.length - 1; i >= 0; i--) {
    const obj = worldItems[i];
    obj.life -= dt;
    obj.pulse += dt * 6;
    if (obj.life <= 0) {
      worldItems.splice(i, 1);
      continue;
    }

    if (obj.kind === 'BOLT') {
      const target = karts.find((k) => k.id === obj.targetId && !k.finished);
      if (target) {
        const dx = target.x - obj.x;
        const dz = target.z - obj.z;
        const dist = Math.hypot(dx, dz) || 1;
        const desiredVx = (dx / dist) * obj.speed;
        const desiredVz = (dz / dist) * obj.speed;
        obj.vx += (desiredVx - obj.vx) * Math.min(1, dt * 6.5);
        obj.vz += (desiredVz - obj.vz) * Math.min(1, dt * 6.5);
        obj.y += (target.y + 0.9 - obj.y) * Math.min(1, dt * 8);
      }
      obj.x += obj.vx * dt;
      obj.z += obj.vz * dt;

      // Glowing bolt trail
      if (Math.random() < 0.7) {
        particles.push({
          x: obj.x,
          y: obj.y,
          z: obj.z,
          vx: (Math.random() - 0.5) * 3,
          vy: 1,
          vz: (Math.random() - 0.5) * 3,
          size: 0.45,
          color: '#38bdf8',
          life: 0.22,
          maxLife: 0.22,
        });
      }
    }

    // Check collisions with karts
    const hitRadius = obj.kind === 'BOLT' ? 3.2 : 2.9;
    const hitSq = hitRadius * hitRadius;
    let consumed = false;
    for (const kart of karts) {
      if (kart.id === obj.ownerId && obj.life > (obj.kind === 'MINE' ? 17.2 : 6.1)) {
        continue;
      }
      const dx = kart.x - obj.x;
      const dz = kart.z - obj.z;
      if (dx * dx + dz * dz <= hitSq) {
        triggerSingleSpinout(kart, audio);
        spawnBoostBurst(particles, kart, obj.kind === 'BOLT' ? '#00d4ff' : '#f43f5e', 16);
        consumed = true;
        break;
      }
    }
    if (consumed) {
      worldItems.splice(i, 1);
    }
  }
}

export function getIncomingThreatForKart(kart, worldItems) {
  for (const obj of worldItems) {
    if (obj.kind === 'BOLT' && obj.targetId === kart.id) {
      const d = Math.hypot(obj.x - kart.x, obj.z - kart.z);
      if (d < 65) return { kind: 'BOLT', dist: d };
    }
  }
  return null;
}

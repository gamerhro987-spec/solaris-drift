// Autonomous rival driver AI with spline lookahead, corner drifting,
// shortcut opportunism, rubber-banding, and tactical item usage.

import { ITEM_TYPES } from './config.js';
import { useKartItem } from './items.js';

function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function computeAiControls(kart, track, karts, worldItems, particles, dt, audio) {
  const segs = track.segments;
  const n = segs.length;

  // Determine lookahead target (occasionally cut through shortcut if boosting!)
  let targetX = 0;
  let targetZ = 0;
  const nearShortcutEntry =
    kart.segIndex >= (track.shortcut.startIdx - 6 + n) % n &&
    kart.segIndex <= (track.shortcut.startIdx + 12) % n;

  if (nearShortcutEntry && (kart.boostTime > 0 || kart.item === ITEM_TYPES.BOOST.id)) {
    const endSeg = segs[track.shortcut.endIdx];
    targetX = endSeg.x;
    targetZ = endSeg.z;
  } else {
    const lookAhead = 9;
    const targetSeg = segs[(kart.segIndex + lookAhead) % n];
    const laneShift = Math.sin(kart.segIndex * 0.05 + kart.index * 1.4) * 3.8 + kart.aiLaneOffset * 0.45;
    targetX = targetSeg.x + targetSeg.nx * laneShift;
    targetZ = targetSeg.z + targetSeg.nz * laneShift;
  }

  const desiredHeading = Math.atan2(targetX - kart.x, targetZ - kart.z);
  const delta = wrapAngle(desiredHeading - kart.heading);

  const steer = Math.max(-1, Math.min(1, delta * 2.4));
  const sharpTurn = Math.abs(delta) > 0.32;

  // Mild rubber-banding relative to player so races stay exciting and competitive
  const player = karts[0];
  const progressGap = player ? kart.totalProgress - player.totalProgress : 0;
  let accel = true;
  if (!kart.finished && progressGap > 34) {
    accel = Math.sin(kart.segIndex * 0.35) > -0.35;
  }

  // Tactical item usage
  if (kart.item && !kart.finished) {
    kart.aiItemCooldown -= dt;
    if (kart.aiItemCooldown <= 0) {
      useKartItem(kart, karts, worldItems, particles, audio);
      kart.aiItemCooldown = 2.8 + (kart.index % 3) * 0.7;
    }
  }

  return {
    accel,
    brake: false,
    steer,
    drift: sharpTurn && kart.speed > 42,
    useItem: false,
  };
}

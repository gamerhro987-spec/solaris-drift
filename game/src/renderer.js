// 3D chase-camera perspective renderer for Solaris Drift.
// Renders sky/horizon parallax, spline road quads with curbs, shortcuts, boost pads,
// start/finish gantry, grandstands, swaying palms, 3D-layered karts, items, and particles.

import { CANVAS_HEIGHT, CANVAS_WIDTH } from './config.js';

const NEAR_CLIP = 1.0;

export function createCameraState(kart) {
  return {
    x: kart.x - Math.sin(kart.heading) * 14,
    y: kart.y + 6.4,
    z: kart.z - Math.cos(kart.heading) * 14,
    yaw: kart.heading,
    pitch: 0.23,
    fov: 680,
  };
}

export function updateCamera(cam, kart, dt, mode = 'race') {
  const isBoost = kart.boostTime > 0;
  const targetFov = isBoost ? 755 : kart.driftStage === 2 ? 715 : 680;
  const targetDist = mode === 'grid' ? 16.5 : isBoost ? 14.8 : 13.6;
  const targetHeight = mode === 'grid' ? 7.2 : 6.1;

  // Smoothly follow kart heading
  let yawDiff = kart.heading - cam.yaw;
  while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
  while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
  cam.yaw += yawDiff * Math.min(1, dt * 7.5);
  cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 6);

  const tx = kart.x - Math.sin(cam.yaw) * targetDist;
  const tz = kart.z - Math.cos(cam.yaw) * targetDist;
  const ty = kart.y + targetHeight;

  const lerp = Math.min(1, dt * 11);
  cam.x += (tx - cam.x) * lerp;
  cam.z += (tz - cam.z) * lerp;
  cam.y += (ty - cam.y) * lerp;
  cam.pitch = mode === 'grid' ? 0.25 : 0.22;
}

function toCameraSpace(wx, wy, wz, cam) {
  const dx = wx - cam.x;
  const dy = wy - cam.y;
  const dz = wz - cam.z;
  const sinY = Math.sin(cam.yaw);
  const cosY = Math.cos(cam.yaw);
  // Rotate around Y so camera looks along +Z
  const rx = dx * cosY - dz * sinY;
  const rz1 = dx * sinY + dz * cosY;
  // Pitch down around X
  const sinP = Math.sin(cam.pitch);
  const cosP = Math.cos(cam.pitch);
  const ry = dy * cosP + rz1 * sinP;
  const cz = -dy * sinP + rz1 * cosP;
  return { rx, ry, cz };
}

function projectCamSpace(p, cam) {
  const scale = cam.fov / p.cz;
  return {
    sx: CANVAS_WIDTH * 0.5 + p.rx * scale,
    sy: CANVAS_HEIGHT * 0.44 - p.ry * scale,
    scale,
    cz: p.cz,
  };
}

function projectWorld(wx, wy, wz, cam) {
  const c = toCameraSpace(wx, wy, wz, cam);
  if (c.cz <= NEAR_CLIP) return null;
  return projectCamSpace(c, cam);
}

// Clip a 3D convex polygon against cz >= NEAR_CLIP in camera space, then project to 2D
function drawWorldQuad(ctx, pts, cam, fillStyle, strokeStyle = null, lineWidth = 1) {
  const camPts = pts.map((p) => toCameraSpace(p[0], p[1], p[2], cam));
  const clipped = [];
  const count = camPts.length;
  for (let i = 0; i < count; i++) {
    const curr = camPts[i];
    const next = camPts[(i + 1) % count];
    const currIn = curr.cz >= NEAR_CLIP;
    const nextIn = next.cz >= NEAR_CLIP;
    if (currIn) clipped.push(curr);
    if (currIn !== nextIn) {
      const t = (NEAR_CLIP - curr.cz) / (next.cz - curr.cz);
      clipped.push({
        rx: curr.rx + (next.rx - curr.rx) * t,
        ry: curr.ry + (next.ry - curr.ry) * t,
        cz: NEAR_CLIP,
      });
    }
  }
  if (clipped.length < 3) return;

  ctx.beginPath();
  for (let i = 0; i < clipped.length; i++) {
    const s = projectCamSpace(clipped[i], cam);
    if (i === 0) ctx.moveTo(s.sx, s.sy);
    else ctx.lineTo(s.sx, s.sy);
  }
  ctx.closePath();
  if (fillStyle) {
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

export function renderWorld(ctx, state) {
  const { track, karts, worldItems, particles, skidMarks, cam, time, countdownValue, phase } = state;
  const theme = track.theme;

  // 1. Sky & Horizon Parallax
  drawSkyAndHorizon(ctx, theme, cam, time);

  // 2. Road surface, curbs, shortcut ribbon, boost pads, and skid marks
  drawTrackSurface(ctx, track, cam, time);
  drawShortcutRibbon(ctx, track, cam);
  drawSkidMarks(ctx, skidMarks, cam);

  // 3. Collect all depth-sorted 3D drawables (props, gantry, item boxes, world items, karts, particles)
  const drawList = [];

  // Trackside scenic props
  for (const prop of track.props) {
    const c = toCameraSpace(prop.x, prop.y, prop.z, cam);
    if (c.cz > 1.5 && c.cz < 240) {
      drawList.push({ cz: c.cz, type: 'prop', prop });
    }
  }

  // Start / Finish Gantry Arch at segment 0
  const startSeg = track.segments[0];
  const gantryC = toCameraSpace(startSeg.x, startSeg.y, startSeg.z, cam);
  if (gantryC.cz > 1.2 && gantryC.cz < 220) {
    drawList.push({ cz: gantryC.cz, type: 'gantry', seg: startSeg });
  }

  // ? Item Boxes
  for (const box of track.itemBoxes) {
    if (box.respawn > 0) continue;
    const c = toCameraSpace(box.x, box.y, box.z, cam);
    if (c.cz > 1.2 && c.cz < 200) {
      drawList.push({ cz: c.cz, type: 'itemBox', box });
    }
  }

  // Active World Items (Pulse Bolts & Starlight Mines)
  for (const item of worldItems) {
    const c = toCameraSpace(item.x, item.y, item.z, cam);
    if (c.cz > 1.2 && c.cz < 200) {
      drawList.push({ cz: c.cz, type: 'worldItem', item });
    }
  }

  // 6 Karts
  for (const kart of karts) {
    const c = toCameraSpace(kart.x, kart.y, kart.z, cam);
    if (c.cz > 1.1 && c.cz < 240) {
      drawList.push({ cz: c.cz, type: 'kart', kart });
    }
  }

  // Particles
  for (const p of particles) {
    const c = toCameraSpace(p.x, p.y, p.z, cam);
    if (c.cz > 1.1 && c.cz < 180) {
      drawList.push({ cz: c.cz, type: 'particle', p });
    }
  }

  // Sort back-to-front
  drawList.sort((a, b) => b.cz - a.cz);

  for (const entry of drawList) {
    if (entry.type === 'prop') drawProp(ctx, entry.prop, cam, theme, time);
    else if (entry.type === 'gantry') drawStartGantry(ctx, entry.seg, track.roadWidth, cam, countdownValue, phase);
    else if (entry.type === 'itemBox') drawItemBox(ctx, entry.box, cam, time);
    else if (entry.type === 'worldItem') drawWorldItem(ctx, entry.item, cam);
    else if (entry.type === 'kart') drawKart(ctx, entry.kart, cam, time);
    else if (entry.type === 'particle') drawParticle(ctx, entry.p, cam);
  }

  // 4. Boost Speed Lines overlay
  const player = karts[0];
  if (player && (player.boostTime > 0 || player.driftStage === 2)) {
    drawSpeedLines(ctx, player.boostTime > 0 ? 1.0 : 0.45, time, player.boostTime > 0 ? '#fffbeb' : '#fde047');
  }

  // 5. Finish celebration confetti
  if (phase === 'finish') {
    drawFinishConfetti(ctx, time);
  }
}

function drawSkyAndHorizon(ctx, theme, cam, time) {
  const horizonY = CANVAS_HEIGHT * 0.44 - Math.tan(cam.pitch) * cam.fov * 0.45;
  const clampedHorizon = Math.max(150, Math.min(340, horizonY));

  // Sky gradient
  const skyGrad = ctx.createLinearGradient(0, 0, 0, clampedHorizon);
  skyGrad.addColorStop(0, theme.skyTop);
  skyGrad.addColorStop(0.58, theme.skyMid);
  skyGrad.addColorStop(1, theme.skyHorizon);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, CANVAS_WIDTH, clampedHorizon + 2);

  // Stars for Starlight Marina
  if (theme.isNight) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
    for (let i = 0; i < 48; i++) {
      const sx = ((i * 197 - cam.yaw * 120) % CANVAS_WIDTH + CANVAS_WIDTH) % CANVAS_WIDTH;
      const sy = 18 + ((i * 73) % (clampedHorizon - 55));
      const twinkle = 0.5 + 0.5 * Math.sin(time * 3 + i);
      ctx.globalAlpha = 0.35 + twinkle * 0.65;
      ctx.fillRect(sx, sy, i % 3 === 0 ? 3 : 2, i % 3 === 0 ? 3 : 2);
    }
    ctx.globalAlpha = 1;
  }

  // Sun / Neon Moon with soft halo
  const sunX = (((CANVAS_WIDTH * 0.68 - cam.yaw * 170) % (CANVAS_WIDTH + 240)) + (CANVAS_WIDTH + 240)) % (CANVAS_WIDTH + 240) - 120;
  const sunY = clampedHorizon - 78;
  const glow = ctx.createRadialGradient(sunX, sunY, 12, sunX, sunY, 130);
  glow.addColorStop(0, theme.sunColor);
  glow.addColorStop(0.35, theme.sunGlow);
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 130, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.sunColor;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 34, 0, Math.PI * 2);
  ctx.fill();

  // Stylized clouds
  if (!theme.isNight) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    for (let i = 0; i < 6; i++) {
      const cx = (((i * 250 + time * 5 - cam.yaw * 140) % (CANVAS_WIDTH + 260)) + (CANVAS_WIDTH + 260)) % (CANVAS_WIDTH + 260) - 130;
      const cy = 54 + (i % 3) * 34;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 56, 16, 0, 0, Math.PI * 2);
      ctx.ellipse(cx - 24, cy + 5, 36, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 28, cy + 6, 38, 13, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Distant ocean / water strip
  ctx.fillStyle = theme.oceanColor;
  ctx.fillRect(0, clampedHorizon - 14, CANVAS_WIDTH, 28);

  // Distant hills / mesas / skyline silhouette
  ctx.fillStyle = theme.horizonHills;
  ctx.beginPath();
  ctx.moveTo(0, clampedHorizon + 4);
  const hillStep = 64;
  for (let x = 0; x <= CANVAS_WIDTH + hillStep; x += hillStep) {
    const worldAngle = x * 0.005 + cam.yaw * 1.3;
    const h =
      22 +
      Math.sin(worldAngle * 2.2) * 14 +
      Math.cos(worldAngle * 4.7) * 9;
    ctx.lineTo(x, clampedHorizon - h);
  }
  ctx.lineTo(CANVAS_WIDTH, clampedHorizon + 4);
  ctx.closePath();
  ctx.fill();

  // Ground plane fill
  const groundGrad = ctx.createLinearGradient(0, clampedHorizon, 0, CANVAS_HEIGHT);
  groundGrad.addColorStop(0, theme.groundAlt);
  groundGrad.addColorStop(1, theme.groundMain);
  ctx.fillStyle = groundGrad;
  ctx.fillRect(0, clampedHorizon, CANVAS_WIDTH, CANVAS_HEIGHT - clampedHorizon);
}

function drawTrackSurface(ctx, track, cam, time) {
  const segs = track.segments;
  const n = segs.length;
  const halfW = track.roadWidth * 0.5;
  const curbW = 1.65;

  // Determine which segments are visible & sort far-to-near
  const visible = [];
  for (let i = 0; i < n; i++) {
    const a = segs[i];
    const b = segs[(i + 1) % n];
    const midC = toCameraSpace((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5, cam);
    if (midC.cz > -12 && midC.cz < 230) {
      visible.push({ i, cz: midC.cz });
    }
  }
  visible.sort((a, b) => b.cz - a.cz);

  const theme = track.theme;

  // Quick lookup for boost pads by segment
  const boostBySeg = new Map();
  for (const pad of track.boostPads) {
    boostBySeg.set(pad.segIdx, pad);
  }

  for (const item of visible) {
    const i = item.i;
    const a = segs[i];
    const b = segs[(i + 1) % n];
    const band = Math.floor(i / 2) % 2 === 0;

    // Left & right curb strips
    const curbColor = band ? theme.curbA : theme.curbB;
    drawWorldQuad(
      ctx,
      [
        [a.x - a.nx * (halfW + curbW), a.y, a.z - a.nz * (halfW + curbW)],
        [a.x - a.nx * halfW, a.y, a.z - a.nz * halfW],
        [b.x - b.nx * halfW, b.y, b.z - b.nz * halfW],
        [b.x - b.nx * (halfW + curbW), b.y, b.z - b.nz * (halfW + curbW)],
      ],
      cam,
      curbColor
    );
    drawWorldQuad(
      ctx,
      [
        [a.x + a.nx * halfW, a.y, a.z + a.nz * halfW],
        [a.x + a.nx * (halfW + curbW), a.y, a.z + a.nz * (halfW + curbW)],
        [b.x + b.nx * (halfW + curbW), b.y, b.z + b.nz * (halfW + curbW)],
        [b.x + b.nx * halfW, b.y, b.z + b.nz * halfW],
      ],
      cam,
      curbColor
    );

    // Main asphalt road surface
    const roadColor = band ? theme.roadMain : theme.roadAlt;
    drawWorldQuad(
      ctx,
      [
        [a.x - a.nx * halfW, a.y, a.z - a.nz * halfW],
        [a.x + a.nx * halfW, a.y, a.z + a.nz * halfW],
        [b.x + b.nx * halfW, b.y, b.z + b.nz * halfW],
        [b.x - b.nx * halfW, b.y, b.z - b.nz * halfW],
      ],
      cam,
      roadColor
    );

    // Center dashed racing stripe
    if (i % 2 === 0 && i > 2) {
      const dashW = 0.28;
      drawWorldQuad(
        ctx,
        [
          [a.x - a.nx * dashW, a.y + 0.02, a.z - a.nz * dashW],
          [a.x + a.nx * dashW, a.y + 0.02, a.z + a.nz * dashW],
          [b.x + b.nx * dashW, b.y + 0.02, b.z + b.nz * dashW],
          [b.x - b.nx * dashW, b.y + 0.02, b.z - b.nz * dashW],
        ],
        cam,
        theme.lineColor
      );
    }

    // Checkered Start / Finish line at segment 0 and 1
    if (i === 0 || i === 1) {
      const cols = 10;
      for (let c = 0; c < cols; c++) {
        const t0 = -halfW + (c / cols) * track.roadWidth;
        const t1 = -halfW + ((c + 1) / cols) * track.roadWidth;
        const isWhite = (c + i) % 2 === 0;
        drawWorldQuad(
          ctx,
          [
            [a.x + a.nx * t0, a.y + 0.03, a.z + a.nz * t0],
            [a.x + a.nx * t1, a.y + 0.03, a.z + a.nz * t1],
            [b.x + b.nx * t1, b.y + 0.03, b.z + b.nz * t1],
            [b.x + b.nx * t0, b.y + 0.03, b.z + b.nz * t0],
          ],
          cam,
          isWhite ? '#ffffff' : '#0f172a'
        );
      }
    }

    // Boost Pad glowing chevrons
    const pad = boostBySeg.get(i);
    if (pad) {
      const pHalf = pad.width * 0.5;
      const lat = pad.lateral;
      const pulse = 0.5 + 0.5 * Math.sin(time * 9 + i);
      // Base neon strip
      drawWorldQuad(
        ctx,
        [
          [a.x + a.nx * (lat - pHalf), a.y + 0.04, a.z + a.nz * (lat - pHalf)],
          [a.x + a.nx * (lat + pHalf), a.y + 0.04, a.z + a.nz * (lat + pHalf)],
          [b.x + b.nx * (lat + pHalf), b.y + 0.04, b.z + b.nz * (lat + pHalf)],
          [b.x + b.nx * (lat - pHalf), b.y + 0.04, b.z + b.nz * (lat - pHalf)],
        ],
        cam,
        pulse > 0.5 ? '#06b6d4' : '#22d3ee'
      );
      // Bright yellow chevron tip inside pad
      const midX = (a.x + b.x) * 0.5;
      const midZ = (a.z + b.z) * 0.5;
      const midY = (a.y + b.y) * 0.5 + 0.06;
      drawWorldQuad(
        ctx,
        [
          [a.x + a.nx * (lat - pHalf * 0.72), midY, a.z + a.nz * (lat - pHalf * 0.72)],
          [b.x + b.nx * lat, midY, b.z + b.nz * lat],
          [a.x + a.nx * (lat + pHalf * 0.72), midY, a.z + a.nz * (lat + pHalf * 0.72)],
          [midX + a.nx * lat, midY, midZ + a.nz * lat],
        ],
        cam,
        '#fde047'
      );
    }
  }
}

function drawShortcutRibbon(ctx, track, cam) {
  const nodes = track.shortcut.nodes;
  const halfW = track.shortcut.width * 0.48;
  const theme = track.theme;

  for (let i = 0; i < nodes.length - 1; i++) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dz / len;
    const nz = -dx / len;

    drawWorldQuad(
      ctx,
      [
        [a.x - nx * halfW, a.y + 0.02, a.z - nz * halfW],
        [a.x + nx * halfW, a.y + 0.02, a.z + nz * halfW],
        [b.x + nx * halfW, b.y + 0.02, b.z + nz * halfW],
        [b.x - nx * halfW, b.y + 0.02, b.z - nz * halfW],
      ],
      cam,
      theme.shortcutColor,
      theme.shortcutEdge,
      1.5
    );
  }
}

function drawSkidMarks(ctx, skidMarks, cam) {
  ctx.fillStyle = 'rgba(15, 23, 42, 0.45)';
  for (const mark of skidMarks) {
    const p = projectWorld(mark.x, mark.y, mark.z, cam);
    if (!p || p.cz > 110) continue;
    const r = Math.max(1.5, 0.36 * p.scale);
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawStartGantry(ctx, seg, roadWidth, cam, countdownValue, phase) {
  const halfW = roadWidth * 0.5 + 2.2;
  const h = 11.5;

  const pLBase = projectWorld(seg.x - seg.nx * halfW, seg.y, seg.z - seg.nz * halfW, cam);
  const pRBase = projectWorld(seg.x + seg.nx * halfW, seg.y, seg.z + seg.nz * halfW, cam);
  const pLTop = projectWorld(seg.x - seg.nx * halfW, seg.y + h, seg.z - seg.nz * halfW, cam);
  const pRTop = projectWorld(seg.x + seg.nx * halfW, seg.y + h, seg.z + seg.nz * halfW, cam);
  if (!pLBase || !pRBase || !pLTop || !pRTop) return;

  const pillarW = Math.max(5, 1.3 * pLBase.scale);

  // Pillars
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  ctx.fillRect(pLTop.sx - pillarW * 0.5, pLTop.sy, pillarW, pLBase.sy - pLTop.sy);
  ctx.strokeRect(pLTop.sx - pillarW * 0.5, pLTop.sy, pillarW, pLBase.sy - pLTop.sy);
  ctx.fillRect(pRTop.sx - pillarW * 0.5, pRTop.sy, pillarW, pRBase.sy - pRTop.sy);
  ctx.strokeRect(pRTop.sx - pillarW * 0.5, pRTop.sy, pillarW, pRBase.sy - pRTop.sy);

  // Overhead banner beam
  const beamH = Math.max(12, 2.8 * ((pLTop.scale + pRTop.scale) * 0.5));
  ctx.beginPath();
  ctx.moveTo(pLTop.sx - pillarW * 0.6, pLTop.sy - beamH * 0.2);
  ctx.lineTo(pRTop.sx + pillarW * 0.6, pRTop.sy - beamH * 0.2);
  ctx.lineTo(pRTop.sx + pillarW * 0.6, pRTop.sy + beamH);
  ctx.lineTo(pLTop.sx - pillarW * 0.6, pLTop.sy + beamH);
  ctx.closePath();
  ctx.fillStyle = '#0f172a';
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#ffd166';
  ctx.stroke();

  // Banner title & live countdown traffic lights
  const midX = (pLTop.sx + pRTop.sx) * 0.5;
  const midY = (pLTop.sy + pRTop.sy) * 0.5 + beamH * 0.45;
  const span = Math.abs(pRTop.sx - pLTop.sx);
  if (span > 90) {
    ctx.fillStyle = '#ffd166';
    ctx.font = `900 italic ${Math.max(10, Math.min(26, beamH * 0.55))}px "Trebuchet MS", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SOLARIS DRIFT', midX, midY - beamH * 0.08);

    // 3 traffic signal lamps hanging beneath the banner
    const lampR = Math.max(4, Math.min(11, beamH * 0.24));
    const lampY = midY + beamH * 0.68;
    for (let idx = 0; idx < 3; idx++) {
      const lx = midX + (idx - 1) * lampR * 2.8;
      let lampColor = '#334155';
      if (phase === 'countdown') {
        if (countdownValue <= 0) lampColor = '#22c55e';
        else if (idx < 4 - Math.ceil(countdownValue)) lampColor = '#ef4444';
      } else if (phase === 'racing' || phase === 'finish') {
        lampColor = '#22c55e';
      }
      ctx.beginPath();
      ctx.arc(lx, lampY, lampR + 2, 0, Math.PI * 2);
      ctx.fillStyle = '#0f172a';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(lx, lampY, lampR, 0, Math.PI * 2);
      ctx.fillStyle = lampColor;
      ctx.fill();
    }
  }
}

function drawProp(ctx, prop, cam, theme, time) {
  const base = projectWorld(prop.x, prop.y, prop.z, cam);
  if (!base) return;
  const s = base.scale * (prop.scale ?? 1);

  if (prop.kind === 'grandstand') {
    const w = s * 16;
    const h = s * 9.5;
    if (w < 6) return;
    // Bleacher base
    ctx.fillStyle = '#cbd5e1';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = Math.max(1, s * 0.14);
    ctx.fillRect(base.sx - w * 0.5, base.sy - h, w, h);
    ctx.strokeRect(base.sx - w * 0.5, base.sy - h, w, h);

    // Tiered seating + colorful cheering crowd dots
    const rows = 4;
    const crowdColors = ['#ef4444', '#38bdf8', '#fbbf24', '#22c55e', '#f472b6', '#ffffff'];
    for (let r = 0; r < rows; r++) {
      const ry = base.sy - h * (0.2 + r * 0.17);
      ctx.fillStyle = r % 2 === 0 ? '#64748b' : '#475569';
      ctx.fillRect(base.sx - w * 0.48, ry, w * 0.96, h * 0.12);
      const cols = 8;
      for (let c = 0; c < cols; c++) {
        const cx = base.sx - w * 0.42 + (c / (cols - 1)) * w * 0.84;
        const bob = Math.sin(time * 7 + c * 1.3 + r) * h * 0.02;
        ctx.fillStyle = crowdColors[(c + r * 3) % crowdColors.length];
        ctx.beginPath();
        ctx.arc(cx, ry - h * 0.02 + bob, Math.max(1.5, h * 0.048), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Slanted bright canopy roof
    ctx.fillStyle = theme.bannerA;
    ctx.fillRect(base.sx - w * 0.54, base.sy - h * 1.12, w * 1.08, h * 0.18);
    ctx.fillStyle = theme.bannerB;
    ctx.fillRect(base.sx - w * 0.54, base.sy - h * 0.98, w * 1.08, h * 0.06);
    return;
  }

  if (prop.kind === 'banner') {
    const w = s * 3.8;
    const h = s * 2.2;
    if (w < 4) return;
    ctx.fillStyle = '#334155';
    ctx.fillRect(base.sx - w * 0.08, base.sy - h, w * 0.16, h);
    ctx.fillStyle = prop.color;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, s * 0.1);
    ctx.fillRect(base.sx - w * 0.5, base.sy - h * 1.35, w, h * 0.65);
    ctx.strokeRect(base.sx - w * 0.5, base.sy - h * 1.35, w, h * 0.65);
    return;
  }

  if (prop.kind === 'mesa') {
    // Red rock mesa pillar + desert cactus
    const w = s * 6.5;
    const h = s * 9.5;
    if (w < 4) return;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    ctx.beginPath();
    ctx.ellipse(base.sx, base.sy, w * 0.55, w * 0.18, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(base.sx - w * 0.5, base.sy);
    ctx.lineTo(base.sx - w * 0.34, base.sy - h);
    ctx.lineTo(base.sx + w * 0.34, base.sy - h);
    ctx.lineTo(base.sx + w * 0.5, base.sy);
    ctx.closePath();
    ctx.fillStyle = '#b45309';
    ctx.fill();
    ctx.fillStyle = '#d97706';
    ctx.fillRect(base.sx - w * 0.36, base.sy - h, w * 0.72, h * 0.16);
    return;
  }

  // Default: Palm Tree (tropical or neon-palm)
  const h = s * 10.2;
  const trunkW = Math.max(2, s * 0.85);
  if (h < 8) return;
  const sway = Math.sin(time * 2.2 + (prop.swaySeed ?? 0)) * s * 0.65;
  const topX = base.sx + sway;
  const topY = base.sy - h;

  // Ground shadow
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.ellipse(base.sx + s * 0.8, base.sy, s * 2.6, s * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();

  // Curved palm trunk
  ctx.strokeStyle = prop.kind === 'neon-palm' ? '#a855f7' : '#854d0e';
  ctx.lineWidth = trunkW;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(base.sx, base.sy);
  ctx.quadraticCurveTo(base.sx + sway * 0.45, base.sy - h * 0.55, topX, topY);
  ctx.stroke();

  // 6 swaying lush palm fronds
  const frondColor = prop.kind === 'neon-palm' ? '#06b6d4' : '#16a34a';
  const frondHighlight = prop.kind === 'neon-palm' ? '#f472b6' : '#4ade80';
  const frondLen = s * 4.2;
  for (let f = 0; f < 6; f++) {
    const angle = -Math.PI * 0.9 + (f / 5) * Math.PI * 1.15;
    const fx = topX + Math.cos(angle) * frondLen;
    const fy = topY + Math.sin(angle) * frondLen * 0.55 + frondLen * 0.35;
    ctx.strokeStyle = f % 2 === 0 ? frondColor : frondHighlight;
    ctx.lineWidth = Math.max(2, s * 0.65);
    ctx.beginPath();
    ctx.moveTo(topX, topY);
    ctx.quadraticCurveTo((topX + fx) * 0.5, topY - s * 1.2, fx, fy);
    ctx.stroke();
  }
}

function drawItemBox(ctx, box, cam, time) {
  const bob = Math.sin(box.phase) * 0.42;
  const p = projectWorld(box.x, box.y + bob, box.z, cam);
  const shadowP = projectWorld(box.x, box.y - 1.35, box.z, cam);
  if (!p) return;

  const size = Math.max(6, p.scale * 2.2);
  if (shadowP) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(shadowP.sx, shadowP.sy, size * 0.65, size * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.sx, p.sy);
  ctx.rotate(Math.sin(time * 2.6 + box.id) * 0.16);

  // Prismatic glowing cube
  const grad = ctx.createLinearGradient(-size * 0.5, -size * 0.5, size * 0.5, size * 0.5);
  grad.addColorStop(0, '#fde047');
  grad.addColorStop(0.5, '#fb923c');
  grad.addColorStop(1, '#f43f5e');
  ctx.fillStyle = grad;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.5, size * 0.08);
  ctx.beginPath();
  ctx.roundRect(-size * 0.5, -size * 0.5, size, size, size * 0.2);
  ctx.fill();
  ctx.stroke();

  // Crisp '?' emblem
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${Math.max(10, size * 0.72)}px "Trebuchet MS", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, size * 0.04);
  ctx.restore();
}

function drawWorldItem(ctx, item, cam) {
  const p = projectWorld(item.x, item.y, item.z, cam);
  if (!p) return;
  const r = Math.max(5, p.scale * 1.15);

  if (item.kind === 'BOLT') {
    const glow = ctx.createRadialGradient(p.sx, p.sy, r * 0.2, p.sx, p.sy, r * 1.9);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.45, '#00d4ff');
    glow.addColorStop(1, 'rgba(0, 212, 255, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.arc(p.sx, p.sy, r * 0.65, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  // Starlight Mine
  const pulse = 1 + 0.16 * Math.sin(item.pulse);
  ctx.strokeStyle = 'rgba(244, 63, 94, 0.75)';
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.beginPath();
  ctx.ellipse(p.sx, p.sy + r * 0.3, r * 1.45 * pulse, r * 0.55 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#f43f5e';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1.2, r * 0.12);
  ctx.beginPath();
  ctx.arc(p.sx, p.sy, r * 0.85, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(p.sx, p.sy - r * 0.1, r * 0.32, 0, Math.PI * 2);
  ctx.fill();
}

function drawKart(ctx, kart, cam, time) {
  const elev = kart.y + kart.hopHeight;
  const p = projectWorld(kart.x, elev, kart.z, cam);
  const groundP = projectWorld(kart.x, kart.y, kart.z, cam);
  if (!p) return;

  const s = p.scale;
  const w = Math.max(14, s * 3.8);
  const h = Math.max(10, s * 2.5);

  // Relative yaw for slight visual drift/spinout tilt
  let relYaw = kart.heading + kart.visualYawOffset + kart.spinAngle - cam.yaw;
  while (relYaw > Math.PI) relYaw -= Math.PI * 2;
  while (relYaw < -Math.PI) relYaw += Math.PI * 2;
  const driftTilt = Math.max(-0.4, Math.min(0.4, Math.sin(relYaw) * 0.55));

  // Contact shadow on asphalt
  if (groundP) {
    ctx.fillStyle = 'rgba(10, 15, 30, 0.42)';
    ctx.beginPath();
    ctx.ellipse(groundP.sx, groundP.sy + h * 0.08, w * 0.62, h * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(p.sx, p.sy - h * 0.28);
  ctx.rotate(driftTilt * 0.22);

  // Rear tires (chunky dark rubber with silver hub)
  const tireW = w * 0.24;
  const tireH = h * 0.52;
  ctx.fillStyle = '#111827';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = Math.max(1, s * 0.08);
  ctx.beginPath();
  ctx.roundRect(-w * 0.56, -tireH * 0.45, tireW, tireH, tireW * 0.28);
  ctx.roundRect(w * 0.32, -tireH * 0.45, tireW, tireH, tireW * 0.28);
  ctx.fill();
  ctx.stroke();

  // Tire tread motion shimmer
  const treadShift = ((kart.wheelPhase % 1) + 1) % 1;
  ctx.fillStyle = '#475569';
  ctx.fillRect(-w * 0.53, -tireH * 0.35 + treadShift * tireH * 0.5, tireW * 0.72, tireH * 0.12);
  ctx.fillRect(w * 0.35, -tireH * 0.35 + treadShift * tireH * 0.5, tireW * 0.72, tireH * 0.12);

  // Main sculpted kart chassis
  ctx.fillStyle = kart.body;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.5, s * 0.1);
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, h * 0.12);
  ctx.lineTo(-w * 0.34, -h * 0.42);
  ctx.lineTo(w * 0.34, -h * 0.42);
  ctx.lineTo(w * 0.44, h * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Racing accent center stripe
  ctx.fillStyle = kart.accent;
  ctx.fillRect(-w * 0.11, -h * 0.41, w * 0.22, h * 0.52);

  // Rear spoiler wing
  ctx.fillStyle = kart.accent;
  ctx.strokeStyle = '#0f172a';
  ctx.beginPath();
  ctx.roundRect(-w * 0.42, -h * 0.62, w * 0.84, h * 0.16, h * 0.05);
  ctx.fill();
  ctx.stroke();

  // Dual exhaust pipes
  const pipeR = Math.max(2, w * 0.07);
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.arc(-w * 0.18, h * 0.02, pipeR, 0, Math.PI * 2);
  ctx.arc(w * 0.18, h * 0.02, pipeR, 0, Math.PI * 2);
  ctx.fill();

  // Exhaust boost flames
  if (kart.boostTime > 0) {
    const flameLen = h * (0.45 + 0.25 * Math.sin(time * 32));
    const isSuper = kart.boostBonus >= 34;
    ctx.fillStyle = isSuper ? '#fbbf24' : '#38bdf8';
    for (const ex of [-w * 0.18, w * 0.18]) {
      ctx.beginPath();
      ctx.moveTo(ex - pipeR * 0.9, h * 0.04);
      ctx.lineTo(ex + pipeR * 0.9, h * 0.04);
      ctx.lineTo(ex, h * 0.04 + flameLen);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Driver shoulders & glossy racing helmet (leans slightly into turns)
  const leanX = driftTilt * w * 0.22;
  ctx.fillStyle = kart.body;
  ctx.beginPath();
  ctx.ellipse(leanX, -h * 0.58, w * 0.22, h * 0.22, 0, 0, Math.PI * 2);
  ctx.fill();

  const helmR = Math.max(4, w * 0.19);
  ctx.fillStyle = kart.helmet;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = Math.max(1.2, s * 0.09);
  ctx.beginPath();
  ctx.arc(leanX, -h * 0.88, helmR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Helmet racing stripe
  ctx.fillStyle = kart.body;
  ctx.fillRect(leanX - helmR * 0.18, -h * 0.88 - helmR * 0.92, helmR * 0.36, helmR * 1.4);

  // Stage 1 / Stage 2 drift sparks glowing directly at rear tires
  if (kart.driftDir !== 0 && kart.driftStage > 0) {
    const sparkColor = kart.driftStage === 2 ? '#ff8c00' : '#00d4ff';
    const coreColor = kart.driftStage === 2 ? '#fef08a' : '#e0f2fe';
    const sparkR = w * (kart.driftStage === 2 ? 0.26 : 0.19);
    for (const side of [-w * 0.48, w * 0.48]) {
      drawStarburst(ctx, side, h * 0.08, sparkR, sparkColor, coreColor, time * 12);
    }
  }

  // Aegis Dome energy shield bubble
  if (kart.shieldTime > 0) {
    ctx.strokeStyle = '#34d399';
    ctx.fillStyle = 'rgba(52, 211, 153, 0.22)';
    ctx.lineWidth = Math.max(2, s * 0.14);
    ctx.beginPath();
    ctx.arc(0, -h * 0.45, w * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // Floating racer name badge for rival karts
  if (!kart.isPlayer && w > 20) {
    const labelY = p.sy - h * 1.58;
    ctx.font = `900 ${Math.max(10, Math.min(15, w * 0.2))}px "Trebuchet MS", sans-serif`;
    const labelW = ctx.measureText(kart.name).width + 12;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.strokeStyle = kart.body;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(p.sx - labelW * 0.5, labelY - 10, labelW, 19, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(kart.name, p.sx, labelY);
  }
}

function drawStarburst(ctx, x, y, radius, outerColor, innerColor, spin) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(spin);
  const spikes = 7;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.38;
    const a = (i / (spikes * 2)) * Math.PI * 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = outerColor;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.36, 0, Math.PI * 2);
  ctx.fillStyle = innerColor;
  ctx.fill();
  ctx.restore();
}

function drawParticle(ctx, p, cam) {
  const proj = projectWorld(p.x, p.y, p.z, cam);
  if (!proj) return;
  const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
  const r = Math.max(2, p.size * proj.scale);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = p.color;
  ctx.beginPath();
  ctx.arc(proj.sx, proj.sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

function drawSpeedLines(ctx, intensity, time, color) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha = 0.28 * intensity;
  ctx.lineWidth = 3;
  const cx = CANVAS_WIDTH * 0.5;
  const cy = CANVAS_HEIGHT * 0.46;
  for (let i = 0; i < 18; i++) {
    const angle = (i / 18) * Math.PI * 2 + Math.sin(time * 8 + i) * 0.04;
    const r1 = 360 + ((i * 53 + time * 420) % 160);
    const r2 = r1 + 140;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(angle) * r1, cy + Math.sin(angle) * r1 * 0.62);
    ctx.lineTo(cx + Math.cos(angle) * r2, cy + Math.sin(angle) * r2 * 0.62);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFinishConfetti(ctx, time) {
  const colors = ['#fbbf24', '#ff4d2e', '#38bdf8', '#22c55e', '#f472b6', '#ffffff'];
  for (let i = 0; i < 42; i++) {
    const x = ((i * 97 + Math.sin(time * 2 + i) * 35) % CANVAS_WIDTH + CANVAS_WIDTH) % CANVAS_WIDTH;
    const y = ((i * 61 + time * (110 + (i % 5) * 28)) % (CANVAS_HEIGHT + 40)) - 20;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(time * 4 + i);
    ctx.fillStyle = colors[i % colors.length];
    ctx.fillRect(-6, -3, 12, 6);
    ctx.restore();
  }
}

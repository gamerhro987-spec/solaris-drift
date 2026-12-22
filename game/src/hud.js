// In-race arcade HUD (position, lap counter, item roulette, speed & 2-stage drift bar,
// live minimap with shortcuts) plus Title Screen and Finish Standings overlays.

import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  ITEM_LIST,
  ITEM_TYPES,
  PHYSICS,
  TOTAL_LAPS,
  formatRaceTime,
  ordinalSuffix,
} from './config.js';
import { getIncomingThreatForKart } from './items.js';
import { TRACKS } from './tracks.js';

export function renderRaceHud(ctx, state) {
  const { track, karts, worldItems, raceTime, phase, countdownValue, bannerText, bannerTimer, muted } = state;
  const player = karts[0];
  if (!player || phase === 'title') return;

  // 1. Top-Left: Position Badge + Lap Counter + Race Timer
  drawTopLeftHud(ctx, player, raceTime, track.name);

  // 2. Top-Center: Item Slot Box
  drawItemSlot(ctx, player, state.time);

  // 3. Top-Right: Live Minimap (track loop, shortcut dashed line, 6 colored racer dots)
  drawMinimap(ctx, track, karts);

  // 4. Bottom-Right: Speedometer + 2-Stage Drift-Turbo Charge Meter
  drawSpeedAndDriftHud(ctx, player);

  // 5. Bottom-Left: Compact Controls & Sound status
  drawControlsPill(ctx, muted);

  // 6. Countdown 3-2-1-GO! big arcade callout
  if (phase === 'countdown') {
    drawCountdownBanner(ctx, countdownValue);
  }

  // 7. Action Callout (SUPER TURBO!, BOOST PAD!, PULSE BOLT!, etc.)
  if (bannerTimer > 0 && bannerText) {
    drawActionBanner(ctx, bannerText, Math.min(1, bannerTimer * 1.4));
  }

  // 8. Incoming Pulse Bolt Warning
  const threat = getIncomingThreatForKart(player, worldItems);
  if (threat && phase === 'racing') {
    drawThreatWarning(ctx, state.time);
  }
}

function drawTopLeftHud(ctx, player, raceTime, trackName) {
  ctx.save();
  // Position Card
  ctx.fillStyle = 'rgba(11, 20, 40, 0.82)';
  ctx.strokeStyle = player.rank === 1 ? '#fbbf24' : 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(22, 18, 128, 86, 16);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = player.rank === 1 ? '#fde047' : '#ffffff';
  ctx.font = '900 italic 44px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(ordinalSuffix(player.rank), 86, 54);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 13px "Trebuchet MS", sans-serif';
  ctx.fillText('OF 6 KARTS', 86, 88);

  // Lap & Timer Card
  ctx.fillStyle = 'rgba(11, 20, 40, 0.82)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(162, 18, 188, 86, 16);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#38bdf8';
  ctx.font = '900 13px "Trebuchet MS", sans-serif';
  ctx.fillText(trackName.toUpperCase(), 178, 36);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 italic 26px "Trebuchet MS", sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)} / ${TOTAL_LAPS}`, 178, 63);

  ctx.fillStyle = '#fde68a';
  ctx.font = '800 16px "Trebuchet MS", sans-serif';
  ctx.fillText(formatRaceTime(raceTime), 178, 88);
  ctx.restore();
}

function drawItemSlot(ctx, player, time) {
  ctx.save();
  const cx = CANVAS_WIDTH * 0.5;
  const y = 18;
  const size = 90;

  let activeItem = null;
  if (player.rouletteTime > 0) {
    const idx = Math.floor(time * 16) % ITEM_LIST.length;
    activeItem = ITEM_LIST[idx];
  } else if (player.item) {
    activeItem = ITEM_TYPES[player.item];
  }

  ctx.fillStyle = 'rgba(11, 20, 40, 0.84)';
  ctx.strokeStyle = activeItem ? activeItem.color : 'rgba(255, 255, 255, 0.3)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(cx - size * 0.5, y, size, size, 18);
  ctx.fill();
  ctx.stroke();

  if (activeItem) {
    // Glowing item icon badge
    ctx.fillStyle = activeItem.color;
    ctx.beginPath();
    ctx.arc(cx, y + 38, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    drawItemGlyph(ctx, activeItem.id, cx, y + 38);

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(activeItem.short, cx, y + 76);

    // Key prompt pill
    if (player.rouletteTime <= 0) {
      ctx.fillStyle = '#ffd166';
      ctx.beginPath();
      ctx.roundRect(cx + 26, y + 66, 26, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 12px "Trebuchet MS", sans-serif';
      ctx.fillText('E', cx + 39, y + 77);
    }
  } else {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.font = '900 34px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', cx, y + 44);
  }
  ctx.restore();
}

function drawItemGlyph(ctx, itemId, cx, cy) {
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.5;
  if (itemId === 'BOOST') {
    ctx.beginPath();
    ctx.moveTo(cx + 10, cy);
    ctx.lineTo(cx - 7, cy - 9);
    ctx.lineTo(cx - 3, cy);
    ctx.lineTo(cx - 7, cy + 9);
    ctx.closePath();
    ctx.fill();
  } else if (itemId === 'BOLT') {
    ctx.beginPath();
    ctx.moveTo(cx + 3, cy - 11);
    ctx.lineTo(cx - 8, cy + 1);
    ctx.lineTo(cx, cy + 1);
    ctx.lineTo(cx - 4, cy + 11);
    ctx.lineTo(cx + 8, cy - 1);
    ctx.lineTo(cx, cy - 1);
    ctx.closePath();
    ctx.fill();
  } else if (itemId === 'MINE') {
    ctx.beginPath();
    ctx.arc(cx, cy, 8, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 7, cy + Math.sin(a) * 7);
      ctx.lineTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
  } else if (itemId === 'SHIELD') {
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 9, cy - 6);
    ctx.lineTo(cx + 8, cy + 4);
    ctx.lineTo(cx, cy + 11);
    ctx.lineTo(cx - 8, cy + 4);
    ctx.lineTo(cx - 9, cy - 6);
    ctx.closePath();
    ctx.fill();
  } else {
    // TEMPEST SURGE wave
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy, 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 10, -0.8, 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, 10, Math.PI - 0.8, Math.PI + 0.8);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMinimap(ctx, track, karts) {
  ctx.save();
  const boxW = 192;
  const boxH = 168;
  const bx = CANVAS_WIDTH - boxW - 22;
  const by = 18;

  ctx.fillStyle = 'rgba(11, 20, 40, 0.82)';
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 16);
  ctx.fill();
  ctx.stroke();

  const pad = 22;
  const { minX, maxX, minZ, maxZ } = track.bounds;
  const spanX = Math.max(1, maxX - minX);
  const spanZ = Math.max(1, maxZ - minZ);
  const scale = Math.min((boxW - pad * 2) / spanX, (boxH - pad * 2) / spanZ);
  const offsetX = bx + (boxW - spanX * scale) * 0.5;
  const offsetY = by + (boxH - spanZ * scale) * 0.5;

  const mapPt = (wx, wz) => ({
    x: offsetX + (wx - minX) * scale,
    y: offsetY + (maxZ - wz) * scale,
  });

  // Shortcut dashed line on minimap
  const scNodes = track.shortcut.nodes;
  ctx.save();
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 3;
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  scNodes.forEach((n, idx) => {
    const p = mapPt(n.x, n.z);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.stroke();
  ctx.restore();

  // Track outline
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  track.segments.forEach((s, idx) => {
    const p = mapPt(s.x, s.z);
    if (idx === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4.5;
  ctx.stroke();

  // Start line tick
  const s0 = mapPt(track.segments[0].x, track.segments[0].z);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(s0.x - 4, s0.y - 2, 8, 4);

  // 6 colored racer dots (player last so always on top)
  for (let i = karts.length - 1; i >= 0; i--) {
    const k = karts[i];
    const p = mapPt(k.x, k.z);
    ctx.beginPath();
    ctx.arc(p.x, p.y, k.isPlayer ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fillStyle = k.body;
    ctx.fill();
    ctx.lineWidth = k.isPlayer ? 2.2 : 1.3;
    ctx.strokeStyle = k.isPlayer ? '#ffffff' : '#0f172a';
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpeedAndDriftHud(ctx, player) {
  ctx.save();
  const boxW = 264;
  const boxH = 98;
  const bx = CANVAS_WIDTH - boxW - 22;
  const by = CANVAS_HEIGHT - boxH - 20;

  ctx.fillStyle = 'rgba(11, 20, 40, 0.86)';
  ctx.strokeStyle =
    player.boostTime > 0
      ? '#fbbf24'
      : player.driftStage === 2
      ? '#fb923c'
      : player.driftStage === 1
      ? '#38bdf8'
      : 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 16);
  ctx.fill();
  ctx.stroke();

  const kmh = Math.max(0, Math.round(player.speed * 2.45));
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boostTime > 0 ? '#fde047' : '#ffffff';
  ctx.font = '900 italic 38px "Trebuchet MS", sans-serif';
  ctx.fillText(`${kmh}`, bx + boxW - 64, by + 38);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '800 13px "Trebuchet MS", sans-serif';
  ctx.fillText('KM/H', bx + boxW - 18, by + 38);

  // Drift-Turbo 2-stage bar
  const barX = bx + 16;
  const barY = by + 70;
  const barW = boxW - 32;
  const barH = 14;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.beginPath();
  ctx.roundRect(barX, barY, barW, barH, 7);
  ctx.fill();

  let fillFrac = 0;
  let barColor = '#38bdf8';
  let label = 'DRIFT TURBO';
  if (player.boostTime > 0) {
    fillFrac = Math.min(1, player.boostTime / 1.5);
    barColor = '#fbbf24';
    label = player.boostLabel || 'BOOSTING!';
  } else if (player.driftDir !== 0) {
    fillFrac = Math.min(1, player.driftTime / PHYSICS.driftStage2Time);
    barColor = player.driftStage === 2 ? '#ff8c00' : player.driftStage === 1 ? '#38bdf8' : '#cbd5e1';
    label = player.driftStage === 2 ? 'STAGE 2: SUPER TURBO!' : player.driftStage === 1 ? 'STAGE 1: MINI TURBO' : 'DRIFTING...';
  }

  if (fillFrac > 0.01) {
    ctx.fillStyle = barColor;
    ctx.beginPath();
    ctx.roundRect(barX, barY, Math.max(12, barW * fillFrac), barH, 7);
    ctx.fill();
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = player.driftStage === 2 || player.boostTime > 0 ? '#fde047' : '#cbd5e1';
  ctx.font = '800 12px "Trebuchet MS", sans-serif';
  ctx.fillText(label, barX, by + 60);
  ctx.restore();
}

function drawControlsPill(ctx, muted) {
  ctx.save();
  ctx.fillStyle = 'rgba(11, 20, 40, 0.72)';
  ctx.beginPath();
  ctx.roundRect(22, CANVAS_HEIGHT - 46, 400, 28, 10);
  ctx.fill();
  ctx.fillStyle = '#e2e8f0';
  ctx.font = '700 12px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    `WASD/Arrows Drive  •  Space/Shift Drift  •  E Item  •  R Reset  •  M Audio: ${muted ? 'OFF' : 'ON'}`,
    34,
    CANVAS_HEIGHT - 32
  );
  ctx.restore();
}

function drawCountdownBanner(ctx, countdownValue) {
  ctx.save();
  const num = Math.ceil(countdownValue);
  const text = num > 0 ? `${num}` : 'GO!';
  const color = num > 0 ? '#fde047' : '#4ade80';
  ctx.font = '900 italic 104px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 9;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText(text, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.25);
  ctx.fillStyle = color;
  ctx.fillText(text, CANVAS_WIDTH * 0.5, CANVAS_HEIGHT * 0.25);
  ctx.restore();
}

function drawActionBanner(ctx, text, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = '900 italic 36px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#0f172a';
  ctx.strokeText(text, CANVAS_WIDTH * 0.5, 146);
  ctx.fillStyle = '#fde047';
  ctx.fillText(text, CANVAS_WIDTH * 0.5, 146);
  ctx.restore();
}

function drawThreatWarning(ctx, time) {
  if (Math.sin(time * 18) < 0) return;
  ctx.save();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.9)';
  ctx.beginPath();
  ctx.roundRect(CANVAS_WIDTH * 0.5 - 120, CANVAS_HEIGHT - 86, 240, 34, 10);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 15px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('! INCOMING PULSE BOLT !', CANVAS_WIDTH * 0.5, CANVAS_HEIGHT - 69);
  ctx.restore();
}

export function renderTitleOverlay(container, selectedTrackIndex, onSelectTrack, onStartRace) {
  const cardsHtml = TRACKS.map(
    (t, idx) => `
      <button class="track-btn ${idx === selectedTrackIndex ? 'selected' : ''}" data-track="${idx}">
        <div class="track-swatch" style="background:${t.swatch}"></div>
        <div class="track-name">${t.name}</div>
        <div class="track-meta">${t.subtitle}</div>
      </button>
    `
  ).join('');

  container.innerHTML = `
    <div class="title-card">
      <div class="title-badge">3 Circuits • 6 Karts • 2-Stage Drift Turbo • 5 Items</div>
      <div class="title-logo">SOLARIS DRIFT</div>
      <div class="title-sub">Choose your circuit, master 2-stage drift sparks, and discover hidden shortcuts.</div>
      <div class="track-grid">${cardsHtml}</div>
      <div class="primary-actions">
        <button id="btn-start-race" class="btn-play">RACE NOW</button>
      </div>
      <div class="controls-strip">
        <span><kbd>W A S D</kbd> / <kbd>Arrows</kbd> Drive</span>
        <span><kbd>Space</kbd> / <kbd>Shift</kbd> Drift-Turbo</span>
        <span><kbd>E</kbd> / <kbd>X</kbd> Use Item</span>
        <span><kbd>M</kbd> Toggle Synth Audio</span>
      </div>
    </div>
  `;

  container.querySelectorAll('.track-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      onSelectTrack(Number(btn.dataset.track));
    });
  });

  const startBtn = container.querySelector('#btn-start-race');
  if (startBtn) {
    startBtn.addEventListener('click', onStartRace);
  }
}

export function renderFinishOverlay(container, track, standings, onRaceAgain, onNextTrack, onMenu) {
  const playerRank = standings.find((k) => k.isPlayer)?.rank ?? 1;
  const headline = playerRank === 1 ? 'VICTORY! 1ST PLACE!' : `FINISHED ${ordinalSuffix(playerRank).toUpperCase()}!`;

  const rowsHtml = standings
    .map((k) => {
      const rankClass = k.rank <= 3 ? `rank-${k.rank}` : '';
      const totalStr = k.finished ? formatRaceTime(k.finishTime) : formatRaceTime(k.finishTime || 92.4 + k.rank * 1.45);
      const bestStr = Number.isFinite(k.bestLap) ? formatRaceTime(k.bestLap) : formatRaceTime(29.8 + k.rank * 0.42);
      return `
        <tr class="${k.isPlayer ? 'player-row' : ''}">
          <td><span class="rank-pill ${rankClass}">${ordinalSuffix(k.rank)}</span></td>
          <td><span class="driver-dot" style="background:${k.body}"></span>${k.name}${k.isPlayer ? ' (YOU)' : ''}</td>
          <td>${totalStr}</td>
          <td>${bestStr}</td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <div class="finish-card">
      <div class="finish-header">
        <div>
          <div class="finish-track">${track.name} • 3 Laps Complete</div>
          <div class="finish-title">${headline}</div>
        </div>
      </div>
      <table class="standings-table">
        <thead>
          <tr>
            <th>Pos</th>
            <th>Driver</th>
            <th>Total Time</th>
            <th>Best Lap</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="finish-actions">
        <button id="btn-next-track" class="btn-play">NEXT CIRCUIT</button>
        <button id="btn-race-again" class="btn-secondary">RACE AGAIN</button>
        <button id="btn-main-menu" class="btn-secondary">CIRCUITS</button>
      </div>
    </div>
  `;

  container.querySelector('#btn-next-track')?.addEventListener('click', onNextTrack);
  container.querySelector('#btn-race-again')?.addEventListener('click', onRaceAgain);
  container.querySelector('#btn-main-menu')?.addEventListener('click', onMenu);
}

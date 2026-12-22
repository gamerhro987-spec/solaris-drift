// 3 original circuits with closed Catmull-Rom splines, elevation, shortcuts, boost pads,
// item box rows, palm trees, grandstands, and scenic props.

const TRACK_BLUEPRINTS = [
  {
    id: 'coral-bay',
    name: 'Coral Bay Circuit',
    subtitle: 'Sunlit Palms • Beach Sandbar Shortcut',
    difficulty: 'Coastal GP',
    swatch: 'linear-gradient(90deg, #06b6d4, #fbbf24, #fb7185)',
    roadWidth: 18,
    theme: {
      skyTop: '#0284c7',
      skyMid: '#38bdf8',
      skyHorizon: '#fef08a',
      sunColor: '#fffbeb',
      sunGlow: 'rgba(255, 224, 102, 0.55)',
      oceanColor: '#0891b2',
      horizonHills: '#0d9488',
      groundMain: '#f5d08a',
      groundAlt: '#ecc273',
      roadMain: '#334155',
      roadAlt: '#3b4a61',
      curbA: '#ef4444',
      curbB: '#ffffff',
      lineColor: 'rgba(255, 255, 255, 0.72)',
      shortcutColor: '#e9b96e',
      shortcutEdge: '#fffbeb',
      propType: 'palm',
      bannerA: '#ff4d2e',
      bannerB: '#ffd166',
      isNight: false,
    },
    // Closed loop control points [x, z, elevation]
    controlPoints: [
      [0, 0, 0],
      [0, 120, 0],
      [35, 235, 3],
      [130, 305, 6],
      [255, 290, 4],
      [320, 200, 1],
      [265, 110, 0],
      [185, 85, 2],
      [155, -20, 5],
      [230, -120, 3],
      [180, -225, 0],
      [65, -235, 0],
      [-20, -145, 0],
    ],
    boostFractions: [0.09, 0.24, 0.43, 0.64, 0.85],
    itemRowFractions: [0.06, 0.29, 0.54, 0.78],
    shortcut: {
      name: 'Sandbar Cut',
      startFrac: 0.48,
      endFrac: 0.62,
      width: 11,
    },
  },
  {
    id: 'canyon-mesa',
    name: 'Canyon Mesa Loop',
    subtitle: 'Red Rock Arches • Mesa Gap Shortcut',
    difficulty: 'Desert Pro',
    swatch: 'linear-gradient(90deg, #ea580c, #f59e0b, #7c2d12)',
    roadWidth: 17.5,
    theme: {
      skyTop: '#c2410c',
      skyMid: '#f97316',
      skyHorizon: '#fde68a',
      sunColor: '#fff7ed',
      sunGlow: 'rgba(251, 146, 60, 0.55)',
      oceanColor: '#b45309',
      horizonHills: '#9a3412',
      groundMain: '#d97742',
      groundAlt: '#c86634',
      roadMain: '#3f3632',
      roadAlt: '#4b403b',
      curbA: '#f59e0b',
      curbB: '#fffbeb',
      lineColor: 'rgba(254, 243, 199, 0.75)',
      shortcutColor: '#b4532a',
      shortcutEdge: '#fde68a',
      propType: 'mesa',
      bannerA: '#f59e0b',
      bannerB: '#ef4444',
      isNight: false,
    },
    controlPoints: [
      [0, 0, 0],
      [0, 130, 2],
      [75, 240, 8],
      [200, 265, 11],
      [310, 190, 6],
      [330, 60, 2],
      [240, -15, 0],
      [285, -135, 4],
      [215, -245, 7],
      [95, -250, 3],
      [15, -170, 1],
      [-55, -100, 0],
    ],
    boostFractions: [0.11, 0.31, 0.52, 0.71, 0.88],
    itemRowFractions: [0.07, 0.34, 0.59, 0.81],
    shortcut: {
      name: 'Mesa Gap',
      startFrac: 0.44,
      endFrac: 0.58,
      width: 10.5,
    },
  },
  {
    id: 'starlight-marina',
    name: 'Starlight Marina',
    subtitle: 'Neon Harbor • Pier Chicane Shortcut',
    difficulty: 'Night Master',
    swatch: 'linear-gradient(90deg, #6366f1, #ec4899, #06b6d4)',
    roadWidth: 17.5,
    theme: {
      skyTop: '#0f172a',
      skyMid: '#312e81',
      skyHorizon: '#be185d',
      sunColor: '#fbcfe8',
      sunGlow: 'rgba(236, 72, 153, 0.5)',
      oceanColor: '#1e1b4b',
      horizonHills: '#4c1d95',
      groundMain: '#1e293b',
      groundAlt: '#263449',
      roadMain: '#1e2438',
      roadAlt: '#27304a',
      curbA: '#06b6d4',
      curbB: '#f472b6',
      lineColor: 'rgba(103, 232, 249, 0.75)',
      shortcutColor: '#312e81',
      shortcutEdge: '#38bdf8',
      propType: 'neon-palm',
      bannerA: '#06b6d4',
      bannerB: '#ec4899',
      isNight: true,
    },
    controlPoints: [
      [0, 0, 0],
      [0, 135, 0],
      [60, 255, 4],
      [175, 310, 7],
      [295, 250, 5],
      [310, 130, 2],
      [215, 70, 1],
      [255, -55, 3],
      [215, -195, 6],
      [95, -245, 2],
      [-25, -185, 0],
      [-45, -80, 0],
    ],
    boostFractions: [0.08, 0.22, 0.41, 0.62, 0.83, 0.93],
    itemRowFractions: [0.06, 0.27, 0.51, 0.76],
    shortcut: {
      name: 'Harbor Pier',
      startFrac: 0.46,
      endFrac: 0.60,
      width: 10.5,
    },
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildSplinePoints(controlPoints, targetCount = 320) {
  const raw = [];
  const n = controlPoints.length;
  const stepsPerSpan = 28;
  for (let i = 0; i < n; i++) {
    const p0 = controlPoints[(i - 1 + n) % n];
    const p1 = controlPoints[i];
    const p2 = controlPoints[(i + 1) % n];
    const p3 = controlPoints[(i + 2) % n];
    for (let s = 0; s < stepsPerSpan; s++) {
      const t = s / stepsPerSpan;
      raw.push({
        x: catmullRom(p0[0], p1[0], p2[0], p3[0], t),
        z: catmullRom(p0[1], p1[1], p2[1], p3[1], t),
        y: catmullRom(p0[2], p1[2], p2[2], p3[2], t),
      });
    }
  }

  // Arc-length parameterization for uniform spacing
  const cumLen = [0];
  let totalLen = 0;
  for (let i = 1; i <= raw.length; i++) {
    const prev = raw[i - 1];
    const curr = raw[i % raw.length];
    totalLen += Math.hypot(curr.x - prev.x, curr.z - prev.z);
    cumLen.push(totalLen);
  }

  const segments = [];
  let cursor = 0;
  for (let i = 0; i < targetCount; i++) {
    const targetDist = (i / targetCount) * totalLen;
    while (cursor < raw.length - 1 && cumLen[cursor + 1] < targetDist) {
      cursor++;
    }
    const span = Math.max(0.0001, cumLen[cursor + 1] - cumLen[cursor]);
    const localT = (targetDist - cumLen[cursor]) / span;
    const a = raw[cursor];
    const b = raw[(cursor + 1) % raw.length];
    segments.push({
      index: i,
      x: a.x + (b.x - a.x) * localT,
      z: a.z + (b.z - a.z) * localT,
      y: a.y + (b.y - a.y) * localT,
      dist: targetDist,
      tx: 0,
      tz: 1,
      nx: 1,
      nz: 0,
      curvature: 0,
    });
  }

  // Compute tangents, normals, and curvature
  for (let i = 0; i < targetCount; i++) {
    const prev = segments[(i - 1 + targetCount) % targetCount];
    const next = segments[(i + 1) % targetCount];
    const dx = next.x - prev.x;
    const dz = next.z - prev.z;
    const len = Math.hypot(dx, dz) || 1;
    segments[i].tx = dx / len;
    segments[i].tz = dz / len;
    segments[i].nx = dz / len;
    segments[i].nz = -dx / len;
  }

  for (let i = 0; i < targetCount; i++) {
    const prev = segments[(i - 2 + targetCount) % targetCount];
    const next = segments[(i + 2) % targetCount];
    const cross = prev.tx * next.tz - prev.tz * next.tx;
    segments[i].curvature = cross;
  }

  return { segments, totalLen };
}

function buildTrackInstance(bp) {
  const { segments, totalLen } = buildSplinePoints(bp.controlPoints, 320);
  const count = segments.length;

  // Compute bounding box for minimap
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const s of segments) {
    if (s.x < minX) minX = s.x;
    if (s.x > maxX) maxX = s.x;
    if (s.z < minZ) minZ = s.z;
    if (s.z > maxZ) maxZ = s.z;
  }

  // Build boost pads
  const boostPads = bp.boostFractions.map((frac, idx) => {
    const segIdx = Math.floor(frac * count) % count;
    const lateral = idx % 2 === 0 ? -bp.roadWidth * 0.24 : bp.roadWidth * 0.24;
    const seg = segments[segIdx];
    return {
      segIdx,
      lateral,
      x: seg.x + seg.nx * lateral,
      z: seg.z + seg.nz * lateral,
      y: seg.y,
      width: 5.5,
      length: 9.5,
    };
  });

  // Build item boxes (rows of 3 across the track)
  const itemBoxes = [];
  for (const frac of bp.itemRowFractions) {
    const segIdx = Math.floor(frac * count) % count;
    const seg = segments[segIdx];
    for (const lane of [-0.46, 0, 0.46]) {
      const lat = lane * bp.roadWidth * 0.72;
      itemBoxes.push({
        id: itemBoxes.length,
        segIdx,
        x: seg.x + seg.nx * lat,
        z: seg.z + seg.nz * lat,
        y: seg.y + 1.4,
        respawn: 0,
        phase: itemBoxes.length * 1.1,
      });
    }
  }

  // Build shortcut ribbon connecting startFrac -> endFrac
  const scStartIdx = Math.floor(bp.shortcut.startFrac * count) % count;
  const scEndIdx = Math.floor(bp.shortcut.endFrac * count) % count;
  const scA = segments[scStartIdx];
  const scB = segments[scEndIdx];
  const shortcutNodes = [];
  const scSteps = 18;
  for (let i = 0; i <= scSteps; i++) {
    const t = i / scSteps;
    shortcutNodes.push({
      x: scA.x + (scB.x - scA.x) * t,
      z: scA.z + (scB.z - scA.z) * t,
      y: scA.y + (scB.y - scA.y) * t,
    });
  }
  const shortcut = {
    ...bp.shortcut,
    startIdx: scStartIdx,
    endIdx: scEndIdx,
    nodes: shortcutNodes,
  };

  // Build scenic props: grandstands near start/finish, palm trees / arches / banners all along track
  const props = [];
  const halfW = bp.roadWidth * 0.5;

  // Grandstands flanking the starting straight
  for (const gsIdx of [312, 318, 6, 14]) {
    const seg = segments[gsIdx % count];
    props.push({
      kind: 'grandstand',
      side: -1,
      x: seg.x - seg.nx * (halfW + 13.5),
      z: seg.z - seg.nz * (halfW + 13.5),
      y: seg.y,
      yaw: Math.atan2(seg.tx, seg.tz),
      segIdx: gsIdx % count,
    });
    props.push({
      kind: 'grandstand',
      side: 1,
      x: seg.x + seg.nx * (halfW + 13.5),
      z: seg.z + seg.nz * (halfW + 13.5),
      y: seg.y,
      yaw: Math.atan2(seg.tx, seg.tz),
      segIdx: gsIdx % count,
    });
  }

  // Palms, banners, rocks, and corner arrows around the full loop
  for (let i = 0; i < count; i += 4) {
    const seg = segments[i];
    const nearStart = i < 20 || i > count - 16;
    const sideOffset = halfW + (nearStart ? 24 : 7.5 + ((i * 17) % 11));
    const side = (i / 4) % 2 === 0 ? 1 : -1;

    props.push({
      kind: bp.theme.propType,
      x: seg.x + seg.nx * sideOffset * side,
      z: seg.z + seg.nz * sideOffset * side,
      y: seg.y,
      scale: 0.85 + ((i * 29) % 10) * 0.045,
      swaySeed: i * 0.7,
      segIdx: i,
    });

    // Secondary outer palm/prop on the opposite side for rich framing
    if (i % 8 === 0 && !nearStart) {
      const oppOffset = halfW + 10 + ((i * 13) % 12);
      props.push({
        kind: bp.theme.propType,
        x: seg.x - seg.nx * oppOffset * side,
        z: seg.z - seg.nz * oppOffset * side,
        y: seg.y,
        scale: 0.9 + ((i * 19) % 8) * 0.04,
        swaySeed: i * 1.3,
        segIdx: i,
      });
    }

    // Trackside banners on sharp curves
    if (Math.abs(seg.curvature) > 0.045 && i % 8 === 4) {
      const outerSide = seg.curvature > 0 ? -1 : 1;
      props.push({
        kind: 'banner',
        x: seg.x + seg.nx * (halfW + 4.2) * outerSide,
        z: seg.z + seg.nz * (halfW + 4.2) * outerSide,
        y: seg.y,
        color: i % 16 === 4 ? bp.theme.bannerA : bp.theme.bannerB,
        segIdx: i,
      });
    }
  }

  return {
    ...bp,
    segments,
    totalLen,
    bounds: { minX, maxX, minZ, maxZ },
    boostPads,
    itemBoxes,
    shortcut,
    props,
  };
}

export const TRACKS = TRACK_BLUEPRINTS.map(buildTrackInstance);

export function findNearestSegment(track, x, z, hintIndex = -1) {
  const segs = track.segments;
  const n = segs.length;
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex >= 0) {
    // Search local window first for speed and continuity
    const windowSize = 26;
    for (let offset = -windowSize; offset <= windowSize; offset++) {
      const idx = (hintIndex + offset + n) % n;
      const dx = x - segs[idx].x;
      const dz = z - segs[idx].z;
      const d2 = dx * dx + dz * dz;
      if (d2 < bestDistSq) {
        bestDistSq = d2;
        bestIdx = idx;
      }
    }
    if (bestDistSq < 1800) {
      return { index: bestIdx, dist: Math.sqrt(bestDistSq), seg: segs[bestIdx] };
    }
  }

  for (let i = 0; i < n; i++) {
    const dx = x - segs[i].x;
    const dz = z - segs[i].z;
    const d2 = dx * dx + dz * dz;
    if (d2 < bestDistSq) {
      bestDistSq = d2;
      bestIdx = i;
    }
  }
  return { index: bestIdx, dist: Math.sqrt(bestDistSq), seg: segs[bestIdx] };
}

export function isOnShortcut(track, x, z) {
  const nodes = track.shortcut.nodes;
  const halfW = track.shortcut.width * 0.55;
  const halfWSq = halfW * halfW;
  for (let i = 0; i < nodes.length; i++) {
    const dx = x - nodes[i].x;
    const dz = z - nodes[i].z;
    if (dx * dx + dz * dz <= halfWSq) return true;
  }
  return false;
}

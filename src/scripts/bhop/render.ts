// Two ways to draw the course: in text characters like the portrait (one ray per character), or as plain lines.
import type { Box, Player, Vec } from './physics';

export type Camera = { eye: Vec; f: Vec; r: Vec; u: Vec; focal: number; W: number; H: number };
/**
 * band: mark the start, checkpoints and finish with a highlighter band behind ink, instead of highlighter-coloured ink.
 * Light mode needs it, because its pale highlighter is too faint as text on a light page.
 */
export type Colours = { ink: string; accent: string; faint: string; band: boolean; font: string };

export function camera(player: Player, fovDegrees: number, W: number, H: number): Camera {
  const cy = Math.cos(player.yaw), sy = Math.sin(player.yaw), cp = Math.cos(player.pitch), sp = Math.sin(player.pitch);
  const f = { x: cy * cp, y: sy * cp, z: sp };
  const r = { x: sy, y: -cy, z: 0 };
  const u = { x: r.y * f.z - r.z * f.y, y: r.z * f.x - r.x * f.z, z: r.x * f.y - r.y * f.x };
  return { eye: { x: player.pos.x, y: player.pos.y, z: player.pos.z + 64 }, f, r, u, focal: W / 2 / Math.tan((fovDegrees * Math.PI) / 180 / 2), W, H };
}

const RAMP = ' .:-=+*#%@';
// How bright each face is: tops catch the light, undersides barely show.
const SIDE_LIGHT = [0.62, 0.45];
const TOP_LIGHT = 1;
const UNDER_LIGHT = 0.25;
const VOID_Z = -1400;
const VOID_GRID = 256;
const FOG = 7000;
const marked = (b: Box) => !!b.kind && b.kind !== 'block';

export function drawText(ctx: CanvasRenderingContext2D, cam: Camera, boxes: Box[], size: number, colours: Colours) {
  const { eye, f, r, u, focal, W, H } = cam;
  const cellW = size * 0.6, cellH = size;
  const cols = Math.floor(W / cellW), rows = Math.floor(H / cellH);
  ctx.font = `${size}px ${colours.font}`;
  ctx.textBaseline = 'top';
  // Boxes relative to the eye, so each ray starts at the origin.
  const rel = boxes.map((b) => ({
    lo: [b.min.x - eye.x, b.min.y - eye.y, b.min.z - eye.z],
    hi: [b.max.x - eye.x, b.max.y - eye.y, b.max.z - eye.z],
    marked: marked(b),
  }));
  const d = [0, 0, 0];
  for (let row = 0; row < rows; row++) {
    const b = (H / 2 - (row + 0.5) * cellH) / focal;
    for (let col = 0; col < cols; col++) {
      const a = ((col + 0.5) * cellW - W / 2) / focal;
      d[0] = f.x + r.x * a + u.x * b;
      d[1] = f.y + r.y * a + u.y * b;
      d[2] = f.z + r.z * a + u.z * b;
      let best = Infinity, hitAxis = 0;
      let hit: (typeof rel)[number] | null = null;
      for (const box of rel) {
        let near = -Infinity, far = Infinity, axis = 0;
        for (let k = 0; k < 3; k++) {
          if (d[k] === 0) {
            if (box.lo[k] > 0 || box.hi[k] < 0) {
              near = Infinity;
              break;
            }
            continue;
          }
          let t1 = box.lo[k] / d[k], t2 = box.hi[k] / d[k];
          if (t1 > t2) [t1, t2] = [t2, t1];
          if (t1 > near) {
            near = t1;
            axis = k;
          }
          if (t2 < far) far = t2;
          if (near > far) break;
        }
        if (near <= far && near > 0 && near < best) {
          best = near;
          hit = box;
          hitAxis = axis;
        }
      }
      const length = Math.hypot(d[0], d[1], d[2]);
      let level = 0, colour = colours.ink, goal = false;
      if (hit) {
        const dist = best * length;
        const p = [d[0] * best, d[1] * best, d[2] * best];
        const up = hitAxis === 2 && d[2] < 0;
        let light = hitAxis === 2 ? (up ? TOP_LIGHT : UNDER_LIGHT) : SIDE_LIGHT[hitAxis];
        // Outline the faces so platforms read as shapes; the line thickens with distance to stay visible.
        const edge = dist * 0.004 + 1.5;
        let onEdge = false;
        for (let k = 0; k < 3; k++) if (k !== hitAxis && (p[k] - hit.lo[k] < edge || hit.hi[k] - p[k] < edge)) onEdge = true;
        // A 64-unit grid on the tops makes your speed visible.
        if (up && !onEdge) {
          const gx = (((p[0] + eye.x) % 64) + 64) % 64, gy = (((p[1] + eye.y) % 64) + 64) % 64;
          light *= gx < edge * 0.6 || gy < edge * 0.6 ? 0.72 : 0.55;
        }
        if (onEdge) light = 1;
        level = light * Math.max(0.18, 1 - dist / FOG);
        // Goals are outlined, not filled, so they don't flood the view.
        goal = hit.marked && (onEdge || (up && light > 0.6));
        if (goal && !colours.band) colour = colours.accent;
      } else if (d[2] < 0) {
        // The void: a faint grid far below.
        const t = (VOID_Z - eye.z) / d[2];
        const x = d[0] * t + eye.x, y = d[1] * t + eye.y;
        const w = t * length * 0.004 + 6;
        const gx = ((x % VOID_GRID) + VOID_GRID) % VOID_GRID, gy = ((y % VOID_GRID) + VOID_GRID) % VOID_GRID;
        if (gx < w || gy < w) {
          level = 0.16 * Math.max(0, 1 - (t * length) / (FOG * 1.6));
          colour = colours.faint;
        }
      }
      if (level <= 0.04) continue;
      if (goal && colours.band) {
        ctx.globalAlpha = 1;
        ctx.fillStyle = colours.accent;
        ctx.fillRect(col * cellW, row * cellH, cellW + 0.5, cellH + 0.5);
      }
      const ch = RAMP[Math.min(RAMP.length - 1, Math.max(1, Math.floor(level * RAMP.length)))];
      ctx.fillStyle = colour;
      ctx.globalAlpha = 0.25 + 0.75 * level;
      ctx.fillText(ch, col * cellW, row * cellH);
    }
  }
  ctx.globalAlpha = 1;
}

const EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];

export function drawLines(ctx: CanvasRenderingContext2D, cam: Camera, boxes: Box[], colours: Colours) {
  const { eye, f, r, u, focal, W, H } = cam;
  const near = 4;
  const toCam = (p: Vec) => {
    const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
    return { x: d.x * r.x + d.y * r.y + d.z * r.z, y: d.x * u.x + d.y * u.y + d.z * u.z, z: d.x * f.x + d.y * f.y + d.z * f.z };
  };
  const line = (a: Vec, b: Vec) => {
    let A = toCam(a), B = toCam(b);
    if (A.z < near && B.z < near) return;
    if (A.z < near) {
      const t = (near - A.z) / (B.z - A.z);
      A = { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t, z: near };
    }
    if (B.z < near) {
      const t = (near - B.z) / (A.z - B.z);
      B = { x: B.x + (A.x - B.x) * t, y: B.y + (A.y - B.y) * t, z: near };
    }
    ctx.moveTo(W / 2 + (A.x / A.z) * focal, H / 2 - (A.y / A.z) * focal);
    ctx.lineTo(W / 2 + (B.x / B.z) * focal, H / 2 - (B.y / B.z) * focal);
  };
  const outline = (b: Box) => {
    const { min: n, max: m } = b;
    const c = [
      { x: n.x, y: n.y, z: n.z }, { x: m.x, y: n.y, z: n.z }, { x: m.x, y: m.y, z: n.z }, { x: n.x, y: m.y, z: n.z },
      { x: n.x, y: n.y, z: m.z }, { x: m.x, y: n.y, z: m.z }, { x: m.x, y: m.y, z: m.z }, { x: n.x, y: m.y, z: m.z },
    ];
    ctx.beginPath();
    for (const [i, j] of EDGES) line(c[i], c[j]);
    ctx.stroke();
  };
  for (const b of boxes) {
    if (marked(b) && colours.band) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = colours.accent;
      outline(b);
    }
    ctx.lineWidth = marked(b) && colours.band ? 1.5 : 1;
    ctx.strokeStyle = marked(b) && !colours.band ? colours.accent : colours.ink;
    outline(b);
  }
}

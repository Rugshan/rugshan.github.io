// Two ways to draw a course: in text characters like the portrait (one ray per character), or as plain lines.
import type { Solid, Vec } from './geometry';
import type { Player } from './physics';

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
const GRID = 64;
const FOG = 9000;
const marked = (s: Solid) => s.kind !== 'block';

// How bright a face is from which way it points: tops catch the light, slopes a little less, undersides barely show.
function faceLight(n: Vec) {
  if (n.z >= 0.7) return 1;
  if (n.z > 0.05) return 0.5 + 0.4 * n.z + 0.08 * (n.x - n.y);
  if (n.z < -0.05) return 0.25;
  return Math.abs(n.x) > Math.abs(n.y) ? 0.62 : 0.45;
}

export function drawText(ctx: CanvasRenderingContext2D, cam: Camera, solids: Solid[], voidZ: number, size: number, colours: Colours) {
  const { eye, f, r, u, focal, W, H } = cam;
  const cellW = size * 0.6, cellH = size;
  const cols = Math.floor(W / cellW), rows = Math.floor(H / cellH);
  ctx.font = `${size}px ${colours.font}`;
  ctx.textBaseline = 'top';
  // Faces relative to the eye, so each ray starts at the origin.
  const rel = solids.map((s) => ({
    planes: s.planes.map(({ n, d }) => ({ n, d: d - (n.x * eye.x + n.y * eye.y + n.z * eye.z), light: faceLight(n), grid: n.z > 0.05 })),
    marked: marked(s),
  }));
  type Face = (typeof rel)[number]['planes'][number];
  for (let row = 0; row < rows; row++) {
    const b = (H / 2 - (row + 0.5) * cellH) / focal;
    for (let col = 0; col < cols; col++) {
      const a = ((col + 0.5) * cellW - W / 2) / focal;
      const dx = f.x + r.x * a + u.x * b, dy = f.y + r.y * a + u.y * b, dz = f.z + r.z * a + u.z * b;
      // The nearest solid along the ray, and the face where the ray enters it.
      let best = Infinity;
      let hit: (typeof rel)[number] | null = null;
      let face: Face | null = null;
      for (const s of rel) {
        let near = 0, far = best;
        let entry: Face | null = null;
        for (const pl of s.planes) {
          const towards = pl.n.x * dx + pl.n.y * dy + pl.n.z * dz;
          if (towards === 0) {
            if (pl.d < 0) {
              near = Infinity;
              break;
            }
            continue;
          }
          const t = pl.d / towards;
          if (towards < 0) {
            if (t > near) {
              near = t;
              entry = pl;
            }
          } else if (t < far) far = t;
          if (near > far) break;
        }
        if (entry && near <= far && near < best) {
          best = near;
          hit = s;
          face = entry;
        }
      }
      const length = Math.hypot(dx, dy, dz);
      let level = 0, colour = colours.ink, goal = false;
      if (hit && face) {
        const dist = best * length;
        const px = dx * best, py = dy * best, pz = dz * best;
        let light = face.light;
        // Outline faces where they meet another face; the line thickens with distance to stay visible.
        const edge = dist * 0.004 + 1.5;
        let onEdge = false;
        for (const pl of hit.planes) {
          if (pl !== face && pl.d - (pl.n.x * px + pl.n.y * py + pl.n.z * pz) < edge) {
            onEdge = true;
            break;
          }
        }
        // A grid on tops and slopes makes your speed visible. Slopes use the two directions along their surface.
        if (face.grid && !onEdge) {
          const wx = px + eye.x, wy = py + eye.y, wz = pz + eye.z;
          const [g1, g2] = face.n.z >= 0.7 ? [wx, wy] : Math.abs(face.n.y) > Math.abs(face.n.x) ? [wx, wz] : [wy, wz];
          const m1 = ((g1 % GRID) + GRID) % GRID, m2 = ((g2 % GRID) + GRID) % GRID;
          light *= m1 < edge * 0.6 || m2 < edge * 0.6 ? 0.72 : 0.55;
        }
        if (onEdge) light = 1;
        level = light * Math.max(0.18, 1 - dist / FOG);
        // Goals are outlined, not filled, so they don't flood the view.
        goal = hit.marked && (onEdge || (face.n.z >= 0.7 && light > 0.6));
        if (goal && !colours.band) colour = colours.accent;
      } else if (dz < 0) {
        // The void: a faint grid far below.
        const t = (voidZ - eye.z) / dz;
        const x = dx * t + eye.x, y = dy * t + eye.y;
        const w = t * length * 0.004 + 6;
        const gx = ((x % 256) + 256) % 256, gy = ((y % 256) + 256) % 256;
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

export function drawLines(ctx: CanvasRenderingContext2D, cam: Camera, solids: Solid[], colours: Colours) {
  const { eye, f, r, u, focal, W, H } = cam;
  const near = 4;
  const toCam = (p: Vec) => {
    const d = { x: p.x - eye.x, y: p.y - eye.y, z: p.z - eye.z };
    return { x: d.x * r.x + d.y * r.y + d.z * r.z, y: d.x * u.x + d.y * u.y + d.z * u.z, z: d.x * f.x + d.y * f.y + d.z * f.z };
  };
  const outline = (s: Solid) => {
    ctx.beginPath();
    for (const [a, b] of s.edges) {
      let A = toCam(a), B = toCam(b);
      if (A.z < near && B.z < near) continue;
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
    }
    ctx.stroke();
  };
  for (const s of solids) {
    if (marked(s) && colours.band) {
      ctx.lineWidth = 6;
      ctx.strokeStyle = colours.accent;
      outline(s);
    }
    ctx.lineWidth = marked(s) && colours.band ? 1.5 : 1;
    ctx.strokeStyle = marked(s) && !colours.band ? colours.accent : colours.ink;
    outline(s);
  }
}

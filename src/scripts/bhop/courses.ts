// The bhop and surf courses. Both are floating solids over a void, with a start, checkpoints and a finish.
import { box, ramp, type Kind, type Solid, type Vec } from './geometry';

// A flat platform: its outline and the height of its top. Platforms are 32 units thick.
export type Pad = { x0: number; x1: number; y0: number; y1: number; top: number; kind?: Kind };
export type Area = { x0: number; x1: number; y0: number; y1: number; top: number };
export type Course = {
  solids: Solid[];
  spawns: { x: number; y: number; z: number; yaw: number }[]; // where you start, then where each checkpoint puts you back
  start: Area;
  checkpoints: Area[];
  finish: Area;
  fallLimit: number; // below this you have fallen off
  voidZ: number; // where the faint grid of the void is drawn
};

const pad = (p: Pad) => box(p.x0, p.x1, p.y0, p.y1, p.top - 32, p.top, p.kind);
const centre = (p: Pad, yaw = 0) => ({ x: (p.x0 + p.x1) / 2, y: (p.y0 + p.y1) / 2, z: p.top, yaw });
export const inside = (pos: Vec, a: Area) => pos.x >= a.x0 && pos.x <= a.x1 && pos.y >= a.y0 && pos.y <= a.y1;

// Bhop: islands with gaps that need more speed as you go. You are in the air about 0.75 s a jump,
// so a gap of g units needs roughly g / 0.75 u/s.
export const BHOP_PADS: Pad[] = [{ x0: -256, x1: 256, y0: -256, y1: 256, top: 0, kind: 'start' }];
// Section 1: wide islands and 128-unit gaps, to learn the rhythm at running speed.
for (let i = 0; i < 5; i++) BHOP_PADS.push({ x0: 384 + i * 512, x1: 768 + i * 512, y0: -192, y1: 192, top: 0 });
BHOP_PADS.push({ x0: 2944, x1: 3456, y0: -320, y1: 320, top: 0, kind: 'checkpoint' });
// Section 2: smaller islands weaving left and right and climbing a little, with 192-unit gaps (about 260 u/s).
for (let i = 0; i < 6; i++) {
  const y = i % 2 ? -160 : 160;
  BHOP_PADS.push({ x0: 3648 + i * 448, x1: 3904 + i * 448, y0: y - 128, y1: y + 128, top: 16 * (i + 1) });
}
BHOP_PADS.push({ x0: 6336, x1: 6848, y0: -320, y1: 320, top: 96, kind: 'checkpoint' });
// Section 3: turn left and keep your speed through 256-unit gaps (about 340 u/s).
for (let i = 0; i < 5; i++) BHOP_PADS.push({ x0: 6464, x1: 6720, y0: 576 + i * 480, y1: 800 + i * 480, top: 96 });
BHOP_PADS.push({ x0: 6336, x1: 6848, y0: 2976, y1: 3488, top: 96, kind: 'finish' });

const bhopCheckpoints = BHOP_PADS.filter((p) => p.kind === 'checkpoint');
export const BHOP_COURSE: Course = {
  solids: BHOP_PADS.map(pad),
  spawns: [centre(BHOP_PADS[0]), centre(bhopCheckpoints[0]), centre(bhopCheckpoints[1], Math.PI / 2)],
  start: BHOP_PADS[0],
  checkpoints: bhopCheckpoints,
  finish: BHOP_PADS[BHOP_PADS.length - 1],
  fallLimit: -600,
  voidZ: -1400,
};

// Surf: long ramps sloping downhill. Their sides drop 320 over 256 (about 51°), too steep to stand on.
// Each ridge runs from (ax, ay) at height top0 to (bx, by) at top1.
export const SURF_RAMPS = [
  // Stage 1: walk off the start and drop onto the first ramp.
  { ax: 400, ay: -200, bx: 4400, by: -200, top0: 1900, top1: 1500 },
  // Stage 2: fly across onto the other side of the next one.
  { ax: 5000, ay: 200, bx: 9000, by: 200, top0: 1150, top1: 750 },
  // Stage 3: from checkpoint 1, a steeper ramp.
  { ax: 10450, ay: -200, bx: 15450, by: -200, top0: -250, top1: -850 },
  // Stage 4: from checkpoint 2, a ramp that bends off to the left, so you steer with it.
  { ax: 16850, ay: -200, bx: 20475, by: 1490, top0: -1550, top1: -2150 },
  // Stage 5: straighten out and fly to the finish.
  { ax: 21000, ay: 1450, bx: 25000, by: 1450, top0: -2500, top1: -3100 },
];
const SURF_PADS: Pad[] = [
  { x0: -256, x1: 256, y0: -256, y1: 256, top: 2000, kind: 'start' },
  { x0: 9600, x1: 10400, y0: -480, y1: 480, top: -100, kind: 'checkpoint' },
  { x0: 16000, x1: 16800, y0: -480, y1: 480, top: -1400, kind: 'checkpoint' },
  // Long, because you arrive at about 1,400 u/s.
  { x0: 25700, x1: 27700, y0: 900, y1: 2100, top: -3800, kind: 'finish' },
];
const surfCheckpoints = SURF_PADS.filter((p) => p.kind === 'checkpoint');
export const SURF_COURSE: Course = {
  solids: [...SURF_PADS.map(pad), ...SURF_RAMPS.map((r) => ramp(r.ax, r.ay, r.bx, r.by, r.top0, r.top1, 256, 320))],
  spawns: [centre(SURF_PADS[0]), ...surfCheckpoints.map((p) => centre(p))],
  start: SURF_PADS[0],
  checkpoints: surfCheckpoints,
  finish: SURF_PADS[3],
  fallLimit: -4600,
  voidZ: -5400,
};

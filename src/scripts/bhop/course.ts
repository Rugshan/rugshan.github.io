// Floating platforms over a void, with gaps that need more speed as you go.
// You are in the air about 0.75 s a jump, so a gap of g units needs roughly g / 0.75 u/s.
import type { Box, Vec } from './physics';

const THICK = 32;
const box = (x0: number, x1: number, y0: number, y1: number, top: number, kind: Box['kind'] = 'block'): Box => ({
  min: { x: x0, y: y0, z: top - THICK },
  max: { x: x1, y: y1, z: top },
  kind,
});

const boxes: Box[] = [box(-256, 256, -256, 256, 0, 'start')];
// Section 1: wide islands and 128-unit gaps, to learn the rhythm at running speed.
for (let i = 0; i < 5; i++) boxes.push(box(384 + i * 512, 768 + i * 512, -192, 192, 0));
boxes.push(box(2944, 3456, -320, 320, 0, 'checkpoint'));
// Section 2: smaller islands weaving left and right and climbing a little, with 192-unit gaps (about 260 u/s).
for (let i = 0; i < 6; i++) {
  const y = i % 2 ? -160 : 160;
  boxes.push(box(3648 + i * 448, 3904 + i * 448, y - 128, y + 128, 16 * (i + 1)));
}
boxes.push(box(6336, 6848, -320, 320, 96, 'checkpoint'));
// Section 3: turn left and keep your speed through 256-unit gaps (about 340 u/s).
for (let i = 0; i < 5; i++) boxes.push(box(6464, 6720, 576 + i * 480, 800 + i * 480, 96));
boxes.push(box(6336, 6848, 2976, 3488, 96, 'finish'));

const centre = (b: Box) => ({ x: (b.min.x + b.max.x) / 2, y: (b.min.y + b.max.y) / 2, z: b.max.z });
const checkpoints = boxes.filter((b) => b.kind === 'checkpoint');

export const COURSE = {
  boxes,
  // Where you come back after falling, and which way you face.
  spawns: [
    { ...centre(boxes[0]), yaw: 0 },
    { ...centre(checkpoints[0]), yaw: 0 },
    { ...centre(checkpoints[1]), yaw: Math.PI / 2 },
  ],
  checkpoints,
  start: boxes[0],
  finish: boxes[boxes.length - 1],
  fallLimit: -600,
};

export const inside = (pos: Vec, b: Box) => pos.x >= b.min.x && pos.x <= b.max.x && pos.y >= b.min.y && pos.y <= b.max.y;

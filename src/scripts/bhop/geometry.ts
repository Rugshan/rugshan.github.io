// Solids are convex shapes stored as their faces. Each face is a plane with an outward normal n and offset d,
// so a point p is inside when n·p <= d for every face. Platforms and surf ramps are both just lists of faces.

export type Vec = { x: number; y: number; z: number };
export type Plane = { n: Vec; d: number };
export type Kind = 'block' | 'start' | 'checkpoint' | 'finish';
export type Solid = { planes: Plane[]; edges: [Vec, Vec][]; kind: Kind };

const sub = (a: Vec, b: Vec) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const cross = (a: Vec, b: Vec) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;

// A solid from its corners and faces (each face lists corner indices). Normals are turned to point away from the centre.
function solid(points: Vec[], faces: number[][], kind: Kind): Solid {
  const centre = points.reduce((c, p) => ({ x: c.x + p.x / points.length, y: c.y + p.y / points.length, z: c.z + p.z / points.length }), { x: 0, y: 0, z: 0 });
  const planes = faces.map((face) => {
    const [a, b, c] = face.map((i) => points[i]);
    const raw = cross(sub(b, a), sub(c, a));
    const length = Math.hypot(raw.x, raw.y, raw.z);
    let n = { x: raw.x / length, y: raw.y / length, z: raw.z / length };
    if (dot(n, sub(centre, a)) > 0) n = { x: -n.x, y: -n.y, z: -n.z };
    return { n, d: dot(n, a) };
  });
  // Edges for the lines view: pairs of corners that share two faces.
  const edges: [Vec, Vec][] = [];
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      if (faces.filter((face) => face.includes(i) && face.includes(j)).length === 2) edges.push([points[i], points[j]]);
    }
  }
  return { planes, edges, kind };
}

export function box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, kind: Kind = 'block') {
  const points: Vec[] = [];
  for (const z of [z0, z1]) for (const y of [y0, y1]) for (const x of [x0, x1]) points.push({ x, y, z });
  // Corner index = x + 2y + 4z.
  return solid(points, [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]], kind);
}

/**
 * A surf ramp: a long wedge with two steep sides meeting in a ridge, like an A-frame roof.
 * The ridge runs from (ax, ay, top0) to (bx, by, top1), in any direction and usually sloping down to keep you moving.
 * halfWidth is how far each side spreads from the ridge, and height is how far the sides drop.
 */
export function ramp(ax: number, ay: number, bx: number, by: number, top0: number, top1: number, halfWidth: number, height: number) {
  const length = Math.hypot(bx - ax, by - ay);
  const lx = (-(by - ay) / length) * halfWidth, ly = ((bx - ax) / length) * halfWidth; // towards the left side
  const points = [
    { x: ax, y: ay, z: top0 }, { x: ax + lx, y: ay + ly, z: top0 - height }, { x: ax - lx, y: ay - ly, z: top0 - height },
    { x: bx, y: by, z: top1 }, { x: bx + lx, y: by + ly, z: top1 - height }, { x: bx - lx, y: by - ly, z: top1 - height },
  ];
  return solid(points, [[0, 1, 2], [3, 4, 5], [0, 1, 4, 3], [0, 2, 5, 3], [1, 2, 5, 4]], 'block');
}

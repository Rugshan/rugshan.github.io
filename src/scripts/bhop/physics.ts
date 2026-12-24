// Player movement in the style of classic arena shooters, for the bhop and surf games.
// Units are game units (about an inch); speeds are units per second; z is up.
// A face steeper than about 45° can't be stood on. Touching one keeps you in the air and redirects your velocity
// along it every tick, so strafing into a surf ramp holds you up while gravity slides you along.
import { box, type Solid, type Vec } from './geometry';

export type Feel = typeof BHOP_FEEL;
export type Input = { forward: number; side: number; jump: boolean; turn: number };
export type Stats = { jumps: number; perfect: number; lastGain: number; best: number; takeoff: number; airTicks: number; syncTicks: number; groundTicks: number };
export type Player = { pos: Vec; vel: Vec; yaw: number; pitch: number; onGround: boolean; surfing: boolean; jumpHeld: boolean; stats: Stats };

export const BHOP_FEEL = {
  tickrate: 100,
  gravity: 800,
  maxspeed: 250,
  accelerate: 5,
  // Bunny-hop servers raised air acceleration well above the usual 10, which makes strafing forgiving.
  airaccelerate: 100,
  friction: 4,
  stopspeed: 75,
  jumpSpeed: Math.sqrt(2 * 800 * 57), // a 57-unit jump, about 0.75 s in the air
  // Only this much of the wish speed counts in the air. Strafe gains come from this cap.
  airCap: 30,
  maxvelocity: 3500, // a limit on each axis, so nothing runs away
};
// Surf servers commonly ran air acceleration a little higher still.
export const SURF_FEEL: Feel = { ...BHOP_FEEL, airaccelerate: 150 };

// The player is a box 32 units wide and 72 tall. pos is the centre of its feet.
export const HALF = 16;
export const HEIGHT = 72;
const EPSILON = 0.03125;
const WALKABLE = 0.7; // faces whose normal points at least this far up can be stood on
// A huge floor, for tests.
export const FLAT: Solid[] = [box(-1e5, 1e5, -1e5, 1e5, -64, 0)];

export function createPlayer(): Player {
  return {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0, // radians, 0 looks along +x
    pitch: 0,
    onGround: true,
    surfing: false,
    jumpHeld: false, // so a jump needs a fresh press when auto-hop is off
    stats: { jumps: 0, perfect: 0, lastGain: 0, best: 0, takeoff: 0, airTicks: 0, syncTicks: 0, groundTicks: 0 },
  };
}

export const horizontalSpeed = (v: Vec) => Math.hypot(v.x, v.y);

// How far the player's box is clear of a face; negative means it reaches past it. The box's nearest point
// to the face depends on which way the face points.
function clearance(pos: Vec, { n, d }: Solid['planes'][number]) {
  const reach = -Math.abs(n.x) * HALF - Math.abs(n.y) * HALF + Math.min(0, n.z * HEIGHT);
  return n.x * pos.x + n.y * pos.y + n.z * pos.z + reach - d;
}

// The face of a solid we ran into moving from `from` to `to`, or null if `to` is clear of it. It is the face
// crossed last, as in a ray-box test, which picks the top rather than the side when you land on an edge.
function contact(from: Vec, to: Vec, solid: Solid) {
  let crossed = null, latest = -Infinity, shallowest = solid.planes[0], least = -Infinity;
  for (const plane of solid.planes) {
    const now = clearance(to, plane);
    if (now >= 0) return null;
    if (now > least) {
      least = now;
      shallowest = plane;
    }
    const before = clearance(from, plane);
    if (before >= 0) {
      const t = before / (before - now);
      if (t > latest) {
        latest = t;
        crossed = plane;
      }
    }
  }
  const plane = crossed ?? shallowest;
  return { plane, depth: clearance(to, plane) };
}

// Move by the velocity, pushing out of solids and removing the part of the velocity that goes into them.
function move(p: Player, dt: number, solids: Solid[]) {
  const from = { ...p.pos };
  p.pos.x += p.vel.x * dt;
  p.pos.y += p.vel.y * dt;
  p.pos.z += p.vel.z * dt;
  let landed = false, surfed = false;
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (const solid of solids) {
      const hit = contact(from, p.pos, solid);
      if (!hit) continue;
      touched = true;
      const { n } = hit.plane;
      const push = -hit.depth + EPSILON;
      p.pos.x += n.x * push;
      p.pos.y += n.y * push;
      p.pos.z += n.z * push;
      const into = p.vel.x * n.x + p.vel.y * n.y + p.vel.z * n.z;
      if (into < 0) {
        p.vel.x -= n.x * into;
        p.vel.y -= n.y * into;
        p.vel.z -= n.z * into;
      }
      if (n.z >= WALKABLE) landed = true;
      else if (n.z > 0.05) surfed = true;
    }
    if (!touched) break;
  }
  return { landed, surfed };
}

// Is there something to stand on just below?
function groundBelow(pos: Vec, solids: Solid[]) {
  const below = { x: pos.x, y: pos.y, z: pos.z - 0.5 };
  return solids.some((solid) => {
    const hit = contact(pos, below, solid);
    return !!hit && hit.plane.n.z >= WALKABLE;
  });
}

function friction(p: Player, s: Feel, dt: number) {
  const speed = horizontalSpeed(p.vel);
  if (speed < 0.1) {
    p.vel.x = 0;
    p.vel.y = 0;
    return;
  }
  // Below stopspeed, friction acts as if you were going at stopspeed, so you come to a halt quickly.
  const control = Math.max(speed, s.stopspeed);
  const newSpeed = Math.max(0, speed - control * s.friction * dt);
  p.vel.x *= newSpeed / speed;
  p.vel.y *= newSpeed / speed;
}

// Accelerate towards dir, but only up to wishspeed along that direction. In the air the cap is tiny,
// yet when you strafe and turn together the added velocity is sideways to your motion, so total speed grows.
function accelerate(p: Player, dir: { x: number; y: number }, wishspeed: number, accel: number, cap: number, dt: number) {
  const current = p.vel.x * dir.x + p.vel.y * dir.y;
  const add = Math.min(wishspeed, cap) - current;
  if (add <= 0) return;
  const amount = Math.min(accel * wishspeed * dt, add);
  p.vel.x += amount * dir.x;
  p.vel.y += amount * dir.y;
}

/** Advance one physics tick. side is positive to the right; turn is the radians turned this tick. */
export function step(p: Player, input: Input, s: Feel = BHOP_FEEL, autoHop = true, solids: Solid[] = FLAT) {
  const dt = 1 / s.tickrate;
  const fx = Math.cos(p.yaw), fy = Math.sin(p.yaw);
  const rx = Math.sin(p.yaw), ry = -Math.cos(p.yaw);
  let wx = fx * input.forward + rx * input.side;
  let wy = fy * input.forward + ry * input.side;
  const length = Math.hypot(wx, wy);
  const wishspeed = length > 0 ? s.maxspeed : 0;
  if (length > 0) {
    wx /= length;
    wy /= length;
  }
  const dir = { x: wx, y: wy };

  if (p.onGround && !groundBelow(p.pos, solids)) p.onGround = false;
  const wantsJump = input.jump && (autoHop || !p.jumpHeld);
  p.jumpHeld = input.jump;

  if (p.onGround) {
    if (wantsJump) {
      // Jumping on the landing tick skips friction entirely: the heart of bunny hopping.
      const speed = horizontalSpeed(p.vel);
      p.stats.lastGain = speed - p.stats.takeoff;
      p.stats.takeoff = speed;
      p.stats.jumps++;
      if (p.stats.groundTicks <= 1) p.stats.perfect++;
      p.vel.z = s.jumpSpeed;
      p.onGround = false;
    } else {
      p.vel.z = 0;
      friction(p, s, dt);
      accelerate(p, dir, wishspeed, s.accelerate, Infinity, dt);
      p.stats.groundTicks++;
      // Standing on the ground resets the chain.
      if (p.stats.groundTicks > 1) {
        p.stats.jumps = 0;
        p.stats.perfect = 0;
      }
    }
  }

  if (!p.onGround) {
    accelerate(p, dir, wishspeed, s.airaccelerate, s.airCap, dt);
    // Sync: the share of air ticks where you turn the same way you strafe.
    if (input.side !== 0 || input.turn !== 0) {
      p.stats.airTicks++;
      if (input.side !== 0 && Math.sign(input.turn) === Math.sign(input.side)) p.stats.syncTicks++;
    }
    p.vel.z -= s.gravity * dt;
  }
  for (const axis of ['x', 'y', 'z'] as const) p.vel[axis] = Math.max(-s.maxvelocity, Math.min(s.maxvelocity, p.vel[axis]));

  const { landed, surfed } = move(p, dt, solids);
  p.surfing = surfed && !landed;
  if (landed && !p.onGround) {
    p.onGround = true;
    p.stats.groundTicks = 0;
  }
  if (p.onGround && !groundBelow(p.pos, solids)) p.onGround = false;

  p.stats.best = Math.max(p.stats.best, horizontalSpeed(p.vel));
  return p;
}

// Player movement in the style of classic arena shooters, tuned like a community bunny-hop server.
// Units are game units (about an inch); speeds are units per second; z is up.

export type Vec = { x: number; y: number; z: number };
export type Box = { min: Vec; max: Vec; kind?: 'block' | 'start' | 'checkpoint' | 'finish' };
export type Feel = typeof FEEL;
export type Input = { forward: number; side: number; jump: boolean; turn: number };
export type Stats = { jumps: number; perfect: number; lastGain: number; best: number; takeoff: number; airTicks: number; syncTicks: number; groundTicks: number };
export type Player = { pos: Vec; vel: Vec; yaw: number; pitch: number; onGround: boolean; jumpHeld: boolean; stats: Stats };

export const FEEL = {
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
};

// The player is a box 32 units wide and 72 tall. pos is the centre of its feet.
export const HALF = 16;
export const HEIGHT = 72;
const EPSILON = 0.03125;
// A huge floor, for tests.
export const FLAT: Box[] = [{ min: { x: -1e6, y: -1e6, z: -64 }, max: { x: 1e6, y: 1e6, z: 0 } }];

export function createPlayer(): Player {
  return {
    pos: { x: 0, y: 0, z: 0 },
    vel: { x: 0, y: 0, z: 0 },
    yaw: 0, // radians, 0 looks along +x
    pitch: 0,
    onGround: true,
    jumpHeld: false, // so a jump needs a fresh press when auto-hop is off
    stats: { jumps: 0, perfect: 0, lastGain: 0, best: 0, takeoff: 0, airTicks: 0, syncTicks: 0, groundTicks: 0 },
  };
}

export const horizontalSpeed = (v: Vec) => Math.hypot(v.x, v.y);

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

function overlaps(pos: Vec, b: Box) {
  return pos.x + HALF > b.min.x && pos.x - HALF < b.max.x && pos.y + HALF > b.min.y && pos.y - HALF < b.max.y && pos.z + HEIGHT > b.min.z && pos.z < b.max.z;
}

export function standingOn(pos: Vec, boxes: Box[]) {
  return boxes.find(
    (b) => pos.x + HALF > b.min.x && pos.x - HALF < b.max.x && pos.y + HALF > b.min.y && pos.y - HALF < b.max.y && pos.z - b.max.z >= -0.01 && pos.z - b.max.z <= 0.25,
  );
}

/** Advance one physics tick. side is positive to the right; turn is the radians turned this tick. */
export function step(p: Player, input: Input, s: Feel = FEEL, autoHop = true, boxes: Box[] = FLAT) {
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

  if (p.onGround && !standingOn(p.pos, boxes)) p.onGround = false;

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

  // Move one axis at a time and push out of anything we hit. Zeroing only the blocked axis lets you slide along walls.
  for (const axis of ['x', 'y', 'z'] as const) {
    const delta = p.vel[axis] * dt;
    if (!delta) continue;
    p.pos[axis] += delta;
    for (const b of boxes) {
      if (!overlaps(p.pos, b)) continue;
      const extent = axis === 'z' ? (delta > 0 ? HEIGHT : 0) : HALF;
      p.pos[axis] = delta > 0 ? b.min[axis] - extent - EPSILON : b.max[axis] + (axis === 'z' ? 0 : HALF) + EPSILON;
      p.vel[axis] = 0;
      if (axis === 'z' && delta < 0 && !p.onGround) {
        p.onGround = true;
        p.stats.groundTicks = 0;
      }
    }
  }
  if (p.onGround && !standingOn(p.pos, boxes)) p.onGround = false;

  p.stats.best = Math.max(p.stats.best, horizontalSpeed(p.vel));
  return p;
}

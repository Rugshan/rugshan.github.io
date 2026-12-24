// The bhop and surf games, opened full screen from the console. This file and its imports load only when someone
// types one of their commands.
import './bhop.css';
import { BHOP_FEEL, SURF_FEEL, createPlayer, horizontalSpeed, step, type Player } from './physics';
import { BHOP_COURSE, SURF_COURSE, inside } from './courses';
import { camera, drawLines, drawText, type Colours } from './render';

export type Result = { time: number | null; best: number | null; newBest: boolean };
export type GameName = keyof typeof GAMES;

const GAMES = {
  bhop: {
    feel: BHOP_FEEL,
    course: BHOP_COURSE,
    intro: 'Reach the outlined platform at the end. Falling sends you back to the last checkpoint.',
    tip: 'Strafe and turn the same way in the air to gain speed',
    graphTop: 600, // the speed graph's scale, in u/s
  },
  surf: {
    feel: SURF_FEEL,
    course: SURF_COURSE,
    intro: 'Walk off the start onto the ramp, and reach the outlined platform at the end. Falling sends you back to the last checkpoint.',
    tip: 'On a ramp, hold the strafe key towards its ridge to stay on, and steer with the mouse',
    graphTop: 1500,
  },
};

type Look = 'Text' | 'Lines';
const TEXT_SIZE = 9;
const TICKRATE = BHOP_FEEL.tickrate;
// Settings are shared by both games and keep the bhop- names they launched with; best times are kept per game.
const stored = (key: string) => localStorage.getItem(`bhop-${key}`);
const store = (key: string, value: string) => localStorage.setItem(`bhop-${key}`, value);
const seconds = (ticks: number) => (ticks / TICKRATE).toFixed(2);

const markup = (name: GameName) => `
  <canvas class="bhop-world"></canvas>
  <div class="bhop-crosshair" aria-hidden="true"></div>
  <div class="bhop-timer bhop-panel" aria-hidden="true"><div class="bhop-time">0.00</div><div class="bhop-sub"></div></div>
  <div class="bhop-message" role="status"></div>
  <div class="bhop-hud bhop-panel" aria-hidden="true">
    <div class="bhop-speed"><span>0</span> <small>u/s</small></div>
    <div class="bhop-stats"></div>
    <canvas class="bhop-graph" width="260" height="60"></canvas>
  </div>
  <div class="bhop-menu">
    <div class="bhop-card">
      <h2>${name}</h2>
      <p>${GAMES[name].intro}</p>
      <p class="bhop-keys"><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> move, <kbd>Space</kbd> or scroll wheel to jump<br />
        ${GAMES[name].tip}<br />
        <kbd>R</kbd> restart, <kbd>T</kbd> switch look, <kbd>Esc</kbd> pause</p>
      <button type="button" class="bhop-play">Play</button>
      <div class="bhop-settings">
        <label>Mouse sensitivity <span class="bhop-value bhop-v-sens"></span><input class="bhop-sens" type="range" min="0.5" max="6" step="0.1" /></label>
        <label>Field of view <span class="bhop-value bhop-v-fov"></span><input class="bhop-fov" type="range" min="70" max="110" step="1" /></label>
        <div role="group" aria-label="Look"><span class="bhop-label">Look</span><div class="bhop-looks"><button type="button">Text</button><button type="button">Lines</button></div></div>
        <label class="bhop-check"><input class="bhop-autohop" type="checkbox" /> Auto-hop (hold to jump)</label>
      </div>
      <button type="button" class="bhop-quit">Quit</button>
      <p class="bhop-hint">Press <kbd>Esc</kbd> here to quit.</p>
    </div>
  </div>`;

export function startGame(name: GameName): Promise<Result> {
  const { feel, course, graphTop } = GAMES[name];
  const best = () => Number(localStorage.getItem(`${name}-best`)) || null;
  const saveBest = (time: number) => localStorage.setItem(`${name}-best`, time.toFixed(2));
  return new Promise((resolve) => {
    const root = document.createElement('div');
    root.className = 'bhop';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', name);
    root.innerHTML = markup(name);
    const $ = <T extends Element>(selector: string) => root.querySelector(selector) as T;
    const world = $<HTMLCanvasElement>('.bhop-world');
    const ctx = world.getContext('2d')!;
    const graph = $<HTMLCanvasElement>('.bhop-graph');
    const gctx = graph.getContext('2d')!;
    const menu = $<HTMLElement>('.bhop-menu');
    const play = $<HTMLButtonElement>('.bhop-play');
    const message = $<HTMLElement>('.bhop-message');

    // Everything behind the game is out of reach until it closes.
    const behind = [...document.body.children].filter((child) => !(child as HTMLElement).inert) as HTMLElement[];
    behind.forEach((child) => (child.inert = true));
    const opener = document.activeElement as HTMLElement | null;
    document.body.append(root);
    document.documentElement.classList.add('bhop-open');

    const settings = {
      sens: Number(stored('sens')) || 2,
      fov: Number(stored('fov')) || 90,
      look: (stored('look') === 'Lines' ? 'Lines' : 'Text') as Look,
      autoHop: stored('autohop') !== 'off',
    };

    // Theme colours are read once and again whenever the theme or highlighter changes.
    let colours: Colours;
    const readColours = () => {
      const style = getComputedStyle(document.documentElement);
      const css = (name: string) => style.getPropertyValue(name).trim();
      colours = { ink: css('--ink'), accent: css('--highlight'), faint: css('--support'), font: css('--font-console'), band: document.documentElement.dataset.theme === 'light' };
    };
    readColours();
    document.addEventListener('designchange', readColours);

    let player: Player;
    let run = { checkpoint: 0, ticks: 0, timing: false, finished: false };
    const result: Result = { time: null, best: best(), newBest: false };
    const history: number[] = [];

    function spawn(index: number) {
      const point = course.spawns[index];
      const keepBest = player?.stats.best ?? 0;
      player = createPlayer();
      player.pos = { x: point.x, y: point.y, z: point.z };
      player.yaw = point.yaw;
      player.stats.groundTicks = 2;
      player.stats.best = keepBest;
    }
    function restart() {
      spawn(0);
      player.stats.best = 0;
      run = { checkpoint: 0, ticks: 0, timing: false, finished: false };
      history.length = 0;
    }

    let messageTimer = 0;
    function say(text: string, duration = 1.6) {
      message.textContent = text;
      message.classList.add('bhop-shown');
      clearTimeout(messageTimer);
      messageTimer = window.setTimeout(() => message.classList.remove('bhop-shown'), duration * 1000);
    }

    // What happens on the course after each physics tick.
    function referee() {
      const pos = player.pos;
      if (!run.timing && !run.finished && !inside(pos, course.start)) run.timing = true;
      if (run.timing) run.ticks++;
      course.checkpoints.forEach((cp, i) => {
        if (player.onGround && inside(pos, cp) && run.checkpoint < i + 1) {
          run.checkpoint = i + 1;
          say(`Checkpoint ${i + 1}  ${seconds(run.ticks)}`);
        }
      });
      if (!run.finished && player.onGround && inside(pos, course.finish) && pos.z >= course.finish.top - 1) {
        run.finished = true;
        run.timing = false;
        const time = run.ticks / TICKRATE;
        const previous = best();
        result.time = time;
        if (!previous || time < previous) {
          saveBest(time);
          result.newBest = true;
          say(`Finished in ${time.toFixed(2)}s. New best!`, 4);
        } else say(`Finished in ${time.toFixed(2)}s (best ${previous.toFixed(2)}s)`, 4);
        result.best = best();
      }
      if (pos.z < course.fallLimit) {
        spawn(run.checkpoint);
        say(run.checkpoint ? `Back to checkpoint ${run.checkpoint}` : 'Back to the start', 1);
      }
    }

    // Input
    const keys = new Set<string>();
    let mouseDx = 0, mouseDy = 0, wheelJump = 0, locked = false, unlockedAt = -Infinity;
    // Browsers refuse a new lock for about a second after Esc; the next click works, so ignore the refusal.
    const lock = () => {
      const request = world.requestPointerLock() as unknown as Promise<void> | undefined;
      request?.catch?.(() => {});
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!locked) {
        // The Esc that ends the mouse lock can arrive here too; only a later press quits.
        if (event.key === 'Escape' && performance.now() - unlockedAt > 300) {
          event.preventDefault();
          quit();
        }
        return;
      }
      keys.add(event.code);
      if (event.code === 'KeyR') {
        restart();
        say('Restarted', 0.8);
      }
      if (event.code === 'KeyT') chooseLook(settings.look === 'Text' ? 'Lines' : 'Text');
      if (event.code === 'Space') event.preventDefault();
    };
    const onKeyUp = (event: KeyboardEvent) => keys.delete(event.code);
    const onMouseMove = (event: MouseEvent) => {
      if (!locked) return;
      mouseDx += event.movementX;
      mouseDy += event.movementY;
    };
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      if (locked) wheelJump = 3;
    };
    const onLockChange = () => {
      locked = document.pointerLockElement === world;
      menu.hidden = locked;
      if (locked) {
        play.textContent = 'Resume';
      } else {
        keys.clear();
        unlockedAt = performance.now();
        play.focus();
      }
    };
    addEventListener('keydown', onKeyDown);
    addEventListener('keyup', onKeyUp);
    addEventListener('mousemove', onMouseMove);
    root.addEventListener('wheel', onWheel, { passive: false });
    document.addEventListener('pointerlockchange', onLockChange);
    play.addEventListener('click', lock);
    // Clicking around the menu card also starts, like clicking into a game window.
    menu.addEventListener('click', (event) => {
      if (event.target === menu) lock();
    });
    $<HTMLButtonElement>('.bhop-quit').addEventListener('click', () => quit());

    // Settings, remembered between visits.
    const looks = root.querySelectorAll<HTMLButtonElement>('.bhop-looks button');
    function chooseLook(name: Look) {
      settings.look = name;
      store('look', name);
      looks.forEach((button) => button.setAttribute('aria-pressed', String(button.textContent === name)));
    }
    looks.forEach((button) => button.addEventListener('click', () => chooseLook(button.textContent as Look)));
    chooseLook(settings.look);
    for (const key of ['sens', 'fov'] as const) {
      const input = $<HTMLInputElement>(`.bhop-${key}`);
      const shown = $<HTMLElement>(`.bhop-v-${key}`);
      const show = () => (shown.textContent = key === 'sens' ? settings.sens.toFixed(1) : `${settings.fov}°`);
      input.value = String(settings[key]);
      show();
      input.addEventListener('input', () => {
        settings[key] = input.valueAsNumber;
        store(key, input.value);
        show();
      });
    }
    const autoHop = $<HTMLInputElement>('.bhop-autohop');
    autoHop.checked = settings.autoHop;
    autoHop.addEventListener('change', () => {
      settings.autoHop = autoHop.checked;
      store('autohop', autoHop.checked ? 'on' : 'off');
    });

    // The loop: fixed physics ticks, drawn every frame. Nothing moves while the menu is open.
    let last = performance.now(), carry = 0, frameId = 0;
    function frame(now: number) {
      carry += Math.min(0.25, (now - last) / 1000);
      last = now;
      const dt = 1 / TICKRATE;
      const ticks = locked ? Math.floor(carry / dt) : 0;
      carry = locked ? carry - ticks * dt : 0;
      const toRadians = (settings.sens * 0.022 * Math.PI) / 180;
      const yawTotal = mouseDx * toRadians, pitchTotal = mouseDy * toRadians;
      mouseDx = 0;
      mouseDy = 0;
      for (let i = 0; i < ticks; i++) {
        const turn = yawTotal / ticks;
        player.yaw -= turn;
        player.pitch = Math.max(-1.55, Math.min(1.55, player.pitch - pitchTotal / ticks));
        const input = {
          forward: (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0),
          side: (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0),
          jump: keys.has('Space') || wheelJump > 0,
          turn,
        };
        if (wheelJump > 0) wheelJump--;
        step(player, input, feel, settings.autoHop, course.solids);
        referee();
        history.push(horizontalSpeed(player.vel));
        if (history.length > TICKRATE * 10) history.shift();
      }
      draw();
      hud();
      frameId = requestAnimationFrame(frame);
    }

    function draw() {
      const ratio = devicePixelRatio || 1;
      const W = world.clientWidth, H = world.clientHeight;
      if (world.width !== Math.round(W * ratio) || world.height !== Math.round(H * ratio)) {
        world.width = Math.round(W * ratio);
        world.height = Math.round(H * ratio);
      }
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const cam = camera(player, settings.fov, W, H);
      if (settings.look === 'Text') drawText(ctx, cam, course.solids, course.voidZ, TEXT_SIZE, colours);
      else drawLines(ctx, cam, course.solids, colours);
    }

    const speed = $<HTMLElement>('.bhop-speed span');
    const stats = $<HTMLElement>('.bhop-stats');
    const time = $<HTMLElement>('.bhop-time');
    const sub = $<HTMLElement>('.bhop-sub');
    function hud() {
      const st = player.stats;
      speed.textContent = String(Math.round(horizontalSpeed(player.vel)));
      const sync = st.airTicks ? `${Math.round((100 * st.syncTicks) / st.airTicks)}%` : '–';
      const gain = st.jumps ? `${st.lastGain >= 0 ? '+' : ''}${Math.round(st.lastGain)}` : '–';
      const state = name === 'surf' ? `${player.surfing ? 'surfing' : player.onGround ? 'on ground' : 'in the air'}\n` : '';
      stats.textContent = `${state}top   ${Math.round(st.best)}\njumps ${st.jumps}   perfect ${st.perfect}\ngain  ${gain}   sync ${sync}`;
      time.textContent = seconds(run.ticks);
      const b = best();
      sub.textContent = `checkpoint ${run.checkpoint}/${course.checkpoints.length}${b ? `   best ${b.toFixed(2)}s` : ''}`;
      const W = graph.width, H = graph.height, top = Math.max(graphTop, ...history);
      gctx.clearRect(0, 0, W, H);
      gctx.strokeStyle = colours.faint;
      gctx.globalAlpha = 0.4;
      gctx.beginPath();
      const y250 = H - (250 / top) * H;
      gctx.moveTo(0, y250);
      gctx.lineTo(W, y250);
      gctx.stroke();
      gctx.globalAlpha = 1;
      gctx.strokeStyle = colours.band ? colours.ink : colours.accent;
      gctx.beginPath();
      history.forEach((v, i) => {
        const x = (i / (TICKRATE * 10)) * W, y = H - (v / top) * H;
        if (i) gctx.lineTo(x, y);
        else gctx.moveTo(x, y);
      });
      gctx.stroke();
    }

    function quit() {
      cancelAnimationFrame(frameId);
      clearTimeout(messageTimer);
      if (document.pointerLockElement) document.exitPointerLock();
      removeEventListener('keydown', onKeyDown);
      removeEventListener('keyup', onKeyUp);
      removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('pointerlockchange', onLockChange);
      document.removeEventListener('designchange', readColours);
      root.remove();
      document.documentElement.classList.remove('bhop-open');
      behind.forEach((child) => (child.inert = false));
      opener?.focus({ preventScroll: true });
      result.best = best();
      resolve(result);
    }

    restart();
    play.focus();
    frameId = requestAnimationFrame(frame);
  });
}

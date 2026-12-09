import {landRows} from "./globe-land.js";

const radians = Math.PI / 180;
const turn = Math.PI * 2;
const arcSteps = 64;
const pitchLimit = 80 * radians;

// Illustrative links only. The globe does not consume intelligence or traffic data.
const routes = [
  [[40.7, -74], [51.5, -0.1]],
  [[51.5, -0.1], [1.35, 103.8]],
  [[37.8, -122.4], [35.7, 139.7]],
  [[40.7, -74], [-23.6, -46.6]],
  [[-23.6, -46.6], [14.7, -17.4]],
  [[14.7, -17.4], [50.1, 8.7]],
  [[50.1, 8.7], [25.2, 55.3]],
  [[25.2, 55.3], [-1.3, 36.8]],
  [[-1.3, 36.8], [1.35, 103.8]],
  [[1.35, 103.8], [-33.9, 151.2]],
  [[35.7, 139.7], [1.35, 103.8]],
  [[37.8, -122.4], [40.7, -74]],
];

function spherePoint(latitude, longitude) {
  const lat = latitude * radians;
  const lon = longitude * radians;
  const band = Math.cos(lat);
  return [band * Math.sin(lon), Math.sin(lat), band * Math.cos(lon)];
}

function landPoints() {
  return landRows.flatMap((row, index) => {
    const latitude = index * 2 - 88;
    const points = [];
    for (let group = 0; group < row.length; group++) {
      const mask = Number.parseInt(row[group], 16);
      for (let bit = 0; bit < 4; bit++) {
        if (mask & (8 >> bit)) {
          points.push(spherePoint(latitude, group * 8 + bit * 2 - 180 + index % 2));
        }
      }
    }
    return points;
  });
}

function raisedArc(origin, destination) {
  const from = spherePoint(...origin);
  const to = spherePoint(...destination);
  const angle = Math.acos(from.reduce((dot, component, axis) => dot + component * to[axis], 0));
  const height = 0.1 + 0.12 * angle;
  return Array.from({length: arcSteps + 1}, (_, step) => {
    const progress = step / arcSteps;
    const lift = (1 + height * Math.sin(Math.PI * progress)) / Math.sin(angle);
    const start = Math.sin((1 - progress) * angle);
    const end = Math.sin(progress * angle);
    return from.map((component, axis) => (component * start + to[axis] * end) * lift);
  });
}

function gridLines() {
  const parallels = Array.from({length: 5}, (_, band) =>
    Array.from({length: 73}, (_, step) => spherePoint(band * 30 - 60, step * 5)));
  const meridians = Array.from({length: 12}, (_, band) =>
    Array.from({length: 37}, (_, step) => spherePoint(step * 5 - 90, band * 30)));
  return [...parallels, ...meridians];
}

export function initGlobe(canvas, toggle) {
  const context = canvas?.getContext("2d");
  if (!context || !toggle) return;

  const motionPreference = window.matchMedia("(prefers-reduced-motion: reduce)");
  const points = landPoints();
  const grid = gridLines();
  const arcs = routes.map(([from, to]) => raisedArc(from, to));
  const hubs = [...new Map(routes.flat().map(city => [city.join(","), spherePoint(...city)])).values()];
  let width, height, radius, centerX, centerY, ocean, halo;
  let yaw = 0.40;
  let pitch = 0.34;
  let elapsed = 0;
  let previousTime = 0;
  let frame = 0;
  let visible = true;
  let playing = !motionPreference.matches;
  let drag;

  function draw() {
    if (!radius) return;
    const cosYaw = Math.cos(yaw);
    const sinYaw = Math.sin(yaw);
    const cosPitch = Math.cos(pitch);
    const sinPitch = Math.sin(pitch);

    function project([x, y, z]) {
      const horizontal = x * cosYaw + z * sinYaw;
      const depth = z * cosYaw - x * sinYaw;
      const vertical = y * cosPitch - depth * sinPitch;
      return [centerX + horizontal * radius, centerY - vertical * radius, y * sinPitch + depth * cosPitch];
    }

    function visiblePoint([x, y, z]) {
      return z >= 0 || (x - centerX) ** 2 + (y - centerY) ** 2 > radius ** 2;
    }

    function strokePath(samples, elevated = false) {
      context.beginPath();
      let penDown = false;
      for (const sample of samples) {
        if (elevated ? !visiblePoint(sample) : sample[2] <= 0) {
          penDown = false;
          continue;
        }
        if (penDown) context.lineTo(sample[0], sample[1]);
        else context.moveTo(sample[0], sample[1]);
        penDown = true;
      }
      context.stroke();
    }

    context.clearRect(0, 0, width, height);
    context.fillStyle = halo;
    context.fillRect(0, 0, width, height);
    context.beginPath();
    context.arc(centerX, centerY, radius, 0, turn);
    context.fillStyle = ocean;
    context.fill();
    context.strokeStyle = "#ba5880";
    context.lineWidth = 1;
    context.stroke();

    context.lineWidth = 0.6;
    context.strokeStyle = "#9c55724d";
    for (const line of grid) strokePath(line.map(project));

    context.fillStyle = "#e084ae";
    context.beginPath();
    const dotSize = Math.max(0.65, radius * 0.009);
    for (const point of points) {
      const [x, y, depth] = project(point);
      if (depth <= 0) continue;
      const size = dotSize * (0.45 + 0.55 * depth);
      context.moveTo(x + size, y);
      context.arc(x, y, size, 0, turn);
    }
    context.fill();

    for (const [index, arc] of arcs.entries()) {
      const samples = arc.map(project);
      context.lineWidth = 0.9;
      context.strokeStyle = "#ff4d9585";
      strokePath(samples, true);

      // Stagger pulses so a few routes fire at a time.
      const progress = ((elapsed + index * 531) % (3400 + index * 211)) / 1900;
      if (progress > 1) continue;
      const position = progress * arcSteps;
      const step = Math.floor(position);
      const start = samples[step];
      const end = samples[Math.min(step + 1, arcSteps)];
      const tip = start.map((value, axis) => value + (end[axis] - value) * (position - step));
      const trail = [...samples.slice(Math.max(0, step - 11), step + 1), tip];
      context.lineWidth = 3;
      context.strokeStyle = "#ff1e7a65";
      strokePath(trail, true);
      context.lineWidth = 1.2;
      context.strokeStyle = "#ffa1c7";
      strokePath(trail, true);
      if (visiblePoint(tip)) {
        context.beginPath();
        context.arc(tip[0], tip[1], 2, 0, turn);
        context.fillStyle = "#ffe2ed";
        context.fill();
      }
    }

    for (const hub of hubs) {
      const [x, y, depth] = project(hub);
      if (depth <= 0) continue;
      context.beginPath();
      context.arc(x, y, 3.6, 0, turn);
      context.lineWidth = 0.8;
      context.strokeStyle = "#ff71aaad";
      context.stroke();
      context.beginPath();
      context.arc(x, y, 1.6, 0, turn);
      context.fillStyle = "#ffb4d1";
      context.fill();
    }
  }

  function resize() {
    const bounds = canvas.getBoundingClientRect();
    width = bounds.width;
    height = bounds.height;
    radius = Math.min(width * 0.31, height * 0.37);
    if (!radius) return;
    centerX = width / 2;
    centerY = height * 0.52;
    const scale = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);

    halo = context.createRadialGradient(centerX, centerY, radius * 0.54, centerX, centerY, radius * 1.53);
    halo.addColorStop(0, "#78154e49");
    halo.addColorStop(0.57, "#ff1e7a25");
    halo.addColorStop(1, "#ff1e7a00");
    ocean = context.createRadialGradient(centerX - radius * 0.35, centerY - radius * 0.42, 0, centerX, centerY, radius);
    ocean.addColorStop(0, "#2b1937");
    ocean.addColorStop(0.84, "#160f20");
    ocean.addColorStop(1, "#31152a");
    draw();
  }

  function tick(time) {
    const delta = previousTime ? Math.min(time - previousTime, 50) : 0;
    previousTime = time;
    elapsed += delta;
    if (!drag) yaw = (yaw - delta * 0.00013) % turn;
    draw();
    frame = requestAnimationFrame(tick);
  }

  function syncAnimation() {
    toggle.textContent = playing ? "Pause animation" : "Play animation";
    if (playing && visible && !document.hidden) {
      if (!frame) frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
      previousTime = 0;
    }
  }

  function rotate(horizontal, vertical) {
    yaw = (yaw + horizontal) % turn;
    pitch = Math.max(-pitchLimit, Math.min(pitchLimit, pitch + vertical));
    draw();
  }

  canvas.addEventListener("pointerdown", event => {
    if (drag || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = {id: event.pointerId, x: event.clientX, y: event.clientY};
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    rotate((event.clientX - drag.x) * 0.012, (event.clientY - drag.y) * 0.012);
    drag.x = event.clientX;
    drag.y = event.clientY;
  });
  canvas.addEventListener("lostpointercapture", event => {
    if (drag?.id !== event.pointerId) return;
    drag = undefined;
    canvas.classList.remove("is-dragging");
  });

  const arrowMoves = new Map([
    ["ArrowLeft", [-0.16, 0]], ["ArrowRight", [0.16, 0]],
    ["ArrowUp", [0, -0.16]], ["ArrowDown", [0, 0.16]],
  ]);
  canvas.addEventListener("keydown", event => {
    const move = arrowMoves.get(event.key);
    if (!move) return;
    event.preventDefault();
    rotate(...move);
  });
  toggle.addEventListener("click", () => {
    playing = !playing;
    syncAnimation();
  });
  motionPreference.addEventListener("change", event => {
    playing = !event.matches;
    syncAnimation();
  });
  document.addEventListener("visibilitychange", syncAnimation);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncAnimation();
  }).observe(canvas);
  new ResizeObserver(resize).observe(canvas);
  resize();
  toggle.hidden = false;
  syncAnimation();
}

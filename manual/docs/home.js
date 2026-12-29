// Ants, seen from above. They wander about as they like, and some of them push blocks together.

const sheet = document.getElementById("ants");
const pen = sheet.getContext("2d");
const isCalm = matchMedia("(prefers-reduced-motion: reduce)");

const SMALL = 0.62; // how large all of it is on the page
const STUD = 17; // how wide a block is for each of its studs
const REACH = 3; // how far a foot goes to the front and to the back

let wide = 0, high = 0, isSeen = false, isRunning = false, before = 0;
let ants = [], blocks = [], words = [];
let middle = []; // around all words but the last ones, for what is large

const some = (from, to) => from + Math.random() * (to - from);
const one = (list) => list[Math.floor(Math.random() * list.length)];
// The shorter way from one direction to another.
const between = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const toward = (o, turn, most) => (o.turn += Math.max(-most, Math.min(most, between(o.turn, turn))));

const newAnt = (x, y) => ({ x, y, turn: some(-3, 3), bend: 0, size: some(0.8, 1.1), pace: some(0.04, 0.065), way: some(0, 20), rest: 0, block: null, slot: 0 });

// It moves to where its longer side looks, and they push from behind.
function newBlock(x, y) {
  const studs = one([2, 3, 4, 4, 6]);
  return { x, y, turn: some(-3, 3), bend: 0, studs, slots: studs > 4 ? 5 : studs, far: Math.hypot(studs, 2) * STUD * 0.5 };
}

function slot(b, i) {
  const side = ((i + 0.5) / b.slots - 0.5) * b.studs * STUD;
  const back = -STUD - 12.5;
  const [c, s] = [Math.cos(b.turn), Math.sin(b.turn)];
  return [b.x + back * c - side * s, b.y + back * s + side * c];
}

const isIn = (r, x, y, room) => x > r.left - room && x < r.right + room && y > r.top - room && y < r.bottom + room;

function spot(room) {
  for (let i = 0; i < 60; i++) {
    const [x, y] = [some(0, wide), some(0, high)];
    if (![...words, ...(room > 40 ? middle : [])].some((r) => isIn(r, x, y, room)) && !blocks.some((b) => Math.hypot(b.x - x, b.y - y) < b.far + room)) return [x, y];
  }
  return [some(0, wide), high - 40];
}

function fill() {
  const room = wide * high;
  blocks = [];
  const many = Math.max(3, Math.min(14, Math.round(room / 200000)));
  for (let i = 0; i < many; i++) blocks.push(newBlock(...spot(60)));
  ants = Array.from({ length: Math.max(14, Math.min(90, Math.round(room / 32000))) }, () => newAnt(...spot(16)));
  for (const b of blocks) for (let i = 0; i < b.slots; i++) {
    const a = Object.assign(newAnt(0, 0), { block: b, slot: i });
    hold(a);
    ants.push(a);
  }
}

function hold(a) {
  [a.x, a.y] = slot(a.block, a.slot);
  a.turn = a.block.turn;
}

// Turns away from the words on the page, which somebody wants to read.
function leaveWords(o, rects, ahead, room, most) {
  const [x, y] = [o.x + Math.cos(o.turn) * ahead, o.y + Math.sin(o.turn) * ahead];
  const r = rects.find((r) => isIn(r, x, y, room) || isIn(r, o.x, o.y, room));
  if (!r) return false;
  const [w, h] = [(r.right - r.left) / 2, (r.bottom - r.top) / 2];
  const [dx, dy] = [(o.x - r.left - w) / w, (o.y - r.top - h) / h];
  toward(o, Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 0 : Math.PI) : dy > 0 ? Math.PI / 2 : -Math.PI / 2, most);
  return true;
}

function moveBlock(b, passed) {
  const speed = 0.024;
  b.bend = Math.max(-1, Math.min(1, b.bend + some(-0.05, 0.05)));
  if (!leaveWords(b, middle, 70, b.far + 8, 0.0014 * passed)) {
    const near = blocks.find((o) => o !== b && Math.hypot(o.x - b.x, o.y - b.y) < o.far + b.far + 60);
    if (near) toward(b, Math.atan2(b.y - near.y, b.x - near.x), 0.0005 * passed);
    else b.turn += b.bend * 0.00025 * passed;
  }
  b.x += Math.cos(b.turn) * speed * passed;
  b.y += Math.sin(b.turn) * speed * passed;
  // Whoever leaves the page comes back on the other side, with those who push.
  const out = b.far + 50;
  const dx = b.x < -out ? wide + 2 * out : b.x > wide + out ? -wide - 2 * out : 0;
  const dy = b.y < -out ? high + 2 * out : b.y > high + out ? -high - 2 * out : 0;
  b.x += dx;
  b.y += dy;
  for (const a of ants) if (a.block === b) {
    a.way += speed * passed;
    hold(a);
  }
}

function moveAnt(a, passed) {
  if (a.rest > 0) {
    a.rest -= passed;
    a.turn += some(-0.004, 0.004) * passed;
    return;
  } else {
    if (Math.random() < 0.00025 * passed) a.rest = some(200, 1100);
    if (Math.random() < 0.0006 * passed) a.bend = some(-1, 1) * 2.4;
    a.bend = Math.max(-2.6, Math.min(2.6, a.bend + some(-0.35, 0.35)));
    if (!leaveWords(a, words, 26, 12, 0.006 * passed)) {
      const near = blocks.find((b) => Math.hypot(b.x - a.x, b.y - a.y) < b.far + 24);
      if (near) toward(a, Math.atan2(a.y - near.y, a.x - near.x), 0.005 * passed);
      else a.turn += a.bend * 0.0011 * passed;
    }
  }
  a.x += Math.cos(a.turn) * a.pace * passed;
  a.y += Math.sin(a.turn) * a.pace * passed;
  a.way += a.pace * passed;
  a.x = a.x < -20 ? wide + 20 : a.x > wide + 20 ? -20 : a.x;
  a.y = a.y < -20 ? high + 20 : a.y > high + 20 ? -20 : a.y;
}

function oval(x, y, rx, ry) {
  pen.beginPath();
  pen.ellipse(x, y, rx, ry, 0, 0, 7);
  pen.fill();
}

function line(...points) {
  pen.beginPath();
  points.forEach(([x, y], i) => (i ? pen.lineTo(x, y) : pen.moveTo(x, y)));
  pen.stroke();
}

// It looks to the right.
function drawAnt(a) {
  pen.save();
  pen.translate(a.x, a.y);
  pen.rotate(a.turn);
  pen.scale(a.size, a.size);
  pen.lineWidth = 0.85;
  for (const side of [-1, 1]) for (let leg = 0; leg < 3; leg++) {
    // Three feet stand while the other three move, as with real ones.
    const turn = (a.way / (REACH * 4) + ((leg + (side > 0)) % 2) / 2) % 1;
    const step = (turn < 0.5 ? REACH - turn * 4 * REACH : -REACH + (turn - 0.5) * 4 * REACH);
    const hip = 3.4 - leg * 1.9;
    line([hip, side], [hip + [2.6, -0.6, -3.2][leg] + step * 0.35, side * [4.6, 5.2, 4.8][leg]], [hip + [5, -1.6, -8][leg] + step, side * [7, 8.2, 7.8][leg]]);
  }
  // From behind: the abdomen, which ends in a point, a waist as thin as a thread, the chest and the head.
  pen.beginPath();
  pen.moveTo(-4.6, 0);
  pen.bezierCurveTo(-5.4, -3.6, -11.5, -4, -15.5, 0);
  pen.bezierCurveTo(-11.5, 4, -5.4, 3.6, -4.6, 0);
  pen.fill();
  oval(-3, 0, 1.1, 1);
  oval(1.4, 0, 3.8, 1.45);
  oval(3.4, 0, 2, 1.75);
  pen.beginPath();
  pen.moveTo(5.6, 0);
  pen.bezierCurveTo(5.8, -3.4, 9, -3, 11, -1.1);
  pen.quadraticCurveTo(11.6, 0, 11, 1.1);
  pen.bezierCurveTo(9, 3, 5.8, 3.4, 5.6, 0);
  pen.fill();
  pen.lineWidth = 0.75;
  const feel = Math.sin(a.way / 5) * 1.1;
  line([10, -1.3], [12.6, -4.2], [17.6, -3.6 + feel]);
  line([10, 1.3], [12.6, 4.2], [17.6, 3.6 + feel]);
  pen.restore();
}

function drawBlock(b, ink, light) {
  pen.save();
  pen.translate(b.x, b.y);
  pen.rotate(b.turn);
  pen.fillStyle = ink;
  pen.beginPath();
  pen.roundRect(-STUD, (-b.studs * STUD) / 2, 2 * STUD, b.studs * STUD, 2.5);
  pen.fill();
  pen.strokeStyle = light;
  pen.lineWidth = 1.3;
  for (let i = 0; i < b.studs; i++) for (const x of [-0.5, 0.5]) {
    pen.beginPath();
    pen.arc(x * STUD, (i + 0.5 - b.studs / 2) * STUD, STUD * 0.3, 0, 7);
    pen.stroke();
  }
  pen.restore();
}

const isBehind = (b) => words.some((r) => isIn(r, b.x, b.y, b.far * 0.7));

function draw() {
  const look = getComputedStyle(sheet);
  const [ink, light] = [look.color, look.outlineColor];
  pen.clearRect(0, 0, wide, high);
  pen.lineCap = pen.lineJoin = "round";
  pen.fillStyle = pen.strokeStyle = ink;
  for (const a of ants) {
    // One that has to cross the words is hardly there.
    pen.globalAlpha = words.some((r) => isIn(r, a.x, a.y, 4)) || (a.block && isBehind(a.block)) ? 0.14 : 1;
    drawAnt(a);
  }
  for (const b of blocks) {
    pen.globalAlpha = isBehind(b) ? 0.14 : 1;
    drawBlock(b, ink, light);
  }
  pen.globalAlpha = 1;
}

function move(passed) {
  for (const b of blocks) moveBlock(b, passed);
  for (const a of ants) if (!a.block) moveAnt(a, passed);
}

function step(now) {
  if (!isSeen || isCalm.matches) return void (isRunning = false);
  move(Math.min(50, now - before));
  before = now;
  draw();
  requestAnimationFrame(step);
}

function start() {
  if (isRunning || !isSeen || isCalm.matches) return;
  isRunning = true;
  before = performance.now();
  requestAnimationFrame(step);
}

new ResizeObserver(() => {
  const sharp = Math.min(2, devicePixelRatio || 1);
  const was = wide;
  wide = sheet.clientWidth / SMALL;
  high = sheet.clientHeight / SMALL;
  sheet.width = sheet.clientWidth * sharp;
  sheet.height = sheet.clientHeight * sharp;
  pen.setTransform(sharp * SMALL, 0, 0, sharp * SMALL, 0, 0);
  const home = sheet.getBoundingClientRect();
  words = [...sheet.parentElement.querySelectorAll("h1, p")].map((e) => {
    // Only as wide as what is written there.
    const inside = document.createRange();
    inside.selectNodeContents(e);
    const r = inside.getBoundingClientRect();
    return { left: (r.left - home.left) / SMALL, right: (r.right - home.left) / SMALL, top: (r.top - home.top) / SMALL, bottom: (r.bottom - home.top) / SMALL };
  });
  const all = words.slice(0, -1);
  const most = (side, of) => of(...all.map((r) => r[side]));
  middle = [{ left: most("left", Math.min), right: most("right", Math.max), top: most("top", Math.min), bottom: most("bottom", Math.max) }];
  if (wide !== was) fill();
  draw();
}).observe(sheet);

// Nothing moves while nobody looks.
new IntersectionObserver(([entry]) => {
  isSeen = entry.isIntersecting;
  start();
}).observe(sheet);
isCalm.addEventListener("change", start);
// The colours are other ones at night.
new MutationObserver(draw).observe(document.documentElement, { attributes: true });

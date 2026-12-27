const $ = (id) => document.getElementById(id);
const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* wybór nie zostanie zapamiętany */ } },
};

/* ---------- zegar ---------- */
function updateClock() {
  const now = new Date();
  $("time").textContent = now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
  $("date").textContent = date[0].toUpperCase() + date.slice(1);
}
updateClock();
setInterval(updateClock, 1000);

/* ---------- wyszukiwarka ---------- */
const ENGINES = {
  google: ["Google", "https://www.google.com/search?q="],
  duck: ["DuckDuckGo", "https://duckduckgo.com/?q="],
  bing: ["Bing", "https://www.bing.com/search?q="],
  brave: ["Brave Search", "https://search.brave.com/search?q="],
};
function setEngine(key) {
  const id = ENGINES[key] ? key : "google";
  $("engine").value = id;
  $("query").placeholder = `Szukaj w ${ENGINES[id][0]} lub wpisz adres`;
}
setEngine(store.get("kuke.engine", "google"));
$("engine").addEventListener("change", (e) => { store.set("kuke.engine", e.target.value); setEngine(e.target.value); });

// Kropka i brak spacji oznaczają adres, reszta to zapytanie
function toUrl(text) {
  if (text.includes(".") && !/\s/.test(text)) {
    try { return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).href; } catch { /* szukamy */ }
  }
  return ENGINES[$("engine").value][1] + encodeURIComponent(text);
}
$("search").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("query").value.trim();
  if (text) location.assign(toUrl(text));
});

/* ---------- skróty ---------- */
const GITHUB = "M12 2a10 10 0 00-3.16 19.49c.5.09.68-.22.68-.48v-1.7c-2.78.6-3.37-1.34-3.37-1.34-.45-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.61.07-.61 1 .07 1.53 1.03 1.53 1.03.9 1.53 2.34 1.09 2.91.83.09-.65.35-1.09.64-1.34-2.22-.25-4.55-1.11-4.55-4.94 0-1.09.39-1.98 1.03-2.68-.1-.25-.45-1.27.1-2.65 0 0 .84-.27 2.75 1.02a9.5 9.5 0 015 0c1.91-1.29 2.75-1.02 2.75-1.02.55 1.38.2 2.4.1 2.65.64.7 1.03 1.59 1.03 2.68 0 3.84-2.34 4.69-4.57 4.94.36.31.68.92.68 1.85v2.75c0 .27.18.58.69.48A10 10 0 0012 2z";
const DEFAULT_TILES = [
  { name: "YouTube", url: "https://www.youtube.com/" },
  { name: "GitHub", url: "https://github.com/" },
  { name: "Twitch", url: "https://www.twitch.tv/" },
  { name: "Steam", url: "https://store.steampowered.com/" },
];
const isWeb = (url) => /^https?:\/\//i.test(url);
let tiles = store.get("kuke.tiles", DEFAULT_TILES);
if (!Array.isArray(tiles)) tiles = DEFAULT_TILES;
tiles = tiles.filter((t) => t && typeof t.name === "string" && isWeb(t.url));

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined) n.textContent = text;
  return n;
}
function tileIcon(name, url) {
  const icon = node("i");
  if (new URL(url).hostname === "github.com") {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", GITHUB);
    svg.append(path);
    icon.append(svg);
  } else {
    icon.textContent = name.charAt(0).toUpperCase();
  }
  return icon;
}
function renderTiles() {
  const editing = $("optEdit").checked;
  const items = tiles.map((tile, index) => {
    const li = node("li");
    const link = node("a", "tile");
    link.href = tile.url;
    link.append(tileIcon(tile.name, tile.url), node("span", "", tile.name));
    li.append(link);
    if (editing) {
      const remove = node("button", "remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `Usuń skrót ${tile.name}`);
      remove.onclick = () => { tiles.splice(index, 1); store.set("kuke.tiles", tiles); renderTiles(); frost(); };
      li.append(remove);
    }
    return li;
  });
  const add = node("button", "tile");
  add.type = "button";
  add.append(node("i", "", "+"), node("span", "", "Dodaj skrót"));
  add.onclick = () => { $("addName").value = $("addUrl").value = $("addError").textContent = ""; $("addDialog").showModal(); };
  const last = node("li");
  last.append(add);
  $("tiles").replaceChildren(...items, last);
}
$("addSave").addEventListener("click", (event) => {
  event.preventDefault();
  const name = $("addName").value.trim();
  const raw = $("addUrl").value.trim();
  let url = "";
  try { url = new URL(/^[a-z]+:\/\//i.test(raw) ? raw : `https://${raw}`).href; } catch { /* błąd niżej */ }
  if (!name || !raw || !isWeb(url)) { $("addError").textContent = "Podaj nazwę i adres strony (http lub https)."; return; }
  tiles.push({ name, url });
  store.set("kuke.tiles", tiles);
  $("addDialog").close();
  renderTiles();
  frost();
});

/* ---------- ostatnio odwiedzone (zapisuje je app.js) ---------- */
function renderRecent() {
  const seen = new Set();
  const rows = [];
  for (const entry of [].concat(store.get("kuke.history", []))) {
    if (!entry || !isWeb(entry.url) || rows.length === 4) continue;
    let url;
    try { url = new URL(entry.url); } catch { continue; }
    const host = url.hostname.replace(/^www\./, "");
    const path = url.pathname === "/" ? "" : url.pathname;
    if (seen.has(host + path)) continue;
    seen.add(host + path);
    const link = node("a");
    link.href = url.href;
    link.append(node("b", "", host), node("span", "", path));
    const li = node("li");
    li.append(link);
    rows.push(li);
  }
  if (!rows.length) rows.push(node("li", "empty", "Odwiedzone strony pojawią się tutaj."));
  $("recentList").replaceChildren(...rows);
}

/* ---------- niebo ---------- */
const sky = $("sky"), clouds = $("clouds"), fx = $("fx");
const sctx = sky.getContext("2d"), cctx = clouds.getContext("2d"), fctx = fx.getContext("2d");
// Stałe ziarno: niebo wygląda tak samo po każdym otwarciu i zmianie rozmiaru
function random(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
let W = 0, H = 0, ratio = 1;

function fit(canvas, context, w, h) {
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
}
// Iskra jak na grafice: cienkie, długie promienie i jasny rdzeń z poświatą
const glow = document.createElement("canvas");
glow.width = glow.height = 64;
{
  const g = glow.getContext("2d");
  const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  fill.addColorStop(0, "rgba(255,255,255,.9)");
  fill.addColorStop(0.18, "rgba(255,255,255,.28)");
  fill.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = fill;
  g.fillRect(0, 0, 64, 64);
}
function spark(c, x, y, r, alpha) {
  c.globalAlpha = alpha;
  c.drawImage(glow, x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6);
  const w = Math.max(0.6, r * 0.09);
  c.beginPath();
  c.moveTo(x, y - r);
  c.lineTo(x + w, y - w);
  c.lineTo(x + r, y);
  c.lineTo(x + w, y + w);
  c.lineTo(x, y + r);
  c.lineTo(x - w, y + w);
  c.lineTo(x - r, y);
  c.lineTo(x - w, y - w);
  c.fill();
}
// Spłaszczone orbity, jak na grafice: prawie poziome, lekko wznoszące
const ORBITS = [
  { x: 0.70, y: 0.56, rx: 0.33, ry: 0.19, tilt: -0.24 },
  { x: 0.68, y: 0.54, rx: 0.42, ry: 0.27, tilt: -0.26 },
  { x: 0.80, y: 0.30, rx: 0.36, ry: 0.10, tilt: -0.16 },
];
function streak(c, x, y, dx, dy, alpha) {
  const tail = c.createLinearGradient(x, y, x - dx, y - dy);
  tail.addColorStop(0, "#fff");
  tail.addColorStop(1, "rgba(255,255,255,0)");
  c.globalAlpha = alpha;
  c.strokeStyle = tail;
  c.lineWidth = 1.2;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x - dx, y - dy);
  c.stroke();
}

function paintSky() {
  const rnd = random(7);
  sctx.fillStyle = "#050505";
  sctx.fillRect(0, 0, W, H);
  sctx.fillStyle = "#fff";
  // drobny pył zagęszczony wzdłuż pasa po przekątnej + rzadkie gwiazdy wszędzie
  for (let i = 0; i < 1100; i++) {
    const band = i > 420;
    const x = rnd() * W;
    const y = band ? H * (0.75 - 0.55 * (x / W) + (rnd() - rnd()) * 0.22) : rnd() * H;
    sctx.globalAlpha = band ? 0.08 + rnd() * 0.3 : 0.15 + rnd() * 0.6;
    sctx.beginPath();
    sctx.arc(x, y, band ? 0.3 + rnd() * 0.45 : 0.35 + rnd() ** 5 * 1.6, 0, 7);
    sctx.fill();
  }
  sctx.strokeStyle = "#fff";
  sctx.lineWidth = 0.8;
  sctx.globalAlpha = 0.16;
  for (const o of ORBITS) {
    sctx.beginPath();
    sctx.ellipse(o.x * W, o.y * H, o.rx * W, o.ry * H, o.tilt, 0, 7);
    sctx.stroke();
  }
  // stałe smugi z grafiki
  for (const [x, y, len] of [[0.563, 0.108, 150], [0.995, 0.205, 190], [0.945, 0.618, 110]]) {
    streak(sctx, x * W, y * H, len, len * 0.42, 0.6);
    spark(sctx, x * W, y * H, 6, 0.85);
  }
  sctx.globalAlpha = 1;
}

// Chmury: szum fraktalny z postrzępioną, podświetloną krawędzią. Liczone raz.
function noise2(seed) {
  const rnd = random(seed);
  const grid = Float32Array.from({ length: 4096 }, rnd);
  const at = (x, y) => grid[(y & 63) * 64 + (x & 63)];
  return (x, y) => {
    let sum = 0, amp = 0.5;
    for (let o = 0; o < 5; o++) {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
      const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
      sum += (top + (bottom - top) * v) * amp;
      x *= 2.1; y *= 2.1; amp *= 0.52;
    }
    return sum;
  };
}
const RIDGE = [[0, 1.3], [0.36, 1.02], [0.47, 0.86], [0.56, 0.8], [0.63, 0.73], [0.72, 0.69], [0.8, 0.7], [0.88, 0.6], [1, 0.5], [1.1, 0.46]];
function ridge(x) {
  let i = 1;
  while (i < RIDGE.length - 1 && x > RIDGE[i][0]) i++;
  const [ax, ay] = RIDGE[i - 1], [bx, by] = RIDGE[i];
  return ay + (by - ay) * Math.min(1, Math.max(0, (x - ax) / (bx - ax)));
}
function paintClouds() {
  const width = W + 64;
  const step = 2; // pół rozdzielczości: ostre dość, a 4x taniej
  const small = document.createElement("canvas");
  small.width = Math.ceil(width / step);
  small.height = Math.ceil(H / step);
  const c = small.getContext("2d");
  const image = c.createImageData(small.width, small.height);
  const n = noise2(23);
  for (let py = 0; py < small.height; py++) {
    for (let px = 0; px < small.width; px++) {
      const x = px * step, y = py * step;
      const shape = n(x / 130, y / 90), grain = n(x / 46 + 9, y / 34 + 5);
      const depth = y / H - ridge((x - 32) / W) + (shape - 0.5) * 0.3 + (grain - 0.5) * 0.09;
      if (depth <= 0) continue;
      const edge = Math.min(1, depth / 0.012);
      const lit = Math.exp(-depth * 26); // jasny rant od księżyca
      const body = 20 + 36 * Math.max(0, grain - 0.35) * Math.exp(-depth * 4);
      const i = (py * small.width + px) * 4;
      image.data[i] = image.data[i + 1] = image.data[i + 2] = body + 70 * lit;
      image.data[i + 3] = 255 * edge * Math.max(0.25, 0.92 - depth * 1.6);
    }
  }
  c.putImageData(image, 0, 0);
  cctx.clearRect(0, 0, width, H);
  cctx.drawImage(small, 0, 0, small.width * step, small.height * step);
}

// Rozmycie liczone raz na zmianę rozmiaru, zero kosztu w klatce
function frost() {
  const source = document.createElement("canvas");
  source.width = sky.width;
  source.height = sky.height;
  const s = source.getContext("2d");
  s.filter = `blur(${7 * ratio}px) brightness(1.7)`;
  s.drawImage(sky, 0, 0);
  s.drawImage(clouds, -32 * ratio, 0);
  for (const canvas of document.querySelectorAll(".frost")) {
    const box = canvas.getBoundingClientRect();
    if (!box.width || !box.height) continue;
    canvas.width = Math.round(box.width * ratio);
    canvas.height = Math.round(box.height * ratio);
    canvas.getContext("2d").drawImage(source, box.left * ratio, box.top * ratio, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);
  }
}

function layoutSky() {
  ratio = Math.min(devicePixelRatio || 1, 1.5);
  W = innerWidth;
  H = innerHeight;
  fit(sky, sctx, W, H);
  fit(clouds, cctx, W + 64, H);
  fit(fx, fctx, W, H);
  paintSky();
  paintClouds();
  frost();
  drawFx();
}

/* ---------- ruch: iskry, meteory, punkty na orbitach ---------- */
// [x, y, promień]: pozycje zdjęte z grafiki docelowej
const SPARKS = [
  [0.612, 0.045, 17], [0.781, 0.006, 11], [0.541, 0.155, 10], [0.737, 0.163, 10], [0.705, 0.118, 7], [0.437, 0.307, 12],
  [0.965, 0.309, 30], [0.964, 0.52, 22], [0.538, 0.655, 13], [0.888, 0.724, 9], [0.631, 0.826, 11], [0.813, 0.926, 24], [0.582, 0.983, 13],
];
// Błyski na biżuterii i w oczach (piksele grafiki 1024×1536)
const JEWELS = [[630, 434, 30], [497, 746, 18], [340, 1108, 26], [160, 798, 14], [497, 336, 11], [361, 409, 9]];
let meteors = [], clock = 0, next = 0.4, previous = null, frame = 0;

function drawFx() {
  fctx.clearRect(0, 0, W, H);
  fctx.fillStyle = "#fff";
  SPARKS.forEach(([x, y, r], i) => {
    const wave = 0.5 + 0.5 * Math.sin(clock * (0.7 + (i % 4) * 0.25) + i * 2.3);
    spark(fctx, x * W, y * H, r * (0.75 + 0.3 * wave), 0.45 + 0.55 * wave);
  });
  if (window.kukeHero) {
    JEWELS.forEach(([x, y, r], i) => {
      const flash = Math.max(0, Math.sin(clock * 1.1 + i * 1.9)) ** 6; // krótki błysk, długa cisza
      if (flash <= 0.02) return;
      const [px, py, scale] = window.kukeHero.point(x, y); // błysk jedzie razem z postacią
      spark(fctx, px, py, r * scale * (0.6 + flash), flash);
    });
  }
  ORBITS.slice(0, 2).forEach((o, i) => {
    const a = clock * (i ? -0.045 : 0.06) + i * 2.4 + 0.5;
    const cos = Math.cos(o.tilt), sin = Math.sin(o.tilt);
    const ex = Math.cos(a) * o.rx * W, ey = Math.sin(a) * o.ry * H;
    spark(fctx, o.x * W + ex * cos - ey * sin, o.y * H + ex * sin + ey * cos, 7, 0.9);
  });
  for (const m of meteors) {
    const alpha = Math.max(0, Math.sin((Math.PI * m.age) / m.life));
    streak(fctx, m.x, m.y, m.length * 0.92, m.length * 0.39, alpha);
    spark(fctx, m.x, m.y, 8, alpha);
  }
  fctx.globalAlpha = 1;
}

function tick(now) {
  frame = requestAnimationFrame(tick);
  if (previous !== null && now - previous < 32) return; // ok. 30 kl./s wystarcza dla nieba
  const delta = previous === null ? 0 : Math.min((now - previous) / 1000, 0.05);
  previous = now;
  clock += delta;
  if (clock >= next) {
    meteors.push({ x: W * (0.48 + Math.random() * 0.4), y: H * (0.02 + Math.random() * 0.16), age: 0, life: 1.6, length: 120 + Math.random() * 120 });
    next = clock + 2.5 + Math.random() * 3.5;
  }
  for (const m of meteors) { m.age += delta; m.x += 260 * delta; m.y += 110 * delta; }
  meteors = meteors.filter((m) => m.age < m.life);
  drawFx();
}

/* ---------- ustawienia ---------- */
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let paused = String(store.get("kuke.paused", reduced.matches)) === "true";

function syncLoop() {
  cancelAnimationFrame(frame);
  previous = null;
  document.documentElement.classList.toggle("still", paused);
  if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
}
$("optMotion").checked = !paused;
$("optMotion").onchange = (e) => { paused = !e.target.checked; store.set("kuke.paused", paused); syncLoop(); };
$("optRecent").checked = store.get("kuke.recent", true) !== false;
$("optRecent").onchange = (e) => { store.set("kuke.recent", e.target.checked); $("recent").hidden = !e.target.checked; };
$("recent").hidden = !$("optRecent").checked;
$("optEdit").onchange = () => { renderTiles(); frost(); };

function setOptions(open) {
  $("options").hidden = !open;
  $("customize").setAttribute("aria-expanded", String(open));
}
$("customize").onclick = () => setOptions($("options").hidden);
addEventListener("keydown", (e) => { if (e.key === "Escape" && !$("options").hidden) { setOptions(false); $("customize").focus(); } });
addEventListener("pointerdown", (e) => { if (!$("options").contains(e.target) && e.target !== $("customize")) setOptions(false); });

document.addEventListener("visibilitychange", syncLoop);
let resizeTimer;
addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layoutSky, 80); });
addEventListener("focus", renderRecent);
addEventListener("storage", renderRecent);

renderTiles();
renderRecent();
layoutSky();
syncLoop();

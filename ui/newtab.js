const $ = (id) => document.getElementById(id);

function updateClock() {
  const now = new Date();
  $("time").textContent = now.toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString("pl-PL", { weekday: "long", day: "numeric", month: "long" });
  $("date").textContent = date[0].toUpperCase() + date.slice(1);
}
updateClock();
setInterval(updateClock, 1000);

// A dot and no whitespace means an address; anything else is a Google query
function toUrl(text) {
  if (text.includes(".") && !/\s/.test(text)) {
    try {
      return new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`).href;
    } catch {
      // not a valid address, search for it instead
    }
  }
  return `https://www.google.com/search?q=${encodeURIComponent(text)}`;
}

$("search").addEventListener("submit", (event) => {
  event.preventDefault();
  const text = $("query").value.trim();
  if (text) location.assign(toUrl(text));
});

const canvas = $("sky");
const context = canvas.getContext("2d");
const stars = Array.from({ length: 170 }, () => ({
  x: Math.random(), y: Math.random(), radius: 0.3 + Math.random() ** 3 * 1.9, depth: 0.3 + Math.random() * 0.7, phase: Math.random() * 6.28,
}));
let meteors = [];
let clock = 0; // animation time in seconds, frozen while paused
let nextMeteor = 0.4;
let mouseX = 0, mouseY = 0;
addEventListener("pointermove", (e) => { mouseX = e.clientX / innerWidth - 0.5; mouseY = e.clientY / innerHeight - 0.5; });
let previous = null;
let frame = 0;
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
try {
  paused = (localStorage.getItem("kuke.paused") ?? String(paused)) === "true";
} catch {
  // storage unavailable: keep the default
}

function draw() {
  context.clearRect(0, 0, innerWidth, innerHeight);
  context.fillStyle = "#f2f4f7";
  for (const star of stars) {
    context.globalAlpha = 0.45 + 0.35 * Math.sin(clock * 1.4 + star.phase);
    context.beginPath();
    context.arc(star.x * innerWidth + mouseX * 26 * star.depth, star.y * innerHeight + mouseY * 18 * star.depth, star.radius, 0, 6.29);
    context.fill();
  }
  for (const meteor of meteors) {
    const { x, y, age } = meteor;
    const tail = context.createLinearGradient(x, y, x + 90, y - 45);
    tail.addColorStop(0, "#f2f4f7");
    tail.addColorStop(1, "transparent");
    context.globalAlpha = Math.max(0, Math.sin((Math.PI * age) / 1.4));
    context.strokeStyle = tail;
    context.lineWidth = 1.6;
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x + 90, y - 45);
    context.stroke();
  }
  context.globalAlpha = 1;
}

function tick(now) {
  // Time-based motion: same speed at any refresh rate, no jump after a hidden tab
  const delta = previous === null ? 0 : Math.min((now - previous) / 1000, 0.05);
  previous = now;
  clock += delta;
  if (clock >= nextMeteor) {
    meteors.push({ x: innerWidth * (0.45 + Math.random() * 0.55), y: innerHeight * Math.random() * 0.45, age: 0 });
    nextMeteor = clock + 2.5 + Math.random() * 3.5;
  }
  for (const meteor of meteors) {
    meteor.age += delta;
    meteor.x -= 360 * delta;
    meteor.y += 180 * delta;
  }
  meteors = meteors.filter((meteor) => meteor.age < 1.4);
  draw();
  frame = requestAnimationFrame(tick);
}

// Single place that starts and stops the loop
function syncLoop() {
  cancelAnimationFrame(frame);
  previous = null;
  if (!paused && !document.hidden) frame = requestAnimationFrame(tick);
  $("pause").textContent = paused ? "▶" : "❚❚";
  $("pause").setAttribute("aria-pressed", String(paused));
  $("pause").title = paused ? "Wznów animację" : "Wstrzymaj animację";
}

function resize() {
  const ratio = devicePixelRatio || 1;
  canvas.width = innerWidth * ratio;
  canvas.height = innerHeight * ratio;
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  draw();
}

$("pause").addEventListener("click", () => {
  paused = !paused;
  try {
    localStorage.setItem("kuke.paused", String(paused));
  } catch {
    // the choice just won't be remembered
  }
  syncLoop();
});
document.addEventListener("visibilitychange", syncLoop);
addEventListener("resize", resize);
resize();
syncLoop();

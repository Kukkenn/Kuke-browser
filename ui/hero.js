/* Żywa postać: jedna grafika rozpięta na siatce WebGL i płynnie deformowana.
   Wszystkie współrzędne są w pikselach grafiki 1024×1536. */
(() => {
  const img = document.getElementById("heroImg");
  const art = img.parentElement;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return; // zostaje nieruchoma grafika

  const COLS = 48, ROWS = 72;
  // oko: środek, półosie, obrót w stopniach
  const EYES = [[488, 345, 52, 30, -21], [352, 421, 40, 27, -15]];
  let W = 1024, H = 1536, rigged = false;
  let view = { scale: 1, ox: 0, oy: 0, w: 1, h: 1 };
  let time = 0, previous = null, frame = 0, blink = 0, blinkAt = 2.2;
  const mouse = { x: 0, y: 0, tx: 0, ty: 0 };
  const still = () => document.documentElement.classList.contains("still");

  /* ---------- ruch ---------- */
  const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  // miękka elipsa: 1 w środku, 0 na zewnątrz
  const blob = (x, y, cx, cy, rx, ry, inner = 0.45) => 1 - smooth(inner, 1.25, Math.hypot((x - cx) / rx, (y - cy) / ry));

  function deform(x, y) {
    if (still()) return [x, y];
    const t = time;
    let dx = 0, dy = 0;
    const breath = 0.5 - 0.5 * Math.cos((t * Math.PI * 2) / 4.2);
    // kołysanie całej sylwetki, silniejsze u góry
    dx += Math.sin(t * 0.62) * 11 * (1 - smooth(500, 1500, y));
    // oddech: klatka rośnie, ramiona i głowa idą w górę
    const chest = blob(x, y, 500, 900, 360, 330);
    dx += (x - 500) * 0.028 * chest * breath;
    dy -= 13 * breath * (1 - smooth(760, 1300, y));
    // paralaksa całej postaci
    dx += mouse.x * 16;
    dy += mouse.y * 9;

    if (rigged) {
      // głowa: obrót wokół szyi i lekkie podążanie za kursorem
      const head = blob(x, y, 440, 330, 290, 330, 0.6);
      const angle = (Math.sin(t * 0.47) * 2.4 + Math.sin(t * 1.13) * 0.7 + mouse.x * 2.6) * (Math.PI / 180);
      const px = x - 545, py = y - 575;
      dx += head * (px * (Math.cos(angle) - 1) - py * Math.sin(angle) + mouse.x * 9);
      dy += head * (px * Math.sin(angle) + py * (Math.cos(angle) - 1) + mouse.y * 8);
      // włosy: fala biegnąca od nasady w dół; dłoń i twarz zostają sztywne
      const solid = (1 - 0.92 * blob(x, y, 175, 540, 105, 190, 0.6)) * (1 - blob(x, y, 425, 385, 150, 170, 0.6));
      const long = blob(x, y, 215, 900, 250, 480) * smooth(420, 820, y) * solid;
      const side = blob(x, y, 650, 520, 120, 250) * smooth(280, 520, y) * solid;
      const crown = blob(x, y, 400, 120, 300, 150) * solid;
      const gust = 1 + 0.35 * Math.sin(t * 0.37);
      dx += long * gust * (34 * Math.sin(t * 1.55 - y * 0.0085) + 10 * Math.sin(t * 2.7 - y * 0.017 + x * 0.01));
      dy += long * 7 * Math.sin(t * 1.55 - y * 0.0085 + 1.4);
      dx += side * gust * 17 * Math.sin(t * 1.8 - y * 0.012 + 2);
      dx += crown * gust * 9 * Math.sin(t * 1.3 - x * 0.012);
      dy += crown * 4 * Math.sin(t * 1.7 - x * 0.015);
    }
    // brzegi grafiki stoją, żeby przy krawędzi okna nie pojawiła się szpara
    const edge = smooth(0, 70, x) * smooth(0, 70, y) * smooth(0, 70, W - x);
    return [x + dx * edge, y + dy * edge];
  }

  /* ---------- WebGL ---------- */
  const program = gl.createProgram();
  [[gl.VERTEX_SHADER, "attribute vec2 p,uv;varying vec2 v;void main(){v=uv;gl_Position=vec4(p,0.,1.);}"],
   [gl.FRAGMENT_SHADER, `precision mediump float;varying vec2 v;uniform sampler2D a,b;uniform vec2 size;uniform float blink;
    uniform vec4 eye[2];uniform float tilt[2];
    float lid(vec4 e,float r){vec2 d=v*size-e.xy;float c=cos(-r),s=sin(-r);d=vec2(c*d.x-s*d.y,s*d.x+c*d.y);
      if(length(d/(e.zw*1.35))>1.)return 0.;return 1.-smoothstep(-3.,3.,d.y-(-e.w*1.35+blink*2.7*e.w));}
    void main(){float k=blink>0.?max(lid(eye[0],tilt[0]),lid(eye[1],tilt[1])):0.;
      gl_FragColor=mix(texture2D(a,v),texture2D(b,v),k);}`]].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);

  const uvs = [], indices = [];
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) uvs.push(c / COLS, r / ROWS);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const i = r * (COLS + 1) + c;
    indices.push(i, i + 1, i + COLS + 1, i + 1, i + COLS + 2, i + COLS + 1);
  }
  const positions = new Float32Array(uvs.length);
  function attribute(name, data, usage) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    return buffer;
  }
  attribute("uv", new Float32Array(uvs), gl.STATIC_DRAW);
  const positionBuffer = attribute("p", positions, gl.DYNAMIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);

  const uniform = (name) => gl.getUniformLocation(program, name);
  const textures = [gl.createTexture(), gl.createTexture()];
  function upload(unit, source) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, textures[unit]);
    for (const [key, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) {
      gl.texParameteri(gl.TEXTURE_2D, key, value);
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  /* ---------- zamknięte oczy z pikseli tej samej grafiki ---------- */
  function closedEye([cx, cy, rx, ry, tilt]) {
    const size = Math.ceil(rx * 2.6), half = size / 2;
    const make = () => Object.assign(document.createElement("canvas"), { width: size, height: size });
    const o = make().getContext("2d", { willReadFrequently: true });
    o.translate(half, half);
    o.rotate((-tilt * Math.PI) / 180);
    o.drawImage(img, -cx, -cy);
    const src = o.getImageData(0, 0, size, size).data;
    const inside = new Uint8Array(size * size), value = new Float32Array(size * size);
    const dist = (x, y, kx = 1, ky = 1) => Math.hypot((x - half) / (rx * kx), (y - half) / (ry * ky));
    let sum = 0, count = 0;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, d = dist(x, y);
      value[i] = src[i * 4];
      if (d < 1) inside[i] = 1;
      else if (d < 1.3 && value[i] > 170) { sum += value[i]; count++; }
    }
    const skin = count ? sum / count : 215;
    for (let i = 0; i < value.length; i++) value[i] = inside[i] ? skin : Math.max(value[i], skin - 18);
    for (let pass = 0; pass < 160; pass++) {
      for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
        const i = y * size + x;
        if (inside[i]) value[i] = (value[i - 1] + value[i + 1] + value[i - size] + value[i + size]) / 4;
      }
    }
    const patch = make(), p = patch.getContext("2d"), out = p.createImageData(size, size);
    const lash = make(), l = lash.getContext("2d"), line = l.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const i = y * size + x, d = dist(x, y);
      const shade = d < 1 ? -9 * Math.max(0, (y - half) / ry) * (1 - d) : 0;
      out.data[i * 4] = out.data[i * 4 + 1] = out.data[i * 4 + 2] = value[i] + shade;
      out.data[i * 4 + 3] = 255 * Math.min(1, Math.max(0, (1.12 - d) / 0.22));
      if (y >= half || dist(x, y, 1.15, 1.25) > 1) continue;
      const dark = Math.min(1, Math.max(0, (125 - src[i * 4]) / 70));
      const top = Math.min(1, Math.max(0, (half - y - ry * 0.28) / (ry * 0.18)));
      line.data[i * 4] = line.data[i * 4 + 1] = line.data[i * 4 + 2] = 22;
      line.data[i * 4 + 3] = 255 * dark * top;
    }
    p.putImageData(out, 0, 0);
    l.putImageData(line, 0, 0);
    p.translate(0, half + ry * 0.3);
    p.scale(1, -0.62);
    p.drawImage(lash, 0, -(half - ry * 0.72));
    return { patch, cx, cy, half, tilt };
  }
  let lids = [];

  function setup() {
    W = img.naturalWidth;
    H = img.naturalHeight;
    const w = art.clientWidth, h = art.clientHeight;
    if (!W || !w || !h) return false;
    rigged = W === 1024 && H === 1536; // włosy, głowa i oczy są zmierzone dla tej grafiki
    const ratio = Math.min(devicePixelRatio || 1, 1.5);
    const scale = Math.max(w / W, h / H);
    view = { scale, ox: (w - W * scale) * 0.5, oy: (h - H * scale) * 0.18, w, h }; // jak object-position 50% 18%
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);

    // tekstura w rozdzielczości ekranu: kreska zostaje ostra, nic nie migocze
    const k = Math.min(1, scale * ratio);
    const open = Object.assign(document.createElement("canvas"), { width: Math.round(W * k), height: Math.round(H * k) });
    const c = open.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(img, 0, 0, open.width, open.height);
    upload(0, open);
    if (rigged && !lids.length) lids = EYES.map(closedEye);
    c.save();
    c.scale(k, k);
    for (const { patch, cx, cy, half, tilt } of lids) {
      c.save();
      c.translate(cx, cy);
      c.rotate((tilt * Math.PI) / 180);
      c.drawImage(patch, -half, -half);
      c.restore();
    }
    c.restore();
    upload(1, open);
    gl.uniform1i(uniform("a"), 0);
    gl.uniform1i(uniform("b"), 1);
    gl.uniform2f(uniform("size"), W, H);
    EYES.forEach(([x, y, rx, ry, tilt], i) => {
      gl.uniform4f(uniform(`eye[${i}]`), x, y, rx, ry);
      gl.uniform1f(uniform(`tilt[${i}]`), (tilt * Math.PI) / 180);
    });
    return true;
  }

  function draw() {
    for (let i = 0; i < uvs.length; i += 2) {
      const [x, y] = deform(uvs[i] * W, uvs[i + 1] * H);
      positions[i] = ((view.ox + x * view.scale) / view.w) * 2 - 1;
      positions[i + 1] = 1 - ((view.oy + y * view.scale) / view.h) * 2;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, positions);
    gl.uniform1f(uniform("blink"), rigged ? blink : 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (previous !== null && now - previous < 15) return; // maks. ok. 60 kl./s
    const delta = previous === null ? 0 : Math.min((now - previous) / 1000, 0.05);
    previous = now;
    time += delta;
    const ease = 1 - Math.exp(-delta * 4);
    mouse.x += (mouse.tx - mouse.x) * ease;
    mouse.y += (mouse.ty - mouse.y) * ease;
    // mrugnięcie 0,22 s: zamknięcie, chwila, otwarcie
    const b = time - blinkAt;
    blink = b < 0 ? 0 : b < 0.08 ? b / 0.08 : b < 0.13 ? 1 : b < 0.22 ? (0.22 - b) / 0.09 : 0;
    if (b > 0.22) blinkAt = time + 2.8 + Math.random() * 3.5;
    draw();
  }

  function sync() {
    cancelAnimationFrame(frame);
    previous = null;
    blink = 0;
    if (still() || document.hidden) draw();
    else frame = requestAnimationFrame(tick);
  }

  function start() {
    if (!setup()) return;
    art.append(canvas);
    img.style.visibility = "hidden";
    // pozycja punktu grafiki na ekranie, dla błysków na biżuterii
    window.kukeHero = {
      point(x, y) { const [px, py] = deform(x, y); return [view.ox + px * view.scale, view.oy + py * view.scale, view.scale]; },
    };
    let timer;
    addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => { if (setup()) sync(); }, 120); });
    addEventListener("pointermove", (e) => { mouse.tx = (e.clientX / innerWidth) * 2 - 1; mouse.ty = (e.clientY / innerHeight) * 2 - 1; });
    document.documentElement.addEventListener("pointerleave", () => { mouse.tx = mouse.ty = 0; });
    document.addEventListener("visibilitychange", sync);
    new MutationObserver(sync).observe(document.documentElement, { attributeFilter: ["class"] });
    canvas.addEventListener("webglcontextlost", () => { cancelAnimationFrame(frame); canvas.remove(); img.style.visibility = ""; delete window.kukeHero; });
    sync();
  }
  img.complete && img.naturalWidth ? start() : img.addEventListener("load", start, { once: true });
})();

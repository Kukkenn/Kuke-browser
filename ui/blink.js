(() => {
  const EYES = [[0.44, 0.22, 0.05, 0.022], [0.55, 0.22, 0.05, 0.022]];
  const img = document.getElementById('heroImg');
  const svg = document.getElementById('lids');
  let timer;
  const enabled = () => localStorage.getItem('kuke.paused') !== 'true'
    && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  function build() {
    const W = img.naturalWidth, H = img.naturalHeight;
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    svg.innerHTML = EYES.map(([x, y, w, h]) => {
      const cx = x * W, cy = y * H, rx = w * W / 2, ry = h * H;
      const bottom = `Q ${cx} ${cy + ry} ${cx - rx} ${cy}`;
      return `<g class="lid"><path class="skin" d="M ${cx - rx} ${cy} Q ${cx} ${cy - ry} ${cx + rx} ${cy} ${bottom}Z"/><path class="lash" d="M ${cx + rx} ${cy} ${bottom}"/></g>`;
    }).join('');
  }
  function blink() {
    if (enabled()) {
      const duration = 120 + Math.random() * 40;
      svg.querySelectorAll('.lid').forEach(lid => lid.animate([
        { transform: 'scaleY(0)' }, { transform: 'scaleY(1)', offset: 0.4 },
        { transform: 'scaleY(1)', offset: 0.55 }, { transform: 'scaleY(0)' }
      ], { duration, easing: 'ease-in-out' }));
    }
    schedule();
  }
  function schedule() {
    clearTimeout(timer);
    if (!document.hidden) timer = setTimeout(blink, 3000 + Math.random() * 4000);
  }
  document.addEventListener('visibilitychange', schedule);
  const start = () => { build(); schedule(); };
  img.complete ? start() : img.addEventListener('load', start, { once: true });
})();

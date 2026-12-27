(() => {
  const el = document.getElementById('splash');
  el.addEventListener('animationend', e => { if (e.target === el) el.remove(); });
  window.splashReady = () => {
    const t = performance.now();
    if (t < 450) setTimeout(() => el.classList.add('done'), Math.max(0, 250 - t));
  };
})();

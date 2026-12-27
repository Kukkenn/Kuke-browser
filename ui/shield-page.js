(() => {
  const chain = location.ancestorOrigins;
  let host = location.hostname;
  if (chain && chain.length) try { host = new URL(chain[chain.length - 1]).hostname; } catch {}
  if (![/*FP*/].includes(host)) {
    const fake = (obj, key, value) => { try { Object.defineProperty(obj, key, { get: () => value, configurable: true }); } catch {} };
    fake(Navigator.prototype, "hardwareConcurrency", 4);
    fake(Navigator.prototype, "deviceMemory", 8);
    for (const gl of [window.WebGLRenderingContext, window.WebGL2RenderingContext]) {
      if (!gl) continue;
      const original = gl.prototype.getParameter;
      gl.prototype.getParameter = function (p) {
        return p === 37445 ? "Google Inc." : p === 37446 ? "ANGLE (Generic GPU)" : original.call(this, p);
      };
    }
  }
  if (![/*CONSENT*/].includes(host)) {
    const style = document.createElement("style");
    style.textContent = "#onetrust-consent-sdk,#CybotCookiebotDialog,.qc-cmp2-container,#didomi-host,.cky-consent-container,#cookie-law-info-bar,.cc-window{display:none!important}html,body{overflow:auto!important}";
    const add = () => document.documentElement?.append(style);
    document.readyState === "loading" ? addEventListener("DOMContentLoaded", add) : add();
  }
})();

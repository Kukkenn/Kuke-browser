// Czyszczenie adresów, debouncing, Brave Search i tłumaczenie (pasek adresu)
(() => {
  const SEARCH = {
    google: "https://www.google.com/search?q=",
    duck: "https://duckduckgo.com/?q=",
    bing: "https://www.bing.com/search?q=",
    brave: "https://search.brave.com/search?q=",
  };
  const TRACKING = /^(utm_\w+|fbclid|gclid|dclid|gbraid|wbraid|msclkid|mc_eid|igshid|yclid|twclid|_hsenc|_hsmi|vero_id|oly_anon_id|oly_enc_id)$/i;
  // host + ścieżka przekierowania -> parametry z adresem docelowym
  const BOUNCE = {
    "www.google.com/url": ["q", "url"],
    "l.facebook.com/l.php": ["u"],
    "www.youtube.com/redirect": ["q"],
    "out.reddit.com/": ["url"],
  };

  function clean(href, depth = 0) {
    let url;
    try { url = new URL(href); } catch { return href; }
    if (!/^https?:$/.test(url.protocol)) return href;
    const keys = BOUNCE[url.hostname + url.pathname] || (url.hostname === "out.reddit.com" && ["url"]);
    if (keys && depth < 3) {
      const target = keys.map((k) => url.searchParams.get(k)).find((v) => /^https?:\/\//i.test(v || ""));
      if (target) return clean(target, depth + 1);
    }
    const drop = [...url.searchParams.keys()].filter((k) => TRACKING.test(k));
    if (!drop.length) return href; // nie przekodowujemy czystych adresów
    drop.forEach((k) => url.searchParams.delete(k));
    return url.href;
  }

  function resolve(input, engine) {
    const text = input.trim();
    if (!text) return text;
    if (/^[a-z][a-z\d+.-]*:\/\//i.test(text)) return clean(text);
    if (!/\s/.test(text) && /^([^/?#]+\.[^/?#]+|localhost)(:\d+)?([/?#]|$)/i.test(text)) return clean("https://" + text);
    return (SEARCH[engine] || SEARCH.google) + encodeURIComponent(text);
  }

  const translateUrl = (href) =>
    "https://translate.google.com/translate?sl=auto&tl=pl&u=" + encodeURIComponent(href);

  if (typeof module !== "undefined") { module.exports = { clean, resolve, translateUrl }; return; }

  const engine = () => { try { return JSON.parse(localStorage.getItem("kuke.engine")); } catch { return null; } };
  const address = document.getElementById("address");
  // faza capture: działa przed obsługą submit w app.js
  document.addEventListener("submit", (e) => {
    if (e.target.id !== "address-form") return;
    address.value = resolve(address.value, engine());
  }, true);

  function button(label, title, onClick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "inbar";
    b.title = title;
    b.setAttribute("aria-label", title);
    b.textContent = label;
    b.addEventListener("click", onClick);
    document.getElementById("address-form").append(b);
  }
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args).catch((err) => { address.title = String(err); });
  button("Aa", "Tryb czytania", () => invoke("reader_mode"));
  button("文", "Przetłumacz na polski (Google Translate)", () => {
    if (/^https?:\/\//.test(address.value)) invoke("navigate", { url: translateUrl(address.value) });
  });
})();

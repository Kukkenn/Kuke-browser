// Wstrzykiwany do karty; drugie wywołanie zamyka czytnik
(() => {
  const ID = "kuke-reader";
  const open = document.getElementById(ID);
  if (open) { open.remove(); return; }
  const score = (n) => [...n.querySelectorAll("p")].reduce((s, p) => s + p.textContent.trim().length, 0);
  const root = [...document.querySelectorAll("article, main, [role=main], section, div")]
    .map((n) => [n, score(n)])
    // najmniejszy kontener, który ma prawie cały tekst
    .reduce((best, c) => (c[1] > best[1] || (c[1] > best[1] * 0.9 && best[0].contains(c[0])) ? c : best), [document.body, 0]);
  if (root[1] < 200) return;
  const view = document.createElement("div");
  view.id = ID;
  view.style.cssText = "position:fixed;inset:0;z-index:2147483647;overflow:auto;background:#0d0d0f;color:#e8e8ea;font:19px/1.7 Georgia,serif;padding:48px 20px";
  const column = document.createElement("div");
  column.style.cssText = "max-width:680px;margin:0 auto";
  const add = (tag, text) => {
    const el = document.createElement(tag);
    el.textContent = text;
    el.style.cssText = "color:inherit;margin:0 0 1em;white-space:pre-wrap";
    column.append(el);
  };
  add("h1", document.querySelector("h1")?.textContent.trim() || document.title);
  root[0].querySelectorAll("h2, h3, p, li, pre, blockquote").forEach((n) => {
    if (n.closest("nav, aside, footer") || n.parentElement.closest("li, blockquote")) return;
    const text = n.textContent.trim();
    if (text) add(n.tagName.toLowerCase() === "li" ? "p" : n.tagName.toLowerCase(), text);
  });
  view.append(column);
  document.documentElement.append(view);
})();

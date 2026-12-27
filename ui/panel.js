// Panel boczny: Tarcze, lista do przeczytania, kopia danych
(() => {
  const KEYS = ["kuke.bookmarks", "kuke.history", "kuke.reading", "kuke.engine"];
  const web = (u) => typeof u === "string" && /^https?:\/\//i.test(u);
  // zwraca tylko poprawne wpisy; rzuca na złym JSON
  function parseBackup(text) {
    const data = JSON.parse(text), out = {};
    for (const key of ["kuke.bookmarks", "kuke.reading"]) if (Array.isArray(data[key])) out[key] = data[key].filter(web);
    if (Array.isArray(data["kuke.history"])) out["kuke.history"] = data["kuke.history"].filter((h) => web(h?.url)).slice(0, 500);
    if (["google", "duck", "bing", "brave"].includes(data["kuke.engine"])) out["kuke.engine"] = data["kuke.engine"];
    return out;
  }
  if (typeof module !== "undefined") { module.exports = { parseBackup }; return; }

  const { invoke } = window.__TAURI__.core;
  const read = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const save = (key, v) => localStorage.setItem(key, JSON.stringify(v));
  const el = (tag, text, onClick) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (onClick) { n.type = "button"; n.addEventListener("click", onClick); }
    return n;
  };
  const panel = el("aside");
  panel.id = "kPanel";
  panel.hidden = true;
  document.body.append(panel);

  async function render() {
    const [host, flags, blocked] = await invoke("shields_get");
    panel.replaceChildren(el("h2", host ? `Tarcze: ${host}` : "Tarcze działają na stronach WWW"));
    if (host) {
      panel.append(el("div", `Zablokowane żądania: ${blocked}`));
      [[1, "Reklamy i trackery"], [4, "Ochrona przed fingerprintingiem"], [8, "Ukrywaj okna cookies"], [2, "Blokuj skrypty"], [16, "Blokuj kamerę, mikrofon, lokalizację, powiadomienia"]].forEach(([bit, name]) => {
        const row = el("label", name), box = el("input");
        box.type = "checkbox";
        box.checked = Boolean(flags & bit);
        box.addEventListener("change", async () => { await invoke("shields_set", { host, flags: flags ^ bit }); render(); });
        row.append(box);
        panel.append(row);
      });
    }
    const list = read("kuke.reading") || [];
    panel.append(el("h2", "Do przeczytania"), el("button", "+ Dodaj tę stronę", () => {
      const url = document.getElementById("address").value;
      if (web(url) && !list.includes(url)) save("kuke.reading", [url, ...list]);
      render();
    }));
    list.filter(web).forEach((url) => {
      const row = el("div");
      row.className = "item";
      row.append(el("button", url, () => invoke("navigate", { url })), el("button", "×", () => { save("kuke.reading", list.filter((u) => u !== url)); render(); }));
      panel.append(row);
    });
    const box = el("textarea"), note = el("div");
    box.setAttribute("aria-label", "Kopia danych JSON");
    panel.append(el("h2", "Kopia danych (JSON)"), box,
      el("button", "Eksportuj", () => { box.value = JSON.stringify(Object.fromEntries(KEYS.map((k) => [k, read(k)]))); box.select(); document.execCommand("copy"); note.textContent = "Skopiowano do schowka."; }),
      el("button", "Importuj", () => {
        try {
          Object.entries(parseBackup(box.value)).forEach(([k, v]) => save(k, v));
          note.textContent = "Zaimportowano.";
        } catch { note.textContent = "Niepoprawny JSON."; }
      }), note);
  }

  async function show(open) {
    panel.hidden = !open;
    await invoke("set_menu_open", { open });
    if (open) await render();
  }
  const button = el("button", "⛨", () => show(panel.hidden).catch((e) => { panel.textContent = String(e); }));
  button.className = "nav";
  button.title = "Tarcze i panel boczny";
  button.setAttribute("aria-label", button.title);
  document.getElementById("menu").before(button);
  document.getElementById("menu").addEventListener("click", () => { panel.hidden = true; }, true);
})();

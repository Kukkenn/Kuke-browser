// Grupy kart, karty pionowe i split view
(() => {
  const { invoke } = window.__TAURI__.core;
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const COLORS = { Szary: "#8a8a92", Biały: "#e8e8ea", Niebieski: "#6f8fb8", Zielony: "#7ea58a", Czerwony: "#b87a7a" };
  const view = load("kuke.view", { vertical: false, compact: false, ratio: 0.5 });
  const session = load("kuke.session", { groups: [], tabs: [] });
  let groups = session.groups;
  const member = new Map(); // id karty -> id grupy
  let split = null, restoring = true;

  const el = (tag, text, onClick) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (onClick) { n.type = "button"; n.addEventListener("click", onClick); }
    return n;
  };
  const panel = el("aside");
  panel.id = "kGroup";
  panel.hidden = true;
  document.body.append(panel);
  const close = () => { panel.hidden = true; invoke("set_menu_open", { open: false }); };
  const open = async (...nodes) => {
    const other = document.getElementById("kPanel");
    if (other) other.hidden = true;
    panel.replaceChildren(el("button", "× Zamknij", close), ...nodes);
    panel.hidden = false;
    await invoke("set_menu_open", { open: true });
  };
  document.addEventListener("click", (e) => { if (e.target.closest?.("button.nav")) panel.hidden = true; }, true);

  function apply() {
    localStorage.setItem("kuke.view", JSON.stringify(view));
    const side = view.vertical ? (view.compact ? 52 : 220) : 0;
    document.body.classList.toggle("vertical", view.vertical);
    document.body.classList.toggle("compact", view.vertical && view.compact);
    document.body.style.setProperty("--side", side + "px");
    return invoke("set_view", { side, split, ratio: view.ratio });
  }

  const original = window.render;
  const rerender = () => window.render(tabs);
  window.render = (list) => {
    original(list);
    const ids = new Set(list.map((t) => t[0]));
    for (const id of member.keys()) if (!ids.has(id)) member.delete(id);
    if (split && !split.every((id) => ids.has(id))) split = null;
    if (!restoring) {
      groups = groups.filter((g) => [...member.values()].includes(g.id));
      localStorage.setItem("kuke.session", JSON.stringify({ groups, tabs: list.filter((t) => member.has(t[0]) && /^https?:/.test(t[2])).map((t) => [t[2], member.get(t[0])]) }));
    }
    const nodes = new Map([...tabStrip.children].map((n) => [Number(n.dataset.id), n]));
    for (const node of nodes.values()) wire(node);
    const ordered = [];
    for (const g of groups) {
      const chip = el("button", (g.folded ? "▸ " : "▾ ") + (view.vertical && view.compact ? g.name.slice(0, 1) : g.name), () => { g.folded = !g.folded; rerender(); });
      chip.className = "chip";
      chip.style.setProperty("--c", g.color);
      chip.title = g.name + " (prawy przycisk: opcje)";
      chip.addEventListener("contextmenu", (e) => { e.preventDefault(); groupMenu(g); });
      droppable(chip, (id) => member.set(id, g.id));
      ordered.push(chip);
      for (const [id, , , active] of list) {
        if (member.get(id) !== g.id) continue;
        const node = nodes.get(id);
        node.classList.add("grouped");
        node.style.setProperty("--c", g.color);
        node.hidden = g.folded && !active;
        ordered.push(node);
      }
    }
    tabStrip.replaceChildren(...ordered, ...list.filter((t) => !member.has(t[0])).map((t) => nodes.get(t[0])));
  };

  function droppable(node, action) {
    node.addEventListener("dragover", (e) => e.preventDefault());
    node.addEventListener("drop", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const id = Number(e.dataTransfer.getData("text/plain"));
      if (id) { action(id); rerender(); }
    });
  }
  function newGroup(name, color, ...ids) {
    const g = { id: Date.now().toString(36), name: name || "Grupa", color, folded: false };
    groups.push(g);
    ids.forEach((id) => member.set(id, g.id));
  }
  function wire(node) {
    const id = Number(node.dataset.id);
    node.draggable = true;
    node.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", id));
    droppable(node, (from) => {
      if (from === id) return;
      if (member.has(id)) member.set(from, member.get(id));
      else newGroup("", COLORS.Szary, id, from);
    });
    node.addEventListener("contextmenu", (e) => { e.preventDefault(); tabMenu(id); });
  }
  droppable(tabStrip, (id) => member.delete(id));

  function form(name, color, submit, label) {
    const input = el("input"), select = el("select");
    input.value = name;
    input.placeholder = "Nazwa grupy";
    input.maxLength = 30;
    for (const [text, value] of Object.entries(COLORS)) select.append(new Option(text, value, false, value === color));
    return [input, select, el("button", label, () => { submit(input.value.trim(), select.value); close(); rerender(); })];
  }
  function tabMenu(id) {
    const active = tabs.find((t) => t[3])?.[0];
    const items = form("", COLORS.Szary, (n, c) => newGroup(n, c, id), "Utwórz grupę z tą kartą");
    for (const g of groups) items.push(el("button", "Dodaj do: " + g.name, () => { member.set(id, g.id); close(); rerender(); }));
    if (member.has(id)) items.push(el("button", "Usuń z grupy", () => { member.delete(id); close(); rerender(); }));
    if (id !== active) items.push(el("button", "Podziel ekran z tą kartą", () => { split = [active, id]; close(); apply(); }));
    if (split) {
      const range = el("input");
      Object.assign(range, { type: "range", min: 0.2, max: 0.8, step: 0.05, value: view.ratio });
      range.setAttribute("aria-label", "Proporcja podziału");
      range.addEventListener("change", () => { view.ratio = Number(range.value); apply(); });
      items.push(range, el("button", "Zamień strony", () => { split.reverse(); apply(); }), el("button", "Wyjdź ze splita", () => { split = null; close(); apply(); }));
    }
    open(...items);
  }
  function groupMenu(g) {
    open(...form(g.name, g.color, (n, c) => { g.name = n || g.name; g.color = c; }, "Zapisz"), el("button", "Zamknij grupę i jej karty", async () => {
      const ids = [...member].filter(([, gid]) => gid === g.id).map(([id]) => id);
      close();
      if (ids.length === tabs.length) await invoke("new_tab");
      for (const id of ids) await invoke("close_tab", { id });
    }));
  }

  function toggleSplit() {
    const i = tabs.findIndex((t) => t[3]);
    if (split) split = null;
    else if (tabs.length > 1 && i >= 0) split = [tabs[i][0], tabs[(i + 1) % tabs.length][0]];
    apply();
  }
  addEventListener("keydown", (e) => { if (e.ctrlKey && e.shiftKey && e.code === "KeyE") { e.preventDefault(); toggleSplit(); } });
  window.__TAURI__.event.listen("toggle-split", toggleSplit);

  const bar = (text, title, onClick) => {
    const b = el("button", text, onClick);
    b.className = "flat";
    b.title = title;
    b.setAttribute("aria-label", title);
    document.getElementById("new-tab").after(b);
  };
  bar("⇔", "Zwiń lub rozwiń karty pionowe", () => { view.compact = !view.compact; apply().then(rerender); });
  bar("▯", "Karty pionowe / poziome", () => { view.vertical = !view.vertical; apply().then(rerender); });
  bar("◫", "Split view (Ctrl+Shift+E)", toggleSplit);

  (async () => {
    await apply();
    for (const [url, gid] of session.tabs) {
      try { member.set(await invoke("open_tab_url", { url }), gid); } catch {}
    }
    restoring = false;
    await invoke("ui_ready");
  })();
})();

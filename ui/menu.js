(() => {
  const invoke = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  const trigger = document.getElementById("menu");
  const address = document.getElementById("address");
  const menu = document.getElementById("kMenu");
  const page = (name) => () => invoke("open_page", { page: name });
  const actions = {
    newTab: () => invoke("new_tab"),
    history: page("history"),
    bookmarks: page("bookmarks"),
    settings: page("settings"),
    updates: page("updates"),
    share: () => navigator.clipboard.writeText(address.value),
    quit: () => invoke("close_window"),
    print: () => invoke("print_page"),
    devtools: () => invoke("open_devtools"),
    clear: () => invoke("clear_browsing_data"),
    help: page("help"),
    about: page("about"),
    fullscreen: () => invoke("toggle_fullscreen"),
    zoomIn: async () => {
      menu.querySelector("output").textContent = `${await invoke("zoom_step", { delta: 1 })}%`;
    },
    zoomOut: async () => {
      menu.querySelector("output").textContent = `${await invoke("zoom_step", { delta: -1 })}%`;
    },
    recent: async () => {
      const tabs = await invoke("list_closed_tabs");
      if (tabs.length) await invoke("reopen_tab", { index: 0 });
    },
    find: () => window.findInPage(),
  };
  const icons = {
    newTab: "M4 5h16v14H4zM12 9v6M9 12h6",
    window: "M3 5h18v14H3zM3 9h18",
    incognito: "M3 11h18M6 11l2-6h8l2 6M10 17h4M7 14a3 3 0 100 6 3 3 0 000-6M17 14a3 3 0 100 6 3 3 0 000-6",
    history: "M4 12a8 8 0 102.5-5.8M4 4v4h4M12 8v4l3 2",
    download: "M12 4v11M7 11l5 5 5-5M5 20h14",
    bookmarks: "M7 4h10v16l-5-4-5 4z",
    recent: "M9 7L4 12l5 5M4 12h11a5 5 0 015 5",
    zoom: "M10 4a6 6 0 100 12 6 6 0 000-12M15 15l5 5",
    find: "M10 4a6 6 0 100 12 6 6 0 000-12M15 15l5 5M7 10h6",
    print: "M7 8V4h10v4M7 17H4V8h16v9h-3M7 14h10v6H7z",
    save: "M5 4h11l3 3v13H5zM8 4v5h7V4M8 20v-6h8v6",
    share: "M12 15V4M8 8l4-4 4 4M6 12H5v8h14v-8h-1",
    extensions: "M4 8h5a2 2 0 114 0h5v5a2 2 0 110 4v3H4z",
    devtools: "M9 7l-5 5 5 5M15 7l5 5-5 5",
    clear: "M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13",
    settings: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4",
    help: "M12 3a9 9 0 100 18 9 9 0 000-18M9.5 9.5a2.5 2.5 0 113.5 2.3c-.7.3-1 .9-1 1.7M12 17v.01",
    updates: "M20 11a8 8 0 00-14-4L4 9M4 4v5h5M4 13a8 8 0 0014 4l2-2M20 20v-5h-5",
    about: "M12 3a9 9 0 100 18 9 9 0 000-18M12 11v6M12 7v.01",
    quit: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
    minus: "M6 12h12",
    plus: "M12 6v12M6 12h12",
    fullscreen: "M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5",
  };
  const groups = [
    [["newTab", "Nowa karta", "Ctrl+T"]],
    [["history", "Historia", "Ctrl+H"], ["bookmarks", "Zakładki", "Ctrl+Shift+O"], ["recent", "Przywróć zamkniętą kartę"]],
    "zoom",
    [["print", "Drukuj", "Ctrl+P"], ["share", "Kopiuj link"]],
    [["devtools", "Narzędzia programisty", "F12"], ["clear", "Wyczyść dane przeglądania"]],
    [["settings", "Ustawienia"], ["help", "Pomoc"], ["updates", "Aktualizacje"], ["about", "O programie"], ["quit", "Zakończ"]],
  ];
  const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
  const button = (action, content, className, label) =>
    `<button type="button" role="menuitem" class="${className}" data-action="${action}"
      ${label ? `aria-label="${label}" title="${label}"` : ""}
      ${actions[action] ? "" : "disabled"}>${content}</button>`;

  menu.innerHTML = groups.map((group) => `<div class="group" role="group">${
    group === "zoom"
      ? `<div class="zoom">${svg("zoom")}<span>Powiększenie</span>
          ${button("zoomOut", svg("minus"), "", "Pomniejsz")}<output>100%</output>
          ${button("zoomIn", svg("plus"), "", "Powiększ")}
          ${button("fullscreen", svg("fullscreen"), "full", "Pełny ekran (F11)")}</div>`
      : group.map(([action, label, key]) =>
          button(action, `${svg(action)}<span>${label}</span>${key ? `<kbd>${key}</kbd>` : ""}`, "item")).join("")
  }</div>`).join("");

  let isOpen = false;
  let timer;
  async function setOpen(open) {
    if (open === isOpen) return;
    isOpen = open;
    clearTimeout(timer);
    trigger.setAttribute("aria-expanded", String(open));
    try {
      if (open) {
        await invoke("set_menu_open", { open: true });
        if (!isOpen) return;
        menu.classList.add("open");
        menu.scrollTop = 0;
        menu.focus();
      } else {
        menu.classList.remove("open");
        timer = setTimeout(() => invoke("set_menu_open", { open: false }).catch(console.error), 180);
      }
    } catch (error) {
      isOpen = false;
      console.error("set_menu_open", error);
    }
  }

  async function run(action) {
    if (!actions[action]) return;
    if (action !== "zoomIn" && action !== "zoomOut") await setOpen(false);
    try {
      await actions[action]();
    } catch (error) {
      console.error(action, error);
    }
  }

  menu.tabIndex = -1;
  trigger.addEventListener("click", () => setOpen(!isOpen));
  menu.addEventListener("click", (event) => {
    const target = event.target.closest("button");
    if (target) run(target.dataset.action);
  });
  document.addEventListener("pointerdown", (event) => {
    if (!menu.contains(event.target) && !trigger.contains(event.target)) setOpen(false);
  });
  window.addEventListener("blur", () => setOpen(false));

  const keys = {
    "ctrl+t": "newTab",
    "ctrl+n": "newWindow",
    "ctrl+shift+n": "incognito",
    "ctrl+h": "history",
    "ctrl+j": "download",
    "ctrl+shift+o": "bookmarks",
    "ctrl+f": "find",
    "ctrl+p": "print",
    "ctrl+s": "save",
    f11: "fullscreen",
    f12: "devtools",
  };
  document.addEventListener("keydown", (event) => {
    if (isOpen && event.key === "Escape") {
      setOpen(false);
      trigger.focus();
      return;
    }
    if (isOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      const items = [...menu.querySelectorAll("button:not(:disabled)")];
      const index = items.indexOf(document.activeElement);
      const next = event.key === "ArrowDown" ? index + 1 : (index < 0 ? items.length : index) - 1;
      items[(next + items.length) % items.length].focus();
      event.preventDefault();
      return;
    }
    const combo = (event.ctrlKey ? "ctrl+" : "") + (event.shiftKey ? "shift+" : "") + event.key.toLowerCase();
    const action = keys[combo];
    if (action && actions[action]) {
      event.preventDefault();
      run(action);
    }
  });
})();

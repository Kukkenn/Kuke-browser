const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const $ = (id) => document.getElementById(id);
const address = $("address");
const tabStrip = $("tabs");

let tabs = []; // [id, title, url, active]
let shownTabId = null;

async function run(command, args) {
  try {
    await invoke(command, args);
    address.removeAttribute("aria-invalid");
    address.title = "";
    return true;
  } catch (error) {
    address.setAttribute("aria-invalid", "true");
    address.title = String(error);
    return false;
  }
}

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text) node.textContent = text;
  return node;
}

// ZAŁOŻENIE: favicon leży pod /favicon.ico; jeśli nie, zostaje gwiazdka
function favicon(url) {
  const fallback = element("span", "icon", "✦");
  if (!url.startsWith("http")) return fallback;
  const image = element("img", "icon");
  image.alt = "";
  image.referrerPolicy = "no-referrer";
  image.onerror = () => image.replaceWith(fallback);
  image.src = new URL("/favicon.ico", url).href;
  return image;
}

function renderTab([id, title, url, active]) {
  const tab = element("div", active ? "tab active" : "tab");
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-selected", String(active));
  tab.tabIndex = 0;
  tab.title = title || url;

  const close = element("button", "tab-close", "×");
  close.type = "button";
  close.title = "Zamknij kartę (Ctrl+W)";
  close.addEventListener("click", (event) => {
    event.stopPropagation();
    run("close_tab", { id });
  });

  // textContent: tytuł pochodzi z obcej strony
  tab.append(favicon(url), element("span", "title", title || url), close);
  tab.addEventListener("click", () => run("switch_tab", { id }));
  tab.addEventListener("keydown", (event) => {
    if (event.key === "Enter") run("switch_tab", { id });
  });
  return tab;
}

function render(list) {
  tabs = list;
  tabStrip.replaceChildren(...tabs.map(renderTab));
  const active = tabs.find((tab) => tab[3]);
  if (!active) return;
  const [id, , url] = active;
  // Nie nadpisujemy tekstu w trakcie pisania, chyba że zmieniła się karta
  if (id !== shownTabId || document.activeElement !== address) address.value = url;
  shownTabId = id;
  $("lock").hidden = !url.startsWith("https://");
  refreshBookmark(url);
}

function focusAddress() {
  address.focus();
  address.select();
}

const shortcuts = {
  KeyT: () => run("new_tab"),
  KeyW: () => shownTabId !== null && run("close_tab", { id: shownTabId }),
  Tab: () => {
    const index = tabs.findIndex((tab) => tab[3]);
    if (index >= 0) run("switch_tab", { id: tabs[(index + 1) % tabs.length][0] });
  },
  KeyL: focusAddress,
};

addEventListener("keydown", (event) => {
  const action = shortcuts[event.code];
  if (!event.ctrlKey || event.altKey || event.repeat || !action) return;
  event.preventDefault();
  action();
});

$("new-tab").addEventListener("click", () => run("new_tab"));
$("minimize").addEventListener("click", () => run("minimize"));
$("maximize").addEventListener("click", () => run("toggle_maximize"));
$("close").addEventListener("click", () => run("close_window"));
$("back").addEventListener("click", () => run("go_back"));
$("forward").addEventListener("click", () => run("go_forward"));
$("reload").addEventListener("click", () => run("reload"));

$("address-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (await run("navigate", { url: address.value })) address.blur();
});

address.addEventListener("focus", () => address.select());

async function start() {
  await listen("tabs-changed", ({ payload }) => render(payload));
  await listen("focus-address", focusAddress);
  await listen("history-add", ({ payload }) => {
    try {
      const list = JSON.parse(localStorage.getItem("kuke.history") || "[]");
      if (list[0]?.url !== payload) list.unshift({ url: payload, at: Date.now() });
      localStorage.setItem("kuke.history", JSON.stringify(list.slice(0, 500)));
    } catch {}
  });
  await listen("maximized-changed", ({ payload }) => {
    $("maximize").classList.toggle("maximized", payload);
    $("maximize").title = payload ? "Przywróć" : "Maksymalizuj";
  });
  await invoke("ui_ready");
}

start();

function bookmarks() { try { return JSON.parse(localStorage.getItem("kuke.bookmarks") || "[]"); } catch { return []; } }
function refreshBookmark(url) {
  const on = bookmarks().includes(url);
  $("bookmark").classList.toggle("on", on);
}
$("bookmark").addEventListener("click", () => {
  const url = address.value.trim(); if (!url) return;
  const list = bookmarks();
  const next = list.includes(url) ? list.filter((u) => u !== url) : [...list, url];
  localStorage.setItem("kuke.bookmarks", JSON.stringify(next));
  refreshBookmark(url);
});
$("copy").addEventListener("click", async () => {
  if (address.value) await navigator.clipboard.writeText(address.value).catch(() => {});

});
let menuOpen = false;
async function toggleMenu(open) {
  menuOpen = open;
  $("menu-panel").hidden = !open;
  await run("set_menu_open", { open });
}
$("menu").addEventListener("click", () => toggleMenu(!menuOpen));
$("menu-panel").addEventListener("click", (e) => {
  if (e.target.dataset.action === "new-tab") { run("new_tab"); toggleMenu(false); }
  if (e.target.dataset.page) { run("open_page", { page: e.target.dataset.page }); toggleMenu(false); }
});
addEventListener("keydown", (e) => { if (e.key === "Escape" && menuOpen) toggleMenu(false); });

$("home").addEventListener("click", () => run("open_page", { page: "newtab" }));
$("downloads").addEventListener("click", () => run("open_page", { page: "history" }));
$("panel").addEventListener("click", () => toggleMenu(!menuOpen));

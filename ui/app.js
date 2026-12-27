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
    if (command === "navigate") {
      address.removeAttribute("aria-invalid");
      address.title = "";
    }
    return true;
  } catch (error) {
    if (command === "navigate") {
      address.setAttribute("aria-invalid", "true");
      address.title = String(error);
    } else {
      console.error(`${command} failed`, error);
    }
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
  const fallback = element("span", "icon", url.startsWith("http") ? "✦" : "");
  if (!url.startsWith("http")) fallback.append(document.querySelector(".brand svg").cloneNode(true));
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
  tab.tabIndex = active ? 0 : -1;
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
    if (event.target !== tab) return;
    const index = tabs.findIndex((item) => item[0] === id);
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      run("switch_tab", { id });
    } else if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next = event.key === "Home" ? 0
        : event.key === "End" ? tabs.length - 1
          : (index + (event.key === "ArrowRight" ? 1 : -1) + tabs.length) % tabs.length;
      const nextId = tabs[next]?.[0];
      if (nextId !== undefined) {
        tabStrip.querySelector(`[data-id="${nextId}"]`)?.focus();
        run("switch_tab", { id: nextId });
      }
    }
  });
  return tab;
}

function render(list) {
  const known = new Set(tabs.map((tab) => tab[0]));
  const focused = document.activeElement?.closest?.(".tab")?.dataset.id;
  tabs = list;
  tabStrip.replaceChildren(...tabs.map((tab) => {
    const node = renderTab(tab);
    node.dataset.id = tab[0];
    // Animacja wejścia tylko dla naprawdę nowej karty, nie przy każdej zmianie tytułu
    if (!known.has(tab[0])) node.classList.add("enter");
    return node;
  }));
  if (focused) tabStrip.querySelector(`[data-id="${focused}"]`)?.focus();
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

async function findInPage() {
  const query = prompt("Znajdź na stronie");
  if (query) await run("find_in_page", { query, backwards: false });
}

const shortcuts = {
  KeyT: () => run("new_tab"),
  KeyW: () => shownTabId !== null && run("close_tab", { id: shownTabId }),
  KeyF: findInPage,
  Tab: () => {
    const index = tabs.findIndex((tab) => tab[3]);
    if (index >= 0) run("switch_tab", { id: tabs[(index + 1) % tabs.length][0] });
  },
  KeyL: focusAddress,
};

addEventListener("keydown", (event) => {
  if (!event.defaultPrevented && event.ctrlKey && event.shiftKey && event.code === "KeyT" && !event.altKey && !event.repeat) {
    event.preventDefault();
    invoke("reopen_tab", { index: 0 }).catch((error) => {
      address.title = String(error);
    });
    return;
  }
  const action = shortcuts[event.code];
  if (event.defaultPrevented || !event.ctrlKey || event.altKey || event.shiftKey || event.repeat || !action) return;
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
  await listen("find-in-page", findInPage);
  await listen("history-add", ({ payload }) => {
    try {
      const stored = JSON.parse(localStorage.getItem("kuke.history") || "[]");
      const list = Array.isArray(stored) ? stored : [];
      if (list[0]?.url !== payload) list.unshift({ url: payload, at: Date.now() });
      localStorage.setItem("kuke.history", JSON.stringify(list.slice(0, 500)));
    } catch (error) {
      console.error("Could not save browsing history", error);
    }
  });
  await listen("maximized-changed", ({ payload }) => {
    $("maximize").classList.toggle("maximized", payload);
    $("maximize").title = payload ? "Przywróć" : "Maksymalizuj";
  });
  await invoke("ui_ready");
}

start();

function bookmarks() {
  try {
    const value = JSON.parse(localStorage.getItem("kuke.bookmarks") || "[]");
    return Array.isArray(value) ? value.filter((entry) => typeof entry === "string") : [];
  } catch { return []; }
}
function refreshBookmark(url) {
  const on = bookmarks().includes(url);
  $("bookmark").classList.toggle("on", on);
  $("bookmark").setAttribute("aria-pressed", String(on));
  $("bookmark").title = on ? "Usuń zakładkę" : "Dodaj zakładkę";
}
$("bookmark").addEventListener("click", () => {
  const url = address.value.trim(); if (!url) return;
  const list = bookmarks();
  const next = list.includes(url) ? list.filter((u) => u !== url) : [...list, url];
  localStorage.setItem("kuke.bookmarks", JSON.stringify(next));
  refreshBookmark(url);
});
$("copy").addEventListener("click", async () => {
  if (address.value) {
    try {
      await navigator.clipboard.writeText(address.value);
    } catch (error) {
      $("copy").title = String(error);
    }
  }

});

$("home").addEventListener("click", () => run("open_page", { page: "newtab" }));

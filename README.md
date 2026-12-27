<div align="center">

# Kuke Browser

**A fast, minimal desktop browser with a monochrome anime soul.**

Kuke Browser is a personal browser built with Rust and Tauri 2, rendering pages
with WebView2 (Chromium) and wrapping them in a hand-crafted dark interface:
tabs, a pill address bar, an animated new tab page and its own mascot.

<br>

<p align="center">
  <img src="https://img.shields.io/badge/Rust-1.92+-DEA584?style=for-the-badge&logo=rust&logoColor=black" alt="Rust">
  <img src="https://img.shields.io/badge/Tauri-2.13-24C8DB?style=for-the-badge&logo=tauri&logoColor=white" alt="Tauri">
  <img src="https://img.shields.io/badge/WebView2-Chromium-4285F4?style=for-the-badge&logo=googlechrome&logoColor=white" alt="WebView2">
  <img src="https://img.shields.io/badge/UI-Vanilla_HTML%2FCSS%2FJS-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="Vanilla JS">
</p>

<p align="center">
  <img src="docs/screenshots/hero.png" alt="Kuke Browser mascot" width="420">
</p>

</div>

---

> [!NOTE]
> **Work in progress:** Kuke Browser is under active development. The shell,
> tabs and window controls already work; the new tab page, menu, updates page
> and installer are next.

---

## Why Kuke Browser?

Mainstream browsers ship with accounts, shopping assistants, crypto wallets and
telemetry nobody asked for. Kuke Browser goes the other way: a small Rust core,
the Chromium engine already built into Windows, and an interface designed
pixel by pixel instead of inherited from a template.

| | Chrome / Edge | Brave | Kuke Browser |
| :--- | :--- | :--- | :--- |
| Engine | Chromium | Chromium | **Chromium (WebView2)** |
| Interface | Fixed | Fixed | **Fully custom, monochrome** |
| Extra services | Accounts, sync, shopping | Wallet, rewards, VPN ads | **None** |
| New tab page | Shortcuts + news | Stats + background | **Mascot, clock, stars & meteors** |
| Built by | Corporation | Corporation | **One developer** |

---

## Key Features

* **Real tabs** — every tab is its own WebView2 child webview, managed by a
  Rust tab state machine with titles, favicons and show/hide switching.
* **Frameless window** — custom tab strip, address bar and window controls in
  a single dark chrome, draggable by the tab bar.
* **Keyboard first** — `Ctrl+T` new tab, `Ctrl+W` close tab, `Ctrl+Tab` next
  tab, `Ctrl+L` focus the address bar, even from inside a page.
* **Animated new tab** — mascot artwork, live clock, pill search box, quick
  access tiles and a canvas starfield with shooting meteors and a pause button.
* **No frameworks** — the whole interface is vanilla HTML, CSS and JavaScript.
  No React, no Tailwind, no build step for the UI.
* **Small footprint** — Tauri instead of Electron: the system WebView2 does
  the rendering, Rust does the logic.

---

## Screenshots

<p align="center">
  <img src="docs/screenshots/nowa-karta-v4.png" alt="Kuke Browser with tabs" width="850">
</p>

<p align="center">
  <img src="docs/screenshots/skeleton.png" alt="Kuke Browser first skeleton" width="850">
</p>

---

## Getting Started

### Requirements

* Windows 11 with WebView2 Runtime
* Rust 1.92+
* MSVC Build Tools + Windows SDK

### Run from source

```powershell
git clone https://github.com/Kukkenn/kuke-browser.git
cd kuke-browser\src-tauri
cargo check
cargo run
```

---

## Project Structure

```text
kuke-browser/
├── src-tauri/          # Rust core (Tauri 2)
│   ├── src/
│   │   ├── main.rs     # Window, commands, navigation
│   │   └── tabs.rs     # Tab state machine
│   ├── capabilities/   # Tauri permissions for the chrome UI
│   └── icons/          # App icons
├── ui/                 # Vanilla HTML/CSS/JS interface
│   ├── index.html      # Tab strip + address bar
│   ├── newtab.html     # Animated new tab page
│   ├── assets/         # Mascot artwork
│   ├── style.css
│   └── app.js
└── docs/               # Architecture notes and screenshots
```

---

## Roadmap

- [x] Frameless shell with address bar and navigation
- [x] Multiple tabs, window controls, keyboard shortcuts
- [ ] Animated new tab page with mascot, clock and starfield
- [ ] Slide-in menu with blur
- [ ] Updates page with animation toggles
- [ ] History, bookmarks, incognito
- [ ] Custom installer
- [ ] Auto-update and signed releases

---

<div align="center">

Built by [Kukkenn](https://github.com/Kukkenn)

</div>

## Screeny

![Nowa karta](docs/screenshots/nowa-karta-v4.png)

![Menu](docs/screenshots/menu-pelne.png)

![Maskotka](docs/screenshots/hero-v4.png)

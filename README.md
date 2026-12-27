<div align="center">

# Kuke Browser

**A fast, minimal desktop browser with a monochrome anime soul.**

Kuke Browser is a personal browser built with Rust and Tauri 2, rendering pages with WebView2 (Chromium) and wrapping them in a hand-crafted dark glass interface: tabs, a pill address bar, an animated new tab page and its own mascot, Kuke. The anime girl on the new tab page moves — her hair, head and chest are animated with a WebGL mesh deformation, she blinks and breathes, and the scene reacts to the cursor.

<br>

![Kuke Browser — glass new tab](docs/screenshots/glass.png)

</div>

---

## Features

- **Tabs** — full tab strip with favicons, loading state, pinned tabs, drag to reorder, right-click menu (pin, duplicate, mute, close others)
- **Animated glass new tab** — living monochrome scene: moving anime girl (WebGL), blinking, breathing, hair sway, parallax, glass search pill, shortcuts panel and recent sites
- **Address bar** — URL or Google search, security indicator, suggestions from history and bookmarks
- **History, bookmarks, downloads, settings, about, help, updates** — built-in pages in the same glass style
- **Find in page** (`Ctrl+F`), zoom, print, view source, save page
- **Session restore**, crash recovery, incognito windows
- **Ad & tracker blocking** on by default
- **Mascot Kuke** reacting to what you do

## Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl+T` | New tab |
| `Ctrl+W` | Close tab |
| `Ctrl+Shift+T` | Reopen closed tab |
| `Ctrl+L` | Focus address bar |
| `Ctrl+F` | Find in page |
| `Ctrl+H` | History |
| `Ctrl+D` | Bookmark page |
| `Ctrl+N` | New window |
| `Ctrl+Shift+N` | Incognito window |
| `F5` / `Ctrl+R` | Reload |
| `Alt+Left` / `Alt+Right` | Back / forward |
| `Ctrl+Tab` | Next tab |
| `Ctrl+1…9` | Jump to tab |

## Tech stack

- **Rust + Tauri 2** — native shell, window and tab management
- **WebView2 (Chromium)** — page rendering on Windows
- **Vanilla HTML / CSS / JS** in `ui/` — no framework, glassmorphism without costly `backdrop-filter`
- **WebGL** — mesh deformation animating the new tab character

## Project structure

```
src-tauri/   Rust backend (Tauri)
ui/          interface: shell, new tab, built-in pages, hero animation
docs/        screenshots
```

## Building

Requirements: Rust 1.92+, Node.js, WebView2 runtime (Windows).

```bash
npm install
npm run tauri dev     # development
npm run tauri build   # release build
```

## License

MIT

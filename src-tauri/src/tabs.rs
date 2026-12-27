//! Stan kart i operacje na webview. Jedynym źródłem prawdy jest Rust.

use std::{
    collections::hash_map::RandomState,
    hash::{BuildHasher, Hasher},
    sync::{Mutex, MutexGuard, PoisonError},
};

use tauri::{
    webview::WebviewBuilder, AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url,
    Webview, WebviewUrl, Window,
};

pub const WINDOW_LABEL: &str = "main";
pub const CHROME_LABEL: &str = "chrome";
pub const CHROME_HEIGHT: f64 = 88.0; // pasek kart 40 + pasek adresu 48
pub const MENU_WIDTH: f64 = 320.0;
const SHORTCUT_SCHEME: &str = "kuke-shortcut";
static NEXT_FILE: Mutex<&str> = Mutex::new("newtab.html");
fn app_file(_app: &AppHandle) -> String {
    let mut f = lock(&NEXT_FILE);
    let file = f.to_string();
    *f = "newtab.html";
    file
}
pub fn open_file(app: &AppHandle, file: &'static str) -> Result<(), String> {
    *lock(&NEXT_FILE) = file;
    open(app, None)
}

/// (id, tytuł, adres, czy aktywna); krotka serializuje się bez dodatkowych zależności
type TabInfo = (u32, String, String, bool);

struct Tab {
    id: u32,
    title: String,
    url: String,
}

#[derive(Default)]
struct TabList {
    tabs: Vec<Tab>,
    active: u32,
    last_id: u32,
}

/// Układ: szerokość paska pionowego, para w split view i proporcja
#[derive(Default, Clone, Copy)]
struct View {
    side: f64,
    pair: Option<(u32, u32)>,
    ratio: f64,
}

pub struct Tabs {
    list: Mutex<TabList>,
    /// Kolejkuje otwieranie/zamykanie/przełączanie; wątek główny nigdy po nią nie sięga
    ops: Mutex<()>,
    menu_open: Mutex<bool>,
    view: Mutex<View>,
    token: String,
}

impl Default for Tabs {
    fn default() -> Self {
        // Losowy token bez zależności: RandomState ma losowe ziarno
        let token = RandomState::new().build_hasher().finish();
        Self {
            list: Mutex::default(),
            ops: Mutex::default(),
            menu_open: Mutex::default(),
            view: Mutex::default(),
            token: format!("t{token:016x}"),
        }
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn label(id: u32) -> String {
    format!("tab-{id}")
}

fn err(e: tauri::Error) -> String {
    e.to_string()
}

fn main_window(app: &AppHandle) -> Result<Window, String> {
    app.get_window(WINDOW_LABEL)
        .ok_or_else(|| "main window not found".to_string())
}

fn webview(app: &AppHandle, label: &str) -> Result<Webview, String> {
    app.get_webview(label)
        .ok_or_else(|| format!("webview {label} not found"))
}

fn logical_size(window: &Window) -> Result<LogicalSize<f64>, String> {
    let scale = window.scale_factor().map_err(err)?;
    Ok(window.inner_size().map_err(err)?.to_logical(scale))
}

pub fn active_webview(app: &AppHandle) -> Result<Webview, String> {
    let id = lock(&app.state::<Tabs>().list).active;
    webview(app, &label(id))
}

pub fn emit_tabs(app: &AppHandle) {
    let state = app.state::<Tabs>();
    let payload: Vec<TabInfo> = {
        let list = lock(&state.list);
        list.tabs
            .iter()
            .map(|t| (t.id, t.title.clone(), t.url.clone(), t.id == list.active))
            .collect()
    };
    if let Err(e) = app.emit_to(CHROME_LABEL, "tabs-changed", payload) {
        eprintln!("emit tabs-changed failed: {e}");
    }
}

fn update_tab(app: &AppHandle, id: u32, change: impl FnOnce(&mut Tab)) {
    if let Some(tab) = lock(&app.state::<Tabs>().list)
        .tabs
        .iter_mut()
        .find(|t| t.id == id)
    {
        change(tab);
    }
    emit_tabs(app);
}

/// Adres lokalnej pustej karty pokazujemy jako puste pole
fn display_url(url: &Url) -> String {
    let local = url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost");
    if local && url.path().ends_with("/newtab.html") {
        String::new()
    } else {
        url.to_string()
    }
}

/// Skróty z treści strony wracają jako anulowana nawigacja, bez dawania stronom dostępu do IPC
fn shortcut_script(token: &str) -> String {
    format!(
        r#"addEventListener("keydown", (e) => {{
  if (!e.isTrusted || !e.ctrlKey || e.altKey || e.repeat) return;
  const action = e.shiftKey ? {{ KeyE: "split", KeyT: "reopen" }}[e.code] : {{ KeyT: "new", KeyW: "close", KeyF: "find", Tab: "next", KeyL: "address" }}[e.code];
  if (!action) return;
  e.preventDefault();
  location.href = "{SHORTCUT_SCHEME}://{token}/" + action;
}}, true);"#
    )
}

/// Tworzenie i zamykanie webview musi iść poza wątkiem głównym (deadlock na Windows)
fn run_shortcut(app: &AppHandle, action: String) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let (active, next) = {
            let state = app.state::<Tabs>();
            let list = lock(&state.list);
            let position = list.tabs.iter().position(|t| t.id == list.active);
            let next = position.map(|i| list.tabs[(i + 1) % list.tabs.len()].id);
            (list.active, next)
        };
        let result = match action.as_str() {
            "new" => open(&app, None),
            "close" => close(&app, active),
            "next" => next.map_or(Ok(()), |id| switch(&app, id)),
            "address" => focus_address(&app),
            "split" => app.emit_to(CHROME_LABEL, "toggle-split", ()).map_err(err),
            "reopen" => reopen_closed(&app, 0),
            "find" => app.emit_to(CHROME_LABEL, "find-in-page", ()).map_err(err),
            _ => Ok(()),
        };
        if let Err(e) = result {
            eprintln!("shortcut {action} failed: {e}");
        }
    });
}

fn focus_address(app: &AppHandle) -> Result<(), String> {
    webview(app, CHROME_LABEL)?.set_focus().map_err(err)?;
    app.emit_to(CHROME_LABEL, "focus-address", ()).map_err(err)
}

fn visible(app: &AppHandle, id: u32) -> Vec<u32> {
    match lock(&app.state::<Tabs>().view).pair {
        Some((l, r)) if id == l || id == r => vec![l, r],
        _ => vec![id],
    }
}

/// Pokazuje kartę `id` (lub parę split view) i ukrywa pozostałe
fn show_only(app: &AppHandle, id: u32) -> Result<(), String> {
    let ids: Vec<u32> = lock(&app.state::<Tabs>().list)
        .tabs
        .iter()
        .map(|t| t.id)
        .collect();
    let shown = visible(app, id);
    layout(&main_window(app)?)?;
    for other in ids {
        let view = webview(app, &label(other))?;
        if shown.contains(&other) {
            view.show().map_err(err)?;
        } else {
            view.hide().map_err(err)?;
        }
    }
    webview(app, &label(id))?.set_focus().map_err(err)
}

#[tauri::command]
pub async fn set_view(
    app: AppHandle,
    side: f64,
    split: Option<(u32, u32)>,
    ratio: f64,
) -> Result<(), String> {
    let state = app.state::<Tabs>();
    let _ops = lock(&state.ops);
    let active = {
        let mut list = lock(&state.list);
        let has = |id| list.tabs.iter().any(|t| t.id == id);
        let pair = split.filter(|&(l, r)| l != r && has(l) && has(r));
        *lock(&state.view) = View {
            side: side.clamp(0.0, 320.0),
            pair,
            ratio: ratio.clamp(0.2, 0.8),
        };
        if let Some((l, r)) = pair {
            if list.active != l && list.active != r {
                list.active = l;
            }
        }
        list.active
    };
    show_only(&app, active)?;
    emit_tabs(&app);
    Ok(())
}

#[tauri::command]
pub async fn open_tab_url(app: AppHandle, url: String) -> Result<u32, String> {
    let url = Url::parse(&url).map_err(|e| e.to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("unsupported scheme".into());
    }
    open(&app, Some(url))?;
    let id = lock(&app.state::<Tabs>().list).active;
    Ok(id)
}

/// Nowa karta; `None` to lokalna nowa karta z fokusem w polu adresu
pub fn open(app: &AppHandle, url: Option<Url>) -> Result<(), String> {
    let state = app.state::<Tabs>();
    let _ops = lock(&state.ops);
    let blank = url.is_none();

    let id = {
        let mut list = lock(&state.list);
        list.last_id += 1;
        list.last_id
    };
    let target = match url.clone() {
        Some(url) => WebviewUrl::External(url),
        None => WebviewUrl::App(app_file(app).into()),
    };

    let title_app = app.clone();
    let load_app = app.clone();
    let nav_app = app.clone();
    let token = state.token.clone();
    let builder = WebviewBuilder::new(label(id), target)
        .initialization_script(shortcut_script(&state.token))
        .on_navigation(move |url| {
            if url.scheme() != SHORTCUT_SCHEME {
                return true;
            }
            if url.host_str() == Some(token.as_str()) {
                run_shortcut(&nav_app, url.path().trim_start_matches('/').to_string());
            }
            false
        })
        .on_document_title_changed(move |_, title| {
            update_tab(&title_app, id, |t| t.title = title);
        })
        .on_page_load(move |_, payload| {
            let url = display_url(payload.url());
            if url.starts_with("http") {
                let _ = load_app.emit_to(CHROME_LABEL, "history-add", url.clone());
            }
            update_tab(&load_app, id, |t| t.url = url);
        });

    // Wpis przed utworzeniem webview, żeby nie zgubić pierwszych zdarzeń strony
    lock(&state.list).tabs.push(Tab {
        id,
        title: "Nowa karta".to_string(),
        url: url.as_ref().map(Url::to_string).unwrap_or_default(),
    });

    let window = main_window(app)?;
    let size = logical_size(&window)?;
    let top = chrome_height(app);
    let added = window.add_child(
        builder,
        LogicalPosition::new(0.0, top),
        LogicalSize::new(size.width, (size.height - top).max(0.0)),
    );
    match added {
        Ok(view) => {
            if let Err(e) = crate::passwords::attach(app, &view) {
                eprintln!("passwords attach failed: {e}");
            }
            if let Err(e) = crate::shields::attach(app, &view) {
                eprintln!("shields attach failed: {e}");
            }
        }
        Err(e) => {
            lock(&state.list).tabs.retain(|t| t.id != id);
            return Err(err(e));
        }
    }

    lock(&state.list).active = id;
    show_only(app, id)?;
    emit_tabs(app);
    if blank {
        focus_address(app)?;
    }
    Ok(())
}

pub fn open_page(app: &AppHandle, page: &str) -> Result<(), String> {
    let file = match page {
        "newtab" => "newtab.html",
        "updates" => "updates.html",
        "history" => "history.html",
        "bookmarks" => "bookmarks.html",
        "settings" => "settings.html",
        "help" => "help.html",
        "about" => "about.html",
        _ => return Err(format!("unknown page {page}")),
    };
    open_file(app, file)
}

pub fn switch(app: &AppHandle, id: u32) -> Result<(), String> {
    let state = app.state::<Tabs>();
    let _ops = lock(&state.ops);
    {
        let mut list = lock(&state.list);
        if !list.tabs.iter().any(|t| t.id == id) {
            return Err(format!("tab {id} not found"));
        }
        list.active = id;
    }
    show_only(app, id)?;
    emit_tabs(app);
    Ok(())
}

/// Zamknięcie ostatniej karty zamyka okno
pub fn close(app: &AppHandle, id: u32) -> Result<(), String> {
    let state = app.state::<Tabs>();
    let _ops = lock(&state.ops);
    let active = {
        let mut list = lock(&state.list);
        let Some(index) = list.tabs.iter().position(|t| t.id == id) else {
            return Ok(());
        };
        if list.tabs.len() == 1 {
            drop(list);
            return main_window(app)?.close().map_err(err);
        }
        let removed = list.tabs.remove(index);
        {
            let mut view = lock(&state.view);
            if view.pair.is_some_and(|(l, r)| l == id || r == id) {
                view.pair = None;
            }
        }
        drop(list);
        remember_closed(app, removed.title, removed.url);
        let mut list = lock(&state.list);
        if list.active == id {
            list.active = list.tabs[index.min(list.tabs.len() - 1)].id;
        }
        list.active
    };
    show_only(app, active)?;
    webview(app, &label(id))?.close().map_err(err)?;
    emit_tabs(app);
    Ok(())
}

/// Ręczny układ: chrome ma stałą wysokość, karty zajmują resztę
pub fn chrome_height(_app: &AppHandle) -> f64 {
    CHROME_HEIGHT
}
fn menu_open(app: &AppHandle) -> bool {
    *lock(&app.state::<Tabs>().menu_open)
}

pub fn set_menu_open(app: &AppHandle, open: bool) -> Result<(), String> {
    *lock(&app.state::<Tabs>().menu_open) = open;
    layout(&main_window(app)?)
}

pub fn layout(window: &Window) -> Result<(), String> {
    let app = window.app_handle();
    let size = logical_size(window)?;
    let view = *lock(&app.state::<Tabs>().view);
    let top = chrome_height(app);
    if size.width <= 0.0 || size.height <= top {
        return Ok(());
    }
    let menu = menu_open(app);
    let chrome_h = if menu || view.side > 0.0 || view.pair.is_some() {
        size.height
    } else {
        top
    };
    webview(app, CHROME_LABEL)?
        .set_size(LogicalSize::new(size.width, chrome_h))
        .map_err(err)?;
    let width = (size.width - view.side - if menu { MENU_WIDTH } else { 0.0 }).max(0.0);
    let ids: Vec<u32> = lock(&app.state::<Tabs>().list)
        .tabs
        .iter()
        .map(|t| t.id)
        .collect();
    for id in ids {
        // Karta w trakcie tworzenia może jeszcze nie istnieć
        if let Some(tab) = app.get_webview(&label(id)) {
            let cut = width * view.ratio;
            let (x, w) = match view.pair {
                Some((l, _)) if id == l => (0.0, (cut - 3.0).max(0.0)),
                Some((_, r)) if id == r => (cut + 3.0, (width - cut - 3.0).max(0.0)),
                _ => (0.0, width),
            };
            tab.set_position(LogicalPosition::new(view.side + x, top))
                .map_err(err)?;
            tab.set_size(LogicalSize::new(w, size.height - top))
                .map_err(err)?;
        }
    }
    Ok(())
}

// ===== MENU ACTIONS: wklej od tego miejsca =====
const ZOOM_STEPS: [u32; 16] = [
    25, 33, 50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300, 400,
];
const CLOSED_LIMIT: usize = 25;

#[derive(Clone)]
pub struct ClosedTab {
    pub title: String,
    pub url: String,
}

#[derive(Default)]
pub struct MenuState {
    zoom: std::sync::Mutex<std::collections::HashMap<String, u32>>,
    closed: std::sync::Mutex<Vec<ClosedTab>>,
}

// ADAPTER 1 (ZAŁOŻENIE): zwróć etykietę webview aktywnej karty z Twojego `Tabs`.
fn active_label(app: &tauri::AppHandle) -> Option<String> {
    Some(label(lock(&app.state::<Tabs>().list).active))
}

// ADAPTER 2 (ZAŁOŻENIE): otwórz nową kartę z adresem, tą samą drogą co `new_tab`.
fn open_url(app: &tauri::AppHandle, url: tauri::Url) -> Result<(), String> {
    open(app, Some(url))
}

fn menu_active_webview(app: &tauri::AppHandle) -> Result<tauri::Webview, String> {
    let label = active_label(app).ok_or("no active tab")?;
    app.get_webview(&label)
        .ok_or_else(|| "tab webview not found".into())
}

/// delta > 0 powiększa, < 0 pomniejsza, 0 resetuje. Zwraca procent.
#[tauri::command]
pub async fn zoom_step(app: tauri::AppHandle, delta: i32) -> Result<u32, String> {
    let webview = menu_active_webview(&app)?;
    let state = app.state::<MenuState>();
    let mut zoom = state.zoom.lock().map_err(|e| e.to_string())?;
    let current = zoom.get(webview.label()).copied().unwrap_or(100);
    let next = match delta.signum() {
        1 => ZOOM_STEPS
            .iter()
            .copied()
            .find(|&s| s > current)
            .unwrap_or(400),
        -1 => ZOOM_STEPS
            .iter()
            .rev()
            .copied()
            .find(|&s| s < current)
            .unwrap_or(25),
        _ => 100,
    };
    webview
        .set_zoom(f64::from(next) / 100.0)
        .map_err(|e| e.to_string())?;
    zoom.insert(webview.label().to_string(), next);
    Ok(next)
}

#[tauri::command]
pub async fn toggle_fullscreen(app: tauri::AppHandle) -> Result<bool, String> {
    let window = app
        .get_window(WINDOW_LABEL)
        .ok_or("main window not found")?;
    let next = !window.is_fullscreen().map_err(|e| e.to_string())?;
    window.set_fullscreen(next).map_err(|e| e.to_string())?;
    Ok(next)
}

#[tauri::command]
pub async fn print_page(app: tauri::AppHandle) -> Result<(), String> {
    menu_active_webview(&app)?
        .print()
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn open_devtools(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(any(debug_assertions, feature = "devtools"))]
    {
        menu_active_webview(&app)?.open_devtools();
        Ok(())
    }
    #[cfg(not(any(debug_assertions, feature = "devtools")))]
    {
        let _ = app;
        Err("devtools disabled in this build".into())
    }
}

#[tauri::command]
pub async fn clear_browsing_data(app: tauri::AppHandle) -> Result<(), String> {
    menu_active_webview(&app)?
        .clear_all_browsing_data()
        .map_err(|e| e.to_string())
}

fn js_string(value: &str) -> String {
    let escaped: String = value
        .chars()
        .map(|c| format!("\\u{{{:x}}}", u32::from(c)))
        .collect();
    format!("\"{escaped}\"")
}

#[tauri::command]
pub async fn find_in_page(
    app: tauri::AppHandle,
    query: String,
    backwards: bool,
) -> Result<bool, String> {
    if query.is_empty() || query.chars().count() > 200 {
        return Ok(false);
    }
    let (tx, mut rx) = tauri::async_runtime::channel::<bool>(1);
    let js = format!(
        "window.find({}, false, {backwards}, true)",
        js_string(&query)
    );
    menu_active_webview(&app)?
        .eval_with_callback(js, move |result| {
            let _ = tx.try_send(result == "true");
        })
        .map_err(|e| e.to_string())?;
    rx.recv().await.ok_or_else(|| "no result".into())
}

/// Wywołaj z `close_tab` PRZED zamknięciem webview.
pub fn remember_closed(app: &tauri::AppHandle, title: String, url: String) {
    if !(url.starts_with("https://") || url.starts_with("http://"))
        || url.starts_with("http://tauri.localhost")
    {
        return;
    }
    if let Ok(mut closed) = app.state::<MenuState>().closed.lock() {
        closed.push(ClosedTab { title, url });
        if closed.len() > CLOSED_LIMIT {
            closed.remove(0);
        }
    }
}

/// Od najnowszej: (tytuł, url). Indeks 0 = ostatnio zamknięta.
#[tauri::command]
pub async fn list_closed_tabs(app: tauri::AppHandle) -> Result<Vec<(String, String)>, String> {
    let state = app.state::<MenuState>();
    let closed = state.closed.lock().map_err(|e| e.to_string())?;
    Ok(closed
        .iter()
        .rev()
        .map(|t| (t.title.clone(), t.url.clone()))
        .collect())
}

fn reopen_closed(app: &tauri::AppHandle, index: usize) -> Result<(), String> {
    let tab = {
        let state = app.state::<MenuState>();
        let mut closed = state.closed.lock().map_err(|e| e.to_string())?;
        if index >= closed.len() {
            return Ok(());
        }
        let position = closed.len() - 1 - index;
        closed.remove(position)
    };
    let url: tauri::Url = tab.url.parse().map_err(|_| "invalid url")?;
    open_url(app, url)
}

#[tauri::command]
pub async fn reopen_tab(app: tauri::AppHandle, index: Option<usize>) -> Result<(), String> {
    reopen_closed(&app, index.unwrap_or(0))
}

/// Stały skrypt z paczki aplikacji; frontend nie przekazuje żadnego kodu
#[tauri::command]
pub async fn reader_mode(app: tauri::AppHandle) -> Result<(), String> {
    menu_active_webview(&app)?
        .eval(include_str!("../../ui/reader.js"))
        .map_err(|e| e.to_string())
}

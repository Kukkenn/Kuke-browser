#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod passwords;
mod shields;
mod tabs;

use tauri::{
    webview::WebviewBuilder, window::WindowBuilder, AppHandle, Emitter, LogicalPosition,
    LogicalSize, Url, WebviewUrl, Window, WindowEvent,
};

use tabs::{Tabs, CHROME_HEIGHT, CHROME_LABEL, WINDOW_LABEL};

const WINDOW_WIDTH: f64 = 1280.0;
const WINDOW_HEIGHT: f64 = 800.0;

/// Dopisuje https:// i przepuszcza wyłącznie adresy http(s)
fn parse_address(input: &str) -> Result<Url, String> {
    let input = input.trim();
    let full = if input.contains("://") {
        input.to_string()
    } else {
        format!("https://{input}")
    };
    let url = Url::parse(&full).map_err(|e| format!("invalid address: {e}"))?;
    match url.scheme() {
        "http" | "https" => Ok(url),
        other => Err(format!("unsupported scheme: {other}")),
    }
}

#[cfg(test)]
mod tests {
    use super::parse_address;

    #[test]
    fn parses_web_addresses_and_adds_https() {
        assert_eq!(
            parse_address(" example.com/path ").unwrap().as_str(),
            "https://example.com/path"
        );
        assert_eq!(
            parse_address("http://example.com").unwrap().scheme(),
            "http"
        );
    }

    #[test]
    fn rejects_non_web_schemes_and_invalid_addresses() {
        for address in [
            "javascript://alert(1)",
            "file:///etc/passwd",
            "data:text/html,hello",
            "http://",
        ] {
            assert!(parse_address(address).is_err(), "accepted {address}");
        }
    }
}

#[tauri::command]
fn navigate(app: AppHandle, url: String) -> Result<(), String> {
    let url = parse_address(&url)?;
    let page = tabs::active_webview(&app)?;
    page.navigate(url).map_err(|e| e.to_string())?;
    page.set_focus().map_err(|e| e.to_string())
}

// Tauri 2 nie ma go_back/go_forward w API webview, stąd History API
#[tauri::command]
fn go_back(app: AppHandle) -> Result<(), String> {
    tabs::active_webview(&app)?
        .eval("history.back()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn go_forward(app: AppHandle) -> Result<(), String> {
    tabs::active_webview(&app)?
        .eval("history.forward()")
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn reload(app: AppHandle) -> Result<(), String> {
    tabs::active_webview(&app)?
        .reload()
        .map_err(|e| e.to_string())
}

// Komendy kart są async: add_child w synchronicznej komendzie zakleszcza się na Windows
#[tauri::command]
fn set_menu_open(app: AppHandle, open: bool) -> Result<(), String> {
    tabs::set_menu_open(&app, open)
}

#[tauri::command]
async fn open_page(app: AppHandle, page: String) -> Result<(), String> {
    tabs::open_page(&app, &page)
}

#[tauri::command]
async fn new_tab(app: AppHandle) -> Result<(), String> {
    tabs::open(&app, None)
}

#[tauri::command]
async fn close_tab(app: AppHandle, id: u32) -> Result<(), String> {
    tabs::close(&app, id)
}

#[tauri::command]
async fn switch_tab(app: AppHandle, id: u32) -> Result<(), String> {
    tabs::switch(&app, id)
}

#[tauri::command]
fn minimize(window: Window) -> Result<(), String> {
    window.minimize().map_err(|e| e.to_string())
}

#[tauri::command]
fn toggle_maximize(window: Window) -> Result<(), String> {
    let result = if window.is_maximized().map_err(|e| e.to_string())? {
        window.unmaximize()
    } else {
        window.maximize()
    };
    result.map_err(|e| e.to_string())
}

#[tauri::command]
fn close_window(window: Window) -> Result<(), String> {
    window.close().map_err(|e| e.to_string())
}

fn emit_maximized(window: &Window) {
    let Ok(maximized) = window.is_maximized() else {
        return;
    };
    if let Err(e) = window.emit_to(CHROME_LABEL, "maximized-changed", maximized) {
        eprintln!("emit maximized-changed failed: {e}");
    }
}

/// Chrome zgłasza, że nasłuchuje, i dostaje stan początkowy (bez wyścigu przy starcie)
#[tauri::command]
fn ui_ready(app: AppHandle, window: Window) {
    tabs::emit_tabs(&app);
    emit_maximized(&window);
}

fn main() {
    tauri::Builder::default()
        .manage(Tabs::default())
        .manage(passwords::Vault::default())
        .manage(shields::Shields::default())
        .manage(tabs::MenuState::default())
        .invoke_handler(tauri::generate_handler![
            navigate,
            go_back,
            go_forward,
            reload,
            set_menu_open,
            new_tab,
            open_page,
            close_tab,
            switch_tab,
            minimize,
            toggle_maximize,
            close_window,
            ui_ready,
            tabs::zoom_step,
            tabs::toggle_fullscreen,
            tabs::print_page,
            tabs::open_devtools,
            tabs::clear_browsing_data,
            tabs::find_in_page,
            tabs::list_closed_tabs,
            tabs::reopen_tab,
            tabs::reader_mode,
            shields::shields_get,
            shields::shields_set,
            tabs::set_view,
            tabs::open_tab_url,
            passwords::pw_status,
            passwords::pw_unlock,
            passwords::pw_lock,
            passwords::pw_list,
            passwords::pw_reveal,
            passwords::pw_save,
            passwords::pw_offer,
            passwords::pw_delete,
            passwords::pw_fill,
            passwords::pw_export
        ])
        .setup(|app| {
            let window = WindowBuilder::new(app, WINDOW_LABEL)
                .title("Kuke Browser")
                .inner_size(WINDOW_WIDTH, WINDOW_HEIGHT)
                .min_inner_size(480.0, 320.0)
                .decorations(false)
                .center()
                .build()?;

            window.add_child(
                WebviewBuilder::new(CHROME_LABEL, WebviewUrl::App("index.html".into()))
                    .disable_drag_drop_handler(),
                LogicalPosition::new(0.0, 0.0),
                LogicalSize::new(WINDOW_WIDTH, CHROME_HEIGHT),
            )?;

            shields::load(app.handle());
            tabs::open(app.handle(), None)?;

            let main_window = window.clone();
            window.on_window_event(move |event| {
                if matches!(
                    event,
                    WindowEvent::Resized(_) | WindowEvent::ScaleFactorChanged { .. }
                ) {
                    if let Err(e) = tabs::layout(&main_window) {
                        eprintln!("layout failed: {e}");
                    }
                    emit_maximized(&main_window);
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run Kuke Browser");
}

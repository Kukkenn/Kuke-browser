//! Tarcze: blokowanie żądań i ustawienia per domena
use std::{
    collections::HashMap,
    fs,
    path::PathBuf,
    sync::{Mutex, PoisonError},
};
use tauri::{AppHandle, Manager, Webview};

pub const ADS: u8 = 1;
#[cfg(windows)]
pub const SCRIPTS: u8 = 2;
pub const FP: u8 = 4;
pub const CONSENT: u8 = 8;
#[cfg(windows)]
pub const PERMS: u8 = 16;
const DEFAULT: u8 = ADS | FP | CONSENT;
#[cfg(any(windows, test))]
const BLOCKED: &[&str] = &[
    "doubleclick.net",
    "googlesyndication.com",
    "googleadservices.com",
    "google-analytics.com",
    "googletagmanager.com",
    "googletagservices.com",
    "adservice.google.com",
    "connect.facebook.net",
    "amazon-adsystem.com",
    "adnxs.com",
    "adsrvr.org",
    "criteo.com",
    "criteo.net",
    "taboola.com",
    "outbrain.com",
    "rubiconproject.com",
    "pubmatic.com",
    "openx.net",
    "casalemedia.com",
    "scorecardresearch.com",
    "quantserve.com",
    "hotjar.com",
    "mixpanel.com",
    "clarity.ms",
    "analytics.tiktok.com",
    "ads-twitter.com",
    "gemius.pl",
    "adocean.pl",
];

#[derive(Default)]
struct Tab {
    host: String,
    blocked: u32,
    #[cfg(windows)]
    script: String,
}

#[derive(Default)]
pub struct Shields {
    sites: Mutex<HashMap<String, u8>>,
    tabs: Mutex<HashMap<String, Tab>>,
}

macro_rules! lock {
    ($m:expr) => {
        $m.lock().unwrap_or_else(PoisonError::into_inner)
    };
}

fn file(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .app_data_dir()
        .ok()
        .map(|d| d.join("shields.txt"))
}

pub fn load(app: &AppHandle) {
    let Some(text) = file(app).and_then(|f| fs::read_to_string(f).ok()) else {
        return;
    };
    let state = app.state::<Shields>();
    lock!(state.sites).extend(text.lines().filter_map(|l| {
        let (host, flags) = l.split_once(' ')?;
        Some((host.to_string(), flags.parse().ok()?))
    }));
}

fn flags(app: &AppHandle, host: &str) -> u8 {
    lock!(app.state::<Shields>().sites)
        .get(host)
        .copied()
        .unwrap_or(DEFAULT)
}

#[cfg(any(windows, test))]
fn host_of(url: &str) -> String {
    tauri::Url::parse(url)
        .ok()
        .filter(|u| u.scheme().starts_with("http"))
        .and_then(|u| u.host_str().map(str::to_string))
        .filter(|h| !h.ends_with("localhost"))
        .unwrap_or_default()
}

#[cfg(any(windows, test))]
fn within(host: &str, domain: &str) -> bool {
    host.strip_suffix(domain)
        .is_some_and(|rest| rest.is_empty() || rest.ends_with('.'))
}

/// Blokujemy tylko domeny z listy i tylko jako zasób obcej witryny
#[cfg(any(windows, test))]
fn is_tracker(host: &str, top: &str) -> bool {
    BLOCKED.iter().any(|d| within(host, d) && !within(top, d))
}

/// Skrypt startowy: hosty z wyłączoną ochroną są wpisane na sztywno
#[cfg(windows)]
fn page_script(app: &AppHandle) -> String {
    let state = app.state::<Shields>();
    let sites = lock!(state.sites);
    let off = |bit: u8| {
        sites
            .iter()
            .filter(|(_, f)| *f & bit == 0)
            .map(|(h, _)| {
                format!(
                    "'{}'",
                    h.replace(
                        |c: char| !c.is_ascii_alphanumeric() && !".-".contains(c),
                        ""
                    )
                )
            })
            .collect::<Vec<_>>()
            .join(",")
    };
    include_str!("../../ui/shield-page.js")
        .replace("/*FP*/", &off(FP))
        .replace("/*CONSENT*/", &off(CONSENT))
}

#[tauri::command]
pub async fn shields_get(app: AppHandle) -> Result<(String, u8, u32), String> {
    let label = crate::tabs::active_webview(&app)?.label().to_string();
    let (host, blocked) = lock!(app.state::<Shields>().tabs)
        .get(&label)
        .map(|t| (t.host.clone(), t.blocked))
        .unwrap_or_default();
    let f = flags(&app, &host);
    Ok((host, f, blocked))
}

#[tauri::command]
pub async fn shields_set(app: AppHandle, host: String, flags: u8) -> Result<(), String> {
    if host.is_empty() || host.len() > 253 || host.contains(char::is_whitespace) {
        return Err("invalid host".into());
    }
    let text = {
        let state = app.state::<Shields>();
        let mut sites = lock!(state.sites);
        sites.insert(host, flags);
        sites
            .iter()
            .map(|(h, f)| format!("{h} {f}\n"))
            .collect::<String>()
    };
    let path = file(&app).ok_or("no data dir")?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    fs::write(path, text).map_err(|e| e.to_string())?;
    for (label, view) in app.webviews() {
        if label.starts_with("tab-") {
            set_script(&app, &view)?;
        }
    }
    crate::tabs::active_webview(&app)?
        .reload()
        .map_err(|e| e.to_string())
}

#[cfg(not(windows))]
pub fn attach(_: &AppHandle, _: &Webview) -> Result<(), String> {
    Ok(())
}
#[cfg(not(windows))]
fn set_script(_: &AppHandle, _: &Webview) -> Result<(), String> {
    Ok(())
}
#[cfg(windows)]
pub use win::attach;
#[cfg(windows)]
use win::set_script;

#[cfg(windows)]
mod win {
    use super::*;
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, *};
    use windows_core::{HSTRING, PWSTR};

    fn text(
        read: impl FnOnce(*mut PWSTR) -> windows_core::Result<()>,
    ) -> windows_core::Result<String> {
        let mut value = PWSTR::null();
        read(&mut value)?;
        Ok(take_pwstr(value))
    }

    pub fn set_script(app: &AppHandle, view: &Webview) -> std::result::Result<(), String> {
        let (app, label, js) = (app.clone(), view.label().to_string(), page_script(app));
        view.with_webview(move |pw| unsafe {
            let Ok(core) = pw.controller().CoreWebView2() else {
                return;
            };
            let old = lock!(app.state::<Shields>().tabs)
                .entry(label.clone())
                .or_default()
                .script
                .clone();
            if !old.is_empty() {
                let _ = core.RemoveScriptToExecuteOnDocumentCreated(&HSTRING::from(old));
            }
            let done = AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(
                move |_, id| {
                    lock!(app.state::<Shields>().tabs)
                        .entry(label)
                        .or_default()
                        .script = id;
                    Ok(())
                },
            ));
            if let Err(e) = core.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(js), &done) {
                eprintln!("shields script: {e}");
            }
        })
        .map_err(|e| e.to_string())
    }

    pub fn attach(app: &AppHandle, view: &Webview) -> std::result::Result<(), String> {
        set_script(app, view)?;
        let (app, label) = (app.clone(), view.label().to_string());
        view.with_webview(move |pw| {
            if let Err(e) = unsafe { hook(&pw.controller(), &pw.environment(), app, label) } {
                eprintln!("shields: {e}");
            }
        })
        .map_err(|e| e.to_string())
    }

    unsafe fn hook(
        controller: &ICoreWebView2Controller,
        env: &ICoreWebView2Environment,
        app: AppHandle,
        label: String,
    ) -> windows_core::Result<()> {
        let core = controller.CoreWebView2()?;
        let mut token = 0i64;

        let (a, l) = (app.clone(), label.clone());
        core.add_NavigationStarting(
            &NavigationStartingEventHandler::create(Box::new(move |sender, args| {
                let (Some(sender), Some(args)) = (sender, args) else {
                    return Ok(());
                };
                let host = host_of(&text(|p| args.Uri(p))?);
                sender
                    .Settings()?
                    .SetIsScriptEnabled(flags(&a, &host) & SCRIPTS == 0)?;
                let state = a.state::<Shields>();
                let mut tabs = lock!(state.tabs);
                let tab = tabs.entry(l.clone()).or_default();
                (tab.host, tab.blocked) = (host, 0);
                Ok(())
            })),
            &mut token,
        )?;

        let (a, l, env) = (app.clone(), label, env.clone());
        core.AddWebResourceRequestedFilter(
            &HSTRING::from("*"),
            COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL,
        )?;
        core.add_WebResourceRequested(
            &WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                let request = args.Request()?;
                let host = host_of(&text(|p| request.Uri(p))?);
                let top = lock!(a.state::<Shields>().tabs)
                    .get(&l)
                    .map(|t| t.host.clone())
                    .unwrap_or_default();
                if top.is_empty() || flags(&a, &top) & ADS == 0 || !is_tracker(&host, &top) {
                    return Ok(());
                }
                args.SetResponse(&env.CreateWebResourceResponse(
                    None,
                    403,
                    &HSTRING::from("Blocked"),
                    &HSTRING::new(),
                )?)?;
                if let Some(tab) = lock!(a.state::<Shields>().tabs).get_mut(&l) {
                    tab.blocked += 1;
                }
                Ok(())
            })),
            &mut token,
        )?;

        core.add_PermissionRequested(
            &PermissionRequestedEventHandler::create(Box::new(move |_, args| {
                let Some(args) = args else { return Ok(()) };
                if flags(&app, &host_of(&text(|p| args.Uri(p))?)) & PERMS != 0 {
                    args.SetState(COREWEBVIEW2_PERMISSION_STATE_DENY)?;
                }
                Ok(())
            })),
            &mut token,
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn matching() {
        assert!(is_tracker("stats.g.doubleclick.net", "wp.pl"));
        assert!(!is_tracker("notdoubleclick.net", "wp.pl"));
        assert!(!is_tracker("www.hotjar.com", "hotjar.com"));
        assert_eq!(host_of("http://tauri.localhost/a"), "");
    }
}

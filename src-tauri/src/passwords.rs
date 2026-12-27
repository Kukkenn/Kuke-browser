//! Sejf haseł: DPAPI + entropia z hasła głównego (Argon2id). Strony nie mają dostępu do komend.
use std::{
    fs,
    path::PathBuf,
    sync::{Mutex, MutexGuard, PoisonError},
    time::{Duration, Instant},
};
#[cfg(windows)]
use tauri::Emitter;
use tauri::{AppHandle, Manager, State, Url, Webview};

const IDLE: Duration = Duration::from_secs(300);
type Res<T> = Result<T, String>;
type Entry = [String; 3]; // origin, login, hasło
type Status = (bool, bool, Option<String>, Option<(String, String)>);

struct Open {
    key: [u8; 32],
    salt: [u8; 16],
    entries: Vec<Entry>,
    used: Instant,
}
#[derive(Default)]
pub struct Vault {
    open: Mutex<Option<Open>>,
    pending: Mutex<Option<Entry>>,
}

fn lock<T>(m: &Mutex<T>) -> MutexGuard<'_, T> {
    m.lock().unwrap_or_else(PoisonError::into_inner)
}
fn e(x: impl std::fmt::Display) -> String {
    x.to_string()
}
fn path(app: &AppHandle) -> Res<PathBuf> {
    Ok(app.path().app_data_dir().map_err(e)?.join("passwords.bin"))
}

/// Tylko https; porównujemy pełny origin, bez dopasowań subdomen
fn origin(url: &str) -> Option<String> {
    Url::parse(url)
        .ok()
        .filter(|u| u.scheme() == "https")
        .map(|u| u.origin().ascii_serialization())
}

fn derive(master: &str, salt: &[u8]) -> Res<[u8; 32]> {
    let mut key = [0; 32];
    argon2::Argon2::default()
        .hash_password_into(master.as_bytes(), salt, &mut key)
        .map_err(e)?;
    Ok(key)
}

#[cfg(windows)]
fn dpapi(data: &[u8], key: &[u8; 32], protect: bool) -> Res<Vec<u8>> {
    use windows_sys::Win32::{Foundation::LocalFree, Security::Cryptography::*};
    let blob = |d: &[u8]| CRYPT_INTEGER_BLOB {
        cbData: d.len() as u32,
        pbData: d.as_ptr() as *mut u8,
    };
    let (input, entropy) = (blob(data), blob(key));
    let mut out = CRYPT_INTEGER_BLOB {
        cbData: 0,
        pbData: std::ptr::null_mut(),
    };
    // SAFETY: bloby wejściowe żyją przez całe wywołanie; wynik zwalniamy LocalFree
    unsafe {
        let ok = if protect {
            CryptProtectData(
                &input,
                std::ptr::null(),
                &entropy,
                std::ptr::null(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        } else {
            CryptUnprotectData(
                &input,
                std::ptr::null_mut(),
                &entropy,
                std::ptr::null(),
                std::ptr::null(),
                CRYPTPROTECT_UI_FORBIDDEN,
                &mut out,
            )
        };
        if ok == 0 {
            return Err("Złe hasło główne lub uszkodzony sejf".into());
        }
        let result = std::slice::from_raw_parts(out.pbData, out.cbData as usize).to_vec();
        LocalFree(out.pbData.cast());
        Ok(result)
    }
}
#[cfg(not(windows))]
fn dpapi(_: &[u8], _: &[u8; 32], _: bool) -> Res<Vec<u8>> {
    Err("Hasła zapisujemy tylko na Windows (DPAPI)".into())
}

fn encode(list: &[Entry]) -> String {
    list.iter()
        .map(|r| r.join("\u{1f}"))
        .collect::<Vec<_>>()
        .join("\u{1e}")
}
fn decode(text: &str) -> Vec<Entry> {
    text.split('\u{1e}')
        .filter_map(|r| {
            let mut f = r.split('\u{1f}').map(str::to_string);
            Some([f.next()?, f.next()?, f.next()?])
        })
        .collect()
}

fn write(app: &AppHandle, o: &Open) -> Res<()> {
    let mut bytes = o.salt.to_vec();
    bytes.extend(dpapi(encode(&o.entries).as_bytes(), &o.key, true)?);
    let target = path(app)?;
    fs::create_dir_all(target.parent().ok_or("no dir")?).map_err(e)?;
    let tmp = target.with_extension("tmp");
    fs::write(&tmp, bytes).map_err(e)?;
    fs::rename(tmp, target).map_err(e)
}

/// Każdy dostęp sprawdza czas bezczynności po stronie Rust
fn with<T>(v: &Vault, f: impl FnOnce(&mut Open) -> Res<T>) -> Res<T> {
    let mut guard = lock(&v.open);
    if guard.as_ref().is_some_and(|o| o.used.elapsed() > IDLE) {
        *guard = None;
    }
    let open = guard.as_mut().ok_or("Sejf jest zablokowany")?;
    open.used = Instant::now();
    f(open)
}

fn current_origin(app: &AppHandle) -> Option<String> {
    origin(crate::tabs::active_webview(app).ok()?.url().ok()?.as_str())
}

/// (sejf istnieje, odblokowany, origin karty, oferta zapisu: origin i login)
#[tauri::command]
pub async fn pw_status(app: AppHandle, v: State<'_, Vault>) -> Res<Status> {
    // odczyt statusu nie przedłuża sesji
    let unlocked = {
        let mut open = lock(&v.open);
        if open.as_ref().is_some_and(|o| o.used.elapsed() > IDLE) {
            *open = None;
        }
        open.is_some()
    };
    let offer = lock(&v.pending)
        .as_ref()
        .map(|p| (p[0].clone(), p[1].clone()));
    Ok((path(&app)?.exists(), unlocked, current_origin(&app), offer))
}

#[tauri::command]
pub async fn pw_unlock(app: AppHandle, v: State<'_, Vault>, master: String) -> Res<()> {
    let file = path(&app)?;
    let open = if file.exists() {
        let bytes = fs::read(file).map_err(e)?;
        let salt: [u8; 16] = bytes
            .get(..16)
            .and_then(|s| s.try_into().ok())
            .ok_or("Uszkodzony sejf")?;
        let key = derive(&master, &salt)?;
        let text = String::from_utf8(dpapi(&bytes[16..], &key, false)?).map_err(e)?;
        Open {
            key,
            salt,
            entries: decode(&text),
            used: Instant::now(),
        }
    } else {
        if master.chars().count() < 10 {
            return Err("Hasło główne: minimum 10 znaków".into());
        }
        let mut salt = [0; 16];
        getrandom::getrandom(&mut salt).map_err(e)?;
        let open = Open {
            key: derive(&master, &salt)?,
            salt,
            entries: Vec::new(),
            used: Instant::now(),
        };
        write(&app, &open)?;
        open
    };
    *lock(&v.open) = Some(open);
    Ok(())
}

#[tauri::command]
pub async fn pw_lock(v: State<'_, Vault>) -> Res<()> {
    *lock(&v.open) = None;
    Ok(())
}

#[tauri::command]
pub async fn pw_list(v: State<'_, Vault>) -> Res<Vec<(String, String)>> {
    with(&v, |o| {
        Ok(o.entries
            .iter()
            .map(|r| (r[0].clone(), r[1].clone()))
            .collect())
    })
}

#[tauri::command]
pub async fn pw_reveal(v: State<'_, Vault>, site: String, user: String) -> Res<String> {
    with(&v, |o| {
        o.entries
            .iter()
            .find(|r| r[0] == site && r[1] == user)
            .map(|r| r[2].clone())
            .ok_or_else(|| "brak wpisu".into())
    })
}

fn upsert(app: &AppHandle, v: &Vault, row: Entry) -> Res<()> {
    if row[2].is_empty()
        || row
            .iter()
            .any(|f| f.len() > 2000 || f.contains(['\u{1e}', '\u{1f}']))
    {
        return Err("Niepoprawne dane".into());
    }
    with(v, |o| {
        match o
            .entries
            .iter_mut()
            .find(|r| r[0] == row[0] && r[1] == row[1])
        {
            Some(old) => *old = row,
            None => o.entries.push(row),
        }
        write(app, o)
    })
}

#[tauri::command]
pub async fn pw_save(
    app: AppHandle,
    v: State<'_, Vault>,
    site: String,
    user: String,
    password: String,
) -> Res<()> {
    let site = origin(&site).ok_or("Adres musi być https://")?;
    upsert(&app, &v, [site, user, password])
}

#[tauri::command]
pub async fn pw_offer(app: AppHandle, v: State<'_, Vault>, accept: bool) -> Res<()> {
    if accept {
        let row = lock(&v.pending).clone().ok_or("brak oferty")?;
        upsert(&app, &v, row)?;
    }
    *lock(&v.pending) = None;
    Ok(())
}

#[tauri::command]
pub async fn pw_delete(app: AppHandle, v: State<'_, Vault>, site: String, user: String) -> Res<()> {
    with(&v, |o| {
        o.entries.retain(|r| !(r[0] == site && r[1] == user));
        write(&app, o)
    })
}

/// Wypełnia tylko aktywną kartę o tym samym originie; skrypt sprawdza to jeszcze raz na stronie
#[tauri::command]
pub async fn pw_fill(app: AppHandle, v: State<'_, Vault>, site: String, user: String) -> Res<()> {
    if current_origin(&app).as_deref() != Some(site.as_str()) {
        return Err("Inna domena niż zapisana".into());
    }
    let password = pw_reveal(v, site.clone(), user.clone()).await?;
    let js = |s: &str| {
        format!(
            "\"{}\"",
            s.chars()
                .map(|c| format!("\\u{{{:x}}}", u32::from(c)))
                .collect::<String>()
        )
    };
    let code = format!(
        r#"((o,u,p)=>{{if(location.origin!==o)return;const f=document.querySelector('input[type=password]');if(!f)return;const all=[...(f.form||document).querySelectorAll('input')];const n=all.slice(0,all.indexOf(f)).reverse().find(i=>/^(text|email|tel)$/.test(i.type));const set=(i,x)=>{{i.value=x;i.dispatchEvent(new Event('input',{{bubbles:true}}));i.dispatchEvent(new Event('change',{{bubbles:true}}))}};if(n&&u)set(n,u);set(f,p)}})({},{},{})"#,
        js(&site),
        js(&user),
        js(&password)
    );
    crate::tabs::active_webview(&app)?.eval(code).map_err(e)
}

/// Jawny CSV do katalogu Pobrane, po ponownym podaniu hasła głównego
#[tauri::command]
pub async fn pw_export(app: AppHandle, v: State<'_, Vault>, master: String) -> Res<String> {
    let cell = |s: &str| format!("\"{}\"", s.replace('"', "\"\""));
    let csv = with(&v, |o| {
        if derive(&master, &o.salt)? != o.key {
            return Err("Złe hasło główne".into());
        }
        Ok(o.entries
            .iter()
            .fold("url,username,password\n".to_string(), |a, r| {
                a + &format!("{},{},{}\n", cell(&r[0]), cell(&r[1]), cell(&r[2]))
            }))
    })?;
    let file = app.path().download_dir().map_err(e)?.join("kuke-hasla.csv");
    if file.exists() {
        return Err("kuke-hasla.csv już istnieje w Pobranych".into());
    }
    fs::write(&file, csv).map_err(e)?;
    Ok(file.display().to_string())
}

#[cfg(not(windows))]
pub fn attach(_: &AppHandle, _: &Webview) -> Res<()> {
    Ok(())
}

/// Strona zgłasza wysłany formularz; origin bierzemy od WebView2, nie z treści wiadomości
#[cfg(windows)]
pub fn attach(app: &AppHandle, view: &Webview) -> Res<()> {
    use webview2_com::{take_pwstr, Microsoft::Web::WebView2::Win32::*, *};
    use windows_core::{HSTRING, PWSTR};
    const SCRIPT: &str = r#"if(window===top&&location.protocol==="https:"&&window.chrome?.webview){const send=chrome.webview.postMessage.bind(chrome.webview);addEventListener("submit",ev=>{const p=ev.target.querySelector?.("input[type=password]");if(!p?.value)return;const all=[...ev.target.querySelectorAll("input")];const u=all.slice(0,all.indexOf(p)).reverse().find(i=>/^(text|email|tel)$/.test(i.type));send("kuke-pw\x1f"+(u?.value||"")+"\x1f"+p.value)},true)}"#;
    let app = app.clone();
    view.with_webview(move |pw| unsafe {
        let Ok(core) = pw.controller().CoreWebView2() else {
            return;
        };
        let done =
            AddScriptToExecuteOnDocumentCreatedCompletedHandler::create(Box::new(|_, _| Ok(())));
        let _ = core.AddScriptToExecuteOnDocumentCreated(&HSTRING::from(SCRIPT), &done);
        let handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args| {
            let Some(args) = args else { return Ok(()) };
            let (mut message, mut source) = (PWSTR::null(), PWSTR::null());
            if args.TryGetWebMessageAsString(&mut message).is_err() {
                return Ok(());
            }
            let message = take_pwstr(message);
            args.Source(&mut source)?;
            let source = take_pwstr(source);
            let parts: Vec<&str> = message.split('\u{1f}').collect();
            let (Some(site), ["kuke-pw", user, password]) = (origin(&source), parts.as_slice())
            else {
                return Ok(());
            };
            if user.len() > 500 || password.len() > 500 {
                return Ok(());
            }
            *lock(&app.state::<Vault>().pending) =
                Some([site, user.to_string(), password.to_string()]);
            let _ = app.emit_to(crate::tabs::CHROME_LABEL, "pw-offer", ());
            Ok(())
        }));
        let mut token = 0i64;
        if let Err(err) = core.add_WebMessageReceived(&handler, &mut token) {
            eprintln!("passwords: {err}");
        }
    })
    .map_err(e)
}

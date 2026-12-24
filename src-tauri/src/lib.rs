// The whole app is the web app in ../dist. This shell opens it in a window and, on Windows, adds the quick menu:
// select a file in File Explorer, press Ctrl+Alt+F, pick a tool from the round menu. No network code anywhere.
#[cfg(windows)]
mod explorer;

use std::sync::Mutex;
use tauri::menu::{CheckMenuItem, Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

/// The one web address the app may hand to the user's browser (the button on the About page, ui/About.tsx).
const INSTAGRAM: &str = "https://www.instagram.com/subho.dev_86/";

#[cfg(windows)]
fn open_in_browser(url: &str) {
    use windows::{core::{w, HSTRING}, Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL}};
    unsafe { ShellExecuteW(None, w!("open"), &HSTRING::from(url), None, None, SW_SHOWNORMAL) };
}
#[cfg(not(windows))]
fn open_in_browser(_url: &str) {}

/// The name Windows knows the app by. Notifications only appear when the Start menu shortcut carries the same name
/// (AppUserModelID in installer/free-ground.iss).
#[cfg(windows)]
const APP_ID: windows::core::PCWSTR = windows::core::w!("com.freeground.app");

/// "Your files are ready": a normal Windows notification, made on this PC. Clicking it brings the window back.
#[cfg(windows)]
#[tauri::command]
fn notify(app: AppHandle, title: String, text: String) -> Result<(), String> {
    use windows::{core::HSTRING, Data::Xml::Dom::XmlDocument, Foundation::TypedEventHandler, UI::Notifications::{ToastNotification, ToastNotificationManager}};
    static LAST: Mutex<Option<ToastNotification>> = Mutex::new(None); // kept, or Windows forgets what a click should do
    let safe = |s: &str| s.replace('&', "&amp;").replace('<', "&lt;").replace('>', "&gt;");
    let lines: String = std::iter::once(title.as_str()).chain(text.lines()).map(|l| format!("<text>{}</text>", safe(l))).collect();
    let show = || -> windows::core::Result<()> {
        let xml = XmlDocument::new()?;
        xml.LoadXml(&HSTRING::from(format!("<toast><visual><binding template=\"ToastGeneric\">{lines}</binding></visual></toast>")))?;
        let toast = ToastNotification::CreateToastNotification(&xml)?;
        toast.Activated(&TypedEventHandler::new(move |_, _| {
            show_main(&app);
            Ok(())
        }))?;
        ToastNotificationManager::CreateToastNotifierWithId(&unsafe { APP_ID.to_hstring() })?.Show(&toast)?;
        *LAST.lock().unwrap() = Some(toast);
        Ok(())
    };
    show().map_err(|e| e.to_string())
}
/// False when notifications are off in Windows Settings, for every app or just this one.
#[cfg(windows)]
#[tauri::command]
fn notify_allowed() -> bool {
    use windows::UI::Notifications::{NotificationSetting, ToastNotificationManager};
    ToastNotificationManager::CreateToastNotifierWithId(&unsafe { APP_ID.to_hstring() }).and_then(|n| n.Setting()).is_ok_and(|s| s == NotificationSetting::Enabled)
}
#[cfg(not(windows))]
#[tauri::command]
fn notify_allowed() -> bool {
    false
}
#[cfg(not(windows))]
#[tauri::command]
fn notify(_title: String, _text: String) {}

const DEFAULT_SHORTCUT: &str = "ctrl+alt+f";

/// The quick-menu shortcut in use, and the tray menu line that shows it. The user can change it (set_shortcut);
/// it is saved in a small text file in the app's settings folder.
struct Keys {
    current: Mutex<String>,
    active: Mutex<bool>,
    hint: Mutex<Option<MenuItem<tauri::Wry>>>,
}

fn shortcut_file(app: &AppHandle) -> std::path::PathBuf {
    app.path().app_config_dir().unwrap_or_default().join("shortcut.txt")
}

/// "ctrl+alt+f" -> "Ctrl+Alt+F"
fn pretty(s: &str) -> String {
    s.split('+')
        .map(|p| {
            let mut c = p.chars();
            match c.next() { Some(f) => f.to_uppercase().collect::<String>() + c.as_str(), None => String::new() }
        })
        .collect::<Vec<_>>()
        .join("+")
}

fn show_shortcut(app: &AppHandle, s: &str) {
    if let Some(item) = app.state::<Keys>().hint.lock().unwrap().as_ref() {
        let _ = item.set_text(format!("Quick menu: select a file, press {}", pretty(s)));
    }
    if let Some(tray) = app.tray_by_id("tray") {
        let _ = tray.set_tooltip(Some(format!("Free Ground ({} for the quick menu)", pretty(s))));
    }
}

#[derive(serde::Serialize)]
struct ShortcutInfo {
    shortcut: String,
    active: bool,
}

#[tauri::command]
fn get_shortcut(keys: tauri::State<Keys>) -> ShortcutInfo {
    ShortcutInfo { shortcut: keys.current.lock().unwrap().clone(), active: *keys.active.lock().unwrap() }
}

/// Switch to a new shortcut. If Windows will not give it to us (another program has it), the old one stays.
#[tauri::command]
fn set_shortcut(app: AppHandle, shortcut: String) -> Result<(), String> {
    let keys = app.state::<Keys>();
    let old = keys.current.lock().unwrap().clone();
    let gs = app.global_shortcut();
    if *keys.active.lock().unwrap() {
        let _ = gs.unregister(old.as_str());
    }
    if gs.register(shortcut.as_str()).is_err() {
        let back = gs.register(old.as_str()).is_ok();
        *keys.active.lock().unwrap() = back;
        return Err("Another program already uses these keys. Try a different combination.".into());
    }
    *keys.current.lock().unwrap() = shortcut.clone();
    *keys.active.lock().unwrap() = true;
    let file = shortcut_file(&app);
    if let Some(dir) = file.parent() {
        let _ = std::fs::create_dir_all(dir);
    }
    let _ = std::fs::write(&file, &shortcut);
    show_shortcut(&app, &shortcut);
    Ok(())
}
/// Where both windows keep their web storage. A new folder name leaves behind the offline cache of versions up to
/// 0.1.0, which otherwise kept serving the old screens after an update.
fn web_data(app: &AppHandle) -> std::path::PathBuf {
    app.path().app_local_data_dir().unwrap_or_default().join("web-2")
}

const RING: f64 = 460.0; // size of the round menu window, in screen points

/// The files picked with the shortcut. Only these may be read by the app (see read_picked).
#[derive(Default)]
struct Picked(Mutex<Vec<String>>);

/// When the quick menu was last shown. Windows reports a short focus change while it appears; that must not close it.
struct Shown(Mutex<std::time::Instant>);

fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.unminimize();
        let _ = w.show();
        let _ = w.set_focus();
    }
}

fn open_ring(app: &AppHandle) {
    // Pressing the shortcut again while the menu is open closes it.
    if let Some(w) = app.get_webview_window("ring") {
        if w.is_visible().unwrap_or(false) {
            let _ = w.hide();
            return;
        }
    }
    #[cfg(windows)]
    let files = explorer::selected_files();
    #[cfg(not(windows))]
    let files: Vec<String> = vec![];
    *app.state::<Picked>().0.lock().unwrap() = files.clone();

    let ring = match app.get_webview_window("ring") {
        Some(w) => w,
        None => match WebviewWindowBuilder::new(app, "ring", WebviewUrl::App("index.html".into()))
            .title("Free Ground quick menu")
            .inner_size(RING, RING)
            .decorations(false)
            .transparent(true)
            .shadow(false)
            .resizable(false)
            .always_on_top(true)
            .skip_taskbar(true)
            .visible(false)
            .data_directory(web_data(app))
            .build()
        {
            Ok(w) => w,
            Err(_) => return,
        },
    };
    // Centre the circle on the mouse pointer, kept inside the screen.
    if let Ok(p) = app.cursor_position() {
        let scale = ring.scale_factor().unwrap_or(1.0);
        let half = RING * scale / 2.0;
        let (mut x, mut y) = (p.x - half, p.y - half);
        if let Ok(Some(m)) = ring.monitor_from_point(p.x, p.y) {
            let (mp, ms) = (m.position(), m.size());
            x = x.clamp(mp.x as f64, mp.x as f64 + ms.width as f64 - 2.0 * half);
            y = y.clamp(mp.y as f64, mp.y as f64 + ms.height as f64 - 2.0 * half);
        }
        let _ = ring.set_position(PhysicalPosition::new(x as i32, y as i32));
    }
    let _ = ring.emit_to("ring", "ring-files", files);
    *app.state::<Shown>().0.lock().unwrap() = std::time::Instant::now();
    let _ = ring.show();
    let _ = ring.set_focus();
}

#[tauri::command]
fn ring_files(picked: tauri::State<Picked>) -> Vec<String> {
    picked.0.lock().unwrap().clone()
}

#[tauri::command]
fn ring_close(app: AppHandle) {
    if let Some(w) = app.get_webview_window("ring") {
        let _ = w.hide();
    }
}

/// The user picked a tool in the round menu: open it in the main window with the picked files.
#[tauri::command]
fn ring_pick(app: AppHandle, choice: serde_json::Value) {
    ring_close(app.clone());
    show_main(&app);
    let files = app.state::<Picked>().0.lock().unwrap().clone();
    let _ = app.emit_to("main", "open-with", serde_json::json!({ "choice": choice, "files": files }));
}

/// Read one of the picked files. Any other path is refused, so the page can never read other files on the PC.
#[tauri::command]
fn read_picked(path: String, picked: tauri::State<Picked>) -> Result<tauri::ipc::Response, String> {
    if !picked.0.lock().unwrap().contains(&path) {
        return Err("This file was not picked.".into());
    }
    std::fs::read(&path).map(tauri::ipc::Response::new).map_err(|_| "This file could not be read.".into())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(windows)]
    unsafe {
        let _ = windows::Win32::UI::Shell::SetCurrentProcessExplicitAppUserModelID(APP_ID);
    }
    tauri::Builder::default()
        // Opening Free Ground again while it runs near the clock just shows the window (and keeps one shortcut owner).
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_autostart::init(MacosLauncher::LaunchAgent, Some(vec!["--background"])))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, _shortcut, event| {
                    if event.state() == ShortcutState::Pressed {
                        open_ring(app);
                    }
                })
                .build(),
        )
        .manage(Picked::default())
        .manage(Keys { current: Mutex::new(DEFAULT_SHORTCUT.into()), active: Mutex::new(false), hint: Mutex::new(None) })
        .manage(Shown(Mutex::new(std::time::Instant::now())))
        .invoke_handler(tauri::generate_handler![ring_files, ring_close, ring_pick, read_picked, get_shortcut, set_shortcut, notify, notify_allowed])
        .setup(|app| {
            let handle = app.handle().clone();
            // The main window is made here (not from the config alone) so it can use the fresh storage folder.
            if let Some(cfg) = app.config().app.windows.iter().find(|w| w.label == "main") {
                WebviewWindowBuilder::from_config(&handle, cfg)?
                    .data_directory(web_data(&handle))
                    .on_new_window(|url, _| {
                        if url.as_str() == INSTAGRAM {
                            open_in_browser(INSTAGRAM);
                        }
                        tauri::webview::NewWindowResponse::Deny
                    })
                    .build()?;
            }
            // If another program already uses Ctrl+Alt+F, the app still starts; only the quick menu is missing.
            let saved = std::fs::read_to_string(shortcut_file(&handle)).ok().map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
            let wanted = saved.unwrap_or_else(|| DEFAULT_SHORTCUT.into());
            let ok = app.global_shortcut().register(wanted.as_str()).is_ok();
            {
                let keys = app.state::<Keys>();
                *keys.current.lock().unwrap() = wanted.clone();
                *keys.active.lock().unwrap() = ok;
            }

            let open = MenuItem::with_id(app, "open", "Open Free Ground", true, None::<&str>)?;
            let hint = MenuItem::with_id(app, "hint", format!("Quick menu: select a file, press {}", pretty(&wanted)), false, None::<&str>)?;
            *app.state::<Keys>().hint.lock().unwrap() = Some(hint.clone());
            let auto = CheckMenuItem::with_id(app, "auto", "Start with Windows", true, app.autolaunch().is_enabled().unwrap_or(false), None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &hint, &auto, &quit])?;
            let auto_item = auto.clone();
            let mut tray = TrayIconBuilder::with_id("tray")
                .tooltip(format!("Free Ground ({} for the quick menu)", pretty(&wanted)))
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(move |app, e| match e.id().as_ref() {
                    "open" => show_main(app),
                    "auto" => {
                        let on = app.autolaunch().is_enabled().unwrap_or(false);
                        let _ = if on { app.autolaunch().disable() } else { app.autolaunch().enable() };
                        let _ = auto_item.set_checked(app.autolaunch().is_enabled().unwrap_or(false));
                    }
                    "quit" => app.exit(0),
                    _ => {}
                })
                .on_tray_icon_event(|tray, e| {
                    if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = e {
                        show_main(tray.app_handle());
                    }
                });
            if let Some(icon) = app.default_window_icon() {
                tray = tray.icon(icon.clone());
            }
            tray.build(app)?;

            // Started by Windows at sign-in: stay near the clock. Started by the user: show the window.
            if !std::env::args().any(|a| a == "--background") {
                show_main(&handle);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the main window keeps Free Ground near the clock so the shortcut keeps working. Quit is in the tray menu.
            // The quick menu closes as soon as the user clicks anywhere else.
            if let WindowEvent::Focused(false) = event {
                let settled = window.state::<Shown>().0.lock().unwrap().elapsed() > std::time::Duration::from_millis(500);
                if window.label() == "ring" && settled {
                    let _ = window.hide();
                }
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                if window.label() == "main" {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running Free Ground");
}

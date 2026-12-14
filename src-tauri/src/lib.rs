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

const SHORTCUT: &str = "ctrl+alt+f";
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
        .manage(Shown(Mutex::new(std::time::Instant::now())))
        .invoke_handler(tauri::generate_handler![ring_files, ring_close, ring_pick, read_picked])
        .setup(|app| {
            let handle = app.handle().clone();
            // The main window is made here (not from the config alone) so it can use the fresh storage folder.
            if let Some(cfg) = app.config().app.windows.iter().find(|w| w.label == "main") {
                WebviewWindowBuilder::from_config(&handle, cfg)?.data_directory(web_data(&handle)).build()?;
            }
            // If another program already uses Ctrl+Alt+F, the app still starts; only the quick menu is missing.
            let _ = app.global_shortcut().register(SHORTCUT);

            let open = MenuItem::with_id(app, "open", "Open Free Ground", true, None::<&str>)?;
            let hint = MenuItem::with_id(app, "hint", "Quick menu: select a file, press Ctrl+Alt+F", false, None::<&str>)?;
            let auto = CheckMenuItem::with_id(app, "auto", "Start with Windows", true, app.autolaunch().is_enabled().unwrap_or(false), None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&open, &hint, &auto, &quit])?;
            let auto_item = auto.clone();
            let mut tray = TrayIconBuilder::with_id("tray")
                .tooltip("Free Ground (Ctrl+Alt+F for the quick menu)")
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

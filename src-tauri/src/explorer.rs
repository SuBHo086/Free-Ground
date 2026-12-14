// Which files are selected in the File Explorer window (or on the desktop) the user is looking at.
// Uses the standard Windows Shell interfaces on this PC only; nothing is read from the files here.
use windows::Win32::System::Com::{
    CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, IDispatch, IServiceProvider, CLSCTX_ALL,
    COINIT_APARTMENTTHREADED,
};
use windows::Win32::System::Variant::VARIANT;
use windows::Win32::UI::Shell::{
    IShellBrowser, IShellItemArray, IShellWindows, IWebBrowser2, SID_STopLevelBrowser, ShellWindows, SIGDN_FILESYSPATH,
    SVGIO_SELECTION, SWC_DESKTOP, SWFO_NEEDDISPATCH,
};
use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, GetClassNameW, GetForegroundWindow};
use windows::core::{Interface, Result, w};

/// Full paths of the selected files, or an empty list when the front window is not Explorer or nothing is selected.
pub fn selected_files() -> Vec<String> {
    // Own thread with its own COM apartment, so the app's main thread is never involved.
    std::thread::spawn(|| unsafe {
        let init = CoInitializeEx(None, COINIT_APARTMENTTHREADED).is_ok();
        let out = selection().unwrap_or_default();
        if init {
            CoUninitialize();
        }
        out
    })
    .join()
    .unwrap_or_default()
}

unsafe fn selection() -> Result<Vec<String>> {
    unsafe {
        let fg = GetForegroundWindow();
        let mut buf = [0u16; 64];
        let n = GetClassNameW(fg, &mut buf) as usize;
        let class = String::from_utf16_lossy(&buf[..n]);
        let shells: IShellWindows = CoCreateInstance(&ShellWindows, None, CLSCTX_ALL)?;

        let browser: Option<IShellBrowser> = if class == "Progman" || class == "WorkerW" {
            // The desktop itself.
            let empty = VARIANT::default();
            let mut hwnd = 0i32;
            let disp = shells.FindWindowSW(&empty, &empty, SWC_DESKTOP, &mut hwnd, SWFO_NEEDDISPATCH)?;
            Some(browser_of(&disp)?)
        } else if class == "CabinetWClass" || class == "ExploreWClass" {
            // A File Explorer window. On Windows 11 one window can hold several tabs: match the tab that is showing.
            let active_tab = FindWindowExW(Some(fg), None, w!("ShellTabWindowClass"), None).unwrap_or_default();
            let mut found = None;
            for i in 0..shells.Count()? {
                let Ok(disp) = shells.Item(&VARIANT::from(i)) else { continue };
                let Ok(web) = disp.cast::<IWebBrowser2>() else { continue };
                let Ok(h) = web.HWND() else { continue };
                if h.0 as isize != fg.0 as isize {
                    continue;
                }
                let Ok(b) = browser_of(&disp) else { continue };
                if !active_tab.is_invalid() && b.GetWindow().map(|w| w != active_tab).unwrap_or(false) {
                    continue;
                }
                found = Some(b);
                break;
            }
            found
        } else {
            None
        };
        let Some(browser) = browser else { return Ok(vec![]) };

        let view = browser.QueryActiveShellView()?;
        let items: IShellItemArray = view.GetItemObject(SVGIO_SELECTION)?;
        let mut paths = Vec::new();
        for i in 0..items.GetCount()? {
            let item = items.GetItemAt(i)?;
            if let Ok(p) = item.GetDisplayName(SIGDN_FILESYSPATH) {
                paths.push(p.to_string().unwrap_or_default());
                CoTaskMemFree(Some(p.0 as _));
            }
        }
        // Folders are not documents.
        Ok(paths.into_iter().filter(|p| !p.is_empty() && std::path::Path::new(p).is_file()).collect())
    }
}

unsafe fn browser_of(disp: &IDispatch) -> Result<IShellBrowser> {
    unsafe {
        let sp: IServiceProvider = disp.cast()?;
        sp.QueryService(&SID_STopLevelBrowser)
    }
}

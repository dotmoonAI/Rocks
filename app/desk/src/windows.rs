//! Windows: SendInput moves the mouse and types, two hooks tell your hands from his, and UI Automation says what is on the screen.
use crate::{Button, Front, Kind, Shot, Spot, Thing, You, TAKEN};
use std::{ffi::c_void, sync::{atomic::{AtomicBool, AtomicU64, Ordering::SeqCst}, Arc, OnceLock}, time::{Duration, Instant}};
use windows::{core::{w, BOOL, HSTRING, PWSTR}, Win32::{Foundation::*, Graphics::{Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS}, Gdi::*}, System::{Com::*, LibraryLoader::GetModuleHandleW, Threading::*, Variant::{VariantClear, VARIANT, VT_BSTR}}, UI::{Accessibility::*, HiDpi::*, Input::KeyboardAndMouse::*, Shell::*, WindowsAndMessaging::*}}};

/// Written on every move he makes, so the hooks know it was not you.
const HIS: usize = 0x526f_636b;
const NOPE: &str = "Windows did not let me do that.";
fn no<E>(_: E) -> String { NOPE.into() }

pub struct Desk { w: i32, h: i32, hold: Arc<AtomicBool> }
/// Something in the start menu.
#[derive(Clone, Debug)]
pub struct App { pub name: String, pub app: String, id: String }

impl Desk {
    /// `hold` lets go of everything, in the middle of a word if it has to.
    pub fn open(hold: Arc<AtomicBool>) -> Result<Self, String> { unsafe { let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2); Ok(Self { w: GetSystemMetrics(SM_CXSCREEN), h: GetSystemMetrics(SM_CYSCREEN), hold }) } }
    /// The first screen. That is the one he works on.
    pub fn size(&self) -> (i32, i32) { (self.w, self.h) }
    /// Our own windows on top never get into his pictures.
    pub const SEES_HIMSELF: bool = false;

    pub fn grab(&self) -> Result<Shot, String> { unsafe {
        let (w, h) = (self.w, self.h); let screen = GetDC(None); let mem = CreateCompatibleDC(Some(screen)); let map = CreateCompatibleBitmap(screen, w, h); let old = SelectObject(mem, map.into()); let done = BitBlt(mem, 0, 0, w, h, Some(screen), 0, 0, SRCCOPY | CAPTUREBLT);
        let mut info = BITMAPINFO { bmiHeader: BITMAPINFOHEADER { biSize: size_of::<BITMAPINFOHEADER>() as u32, biWidth: w, biHeight: -h, biPlanes: 1, biBitCount: 32, ..Default::default() }, ..Default::default() }; let mut data = vec![0u8; (w * h * 4) as usize];
        SelectObject(mem, old); let lines = GetDIBits(mem, map, 0, h as u32, Some(data.as_mut_ptr() as *mut c_void), &mut info, DIB_RGB_COLORS); let _ = DeleteObject(map.into()); let _ = DeleteDC(mem); ReleaseDC(None, screen);
        done.map_err(|_| "The screen is locked, or Windows is asking you something.")?; if lines != h { return Err(NOPE.into()) } Ok(Shot::from_bgrx(w as usize, h as usize, &data, w as usize * 4))
    } }

    // ---------- windows

    fn about(&self, w: HWND) -> Front { unsafe {
        let mut pid = 0; GetWindowThreadProcessId(w, Some(&mut pid)); let mut t = [0u16; 512]; let n = GetWindowTextW(w, &mut t) as usize; let mut r = RECT::default();
        // Only what you can see of it. The plain size has an unseen border, and through that one a strip of the window behind would go out.
        if DwmGetWindowAttribute(w, DWMWA_EXTENDED_FRAME_BOUNDS, &mut r as *mut _ as *mut c_void, size_of::<RECT>() as u32).is_err() { let _ = GetWindowRect(w, &mut r); } let mut p = [0u16; 1024]; let mut len = 1024;
        let app = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok().and_then(|q| { let ok = QueryFullProcessImageNameW(q, PROCESS_NAME_WIN32, PWSTR(p.as_mut_ptr()), &mut len); let _ = CloseHandle(q); ok.ok()?; String::from_utf16_lossy(&p[..len as usize]).rsplit('\\').next().map(str::to_string) }).unwrap_or_default();
        Front { app, title: String::from_utf16_lossy(&t[..n]), pid, at: Spot { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top } }
    } }
    pub fn front(&self) -> Front { let w = unsafe { GetForegroundWindow() }; if w.is_invalid() { Front { app: "desktop".into(), at: Spot { x: 0, y: 0, w: self.w, h: self.h }, ..Default::default() } } else { self.about(w) } }
    fn all(&self) -> Vec<HWND> { unsafe extern "system" fn one(w: HWND, l: LPARAM) -> BOOL { unsafe { if IsWindowVisible(w).as_bool() { (*(l.0 as *mut Vec<HWND>)).push(w) } } true.into() } let mut v: Vec<HWND> = vec![]; let _ = unsafe { EnumWindows(Some(one), LPARAM(&mut v as *mut _ as isize)) }; v }
    /// Every window you can see, the one on top first.
    pub fn windows(&self) -> Vec<Front> { self.all().into_iter().map(|w| self.about(w)).filter(|f| !f.at.empty() && !f.title.is_empty()).collect() }
    /// Whose window lies at a spot.
    pub fn under(&self, x: i32, y: i32) -> Front { let w = unsafe { GetAncestor(WindowFromPoint(POINT { x, y }), GA_ROOT) }; if w.is_invalid() { Front { app: "desktop".into(), ..Default::default() } } else { self.about(w) } }

    // ---------- what is on it

    /// Everything in the front app that shows, from the top. Menus that hang over it come first. Empty when the app does not say.
    pub fn things(&self) -> Vec<Thing> { unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED); let front = GetForegroundWindow(); if front.is_invalid() { return vec![] } let mut pid = 0; GetWindowThreadProcessId(front, Some(&mut pid));
        let over = self.all().into_iter().take_while(|w| *w != front).filter(|w| { let mut p = 0; GetWindowThreadProcessId(*w, Some(&mut p)); p == pid }); let mut out = vec![]; for w in over.chain([front]) { let _ = self.inside(w, &mut out); if out.len() > 300 { break } } out
    } }
    unsafe fn inside(&self, w: HWND, out: &mut Vec<Thing>) -> windows::core::Result<()> { unsafe {
        let a: IUIAutomation = CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?; let c = a.CreateCacheRequest()?;
        for p in [UIA_NamePropertyId, UIA_ControlTypePropertyId, UIA_BoundingRectanglePropertyId, UIA_IsEnabledPropertyId, UIA_IsPasswordPropertyId, UIA_HasKeyboardFocusPropertyId, UIA_ValueValuePropertyId, UIA_ValueIsReadOnlyPropertyId, UIA_ToggleToggleStatePropertyId, UIA_SelectionItemIsSelectedPropertyId, UIA_IsValuePatternAvailablePropertyId, UIA_HelpTextPropertyId, UIA_IsTextPatternAvailablePropertyId, UIA_IsKeyboardFocusablePropertyId] { c.AddProperty(p)? }
        let seen = a.CreateAndCondition(&a.ControlViewCondition()?, &a.CreatePropertyCondition(UIA_IsOffscreenPropertyId, &false.into())?)?; let list = a.ElementFromHandle(w)?.FindAllBuildCache(TreeScope_Subtree, &seen, &c)?; let screen = Spot { x: 0, y: 0, w: self.w, h: self.h };
        for i in 0..list.Length()?.min(1500) {
            if out.len() > 300 { break } let Ok(e) = list.GetElement(i) else { continue }; let r = e.CachedBoundingRectangle().unwrap_or_default(); let at = Spot { x: r.left, y: r.top, w: r.right - r.left, h: r.bottom - r.top }.both(&screen); if at.empty() { continue }
            let yes = |p| e.GetCachedPropertyValue(p).ok().and_then(|v| bool::try_from(&v).ok()).unwrap_or(false); let text = |p| e.GetCachedPropertyValue(p).map(words).unwrap_or_default(); let t = e.CachedControlType().unwrap_or_default();
            let edits = yes(UIA_IsValuePatternAvailablePropertyId) && !yes(UIA_ValueIsReadOnlyPropertyId);
            let kind = match t {
                x if x == UIA_ButtonControlTypeId || x == UIA_SplitButtonControlTypeId || x == UIA_SliderControlTypeId => Kind::Button, x if x == UIA_HyperlinkControlTypeId => Kind::Link, x if x == UIA_EditControlTypeId || x == UIA_SpinnerControlTypeId => Kind::Field,
                // A page you can write in. A web page that is only there to read is not one.
                x if x == UIA_DocumentControlTypeId => if edits || (yes(UIA_IsKeyboardFocusablePropertyId) && yes(UIA_IsTextPatternAvailablePropertyId) && !yes(UIA_IsValuePatternAvailablePropertyId)) { Kind::Page } else { continue },
                x if x == UIA_CheckBoxControlTypeId || x == UIA_RadioButtonControlTypeId => Kind::Tick, x if x == UIA_ComboBoxControlTypeId => Kind::Choice, x if x == UIA_TabItemControlTypeId => Kind::Tab, x if x == UIA_MenuItemControlTypeId => Kind::Menu,
                x if x == UIA_ListItemControlTypeId || x == UIA_TreeItemControlTypeId || x == UIA_DataItemControlTypeId => Kind::Item, x if x == UIA_TextControlTypeId => Kind::Text, x if x == UIA_ImageControlTypeId => Kind::Picture, _ => continue,
            };
            let mut name = e.CachedName().map(|b| b.to_string()).unwrap_or_default(); if name.is_empty() && kind.touchable() { name = text(UIA_HelpTextPropertyId) }
            let secret = kind.writable() && (e.CachedIsPassword().is_ok_and(|b| b.as_bool()) || crate::rules::secret(&name)); let value = if kind.writable() || kind == Kind::Choice { text(UIA_ValueValuePropertyId) } else { String::new() }; let filled = !value.is_empty() || (secret && value.is_empty());
            let on = match kind { Kind::Tick | Kind::Button => e.GetCachedPropertyValue(UIA_ToggleToggleStatePropertyId).ok().and_then(|v| i32::try_from(&v).ok()).filter(|v| *v < 2).map(|v| v == 1).or((kind == Kind::Tick).then(|| yes(UIA_SelectionItemIsSelectedPropertyId))), Kind::Tab | Kind::Item => yes(UIA_SelectionItemIsSelectedPropertyId).then_some(true), _ => None };
            out.push(Thing { kind, name, value: if secret { String::new() } else { value.chars().take(2000).collect() }, at, secret, filled, focused: e.CachedHasKeyboardFocus().is_ok_and(|b| b.as_bool()), off: !e.CachedIsEnabled().is_ok_and(|b| b.as_bool()), on });
        }
        Ok(())
    } }
    pub fn has_words(&self) -> bool { true }

    // ---------- his hands

    fn free(&self) -> Result<(), String> { if self.hold.load(SeqCst) { Err(TAKEN.into()) } else { Ok(()) } }
    fn send(&self, all: &[INPUT]) -> Result<(), String> { if unsafe { SendInput(all, size_of::<INPUT>() as i32) } as usize == all.len() { Ok(()) } else { Err(NOPE.into()) } }
    fn mouse(&self, how: MOUSE_EVENT_FLAGS, x: i32, y: i32, data: i32) -> Result<(), String> { self.send(&[INPUT { r#type: INPUT_MOUSE, Anonymous: INPUT_0 { mi: MOUSEINPUT { dx: x, dy: y, mouseData: data as u32, dwFlags: how, time: 0, dwExtraInfo: HIS } } }]) }
    pub fn go(&self, x: i32, y: i32) -> Result<(), String> { self.free()?; let at = |v: i32, all: i32| ((v as i64 * 65536 + 32768) / all.max(1) as i64) as i32; self.mouse(MOUSEEVENTF_MOVE | MOUSEEVENTF_ABSOLUTE, at(x, self.w), at(y, self.h), 0) }
    pub fn pointer(&self) -> (i32, i32) { let mut p = POINT::default(); let _ = unsafe { GetCursorPos(&mut p) }; (p.x, p.y) }
    pub fn tap(&self, x: i32, y: i32, b: Button, times: u8) -> Result<(), String> {
        self.go(x, y)?; nap(30); let (down, up) = if b == Button::Right { (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP) } else { (MOUSEEVENTF_LEFTDOWN, MOUSEEVENTF_LEFTUP) };
        for _ in 0..times { self.free()?; self.mouse(down, 0, 0, 0)?; nap(40); self.mouse(up, 0, 0, 0)?; nap(60) } Ok(())
    }
    /// Lets go of what he holds, whatever happens on the way.
    pub fn drag(&self, a: (i32, i32), b: (i32, i32)) -> Result<(), String> {
        self.go(a.0, a.1)?; nap(40); self.mouse(MOUSEEVENTF_LEFTDOWN, 0, 0, 0)?; nap(80);
        let done = (1..=24).try_for_each(|i| { let k = i as f64 / 24.; let k = k * k * (3. - 2. * k); nap(12); self.go(a.0 + ((b.0 - a.0) as f64 * k) as i32, a.1 + ((b.1 - a.1) as f64 * k) as i32) }); nap(60); self.mouse(MOUSEEVENTF_LEFTUP, 0, 0, 0)?; done
    }
    pub fn scroll(&self, x: i32, y: i32, down: bool) -> Result<(), String> { self.go(x, y)?; for _ in 0..5 { self.free()?; self.mouse(MOUSEEVENTF_WHEEL, 0, 0, if down { -120 } else { 120 })?; nap(35) } Ok(()) }

    fn one(&self, vk: u16, unicode: u16, up: bool) -> Result<(), String> {
        let far = [VK_UP, VK_DOWN, VK_LEFT, VK_RIGHT, VK_HOME, VK_END, VK_PRIOR, VK_NEXT, VK_INSERT, VK_DELETE, VK_LWIN].iter().any(|k| k.0 == vk); let mut f = KEYBD_EVENT_FLAGS(0); if up { f |= KEYEVENTF_KEYUP } if far { f |= KEYEVENTF_EXTENDEDKEY } if vk == 0 { f |= KEYEVENTF_UNICODE }
        let scan = if vk == 0 { unicode } else { unsafe { MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) as u16 } }; self.send(&[INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(vk), wScan: scan, dwFlags: f, time: 0, dwExtraInfo: HIS } } }])
    }
    fn press(&self, vk: u16, with: &[u16]) -> Result<(), String> { self.free()?; for m in with { self.one(*m, 0, false)? } self.one(vk, 0, false)?; nap(6); self.one(vk, 0, true)?; for m in with.iter().rev() { self.one(*m, 0, true)? } Ok(()) }
    /// "ctrl+shift+t", "Enter", "a"
    pub fn key(&self, combo: &str) -> Result<(), String> {
        const BAD: &str = "That is not a key."; let bits: Vec<String> = if combo == "+" { vec!["+".into()] } else { combo.split('+').map(|b| b.trim().to_lowercase()).filter(|b| !b.is_empty()).collect() }; let (last, mods) = bits.split_last().ok_or(BAD)?;
        let mut with = vec![]; for m in mods { with.push(match m.as_str() { "ctrl" | "control" => VK_CONTROL, "shift" => VK_SHIFT, "alt" => VK_MENU, "super" | "win" | "meta" | "cmd" => VK_LWIN, _ => return Err(BAD.into()) }.0) }
        let vk = match last.as_str() { "enter" | "return" => VK_RETURN, "tab" => VK_TAB, "escape" | "esc" => VK_ESCAPE, "space" => VK_SPACE, "backspace" => VK_BACK, "delete" | "del" => VK_DELETE, "up" => VK_UP, "down" => VK_DOWN, "left" => VK_LEFT, "right" => VK_RIGHT, "home" => VK_HOME, "end" => VK_END, "pageup" => VK_PRIOR, "pagedown" => VK_NEXT, "insert" => VK_INSERT, "plus" => VK_OEM_PLUS, "minus" => VK_OEM_MINUS, "super" | "win" => VK_LWIN,
            f if f.len() > 1 && f.starts_with('f') && f[1..].parse::<u16>().is_ok_and(|n| (1..=12).contains(&n)) => VIRTUAL_KEY(VK_F1.0 - 1 + f[1..].parse::<u16>().unwrap()),
            one if one.encode_utf16().count() == 1 => { let k = unsafe { VkKeyScanW(one.encode_utf16().next().unwrap()) }; if k == -1 { return Err("This keyboard does not have that key.".into()) } if k >> 8 & 1 == 1 && !with.contains(&VK_SHIFT.0) { with.push(VK_SHIFT.0) } VIRTUAL_KEY(k as u16 & 0xff) } _ => return Err(BAD.into()) };
        self.press(vk.0, &with)
    }
    /// Types. A new line is shift and enter, which is a new line nearly everywhere and sends nothing.
    pub fn text(&self, text: &str, each: Duration) -> Result<(), String> { let mut b = [0u16; 2]; for c in text.chars().filter(|c| *c != '\r') { self.free()?; match c { '\n' => self.press(VK_RETURN.0, &[VK_SHIFT.0])?, '\t' => self.press(VK_TAB.0, &[])?, c => for u in c.encode_utf16(&mut b) { self.one(0, *u, false)?; self.one(0, *u, true)? } } std::thread::sleep(each) } Ok(()) }

    // ---------- opening things

    pub fn find(&self, name: &str) -> Option<App> { unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED); let want = name.trim().to_lowercase(); if want.is_empty() { return None } let folder: IShellItem = SHCreateItemFromParsingName(w!("shell:AppsFolder"), None).ok()?; let list: IEnumShellItems = folder.BindToHandler(None, &BHID_EnumItems).ok()?; let mut all = vec![];
        loop { let mut one = [None]; if list.Next(&mut one, None).is_err() { break } let Some(i) = one[0].take() else { break }; let get = |how| i.GetDisplayName(how).ok().map(|p| { let s = p.to_string().unwrap_or_default(); CoTaskMemFree(Some(p.0 as *const c_void)); s }); let (Some(name), Some(id)) = (get(SIGDN_NORMALDISPLAY), get(SIGDN_PARENTRELATIVEPARSING)) else { continue }; all.push(App { app: id.rsplit('\\').next().unwrap_or_default().into(), name, id }) }
        let by = |f: &dyn Fn(&str, &str) -> bool| all.iter().filter(|a| !a.id.starts_with("http")).find(|a| f(&a.name.to_lowercase(), &a.app.to_lowercase())).cloned(); by(&|n, a| n == want || a.trim_end_matches(".exe") == want).or_else(|| by(&|n, _| n.starts_with(&want))).or_else(|| by(&|n, _| n.split_whitespace().any(|w| w == want) || (want.len() > 3 && n.contains(&want))))
    } }
    /// A window that is already open, by the name he knows it by.
    pub fn opened(&self, name: &str, ours: &[u32]) -> Option<(isize, Front)> { self.all().into_iter().map(|w| (w.0 as isize, self.about(w))).find(|(_, f)| !f.title.is_empty() && !ours.contains(&f.pid) && crate::meant(f, name)) }
    /// Windows only lets somebody bring a window forward who just used the keyboard, so a key that does nothing goes first.
    pub fn bring(&self, w: isize) -> Result<(), String> { unsafe { nothing(); let w = HWND(w as *mut c_void); if IsIconic(w).as_bool() { let _ = ShowWindow(w, SW_RESTORE); } if SetForegroundWindow(w).as_bool() { Ok(()) } else { Err("It did not come to the front.".into()) } } }
    /// When one of our own windows is in front, the one you had before it comes back.
    pub fn aside(&self, ours: &[u32]) { if ours.contains(&self.front().pid) { if let Some(w) = self.all().into_iter().find(|w| { let f = self.about(*w); !f.at.empty() && !f.title.is_empty() && !unsafe { IsIconic(*w) }.as_bool() && !ours.contains(&f.pid) }) { unsafe { let _ = SetForegroundWindow(w); } } } }
    pub fn launch(&self, a: &App) -> Result<(), String> { shell(&format!("shell:AppsFolder\\{}", a.id)) }
    pub fn visit(&self, url: &str) -> Result<(), String> { shell(url) }

    // ---------- you

    /// Tells about your own mouse and keyboard, and never about his. Runs until the app closes.
    pub fn watch(tell: impl Fn(You) + Send + Sync + 'static) -> Result<(), String> {
        static TELL: OnceLock<Box<dyn Fn(You) + Send + Sync>> = OnceLock::new(); static FROM: AtomicU64 = AtomicU64::new(0); static WHEN: AtomicU64 = AtomicU64::new(0); TELL.set(Box::new(tell)).map_err(no)?;
        unsafe extern "system" fn mouse(n: i32, w: WPARAM, l: LPARAM) -> LRESULT { unsafe { if n >= 0 { let m = &*(l.0 as *const MSLLHOOKSTRUCT); if m.dwExtraInfo != HIS { match w.0 as u32 {
            WM_MOUSEMOVE => { let now = START.get_or_init(Instant::now).elapsed().as_millis() as u64 + 1; if now - WHEN.swap(now, SeqCst) > 400 { FROM.store((m.pt.x as u32 as u64) << 32 | m.pt.y as u32 as u64, SeqCst) } let f = FROM.load(SeqCst); if (m.pt.x - (f >> 32) as u32 as i32).abs() + (m.pt.y - f as u32 as i32).abs() > 6 { if let Some(t) = TELL.get() { t(You::Moved) } } }
            WM_LBUTTONDOWN | WM_RBUTTONDOWN | WM_MBUTTONDOWN | WM_MOUSEWHEEL => if let Some(t) = TELL.get() { t(if w.0 as u32 == WM_LBUTTONDOWN { You::Pressed(m.pt.x, m.pt.y) } else { You::Pressed(-1, -1) }) }, _ => {} } } } CallNextHookEx(None, n, w, l) } }
        // Which key it was stays here. Only Escape is looked at.
        unsafe extern "system" fn keys(n: i32, w: WPARAM, l: LPARAM) -> LRESULT { unsafe { if n >= 0 && matches!(w.0 as u32, WM_KEYDOWN | WM_SYSKEYDOWN) { let k = &*(l.0 as *const KBDLLHOOKSTRUCT); if k.dwExtraInfo != HIS { if let Some(t) = TELL.get() { t(if k.vkCode == VK_ESCAPE.0 as u32 { You::Stop } else { You::Typed }) } } } CallNextHookEx(None, n, w, l) } }
        static START: OnceLock<Instant> = OnceLock::new(); let (say, hear) = std::sync::mpsc::channel();
        std::thread::spawn(move || unsafe { let me = GetModuleHandleW(None).map(|m| HINSTANCE(m.0)).ok(); let a = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse), me, 0); let b = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keys), me, 0); let ok = a.is_ok() && b.is_ok(); let _ = say.send(ok); if !ok { return } let mut m = MSG::default(); while GetMessageW(&mut m, None, 0, 0).as_bool() { let _ = TranslateMessage(&m); DispatchMessageW(&m); } });
        if hear.recv_timeout(Duration::from_secs(3)) == Ok(true) { Ok(()) } else { Err(NOPE.into()) }
    }
    /// Win+Ctrl+Space belongs to Windows (the last keyboard you used), and no app may ask for it. This sees the keys first and keeps that one
    /// press for itself. Every other key goes on untouched, and nobody hears about it. Off again with `take(false)`.
    pub fn take(on: bool) -> bool { WANTED.store(on, SeqCst); WANTED.load(SeqCst) == on }
    pub fn taker(pressed: impl Fn() + Send + Sync + 'static) -> bool {
        static CALL: OnceLock<std::sync::mpsc::Sender<()>> = OnceLock::new(); static HELD: AtomicBool = AtomicBool::new(false); let (call, called) = std::sync::mpsc::channel(); if CALL.set(call).is_err() { return true }
        unsafe extern "system" fn keys(n: i32, w: WPARAM, l: LPARAM) -> LRESULT { unsafe {
            if n >= 0 { let k = &*(l.0 as *const KBDLLHOOKSTRUCT); if k.vkCode == VK_SPACE.0 as u32 && k.dwExtraInfo != HIS {
                let down = |v: VIRTUAL_KEY| GetAsyncKeyState(v.0 as i32) < 0; let up = matches!(w.0 as u32, WM_KEYUP | WM_SYSKEYUP);
                if up && HELD.swap(false, SeqCst) { return LRESULT(1) }
                if !up && (HELD.load(SeqCst) || WANTED.load(SeqCst) && down(VK_CONTROL) && (down(VK_LWIN) || down(VK_RWIN)) && !down(VK_MENU) && !down(VK_SHIFT)) { if !HELD.swap(true, SeqCst) { if let Some(c) = CALL.get() { let _ = c.send(()); } } return LRESULT(1) }
            } } CallNextHookEx(None, n, w, l) } }
        let (say, hear) = std::sync::mpsc::channel();
        std::thread::spawn(move || unsafe { let me = GetModuleHandleW(None).map(|m| HINSTANCE(m.0)).ok(); let ok = SetWindowsHookExW(WH_KEYBOARD_LL, Some(keys), me, 0).is_ok(); let _ = say.send(ok); if !ok { return } let mut m = MSG::default(); while GetMessageW(&mut m, None, 0, 0).as_bool() { let _ = TranslateMessage(&m); DispatchMessageW(&m); } });
        // Windows would open Start when the Win key comes up with nothing after it, so a key that does nothing goes in between.
        std::thread::spawn(move || while called.recv().is_ok() { nothing(); pressed() });
        hear.recv_timeout(Duration::from_secs(3)) == Ok(true)
    }
}
fn nothing() { unsafe { for up in [KEYBD_EVENT_FLAGS(0), KEYEVENTF_KEYUP] { SendInput(&[INPUT { r#type: INPUT_KEYBOARD, Anonymous: INPUT_0 { ki: KEYBDINPUT { wVk: VIRTUAL_KEY(0xE8), wScan: 0, dwFlags: up, time: 0, dwExtraInfo: HIS } } }], size_of::<INPUT>() as i32); } } }
static WANTED: AtomicBool = AtomicBool::new(false);

/// The words in an answer, if there are any.
fn words(mut v: VARIANT) -> String { unsafe { let a = &v.Anonymous.Anonymous; let s = if a.vt == VT_BSTR { a.Anonymous.bstrVal.to_string() } else { String::new() }; let _ = VariantClear(&mut v); s } }
fn nap(ms: u64) { std::thread::sleep(Duration::from_millis(ms)) }
fn shell(what: &str) -> Result<(), String> { let r = unsafe { let _ = CoInitializeEx(None, COINIT_MULTITHREADED); ShellExecuteW(None, w!("open"), &HSTRING::from(what), None, None, SW_SHOWNORMAL) }; if r.0 as isize > 32 { Ok(()) } else { Err("It did not open.".into()) } }

//! Linux with X11: XTEST moves the mouse and types, XInput tells your hands from his, and the accessibility bus says what is on the screen.
use crate::{Button, Front, Kind, Shot, Spot, Thing, You, TAKEN};
use std::{collections::HashMap, path::PathBuf, sync::{atomic::{AtomicBool, Ordering::SeqCst}, Arc}, time::{Duration, Instant}};
use x11rb::{connection::Connection, protocol::{xinput::{self, ConnectionExt as _}, xproto::{self, AtomEnum, ConnectionExt as _}, xtest::ConnectionExt as _, Event}, rust_connection::RustConnection, wrapper::ConnectionExt as _};

type Bus = zbus::blocking::Connection;
type Node = (String, zbus::zvariant::OwnedObjectPath);
const NOPE: &str = "The screen did not answer.";
fn no<E: std::fmt::Display>(_: E) -> String { NOPE.into() }

pub struct Desk { x: RustConnection, root: u32, w: i32, h: i32, words: Option<Bus>, session: Option<Bus>, hold: Arc<AtomicBool> }
/// Something that can be opened.
#[derive(Clone, Debug)]
pub struct App { pub name: String, pub app: String, run: Vec<String> }

impl Desk {
    /// `hold` lets go of everything, in the middle of a word if it has to.
    pub fn open(hold: Arc<AtomicBool>) -> Result<Self, String> {
        if std::env::var("XDG_SESSION_TYPE").is_ok_and(|t| t == "wayland") { return Err("Your desktop runs on Wayland, and there a Rock cannot use the mouse yet. Log in with an X11 session.".into()) }
        let (x, n) = x11rb::connect(None).map_err(|_| "I found no screen to look at.")?; let s = &x.setup().roots[n]; let (root, w, h) = (s.root, s.width_in_pixels as i32, s.height_in_pixels as i32);
        x.xtest_get_version(2, 2).map_err(no)?.reply().map_err(|_| "This screen does not let an app use the mouse.")?;
        let session = Bus::session().ok(); let words = session.as_ref().and_then(|b| { let at: String = b.call_method(Some("org.a11y.Bus"), "/org/a11y/bus", Some("org.a11y.Bus"), "GetAddress", &()).ok()?.body().deserialize().ok()?;
            // Tells every app that somebody wants to know what is on it. Browsers only answer after that.
            let _ = b.call_method(Some("org.a11y.Bus"), "/org/a11y/bus", Some("org.freedesktop.DBus.Properties"), "Set", &("org.a11y.Status", "IsEnabled", zbus::zvariant::Value::from(true)));
            zbus::blocking::connection::Builder::address(at.as_str()).ok()?.method_timeout(Duration::from_millis(700)).build().ok() });
        Ok(Self { x, root, w, h, words, session, hold })
    }
    pub fn size(&self) -> (i32, i32) { (self.w, self.h) }
    /// Nobody can keep our own windows out of a picture here, so he gets told what the round one is.
    pub const SEES_HIMSELF: bool = true;

    pub fn grab(&self) -> Result<Shot, String> {
        let r = self.x.get_image(xproto::ImageFormat::Z_PIXMAP, self.root, 0, 0, self.w as u16, self.h as u16, !0).map_err(no)?.reply().map_err(no)?;
        let row = self.w as usize * 4; if r.data.len() < row * self.h as usize { return Err("This screen has colours I cannot read.".into()) } Ok(Shot::from_bgrx(self.w as usize, self.h as usize, &r.data, row))
    }

    // ---------- windows

    fn atom(&self, n: &str) -> u32 { self.x.intern_atom(false, n.as_bytes()).ok().and_then(|c| c.reply().ok()).map_or(0, |r| r.atom) }
    fn get(&self, w: u32, p: u32) -> Vec<u8> { self.x.get_property(false, w, p, AtomEnum::ANY, 0, 1024).ok().and_then(|c| c.reply().ok()).map(|r| r.value).unwrap_or_default() }
    fn number(&self, w: u32, p: &str) -> u32 { self.get(w, self.atom(p)).get(..4).map_or(0, |b| u32::from_ne_bytes(b.try_into().unwrap())) }
    fn about(&self, w: u32) -> Front {
        let class = self.get(w, AtomEnum::WM_CLASS.into()); let title = self.get(w, self.atom("_NET_WM_NAME")); let title = if title.is_empty() { self.get(w, AtomEnum::WM_NAME.into()) } else { title }; let pid = self.number(w, "_NET_WM_PID");
        let at = (|| { let g = self.x.get_geometry(w).ok()?.reply().ok()?; let t = self.x.translate_coordinates(w, self.root, 0, 0).ok()?.reply().ok()?; Some(Spot { x: t.dst_x as i32, y: t.dst_y as i32, w: g.width as i32, h: g.height as i32 }) })().unwrap_or_default();
        // The program itself says more than the name it gives its window.
        let exe = std::fs::read_link(format!("/proc/{pid}/exe")).ok().and_then(|p| p.file_name().map(|n| n.to_string_lossy().to_string())).filter(|n| !n.starts_with("python") && !n.starts_with("java")); let class = class.split(|b| *b == 0).next().map(|b| String::from_utf8_lossy(b).to_string()).filter(|c| !c.is_empty());
        Front { app: exe.or(class).unwrap_or_default(), title: String::from_utf8_lossy(&title).into(), pid, at }
    }
    pub fn front(&self) -> Front {
        let mut w = self.number(self.root, "_NET_ACTIVE_WINDOW"); if w == 0 { w = self.x.get_input_focus().ok().and_then(|c| c.reply().ok()).map_or(0, |r| r.focus); }
        if w < 2 || w == self.root { Front { app: "desktop".into(), at: Spot { x: 0, y: 0, w: self.w, h: self.h }, ..Default::default() } } else { self.about(w) }
    }
    fn all(&self) -> Vec<u32> { self.get(self.root, self.atom("_NET_CLIENT_LIST_STACKING")).chunks_exact(4).map(|b| u32::from_ne_bytes(b.try_into().unwrap())).collect() }
    fn shown(&self, w: u32) -> bool { self.x.get_window_attributes(w).ok().and_then(|c| c.reply().ok()).is_some_and(|a| a.map_state == xproto::MapState::VIEWABLE) }
    /// Every window you can see, the one on top first.
    pub fn windows(&self) -> Vec<Front> { self.all().into_iter().rev().filter(|w| self.shown(*w)).map(|w| self.about(w)).collect() }
    /// Whose window lies at a spot.
    pub fn under(&self, x: i32, y: i32) -> Front { self.windows().into_iter().find(|f| f.at.has(x, y) && f.title != crate::GHOST).unwrap_or_else(|| Front { app: "desktop".into(), at: Spot { x: 0, y: 0, w: self.w, h: self.h }, ..Default::default() }) }

    // ---------- what is on it

    fn ask<T: serde_dyn::Take>(&self, n: &Node, i: &str, m: &str, a: &(impl zbus::export::serde::Serialize + zbus::zvariant::DynamicType)) -> Option<T> { T::take(self.words.as_ref()?.call_method(Some(n.0.as_str()), n.1.as_str(), Some(i), m, a).ok()?) }
    fn prop(&self, n: &Node, p: &str) -> Option<String> { let v: zbus::zvariant::OwnedValue = self.words.as_ref()?.call_method(Some(n.0.as_str()), n.1.as_str(), Some("org.freedesktop.DBus.Properties"), "Get", &("org.a11y.atspi.Accessible", p)).ok()?.body().deserialize().ok()?; v.try_into().ok() }
    fn kids(&self, n: &Node) -> Vec<Node> { self.ask(n, "org.a11y.atspi.Accessible", "GetChildren", &()).unwrap_or_default() }

    /// Everything in the front app that shows, from the top. Empty when the app does not say.
    pub fn things(&self) -> Vec<Thing> {
        const DEEP: usize = 900; let (Some(bus), front) = (self.words.as_ref(), self.front()) else { return vec![] }; if front.pid == 0 { return vec![] }
        let root: Node = ("org.a11y.atspi.Registry".into(), zbus::zvariant::OwnedObjectPath::try_from("/org/a11y/atspi/accessible/root").unwrap());
        let mine = |n: &Node| bus.call_method(Some("org.freedesktop.DBus"), "/org/freedesktop/DBus", Some("org.freedesktop.DBus"), "GetConnectionUnixProcessID", &(n.0.as_str())).ok().and_then(|m| m.body().deserialize::<u32>().ok()) == Some(front.pid);
        let screen = Spot { x: 0, y: 0, w: self.w, h: self.h }; let (mut out, mut seen, late) = (vec![], 0, Instant::now() + Duration::from_millis(1500));
        let mut todo: Vec<(Node, Spot)> = self.kids(&root).into_iter().filter(mine).flat_map(|a| self.kids(&a)).rev().map(|n| (n, screen)).collect();
        while let Some((n, room)) = todo.pop() {
            seen += 1; if seen > DEEP || out.len() > 300 || Instant::now() > late { break }
            let state: Vec<u32> = self.ask(&n, "org.a11y.atspi.Accessible", "GetState", &()).unwrap_or_default(); let is = |b: u32| state.get((b / 32) as usize).is_some_and(|s| s >> (b % 32) & 1 == 1);
            if !is(25) { continue } let role: String = self.ask(&n, "org.a11y.atspi.Accessible", "GetRoleName", &()).unwrap_or_default();
            let (x, y, w, h): (i32, i32, i32, i32) = self.ask::<((i32, i32, i32, i32),)>(&n, "org.a11y.atspi.Component", "GetExtents", &(0u32)).map_or((0, 0, 0, 0), |r| r.0); let whole = Spot { x, y, w, h }; let at = whole.both(&room);
            let secret = role == "password text"; let edit = is(7) || matches!(role.as_str(), "entry" | "password text" | "spin button");
            let kind = match role.as_str() {
                "push button" | "button" | "toggle button" | "push button menu" | "slider" | "icon" => Some(Kind::Button), "link" => Some(Kind::Link), "check box" | "radio button" | "switch" | "check menu item" | "radio menu item" => Some(Kind::Tick), "combo box" => Some(Kind::Choice), "page tab" => Some(Kind::Tab), "menu" => Some(Kind::Menu),
                "menu item" | "list item" | "tree item" | "table cell" | "canvas" if !is(7) => Some(Kind::Item), "terminal" => Some(Kind::Page), _ if edit => Some(if is(17) { Kind::Page } else { Kind::Field }),
                "label" | "static" | "text" | "heading" | "paragraph" | "status bar" | "alert" | "notification" => Some(Kind::Text), "image" => Some(Kind::Picture), _ => None,
            };
            let inside = if whole.empty() || role == "page tab" { room } else { at }; let deeper = !matches!(kind, Some(Kind::Button | Kind::Link | Kind::Tick | Kind::Field | Kind::Page));
            if deeper { todo.extend(self.kids(&n).into_iter().take(250).rev().map(|k| (k, inside))) }
            let Some(kind) = kind else { continue }; if at.empty() || (kind == Kind::Item && !deeper) { continue }
            let mut name = self.prop(&n, "Name").unwrap_or_default(); let long: i32 = if edit || (kind == Kind::Text && name.is_empty()) || role == "terminal" { self.words.as_ref().and_then(|b| { let v: zbus::zvariant::OwnedValue = b.call_method(Some(n.0.as_str()), n.1.as_str(), Some("org.freedesktop.DBus.Properties"), "Get", &("org.a11y.atspi.Text", "CharacterCount")).ok()?.body().deserialize().ok()?; v.try_into().ok() }).unwrap_or(0) } else { 0 };
            if name.is_empty() && kind.touchable() { name = self.prop(&n, "Description").unwrap_or_default() }
            let secret = secret || (kind == Kind::Field && crate::rules::secret(&name));
            let value = if secret || long < 1 { String::new() } else { self.ask::<String>(&n, "org.a11y.atspi.Text", "GetText", &((long - 2000).max(0), long)).unwrap_or_default() };
            if kind == Kind::Text && name.is_empty() { name = value.clone() }
            out.push(Thing { kind, name, filled: long > 0, value, at, secret, focused: is(12), off: kind.touchable() && !is(24) && !is(8), on: if kind == Kind::Tick || role == "toggle button" { Some(is(4)) } else if is(23) { Some(true) } else { None } });
        }
        out
    }

    // ---------- his hands

    fn free(&self) -> Result<(), String> { if self.hold.load(SeqCst) { Err(TAKEN.into()) } else { Ok(()) } }
    fn fake(&self, what: u8, detail: u8, x: i32, y: i32) -> Result<(), String> { self.x.xtest_fake_input(what, detail, 0, self.root, x as i16, y as i16, 0).map_err(no)?; self.x.flush().map_err(no) }
    pub fn go(&self, x: i32, y: i32) -> Result<(), String> { self.free()?; self.fake(xproto::MOTION_NOTIFY_EVENT, 0, x, y) }
    pub fn pointer(&self) -> (i32, i32) { self.x.query_pointer(self.root).ok().and_then(|c| c.reply().ok()).map_or((0, 0), |r| (r.root_x as i32, r.root_y as i32)) }
    pub fn tap(&self, x: i32, y: i32, b: Button, times: u8) -> Result<(), String> {
        self.go(x, y)?; nap(30); let b = if b == Button::Right { 3 } else { 1 };
        for _ in 0..times { self.free()?; self.fake(xproto::BUTTON_PRESS_EVENT, b, 0, 0)?; nap(40); self.fake(xproto::BUTTON_RELEASE_EVENT, b, 0, 0)?; nap(60); } Ok(())
    }
    /// Lets go of what he holds, whatever happens on the way.
    pub fn drag(&self, a: (i32, i32), b: (i32, i32)) -> Result<(), String> {
        self.go(a.0, a.1)?; nap(40); self.fake(xproto::BUTTON_PRESS_EVENT, 1, 0, 0)?; nap(80);
        let done = (1..=24).try_for_each(|i| { let k = i as f64 / 24.; let k = k * k * (3. - 2. * k); nap(12); self.go(a.0 + ((b.0 - a.0) as f64 * k) as i32, a.1 + ((b.1 - a.1) as f64 * k) as i32) }); nap(60); self.fake(xproto::BUTTON_RELEASE_EVENT, 1, 0, 0)?; done
    }
    pub fn scroll(&self, x: i32, y: i32, down: bool) -> Result<(), String> { self.go(x, y)?; let b = if down { 5 } else { 4 }; for _ in 0..5 { self.free()?; self.fake(xproto::BUTTON_PRESS_EVENT, b, 0, 0)?; self.fake(xproto::BUTTON_RELEASE_EVENT, b, 0, 0)?; nap(35) } Ok(()) }

    fn keys(&self) -> Result<(u8, usize, Vec<u32>), String> { let s = self.x.setup(); let r = self.x.get_keyboard_mapping(s.min_keycode, s.max_keycode - s.min_keycode + 1).map_err(no)?.reply().map_err(no)?; Ok((s.min_keycode, r.keysyms_per_keycode as usize, r.keysyms)) }
    /// Which key makes a sign, and whether shift goes with it.
    fn key_of(&self, sym: u32) -> Result<Option<(u8, bool)>, String> { let (first, per, all) = self.keys()?; for level in 0..2 { for (i, k) in all.chunks_exact(per).enumerate() { if k.get(level) == Some(&sym) { return Ok(Some((first + i as u8, level == 1))) } } } Ok(None) }
    fn press(&self, code: u8, with: &[u8]) -> Result<(), String> { self.free()?; for m in with { self.fake(xproto::KEY_PRESS_EVENT, *m, 0, 0)? } self.fake(xproto::KEY_PRESS_EVENT, code, 0, 0)?; nap(6); self.fake(xproto::KEY_RELEASE_EVENT, code, 0, 0)?; for m in with.iter().rev() { self.fake(xproto::KEY_RELEASE_EVENT, *m, 0, 0)? } Ok(()) }

    /// "ctrl+shift+t", "Enter", "a"
    pub fn key(&self, combo: &str) -> Result<(), String> {
        let bits: Vec<String> = if combo == "+" { vec!["+".into()] } else { combo.split('+').map(|b| b.trim().to_lowercase()).filter(|b| !b.is_empty()).collect() }; let (last, mods) = bits.split_last().ok_or("That is not a key.")?;
        let mut with = vec![]; for m in mods { let s = match m.as_str() { "ctrl" | "control" => 0xffe3, "shift" => 0xffe1, "alt" => 0xffe9, "super" | "win" | "meta" | "cmd" => 0xffeb, _ => return Err("That is not a key.".into()) }; with.push(self.key_of(s)?.ok_or("This keyboard does not have that key.")?.0) }
        let sym = match last.as_str() { "enter" | "return" => 0xff0d, "tab" => 0xff09, "escape" | "esc" => 0xff1b, "space" => 0x20, "backspace" => 0xff08, "delete" | "del" => 0xffff, "up" => 0xff52, "down" => 0xff54, "left" => 0xff51, "right" => 0xff53, "home" => 0xff50, "end" => 0xff57, "pageup" => 0xff55, "pagedown" => 0xff56, "insert" => 0xff63, "plus" => 0x2b, "minus" => 0x2d,
            "super" | "win" => 0xffeb, f if f.len() > 1 && f.starts_with('f') && f[1..].parse::<u32>().is_ok_and(|n| (1..=12).contains(&n)) => 0xffbd + f[1..].parse::<u32>().unwrap(), one if one.chars().count() == 1 => sign(one.chars().next().unwrap()), _ => return Err("That is not a key.".into()) };
        let (code, shift) = self.key_of(sym)?.ok_or("This keyboard does not have that key.")?; if shift { with.push(self.key_of(0xffe1)?.ok_or(NOPE)?.0) } self.press(code, &with)
    }
    /// Types. A new line is shift and enter, which is a new line nearly everywhere and sends nothing.
    pub fn text(&self, text: &str, each: Duration) -> Result<(), String> {
        let (first, per, all) = self.keys()?; let shift = self.key_of(0xffe1)?.ok_or(NOPE)?.0; let up1 = [shift]; let enter = self.key_of(0xff0d)?.ok_or(NOPE)?.0; let mut map: HashMap<u32, (u8, bool)> = HashMap::new();
        for (i, k) in all.chunks_exact(per).enumerate() { for level in 0..2 { if let Some(s) = k.get(level).filter(|s| **s != 0) { map.entry(*s).or_insert((first + i as u8, level == 1)); } } }
        // Signs this keyboard does not have get a key that nobody uses, for a moment.
        let spare = all.chunks_exact(per).rposition(|k| k.iter().all(|s| *s == 0)).map(|i| first + i as u8); let mut lent = false;
        let done = text.chars().filter(|c| *c != '\r').try_for_each(|c| { if c == '\n' { self.press(enter, &[shift])? } else { let s = if c == '\t' { 0xff09 } else { sign(c) };
            if let Some((code, up)) = map.get(&s) { self.press(*code, if *up { &up1[..] } else { &[] })? } else if let Some(code) = spare { self.free()?; lent = true; self.x.change_keyboard_mapping(1, code, 2, &[s, s]).map_err(no)?; self.x.sync().map_err(no)?; nap(40); self.press(code, &[])?; self.x.sync().map_err(no)?; nap(40) } }
            std::thread::sleep(each); Ok(()) });
        if lent { nap(60); let _ = self.x.change_keyboard_mapping(1, spare.unwrap(), 2, &[0, 0]); let _ = self.x.sync(); } done
    }

    // ---------- opening things

    pub fn find(&self, name: &str) -> Option<App> {
        let home = std::env::var("XDG_DATA_HOME").map(PathBuf::from).or_else(|_| std::env::var("HOME").map(|h| PathBuf::from(h).join(".local/share"))).ok(); let dirs = std::env::var("XDG_DATA_DIRS").unwrap_or_else(|_| "/usr/local/share:/usr/share".into());
        let mut all = vec![]; for d in home.into_iter().chain(dirs.split(':').map(PathBuf::from)).chain([PathBuf::from("/var/lib/flatpak/exports/share")]) { for f in std::fs::read_dir(d.join("applications")).into_iter().flatten().flatten() { let Ok(t) = std::fs::read_to_string(f.path()) else { continue }; if let Some(a) = entry(&t) { all.push(a) } } }
        let want = name.trim().to_lowercase(); if want.is_empty() { return None } let by = |f: &dyn Fn(&str, &str) -> bool| all.iter().find(|a| f(&a.name.to_lowercase(), &a.app.to_lowercase())).cloned();
        by(&|n, a| n == want || a == want).or_else(|| by(&|n, _| n.starts_with(&want))).or_else(|| by(&|n, _| n.split_whitespace().any(|w| w == want) || (want.len() > 3 && n.contains(&want))))
    }
    /// Brings it to the front when it is already open.
    fn forward(&self, w: u32) -> Result<(), String> { let e = xproto::ClientMessageEvent::new(32, w, self.atom("_NET_ACTIVE_WINDOW"), [2u32, 0, 0, 0, 0]); self.x.send_event(false, self.root, xproto::EventMask::SUBSTRUCTURE_REDIRECT | xproto::EventMask::SUBSTRUCTURE_NOTIFY, e).map_err(no)?; self.x.flush().map_err(no) }
    /// A window that is already open, by the name he knows it by.
    pub fn opened(&self, name: &str, ours: &[u32]) -> Option<(u32, Front)> { self.all().into_iter().rev().map(|w| (w, self.about(w))).find(|(_, f)| !ours.contains(&f.pid) && crate::meant(f, name)) }
    pub fn bring(&self, w: u32) -> Result<(), String> { self.forward(w) }
    /// When one of our own windows is in front, the one you had before it comes back.
    pub fn aside(&self, ours: &[u32]) { if ours.contains(&self.front().pid) { if let Some(w) = self.all().into_iter().rev().find(|w| self.shown(*w) && !ours.contains(&self.about(*w).pid)) { let _ = self.forward(w); } } }
    pub fn launch(&self, a: &App) -> Result<(), String> {
        let app = a.app.to_lowercase(); if let Some(w) = self.all().into_iter().rev().find(|w| self.about(*w).app.to_lowercase() == app) { return self.forward(w) }
        start(&a.run)
    }
    pub fn visit(&self, url: &str) -> Result<(), String> { start(&["xdg-open".into(), url.into()]) }

    // ---------- you

    /// Tells about your own mouse and keyboard, and never about his. Runs until the app closes.
    pub fn watch(tell: impl Fn(You) + Send + 'static) -> Result<(), String> {
        let (x, n) = x11rb::connect(None).map_err(no)?; let root = x.setup().roots[n].root; x.xinput_xi_query_version(2, 2).map_err(no)?.reply().map_err(no)?;
        let his: Vec<u16> = x.xinput_xi_query_device(xinput::Device::ALL).map_err(no)?.reply().map_err(no)?.infos.into_iter().filter(|d| String::from_utf8_lossy(&d.name).contains("XTEST")).map(|d| d.deviceid).collect();
        let mask = xinput::XIEventMask::RAW_MOTION | xinput::XIEventMask::RAW_BUTTON_PRESS | xinput::XIEventMask::RAW_KEY_PRESS;
        x.xinput_xi_select_events(root, &[xinput::EventMask { deviceid: xinput::Device::ALL_MASTER.into(), mask: vec![mask] }]).map_err(no)?.check().map_err(no)?;
        let r = x.get_keyboard_mapping(x.setup().min_keycode, x.setup().max_keycode - x.setup().min_keycode + 1).map_err(no)?.reply().map_err(no)?; let escape = r.keysyms.chunks_exact(r.keysyms_per_keycode as usize).position(|k| k[0] == 0xff1b).map(|i| i as u32 + x.setup().min_keycode as u32);
        std::thread::spawn(move || { let (mut far, mut when) = (0f64, Instant::now()); while let Ok(e) = x.wait_for_event() { match e {
            Event::XinputRawMotion(m) if !his.contains(&m.sourceid) => { if when.elapsed() > Duration::from_millis(400) { far = 0. } when = Instant::now(); far += m.axisvalues_raw.iter().map(|v| (v.integral as f64 + v.frac as f64 / 4294967296.).abs()).sum::<f64>(); if far > 6. { far = 0.; tell(You::Moved) } }
            Event::XinputRawButtonPress(b) if !his.contains(&b.sourceid) => tell(You::Pressed(-1, -1)),
            Event::XinputRawKeyPress(k) if !his.contains(&k.sourceid) => tell(if Some(k.detail) == escape { You::Stop } else { You::Typed }), _ => {} } } });
        Ok(())
    }
    /// Is anybody there to answer about what is on the screen?
    pub fn has_words(&self) -> bool { self.session.is_some() && self.words.is_some() }
}

fn nap(ms: u64) { std::thread::sleep(Duration::from_millis(ms)) }
fn sign(c: char) -> u32 { let n = c as u32; if n < 0x100 { n } else { 0x0100_0000 | n } }
fn start(run: &[String]) -> Result<(), String> {
    use std::{os::unix::process::CommandExt, process::{Command, Stdio}}; let (p, a) = run.split_first().ok_or(NOPE)?;
    let mut c = Command::new(p).args(a).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null()).process_group(0).spawn().map_err(|_| "It did not open.")?; std::thread::spawn(move || c.wait()); Ok(())
}
/// One app from its file. Only what a menu would show.
fn entry(t: &str) -> Option<App> {
    let main = t.split("\n[").next()?; if !main.trim_start().starts_with("[Desktop Entry]") { return None } let get = |k: &str| main.lines().find_map(|l| l.strip_prefix(k)?.strip_prefix('=')).map(str::trim);
    if get("Type") != Some("Application") || get("NoDisplay") == Some("true") || get("Hidden") == Some("true") { return None } let mut name = get("Name")?.to_string();
    let (mut run, mut one, mut quoted, mut any) = (vec![], String::new(), false, false); for c in get("Exec")?.chars().chain([' ']) { match c { '"' => { quoted = !quoted; any = true } ' ' if !quoted => { if any || !one.is_empty() { run.push(std::mem::take(&mut one)) } any = false } c => one.push(c) } }
    run.retain(|a| !(a.len() == 2 && a.starts_with('%'))); if get("Terminal") == Some("true") { name += " (terminal)" }
    let app = run.iter().find(|a| *a != "env" && !a.contains('=')).and_then(|p| p.rsplit('/').next()).unwrap_or_default().to_string(); (!run.is_empty()).then_some(App { name, app, run })
}

/// Reading an answer from the bus, whatever shape it has.
mod serde_dyn {
    pub trait Take: Sized { fn take(m: zbus::Message) -> Option<Self>; }
    impl<T: for<'a> zbus::export::serde::Deserialize<'a> + zbus::zvariant::Type> Take for T { fn take(m: zbus::Message) -> Option<Self> { m.body().deserialize().ok() } }
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_an_app() {
        let a = super::entry("[Desktop Entry]\nType=Application\nName=Text Editor\nExec=env X=1 \"/usr/bin/my edit\" --new %U\n\n[Desktop Action a]\nName=Other\nExec=bad").unwrap(); assert_eq!((a.name.as_str(), a.app.as_str(), a.run.len()), ("Text Editor", "my edit", 4));
        assert!(super::entry("[Desktop Entry]\nType=Application\nName=X\nNoDisplay=true\nExec=x").is_none());
    }
}

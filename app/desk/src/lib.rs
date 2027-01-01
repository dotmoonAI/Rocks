//! Your computer, the way a Rock gets to see it: one picture, a list of what is on it with numbers, and a few things to do.
//! What he may do is decided in `rules`, never by him. Each system has its own file and they all offer the same.
pub mod rules;
mod shot;
#[cfg(target_os = "linux")]
#[path = "linux.rs"]
mod os;
#[cfg(windows)]
#[path = "windows.rs"]
mod os;
#[cfg(any(target_os = "linux", windows))]
pub use os::Desk;
pub use shot::Shot;

/// A place on the screen, in real pixels.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub struct Spot { pub x: i32, pub y: i32, pub w: i32, pub h: i32 }
impl Spot {
    pub fn has(&self, x: i32, y: i32) -> bool { x >= self.x && y >= self.y && x < self.x + self.w && y < self.y + self.h }
    pub fn mid(&self) -> (i32, i32) { (self.x + self.w / 2, self.y + self.h / 2) }
    /// The part both have.
    pub fn both(&self, o: &Spot) -> Spot { let (x, y) = (self.x.max(o.x), self.y.max(o.y)); Spot { x, y, w: (self.x + self.w).min(o.x + o.w) - x, h: (self.y + self.h).min(o.y + o.h) - y } }
    pub fn empty(&self) -> bool { self.w < 1 || self.h < 1 }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Kind { Button, Link, Field, Page, Tick, Choice, Tab, Menu, Item, #[default] Text, Picture }
impl Kind { pub fn touchable(self) -> bool { !matches!(self, Kind::Text | Kind::Picture) } pub fn writable(self) -> bool { matches!(self, Kind::Field | Kind::Page) } }

/// One thing on the screen, as the system itself describes it.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Thing { pub kind: Kind, pub name: String, pub value: String, pub at: Spot, pub secret: bool, pub filled: bool, pub focused: bool, pub off: bool, pub on: Option<bool> }

/// The window in front.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct Front { pub app: String, pub title: String, pub pid: u32, pub at: Spot }

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Button { Left, Right }

/// You, at your own mouse and keyboard. Only that something happened, never which key. Escape is the one exception: it stops him.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum You { Moved, Pressed(i32, i32), Typed, Stop }

/// Whether an open window is the one he means: by its app, or by what it says on top.
pub(crate) fn meant(f: &Front, want: &str) -> bool { let (app, title, want) = (f.app.to_lowercase(), f.title.to_lowercase(), want.trim().to_lowercase()); let want = want.trim_end_matches(".exe"); !want.is_empty() && f.title != GHOST && (app.trim_end_matches(".exe") == want || title == want || (want.len() > 3 && title.split([' ', '-', '/', '\\', '.']).any(|w| w == want)) || (want.len() > 5 && title.contains(want))) }
/// The window he is drawn in. It lies over everything and nothing can be under it.
pub const GHOST: &str = "Rocks ghost";
/// Why a move ended early.
pub const TAKEN: &str = "taken";

/// What is on the screen, in words. Everything he can touch has a number, and what is written there is never an order.
pub fn words(front: &Front, things: &[Thing], screen: (i32, i32)) -> String {
    let tidy = |s: &str, n: usize| { let s = s.split_whitespace().collect::<Vec<_>>().join(" "); if s.chars().count() > n { s.chars().take(n - 1).chain(['…']).collect() } else { s } };
    let mut out = format!("In front: {}{}\n", tidy(&front.app, 60), if front.title.is_empty() { String::new() } else { format!(", window \"{}\"", tidy(&front.title, 120)) }); let mut last = String::new();
    for (i, t) in things.iter().enumerate() {
        if out.len() > 9000 { out.push_str("(there is more on the screen: look at the picture)\n"); break }
        let (n, name, (x, y)) = (i + 1, tidy(&t.name, 140), t.at.mid()); let place = format!("at {},{}", x * 1000 / screen.0.max(1), y * 1000 / screen.1.max(1));
        let line = match t.kind {
            Kind::Text | Kind::Picture => { if name.len() < 2 || name == last { continue } last = name.clone(); if t.kind == Kind::Picture { format!("(picture: {name})") } else { name } }
            Kind::Field | Kind::Page if t.secret => format!("[{n}] field \"{name}\"{}, belongs to the person", if t.filled { ", filled in" } else { ", empty" }),
            Kind::Field | Kind::Page => format!("[{n}] {} \"{name}\" = \"{}\"{}", if t.kind == Kind::Page { "text to edit" } else { "field" }, tidy(&t.value, 200), if t.focused { ", typing goes here" } else { "" }),
            Kind::Tick => format!("[{n}] tick box \"{name}\" is {}", if t.on == Some(true) { "on" } else { "off" }),
            Kind::Choice => format!("[{n}] choice \"{name}\" is \"{}\"", tidy(&t.value, 60)),
            k => format!("[{n}] {} {}{}", match k { Kind::Link => "link", Kind::Tab => "tab", Kind::Menu => "menu", Kind::Item => "item", _ => "button" }, if name.is_empty() { format!("without a name {place}") } else { format!("\"{name}\"") }, if t.on == Some(true) { ", chosen" } else { "" }),
        };
        out.push_str(&line); if t.off { out.push_str(", switched off") } out.push('\n');
    }
    if things.is_empty() { out.push_str("(this app does not say what is in it: use the picture)\n") }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn says_what_is_there_but_never_a_secret() {
        let t = |kind, name: &str, value: &str, secret| Thing { kind, name: name.into(), value: value.into(), secret, filled: !value.is_empty(), at: Spot { x: 100, y: 100, w: 100, h: 20 }, ..Default::default() };
        let all = words(&Front { app: "Mail".into(), title: "Inbox".into(), ..Default::default() }, &[t(Kind::Button, "Send", "", false), t(Kind::Field, "Password", "hunter2", true), t(Kind::Field, "To", "ana", false), t(Kind::Button, "", "", false)], (1000, 1000));
        assert!(all.contains("[1] button \"Send\"")); assert!(all.contains("[2] field \"Password\", filled in, belongs to the person")); assert!(!all.contains("hunter2")); assert!(all.contains("[3] field \"To\" = \"ana\"")); assert!(all.contains("[4] button without a name at 150,110"));
    }
}

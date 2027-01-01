//! The dock: your Rocks on the edge of your screen, live. It is only there when you call it, and only as big as it looks.
use crate::desk::{keep, kept};
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

const NOOK: (f64, f64) = (302., 360.);
pub const KEYS: &str = "Ctrl+Super+Space";
#[derive(Default)]
pub struct Dock { crew: Mutex<Value>, seats: Mutex<Value> }

fn edge(app: &AppHandle) -> String { kept(app)["edge"].as_str().filter(|e| ["left", "right", "top", "bottom"].contains(e)).unwrap_or("right").into() }
fn tell(app: &AppHandle) { let crew = app.state::<Dock>().crew.lock().unwrap().clone(); say(app, json!({ "crew": crew, "edge": edge(app) })); }
fn say(app: &AppHandle, v: Value) { for w in ["dock", "nook"] { let _ = app.emit_to(w, "dock", &v); } }

/// Where he sits in the dock right now, on your screen. Nothing while the dock is away.
pub fn seat(app: &AppHandle, id: &str) -> Option<[f64; 2]> { let w = app.get_webview_window("dock").filter(|w| w.is_visible().unwrap_or(false))?; let (at, k) = (w.outer_position().ok()?, w.scale_factor().ok()?); let s = app.state::<Dock>().seats.lock().unwrap()[id].clone(); Some([at.x as f64 + s[0].as_f64()? * k, at.y as f64 + s[1].as_f64()? * k]) }
/// He is back in it.
pub fn home(app: &AppHandle) { let _ = app.emit_to("dock", "dock", json!({ "home": true })); }

/// There when you call it, gone when you call it again.
pub fn toggle(app: &AppHandle) {
    #[cfg(debug_assertions)] eprintln!("dock: called");
    match app.get_webview_window("dock") {
        Some(w) => { let there = w.is_visible().unwrap_or(false); say(app, json!({ "show": !there })); if there { chat(app, None) } else { tell(app); let _ = w.show(); let _ = w.set_focus(); } }
        None => { let _ = WebviewWindowBuilder::new(app, "dock", WebviewUrl::App("dock.html".into())).title("Rocks dock").inner_size(84., 84.).transparent(true).decorations(false).shadow(false).resizable(cfg!(target_os = "linux")).always_on_top(true).skip_taskbar(true).visible(false).build();
            let _ = WebviewWindowBuilder::new(app, "nook", WebviewUrl::App("dock.html#chat".into())).title("Rocks chat").inner_size(NOOK.0, NOOK.1).transparent(true).decorations(false).shadow(false).resizable(false).always_on_top(true).skip_taskbar(true).visible(false).build(); }
    }
}
/// The small chat next to the dock. A window of its own, so the dock never has to move for it.
fn chat(app: &AppHandle, id: Option<String>) {
    let (Some(n), Some(d)) = (app.get_webview_window("nook"), app.get_webview_window("dock")) else { return }; say(app, json!({ "chat": id })); if id.is_none() { let _ = n.hide(); return }
    let (Ok(at), Ok(size), Ok(k)) = (d.outer_position(), d.outer_size(), d.scale_factor()) else { return }; let (at, size) = (at.to_logical::<f64>(k), size.to_logical::<f64>(k)); let (x, y) = (at.x + (size.width - NOOK.0) / 2., at.y + (size.height - NOOK.1) / 2.);
    let (x, y) = match edge(app).as_str() { "left" => (at.x + size.width + 10., y), "top" => (x, at.y + size.height + 10.), "bottom" => (x, at.y - NOOK.1 - 10.), _ => (at.x - NOOK.0 - 10., y) }; let _ = n.set_position(tauri::LogicalPosition::new(x, y)); let _ = n.show(); let _ = n.set_position(tauri::LogicalPosition::new(x, y)); let _ = n.set_focus();
    // Some window managers only give it the keyboard once it is really there.
    std::thread::spawn(move || { std::thread::sleep(std::time::Duration::from_millis(90)); if !n.is_focused().unwrap_or(true) { let _ = n.set_focus(); } });
}
#[tauri::command]
pub fn dock_chat(app: AppHandle, id: Option<String>) { chat(&app, id) }
/// The page has loaded and wants to know who is there.
#[tauri::command]
pub fn dock_ready(app: AppHandle, win: tauri::WebviewWindow) { tell(&app); if win.label() != "dock" { return } if let Some(w) = app.get_webview_window("dock") { let _ = w.show(); let _ = w.set_focus(); } let _ = app.emit_to("dock", "dock", json!({ "show": true })); }
/// All your Rocks, how they look and what they are up to. The app says it whenever that changes.
#[tauri::command]
pub fn dock_crew(app: AppHandle, dock: State<Dock>, crew: Value) { *dock.crew.lock().unwrap() = crew; tell(&app); }
/// It got bigger or smaller. It sticks to its edge.
#[tauri::command]
pub fn dock_size(app: AppHandle, dock: State<Dock>, w: f64, h: f64, seats: Value) {
    *dock.seats.lock().unwrap() = seats;
    let (Some(win), Ok(Some(m))) = (app.get_webview_window("dock"), app.primary_monitor()) else { return }; let k = m.scale_factor(); let (at, all) = (m.position().to_logical::<f64>(k), m.size().to_logical::<f64>(k));
    let (x, y) = match edge(&app).as_str() { "left" => (0., (all.height - h) / 2.), "top" => ((all.width - w) / 2., 0.), "bottom" => ((all.width - w) / 2., all.height - h), _ => (all.width - w, (all.height - h) / 2.) };
    let _ = win.set_size(tauri::LogicalSize::new(w, h)); let _ = win.set_position(tauri::LogicalPosition::new(at.x + x, at.y + y));
}
#[tauri::command]
pub fn dock_hide(app: AppHandle) { if let Some(w) = app.get_webview_window("dock") { let _ = w.hide(); } }
/// Something you wrote to one of them from the dock. The app itself does the talking.
#[tauri::command]
pub fn dock_say(app: AppHandle, id: String, text: String) { let _ = app.emit_to("main", "dock", json!({ "id": id, "text": text })); }
#[tauri::command]
pub fn dock_edge(app: AppHandle, edge: String) -> Result<(), String> { if !["left", "right", "top", "bottom"].contains(&edge.as_str()) { return Err("That is not an edge.".into()) } keep(&app, "edge", json!(edge))?; tell(&app); Ok(()) }

/// On Windows a window made on the main thread waits for itself forever, so it happens next to it.
fn aside(app: &AppHandle) { let a = app.clone(); std::thread::spawn(move || toggle(&a)); }
/// Asks for the keys. Windows keeps Win+Ctrl+Space for itself, and that is the one we take anyway.
fn claim(app: &AppHandle, keys: &str) -> bool {
    let Ok(k) = keys.parse::<Shortcut>() else { return false }; if app.global_shortcut().on_shortcut(k, |app, _, e| if e.state() == ShortcutState::Pressed { aside(app) }).is_ok() { return true }
    #[cfg(windows)] if KEYS.parse::<Shortcut>().ok() == Some(k) { let a = app.clone(); return rocks_desk::Desk::taker(move || toggle(&a)) && rocks_desk::Desk::take(true) }
    false
}
/// The keys that call it. When another app already has them, it says so and the old ones stay.
#[tauri::command]
pub fn dock_keys(app: AppHandle, keys: String) -> Result<(), String> {
    let new: Shortcut = keys.parse().map_err(|_| "Those keys do not work together.")?; let old: Option<Shortcut> = kept(&app)["keys"].as_str().unwrap_or(KEYS).parse().ok(); if old == Some(new) { return Ok(()) }
    if !claim(&app, &keys) { return Err("Another app already uses those keys.".into()) } if let Some(o) = old { let _ = app.global_shortcut().unregister(o); #[cfg(windows)] if KEYS.parse::<Shortcut>().ok() == Some(o) { rocks_desk::Desk::take(false); } } keep(&app, "keys", json!(keys))
}
/// At the start. False when somebody else has the keys, and then settings shows it.
pub fn wake(app: &AppHandle) -> bool { let keys = kept(app)["keys"].as_str().unwrap_or(KEYS).to_string(); claim(app, &keys) }
#[tauri::command]
pub fn dock_open(app: AppHandle) { aside(&app) }

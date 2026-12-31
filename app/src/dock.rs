//! The dock: your Rocks on the edge of your screen, live. It is only there when you call it, and only as big as it looks.
use crate::desk::{keep, kept};
use serde_json::{json, Value};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};

pub const KEYS: &str = "Ctrl+Super+Space";
#[derive(Default)]
pub struct Dock { crew: Mutex<Value> }

fn edge(app: &AppHandle) -> String { kept(app)["edge"].as_str().filter(|e| ["left", "right", "top", "bottom"].contains(e)).unwrap_or("right").into() }
fn tell(app: &AppHandle) { let crew = app.state::<Dock>().crew.lock().unwrap().clone(); let _ = app.emit_to("dock", "dock", json!({ "crew": crew, "edge": edge(app) })); }

/// There when you call it, gone when you call it again.
pub fn toggle(app: &AppHandle) {
    match app.get_webview_window("dock") {
        Some(w) => { let there = w.is_visible().unwrap_or(false); let _ = app.emit_to("dock", "dock", json!({ "show": !there })); if !there { tell(app); let _ = w.show(); let _ = w.set_focus(); } }
        None => { let _ = WebviewWindowBuilder::new(app, "dock", WebviewUrl::App("dock.html".into())).title("Rocks dock").inner_size(84., 84.).transparent(true).decorations(false).shadow(false).resizable(cfg!(target_os = "linux")).always_on_top(true).skip_taskbar(true).visible(false).build(); }
    }
}
/// The page has loaded and wants to know who is there.
#[tauri::command]
pub fn dock_ready(app: AppHandle) { tell(&app); if let Some(w) = app.get_webview_window("dock") { let _ = w.show(); let _ = w.set_focus(); } let _ = app.emit_to("dock", "dock", json!({ "show": true })); }
/// All your Rocks, how they look and what they are up to. The app says it whenever that changes.
#[tauri::command]
pub fn dock_crew(app: AppHandle, dock: State<Dock>, crew: Value) { *dock.crew.lock().unwrap() = crew; tell(&app); }
/// It got bigger or smaller. It sticks to its edge.
#[tauri::command]
pub fn dock_size(app: AppHandle, w: f64, h: f64) {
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

/// The keys that call it. When another app already has them, it says so and the old ones stay.
#[tauri::command]
pub fn dock_keys(app: AppHandle, keys: String) -> Result<(), String> {
    let new: Shortcut = keys.parse().map_err(|_| "Those keys do not work together.")?; let old: Option<Shortcut> = kept(&app)["keys"].as_str().unwrap_or(KEYS).parse().ok(); let g = app.global_shortcut(); if old == Some(new) && g.is_registered(new) { return Ok(()) }
    g.on_shortcut(new, |app, _, e| if e.state() == ShortcutState::Pressed { toggle(app) }).map_err(|_| "Another app already uses those keys.")?; if let Some(o) = old.filter(|o| *o != new) { let _ = g.unregister(o); } keep(&app, "keys", json!(keys))
}
/// At the start. False when somebody else has the keys, and then settings shows it.
pub fn wake(app: &AppHandle) -> bool { let keys = kept(app)["keys"].as_str().unwrap_or(KEYS).to_string(); keys.parse::<Shortcut>().is_ok_and(|k| app.global_shortcut().on_shortcut(k, |app, _, e| if e.state() == ShortcutState::Pressed { toggle(app) }).is_ok()) }
#[tauri::command]
pub fn dock_open(app: AppHandle) { toggle(&app) }

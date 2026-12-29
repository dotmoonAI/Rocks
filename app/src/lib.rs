//! The app: a window around the page in ui, and the engine behind it.
use rocks_engine::{Engine, Say};
use serde_json::{json, Value};
use std::sync::Arc;
use tauri::{ipc::Channel, Manager, State};
use tauri_plugin_opener::OpenerExt;

type Rocks<'a> = State<'a, Arc<Engine>>;

/// Everything the page needs to start: who you are, and all your Rocks.
#[tauri::command]
fn start(rocks: Rocks) -> Value { json!({ "me": rocks.me(), "all": rocks.load() }) }
#[tauri::command]
fn save(rocks: Rocks, all: Value) -> Result<(), String> { rocks.save(&all) }

#[tauri::command]
async fn sign_in(app: tauri::AppHandle, rocks: Rocks<'_>, how: String, email: String) -> Result<Value, String> {
    rocks.sign_in(&how, &email, |link| app.opener().open_url(link, None::<&str>).map_err(|_| "No browser opened.".into())).await
}
#[tauri::command]
fn never_mind(rocks: Rocks) { rocks.never_mind() }
#[tauri::command]
async fn sign_out(rocks: Rocks<'_>) -> Result<(), String> { rocks.sign_out().await; Ok(()) }

/// Opens his line while you type, so he answers at once.
#[tauri::command]
async fn warm(rocks: Rocks<'_>, id: String, wish: Value) -> Result<(), String> { rocks.warm(&id, &wish).await }
#[tauri::command]
async fn turn(rocks: Rocks<'_>, id: String, wish: Value, text: String, voice: Vec<String>, picture: String, tell: Channel<Value>) -> Result<(), String> {
    rocks.turn(&id, &wish, Say { text, voice, picture, result: None }, |act| { let _ = tell.send(act); }).await
}
/// Tells him how it went with the Rock he called.
#[tauri::command]
async fn called(rocks: Rocks<'_>, id: String, wish: Value, call: String, said: String) -> Result<(), String> {
    rocks.turn(&id, &wish, Say { result: Some((call, said)), ..Default::default() }, |_| {}).await
}
#[tauri::command]
fn stop(rocks: Rocks, id: String) { rocks.stop(&id) }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| { let folder = app.path().app_data_dir()?;
            // The tests build it against a pretend server. The app we ship only knows the real one.
            app.manage(Arc::new(match option_env!("ROCKS_TEST_SERVER") { Some(at) if cfg!(debug_assertions) => Engine::at(at, folder, 53682), _ => Engine::new(folder) })); Ok(()) })
        .invoke_handler(tauri::generate_handler![start, save, sign_in, never_mind, sign_out, warm, turn, called, stop])
        .run(tauri::generate_context!())
        .expect("Rocks could not start");
}

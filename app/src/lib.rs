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

/// Wakes the server while you type, so he answers at once.
#[tauri::command]
async fn warm(rocks: Rocks<'_>) -> Result<(), String> { rocks.warm().await }
#[tauri::command]
async fn turn(rocks: Rocks<'_>, id: String, wish: Value, text: String, voice: Vec<String>, picture: String, tell: Channel<Value>) -> Result<(), String> {
    rocks.turn(&id, &wish, Say { text, voice, picture }, |act| { let _ = tell.send(act); }).await
}
/// A job for the hands in Rocky Browser. The page does every move and answers with `did`.
#[tauri::command]
async fn hands(rocks: Rocks<'_>, id: String, wish: Value, job: String, page: String, picture: Option<String>, tell: Channel<Value>) -> Result<(), String> {
    rocks.hands(&id, &wish, &job, &page, &picture.unwrap_or_default(), |act| { let _ = tell.send(act); }).await
}
#[tauri::command]
fn did(rocks: Rocks, id: String, call: String, how: String, page: String, picture: Option<String>) { rocks.did(&id, call, how, page, picture.unwrap_or_default()) }
#[tauri::command]
fn see(rocks: Rocks, id: String, picture: String) { rocks.see(&id, picture) }
#[tauri::command]
fn stop(rocks: Rocks, id: String) { rocks.stop(&id) }

/// Your own brain. The page can put a key in, but never gets one out.
#[tauri::command]
fn mine(rocks: Rocks) -> Value { rocks.mine() }
#[tauri::command]
async fn usage(rocks: Rocks<'_>) -> Result<Value, String> { rocks.usage().await }
#[tauri::command]
async fn join(rocks: Rocks<'_>, lang: String, friend: String) -> Result<Value, String> { rocks.join(&lang, &friend).await }
/// The weather at a rounded place.
#[tauri::command]
async fn sky(rocks: Rocks<'_>, lat: f64, lon: f64) -> Result<Value, String> { rocks.sky(lat, lon).await }
#[tauri::command]
async fn find(rocks: Rocks<'_>, at: String, key: String) -> Result<Value, String> { rocks.find(&at, &key).await }
#[tauri::command]
fn choose(rocks: Rocks, own: Value) -> Result<Value, String> { rocks.choose(&own) }

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| { let folder = app.path().app_data_dir()?;
            // The tests build it against a pretend server. The app we ship only knows the real one.
            app.manage(Arc::new(match option_env!("ROCKS_TEST_SERVER") { Some(at) if cfg!(debug_assertions) => Engine::at(at, folder, 53682), _ => Engine::new(folder) })); Ok(()) })
        .invoke_handler(tauri::generate_handler![start, save, sign_in, never_mind, sign_out, warm, turn, hands, did, see, stop, mine, usage, join, sky, find, choose])
        .run(tauri::generate_context!())
        .expect("Rocks could not start");
}

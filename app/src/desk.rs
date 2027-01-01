//! A Rock on your computer. Live says the next move, this decides if it may happen, shows it, does it, and tells how the screen looks after.
//! It is off until you turn it on. Your own mouse or keyboard takes over at once, Escape stops everything, and serious things wait for your yes.
use rocks_desk::{rules::{self, May, Place, Why}, words, Button, Desk, Front, Kind, Spot, Thing, You, GHOST, TAKEN};
use rocks_engine::Engine;
use serde_json::{json, Value};
use std::{collections::HashSet, path::PathBuf, sync::{atomic::{AtomicBool, AtomicU64, Ordering::SeqCst}, Arc, Mutex, OnceLock}, time::{Duration, Instant}};
use tauri::{ipc::Channel, AppHandle, Emitter, Manager, State, WebviewUrl, WebviewWindowBuilder};
use tokio::sync::{oneshot, Notify};

const ID: &str = "desk";
const NO: &str = "The person said no. Do it without that, or call done and say what is left.";
/// After your yes. Some apps show nothing when a mail goes out, and then he would press again.
const ONCE: &str = "The person said yes, and it was pressed once. Pressing it again would do it a second time, so only do that when the screen clearly shows that it failed.";
const BUSY: &str = "Another Rock is on your computer right now.";

#[derive(Default)]
pub struct Work {
    /// Let go of everything, now. The hands look at it between every two keys.
    hold: Arc<AtomicBool>,
    /// You have the mouse.
    yours: AtomicBool, asking: AtomicBool, running: AtomicBool, stopped: AtomicBool,
    /// You did something in between, so what he knows about the screen is old.
    touched: AtomicBool,
    back: Notify, answer: Mutex<Option<oneshot::Sender<bool>>>, calm: Mutex<Option<Instant>>, watching: OnceLock<Result<(), String>>, turn: AtomicU64,
    /// Where the isle is, so clicks land on it and nowhere else.
    isle: Mutex<Option<Spot>>,
    /// Its buttons, once they stand still. A press on one counts here too, so Stop and your yes never wait for a web page.
    hits: Mutex<Vec<(String, Spot)>>,
}
type Its<'a> = State<'a, Arc<Work>>;

fn file(app: &AppHandle) -> Option<PathBuf> { app.path().app_data_dir().ok().map(|d| d.join("desk.json")) }
pub fn kept(app: &AppHandle) -> Value { file(app).and_then(|f| std::fs::read(f).ok()).and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_else(|| json!({})) }
pub fn keep(app: &AppHandle, k: &str, v: Value) -> Result<(), String> { let mut all = kept(app); all[k] = v; let f = file(app).ok_or("I could not save that.")?; let _ = f.parent().map(std::fs::create_dir_all); std::fs::write(f, all.to_string()).map_err(|_| "I could not save that.".into()) }

/// Whether they may use this computer. Only you turn it on, here: he cannot touch our own windows.
#[tauri::command]
pub fn desk_state(app: AppHandle) -> Value { let k = kept(&app); json!({ "can": true, "on": k["on"] == true, "edge": k["edge"].as_str().unwrap_or("right"), "keys": k["keys"].as_str().unwrap_or(crate::dock::KEYS) }) }
#[tauri::command]
pub fn desk_allow(app: AppHandle, work: Its, on: bool) -> Result<(), String> { if !on { halt(&app, &work); } keep(&app, "on", json!(on)) }
/// Your yes or no to what he asked.
#[tauri::command]
pub fn desk_answer(work: Its, yes: bool) { answer(&work, yes) }
fn answer(work: &Work, yes: bool) { if let Some(a) = work.answer.lock().unwrap().take() { let _ = a.send(yes); } }
/// He may go on.
#[tauri::command]
pub fn desk_back(app: AppHandle, work: Its) { back(&app, &work) }
fn back(app: &AppHandle, work: &Work) { if work.yours.swap(false, SeqCst) { *work.calm.lock().unwrap() = Some(Instant::now() + Duration::from_millis(600)); work.hold.store(false, SeqCst); show(app, json!({ "back": true })); work.back.notify_waiters(); } }
#[tauri::command]
pub fn desk_stop(app: AppHandle, work: Its) { halt(&app, &work) }
/// The isle has moved or changed size: the part of it that takes clicks goes with it.
#[tauri::command]
pub fn desk_isle(app: AppHandle, work: Its, x: f64, y: f64, w: f64, h: f64, on: bool) {
    let Some(win) = app.get_webview_window("isle") else { return }; let k = win.scale_factor().unwrap_or(1.); *work.isle.lock().unwrap() = on.then_some(Spot { x: (x * k) as i32, y: (y * k) as i32, w: (w * k) as i32, h: (h * k) as i32 });
    if on { let _ = win.set_size(tauri::LogicalSize::new(w, h)); let _ = win.set_position(tauri::LogicalPosition::new(x, y)); let _ = win.show(); } else { let _ = win.hide(); if let Some(g) = app.get_webview_window("ghost") { let _ = g.hide(); } crate::dock::home(&app); }
}
#[tauri::command]
pub fn desk_hits(app: AppHandle, work: Its, hits: Vec<(String, f64, f64, f64, f64)>) { let k = app.get_webview_window("ghost").and_then(|w| w.scale_factor().ok()).unwrap_or(1.); let n = |v: f64| (v * k) as i32; *work.hits.lock().unwrap() = hits.into_iter().map(|(b, x, y, w, h)| (b, Spot { x: n(x), y: n(y), w: n(w), h: n(h) })).collect(); }
/// Pressed after he is done: back to the chat.
#[tauri::command]
pub fn desk_home(app: AppHandle) { if let Some(m) = app.get_webview_window("main") { let _ = m.unminimize(); let _ = m.show(); let _ = m.set_focus(); } }

fn show(app: &AppHandle, v: Value) { if v.get("start").is_some() { let _ = app.emit_to("dock", "desk", &v); } let _ = app.emit_to("ghost", "desk", &v); let _ = app.emit_to("isle", "desk", v); }
fn halt(app: &AppHandle, work: &Work) {
    if !work.running.load(SeqCst) { return } work.stopped.store(true, SeqCst); work.hold.store(true, SeqCst); if let Some(a) = work.answer.lock().unwrap().take() { let _ = a.send(false); }
    work.yours.store(false, SeqCst); work.back.notify_waiters(); app.state::<Arc<Engine>>().stop(ID); show(app, json!({ "end": "stopped" }));
}
/// Your own hands. He lets go before he knows why.
fn felt(app: &AppHandle, work: &Work, you: You) {
    if !work.running.load(SeqCst) { return } if you == You::Stop { return halt(app, work) }
    if let You::Pressed(x, y) = you { if work.isle.lock().unwrap().is_some_and(|i| i.has(x, y)) { let hit = work.hits.lock().unwrap().iter().find(|h| h.1.has(x, y)).map(|h| h.0.clone()); return match hit.as_deref() { Some("stop") => halt(app, work), Some(b) if work.asking.load(SeqCst) => answer(work, b == "yes"), Some("yes") => back(app, work), _ => {} } } } if work.asking.load(SeqCst) || work.yours.load(SeqCst) { return }
    if you == You::Moved && work.calm.lock().unwrap().is_some_and(|t| t > Instant::now()) { return }
    work.hold.store(true, SeqCst); work.yours.store(true, SeqCst); work.touched.store(true, SeqCst); show(app, json!({ "yours": true }));
    // His eyes go with your mouse while he waits.
    let (app, turn) = (app.clone(), work.turn.load(SeqCst)); std::thread::spawn(move || { let work = app.state::<Arc<Work>>(); let Ok(d) = Desk::open(Arc::default()) else { return }; while work.yours.load(SeqCst) && work.running.load(SeqCst) && work.turn.load(SeqCst) == turn { let (x, y) = d.pointer(); let _ = app.emit_to("ghost", "desk", json!({ "you": [x, y] })); std::thread::sleep(Duration::from_millis(40)); } });
}

/// Nothing that takes pictures of your screen gets him in them, except our own test.
fn camera() -> bool { cfg!(debug_assertions) && std::env::var_os("ROCKS_CAMERA").is_some() }
/// The two windows on top: he is drawn in one that clicks fall through, and the other one is only the buttons of the isle.
fn stage(app: &AppHandle) -> Result<(), String> {
    let bad = |_| "I could not draw on your screen.".to_string(); let m = app.primary_monitor().map_err(bad)?.ok_or("I found no screen.")?; let k = m.scale_factor(); let (at, size) = (m.position().to_logical::<f64>(k), m.size().to_logical::<f64>(k));
    if app.get_webview_window("ghost").is_none() {
        WebviewWindowBuilder::new(app, "ghost", WebviewUrl::App("ghost.html".into())).title(GHOST).position(at.x, at.y).inner_size(size.width, size.height).transparent(true).decorations(false).shadow(false).resizable(false).always_on_top(true).skip_taskbar(true).focused(false).focusable(false).content_protected(!camera()).visible(false).build().map_err(bad)?;
    }
    // GTK never makes a fixed window smaller than 200 by 200, so on Linux it may change its size.
    if app.get_webview_window("isle").is_none() { WebviewWindowBuilder::new(app, "isle", WebviewUrl::App("ghost.html#isle".into())).title("Rocks isle").inner_size(200., 64.).transparent(true).decorations(false).shadow(false).resizable(cfg!(target_os = "linux")).always_on_top(true).skip_taskbar(true).focused(false).focusable(false).content_protected(!camera()).visible(false).build().map_err(bad)?; }
    #[cfg(target_os = "linux")] free(app)?;
    Ok(())
}

/// Window managers put a frame of their own around every window, and some forget that clicks fall through it. So these two stand outside of all that, and GTK itself keeps the ghost open for clicks.
#[cfg(target_os = "linux")]
fn free(app: &AppHandle) -> Result<(), String> {
    let (a, (say, hear)) = (app.clone(), std::sync::mpsc::channel()); let _ = app.run_on_main_thread(move || { use gtk::prelude::*; for n in ["ghost", "isle"] { if let Some(w) = a.get_webview_window(n).and_then(|w| w.gtk_window().ok()) { if !w.is_visible() { w.realize(); if let Some(g) = w.window() { g.set_override_redirect(true) } } if n == "ghost" { w.input_shape_combine_region(Some(&gtk::cairo::Region::create())) } } } let _ = say.send(()); });
    hear.recv_timeout(Duration::from_secs(3)).map_err(|_| "I could not draw on your screen.".into())
}

/// One job on this computer. `look` is how he looks, `lines` is what the isle says, in your language.
#[tauri::command]
pub async fn desk_job(app: AppHandle, engine: State<'_, Arc<Engine>>, work: Its<'_>, wish: Value, job: String, look: Value, lines: Value, tell: Channel<Value>) -> Result<String, String> {
    if kept(&app)["on"] != true { return Err("off".into()) } if work.running.swap(true, SeqCst) { return Err(BUSY.into()) }
    let work = work.inner().clone(); let done = go(&app, engine.inner().clone(), work.clone(), wish, job, look, lines, tell).await;
    work.running.store(false, SeqCst); work.hold.store(true, SeqCst); work.asking.store(false, SeqCst); work.yours.store(false, SeqCst); let stopped = work.stopped.load(SeqCst);
    show(&app, match &done { Ok(t) => json!({ "end": "done", "text": t }), Err(_) if stopped => json!({ "end": "stopped" }), Err(e) => json!({ "end": "stuck", "text": e }) }); if stopped { Err("stopped".into()) } else { done }
}

#[allow(clippy::too_many_arguments)]
async fn go(app: &AppHandle, engine: Arc<Engine>, work: Arc<Work>, wish: Value, job: String, mut look: Value, lines: Value, tell: Channel<Value>) -> Result<String, String> {
    for b in [&work.stopped, &work.hold, &work.yours, &work.asking, &work.touched] { b.store(false, SeqCst) } work.turn.fetch_add(1, SeqCst);
    let desk = Arc::new(Desk::open(work.hold.clone())?);
    // Without this he could not notice you, and then he does not start.
    { let a = app.clone(); work.watching.get_or_init(|| Desk::watch(move |y| felt(&a, &a.state::<Arc<Work>>(), y))).clone().map_err(|_| "I cannot tell your mouse from his here, so he stays off it.")?; }
    stage(app)?; if let Some(s) = crate::dock::seat(app, look["id"].as_str().unwrap_or_default()) { look["from"] = json!(s) } if let Some(m) = app.get_webview_window("main") { let _ = m.minimize(); } // On Linux a window has to be there before clicks can fall through it.
    if let Some(g) = app.get_webview_window("ghost") { g.show().and_then(|_| g.set_ignore_cursor_events(true)).map_err(|_| "I could not draw on your screen.")?; }
    let at = Arc::new(Mutex::new(Seen::default())); let hands = Arc::new(Hands { app: app.clone(), desk, work: work.clone(), at, may: Default::default(), typed: Default::default(), copied: Default::default(), agreed: Default::default(), tell, sites: Default::default() });
    // The page needs a moment the first time.
    for _ in 0..40 { show(app, json!({ "start": { "job": job.chars().take(200).collect::<String>(), "look": look, "lines": lines, "edge": kept(app)["edge"], "size": hands.desk.size() } })); if work.isle.lock().unwrap().is_some() { break } tokio::time::sleep(Duration::from_millis(100)).await }
    let ours = hands.ours(); hands.with(move |d| d.aside(&ours)).await; tokio::time::sleep(Duration::from_millis(700)).await; *work.calm.lock().unwrap() = Some(Instant::now() + Duration::from_millis(400));
    let (page, picture) = hands.look("").await; let (say, mut moves) = tokio::sync::mpsc::unbounded_channel::<Value>(); let end = Arc::new(Mutex::new(String::new()));
    let doing = async { let mut owed: Vec<String> = vec![]; while let Some(a) = moves.recv().await {
        let (hand, args) = (a["hand"].as_str().unwrap_or_default().to_string(), a["args"].clone()); let mut how = hands.step(&hand, &args).await; if work.stopped.load(SeqCst) { break }
        // What he wanted to write and could not, he hears about until it is there. Otherwise he says it is done when it is not.
        if hand == "write" { let t = args["text"].as_str().unwrap_or_default().chars().take(80).collect::<String>(); owed.retain(|o| *o != t); if !how.is_empty() { owed.push(t) } } else if !owed.is_empty() { how = format!("{how} Still not written: {}.", owed.iter().map(|o| format!("“{o}”")).collect::<Vec<_>>().join(", ")).trim().into() }
        let (page, picture) = hands.look(&hand).await; if work.stopped.load(SeqCst) { break } engine.did(ID, a["id"].as_str().unwrap_or_default().into(), how, page, picture);
    } std::future::pending::<()>().await };
    // He watches while he works, like a film: a new picture every second, when something moved.
    let watching = async { let mut last = 0; loop { tokio::time::sleep(Duration::from_millis(1000)).await; if work.yours.load(SeqCst) || work.asking.load(SeqCst) { continue } if let Some((p, m)) = hands.picture().await { if m != last { last = m; engine.see(ID, p) } } } };
    let e2 = end.clone(); let live = engine.hands(ID, &wish, &job, &page, &picture, |a| { if let Some(d) = a["done"].as_str() { *e2.lock().unwrap() = d.into() } else { let _ = say.send(a); } });
    tokio::select! { r = live => r?, _ = doing => {}, _ = watching => {} } let text = end.lock().unwrap().clone(); Ok(text)
}

/// The screen as he last heard about it. His numbers are only good for this one.
#[derive(Default)]
struct Seen { front: Front, things: Vec<Thing>, before: String }
struct Hands { app: AppHandle, desk: Arc<Desk>, work: Arc<Work>, at: Arc<Mutex<Seen>>, may: Mutex<HashSet<(Why, String)>>, typed: Mutex<String>, copied: AtomicBool, agreed: AtomicBool, tell: Channel<Value>, sites: Mutex<HashSet<String>> }

impl Hands {
    /// The computer answers slowly now and then, so it never gets asked where everything else waits.
    async fn with<T: Send + 'static>(&self, f: impl FnOnce(&Desk) -> T + Send + 'static) -> T { let d = self.desk.clone(); tauri::async_runtime::spawn_blocking(move || f(&d)).await.expect("the screen") }
    fn free(&self) -> bool { !self.work.yours.load(SeqCst) && !self.work.stopped.load(SeqCst) }
    fn ours(&self) -> Vec<u32> { vec![std::process::id()] }
    fn doing(&self, state: &str, what: &str, on: &str, spot: Option<Spot>, tip: Option<(i32, i32)>) { show(&self.app, json!({ "be": state, "say": what, "on": on.chars().take(40).collect::<String>(), "box": spot.map(|b| [b.x, b.y, b.w, b.h]), "tip": tip.map(|t| [t.0, t.1]) })) }

    /// Asks you, in the isle, and waits as long as it takes. True is your own press of the button.
    async fn ask(&self, why: Why, about: &str, app: &str) -> bool {
        let once = matches!(why, Why::Blind | Why::Place); let key = (why, app.to_string()); if once && self.may.lock().unwrap().contains(&key) { return true }
        let (say, hear) = oneshot::channel(); *self.work.answer.lock().unwrap() = Some(say); self.work.asking.store(true, SeqCst); let why2 = format!("{why:?}").to_lowercase();
        show(&self.app, json!({ "ask": why2, "on": about, "app": app })); let _ = self.tell.send(json!({ "ask": why2, "on": about, "app": app }));
        let yes = hear.await.unwrap_or(false); *self.work.calm.lock().unwrap() = Some(Instant::now() + Duration::from_millis(700)); self.work.asking.store(false, SeqCst); show(&self.app, json!({ "told": yes })); let _ = self.tell.send(json!({ "told": yes })); if yes && once { self.may.lock().unwrap().insert(key); } yes
    }
    async fn waits(&self) { loop { let n = self.work.back.notified(); tokio::pin!(n); n.as_mut().enable(); if !self.work.yours.load(SeqCst) { return } n.await } }

    /// What goes out: only the window in front, and nothing of what is yours. Everything else is grey before the picture is packed.
    async fn picture(&self) -> Option<(String, u64)> {
        let (seen, front, blind) = { let s = self.at.lock().unwrap(); (s.things.clone(), s.front.clone(), self.may.lock().unwrap().contains(&(Why::Blind, s.front.app.clone()))) }; let ours = self.ours();
        let shown = self.with(move |d| {
            let now = d.front(); let p = rules::place(&now, &ours); if matches!(p, Place::Ours | Place::Vault) || now.app != front.app || now.pid != front.pid { return None } if !blind && !seen.iter().any(|t| t.kind.touchable()) { return None }
            let mut s = d.grab().ok()?; let (w, h) = d.size(); let f = now.at.both(&Spot { x: 0, y: 0, w, h }); if f.empty() { return None }
            // Fields may have moved since he heard about them, so it looks again, in the picture's own moment.
            let mut mine: Vec<Spot> = d.things().into_iter().chain(seen).filter(|t| t.secret).map(|t| t.at).collect(); if now.app != "desktop" { mine.extend([Spot { x: 0, y: 0, w, h: f.y }, Spot { x: 0, y: f.y + f.h, w, h: h - f.y - f.h }, Spot { x: 0, y: f.y, w: f.x, h: f.h }, Spot { x: f.x + f.w, y: f.y, w: w - f.x - f.w, h: f.h }].map(|s| Spot { x: s.x + 3, y: s.y + 3, w: s.w - 6, h: s.h - 6 }).into_iter().filter(|s| !s.empty())) } else { mine.extend(d.windows().into_iter().filter(|x| x.title != GHOST).map(|x| x.at)) }
            s.veil(&mine); let s = s.small(1280); Some((s.jpeg(), s.mark()))
        }).await?; if self.free() { Some(shown) } else { None }
    }

    /// The screen once it stops changing, in words and as a picture.
    async fn look(&self, after: &str) -> (String, String) {
        self.waits().await; if self.work.stopped.load(SeqCst) { return Default::default() } if !after.is_empty() { tokio::time::sleep(Duration::from_millis(260)).await } let ours = self.ours();
        let mut old: Option<(Front, Vec<Thing>)> = None; for i in 0..6 { let now = self.with(|d| (d.front(), d.things())).await; let same = old.as_ref() == Some(&now); old = Some(now); if same || i == 5 { break } tokio::time::sleep(Duration::from_millis(180)).await } let (front, things) = old.unwrap_or_default();
        let place = rules::place(&front, &ours); let size = self.desk.size(); let others = self.with(|d| d.windows()).await; let also: Vec<String> = others.iter().filter(|f| f.pid != front.pid && !ours.contains(&f.pid) && rules::place(f, &ours) != Place::Vault).take(9).map(|f| f.app.trim_end_matches(".exe").to_string()).collect::<HashSet<_>>().into_iter().collect();
        let mut text = match place { Place::Ours => "In front: Rocks itself. Open the app you need.\n".into(), Place::Vault => "In front: a place for passwords. It belongs to the person, so you see nothing of it. Open another app, or use ask.\n".into(), _ => words(&front, &things, size) }; if !also.is_empty() { text += &format!("Also open: {}\n", also.join(", ")) }
        let quiet = place == Place::Ours || place == Place::Vault || front.app == "desktop"; let mute = !things.iter().any(|t| t.kind.touchable());
        { let mut s = self.at.lock().unwrap(); if after.is_empty() || s.before.is_empty() { s.before = text.clone() } else { let was = std::mem::replace(&mut s.before, text.clone()); if was == text { text = format!("(nothing on the screen changed)\n{text}") } } s.front = front.clone(); s.things = if quiet && front.app != "desktop" { vec![] } else { things.clone() }; }
        if mute && !quiet && !self.ask(Why::Blind, "", front.app.trim_end_matches(".exe")).await { return (text + "You cannot see this app: it does not say which parts are private, and the person said no to a picture of it.", String::new()) } if mute && !quiet { self.may.lock().unwrap().insert((Why::Blind, front.app.clone())); }
        // What he reads now, for you to see.
        let mut read: Vec<[i32; 4]> = things.iter().filter(|t| !t.secret && t.at.h < 60 && t.at.w > 40 && t.name.len() > 2).map(|t| [t.at.x, t.at.y, t.at.w, t.at.h]).collect(); let n = (read.len() / 6).max(1); read = read.into_iter().step_by(n).take(6).collect(); show(&self.app, json!({ "be": "look", "say": "look", "on": front.app.trim_end_matches(".exe"), "read": read }));
        let picture = self.picture().await.map(|p| p.0).unwrap_or_default(); (text, picture)
    }

    /// The thing he means, where it is right now. Numbers get old quickly.
    async fn find(&self, n: &Value) -> Result<(Front, Thing), String> {
        let n = n.as_u64().unwrap_or(0) as usize; let (front, t) = { let s = self.at.lock().unwrap(); (s.front.clone(), s.things.get(n.wrapping_sub(1)).cloned()) }; let t = t.ok_or("That number is not on the screen. Use one from the newest list.")?;
        let (now, all) = self.with(|d| (d.front(), d.things())).await; let gone = "That is not on the screen any more. Look at the newest list."; if now.pid != front.pid { return Err(gone.into()) } let near = |o: &Thing| (o.at.x - t.at.x).abs() + (o.at.y - t.at.y).abs();
        let it = all.into_iter().filter(|o| o.kind == t.kind && o.name == t.name).min_by_key(near).ok_or(gone)?; if it.off { return Err("That one is switched off right now.".into()) } Ok((now, it))
    }
    /// What lies at a spot: whose window, and which thing in it.
    async fn at(&self, x: i32, y: i32) -> (Front, Option<Thing>, Vec<Thing>) {
        let ours = self.ours(); if self.work.isle.lock().unwrap().is_some_and(|i| i.has(x, y)) { return (Front { pid: ours[0], ..Default::default() }, None, vec![]) }
        self.with(move |d| { let (f, front) = (d.under(x, y), d.front()); let all = if f.pid == front.pid { d.things() } else { vec![] }; let it = all.iter().filter(|t| t.at.has(x, y) && t.kind.touchable()).min_by_key(|t| t.at.w as i64 * t.at.h as i64).cloned(); (f, it, all) }).await
    }
    fn around(all: &[Thing]) -> String { all.iter().filter(|t| !t.secret).map(|t| t.name.as_str()).collect::<Vec<_>>().join(" ") }
    /// Turns what the rules say into a yes or a reason. Nothing happens on the screen before this.
    async fn may(&self, m: May, f: &Front) -> Result<(), String> { match m { May::Go => Ok(()), May::No(why) => Err(why.into()), May::Ask(why, about) => if self.ask(why, &about, f.app.trim_end_matches(".exe")).await { if self.work.stopped.load(SeqCst) { Err(String::new()) } else { self.agreed.store(!matches!(why, Why::Blind | Why::Place | Why::Open), SeqCst); Ok(()) } } else { Err(NO.into()) } } }

    /// One move, from his wish to how it went. Empty means it worked.
    async fn step(&self, hand: &str, a: &Value) -> String {
        self.waits().await; if self.work.touched.swap(false, SeqCst) { return "The person used the computer in between, so nothing was done. Look at how it is now and go on from there.".into() }
        self.agreed.store(false, SeqCst); match self.act(hand, a).await { Ok(()) if self.agreed.load(SeqCst) && hand != "write" => ONCE.into(), Ok(()) => String::new(), Err(e) if e == TAKEN || self.work.yours.load(SeqCst) => { self.waits().await; self.work.touched.store(false, SeqCst); "The person took over in the middle of that. Look at how it is now and go on from there.".into() } Err(e) => e }
    }
    async fn act(&self, hand: &str, a: &Value) -> Result<(), String> {
        let (w, h) = self.desk.size(); let s = |k: &str| a[k].as_str().unwrap_or_default().trim().to_string(); let spot = |x: &str, y: &str| -> Result<(i32, i32), String> { let v = |k: &str| a[k].as_f64().filter(|v| (0. ..=1000.).contains(v)).ok_or("A spot goes from 0 to 1000."); Ok(((v(x)? / 1000. * (w - 1) as f64) as i32, (v(y)? / 1000. * (h - 1) as f64) as i32)) };
        let (button, times) = match a["how"].as_str() { Some("double") => (Button::Left, 2), Some("right") => (Button::Right, 1), _ => (Button::Left, 1) }; let ours = self.ours();
        match hand {
            "open" => {
                let what = s("what"); if what.starts_with("http") || (what.contains('.') && !what.contains(' ') && !what.ends_with(".exe") && !what.ends_with('.')) {
                    let url = if what.contains("://") { what } else { format!("https://{what}") }; if !rules::page(&url) { return Err("Only normal web pages that start with https.".into()) } let host = url[8..].split(['/', '?', '#']).next().unwrap_or_default().to_string(); self.doing("move", "open", &host, None, None); self.sites.lock().unwrap().insert(host);
                    self.with(move |d| d.visit(&url)).await?; self.pause(1500).await; return Ok(()) }
                // What is open already comes first, by the name he was told.
                let (name, mine) = (what.clone(), self.ours()); if let Some((w, f)) = self.with(move |d| d.opened(&name, &mine)).await { let called = f.app.trim_end_matches(".exe").to_string(); self.may(match rules::place(&f, &ours) { Place::Vault | Place::Ours => May::No(rules::NOT_HERE), _ => rules::open(&called, &f.app) }, &f).await?; self.doing("move", "open", &called, None, None); self.with(move |d| d.bring(w)).await?; self.pause(700).await; return Ok(()) }
                let name = what.clone(); let it = self.with(move |d| d.find(&name)).await.ok_or("There is no app called that here. Look at what is open, or try another name.")?; self.may(rules::open(&it.name, &it.app), &Front { app: it.name.clone(), ..Default::default() }).await?; self.doing("move", "open", &it.name, None, None);
                self.with(move |d| d.launch(&it)).await?; self.pause(1400).await; Ok(())
            }
            "tap" => {
                let (f, t) = self.find(&a["number"]).await?; let (x, y) = t.at.mid(); let (under, it, all) = self.at(x, y).await; let p = rules::place(&under, &ours); if under.pid != f.pid { return Err("Something else lies on top of that.".into()) }
                let it = it.filter(|i| i.name == t.name).unwrap_or_else(|| t.clone()); self.may(rules::tap(p, Some(&it), &s("what"), &Self::around(&all)), &under).await?; let t = self.again(t).await?; self.point("tap", &t.name, Some(t.at), t.at.mid()).await?; let (x, y) = t.at.mid(); self.with(move |d| d.tap(x, y, button, times)).await
            }
            "touch" => { let (x, y) = spot("x", "y")?; let (f, it, all) = self.at(x, y).await; let p = rules::place(&f, &ours); let may = rules::tap(p, it.as_ref(), &s("what"), &Self::around(&all)); self.seen_only(&f)?; self.may(may, &f).await?; self.point("tap", it.as_ref().map_or("", |t| &t.name), it.as_ref().map(|t| t.at), (x, y)).await?; self.still(x, y, &it).await?; self.with(move |d| d.tap(x, y, button, times)).await }
            "drag" => { let (p, q) = (spot("x", "y")?, spot("to_x", "to_y")?); let ((f, i, _), (g, j, _)) = (self.at(p.0, p.1).await, self.at(q.0, q.1).await); self.seen_only(&f)?; self.may(rules::drag(rules::place(&f, &ours), i.as_ref(), j.as_ref(), &s("what")), &f).await?; self.may(match rules::place(&g, &ours) { Place::Ours | Place::Vault => May::No(rules::NOT_HERE), _ => May::Go }, &g).await?; self.point("drag", "", i.map(|t| t.at), p).await?; self.doing("drag", "drag", "", None, Some(q)); self.with(move |d| d.drag(p, q)).await }
            "write" => {
                let (f, t) = self.find(&a["number"]).await?; if !t.kind.writable() && t.kind != Kind::Choice { return Err("That is not something to write in.".into()) } let text = s("text"); let p = rules::place(&f, &ours); self.may(rules::write(p, Some(&t), &text), &f).await?; let t = self.again(t).await?; let (x, y) = t.at.mid(); let y = if t.at.h > 90 { t.at.y + 26 } else { y }; let (under, ..) = self.at(x, y).await; if under.pid != f.pid { return Err("Something else lies on top of that.".into()) }
                self.point("tap", &t.name, Some(t.at), (x, y)).await?; self.doing("type", "write", "", Some(t.at), Some((x, y))); let add = a["add"] == true || p == Place::Terminal; *self.typed.lock().unwrap() = text.clone(); let each = Duration::from_millis(if text.len() > 400 { 2 } else { 14 });
                self.with(move |d| { d.tap(x, y, Button::Left, 1)?; std::thread::sleep(Duration::from_millis(120)); if add { d.key(if p == Place::Terminal { "end" } else { "ctrl+end" })? } else { d.key("ctrl+a")?; std::thread::sleep(Duration::from_millis(30)); if text.is_empty() { return d.key("backspace") } } d.text(&text, each) }).await
            }
            "key" => {
                let combo = s("keys"); let (f, all) = self.with(|d| (d.front(), d.things())).await; let focus = all.iter().find(|t| t.focused && t.kind.touchable()).cloned(); let p = rules::place(&f, &ours); let typed = self.typed.lock().unwrap().clone(); self.may(rules::key(p, &combo, focus.as_ref(), &typed, self.copied.load(SeqCst), &Self::around(&all)), &f).await?;
                if self.with(|d| d.front()).await.pid != f.pid { return Err("Another window came to the front. Nothing was pressed.".into()) } let low = combo.to_lowercase().replace(' ', ""); if low == "ctrl+c" { self.copied.store(true, SeqCst) } if low == "enter" { self.typed.lock().unwrap().clear() }
                self.doing("tap", "key", &combo, focus.as_ref().map(|t| t.at), focus.map(|t| t.at.mid())); self.pause(260).await; self.with(move |d| d.key(&combo)).await
            }
            "scroll" => { let f = self.with(|d| d.front()).await; let (x, y) = if a["x"].is_null() { f.at.both(&Spot { x: 0, y: 0, w, h }).mid() } else { spot("x", "y")? }; let (under, ..) = self.at(x, y).await; if matches!(rules::place(&under, &ours), Place::Ours | Place::Vault) { return Err(rules::NOT_HERE.into()) } let down = s("way") != "up"; self.doing("look", "scroll", "", None, Some((x, y))); self.pause(240).await; self.with(move |d| d.scroll(x, y, down)).await }
            "wait" => { self.doing("think", "wait", "", None, None); self.pause((a["seconds"].as_f64().unwrap_or(2.).clamp(1., 8.) * 1000.) as u64).await; Ok(()) }
            "ask" => { let why = s("why").chars().take(160).collect::<String>(); let _ = self.tell.send(json!({ "need": why })); self.work.hold.store(true, SeqCst); self.work.yours.store(true, SeqCst); show(&self.app, json!({ "need": why })); self.waits().await; let _ = self.tell.send(json!({ "told": true })); self.work.touched.store(false, SeqCst); Err("The person had the computer and gave it back. Look at how it is now.".into()) }
            _ => Err("There is no such move.".into()),
        }
    }
    /// He only touches what he can see, and he sees the window in front.
    fn seen_only(&self, f: &Front) -> Result<(), String> { let s = self.at.lock().unwrap(); if f.pid == s.front.pid || rules::place(f, &self.ours()) == Place::Ours { Ok(()) } else { Err("That is another window. Open it first, then you can see it.".into()) } }
    /// You may have taken your time to answer. Is it still there, and still the same?
    async fn again(&self, t: Thing) -> Result<Thing, String> { self.with(move |d| d.things().into_iter().filter(|o| o.kind == t.kind && o.name == t.name).min_by_key(|o| (o.at.x - t.at.x).abs() + (o.at.y - t.at.y).abs())).await.filter(|t| !t.off).ok_or("The screen changed before that could happen. Look again.".into()) }
    async fn still(&self, x: i32, y: i32, was: &Option<Thing>) -> Result<(), String> { let (_, now, _) = self.at(x, y).await; if now.as_ref().map(|t| (&t.name, t.kind)) == was.as_ref().map(|t| (&t.name, t.kind)) { Ok(()) } else { Err("The screen changed before that could happen. Look again.".into()) } }
    /// He looks at it, goes there and leans in. You see what he is about to press before he does.
    async fn point(&self, say: &str, on: &str, spot: Option<Spot>, tip: (i32, i32)) -> Result<(), String> { self.doing("move", say, on, spot, Some(tip)); self.pause(620).await; if !self.free() { return Err(TAKEN.into()) } show(&self.app, json!({ "tap": true })); Ok(()) }
    async fn pause(&self, ms: u64) { let late = Instant::now() + Duration::from_millis(ms); while Instant::now() < late && self.free() { tokio::time::sleep(Duration::from_millis(20)).await } }
}

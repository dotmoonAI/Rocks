//! The Rocks engine. The app draws, this does the rest: who you are, the line to the brain, voices, and saved chats.
mod brain;
mod door;
mod due;
mod line;
mod own;
mod sky;
pub use brain::{Act, Say};

use serde_json::{json, Value};
use std::{collections::HashMap, path::{Path, PathBuf}, sync::{Arc, Mutex as Quick}, time::{Duration, Instant}};
use tokio::sync::{Mutex, Notify};

pub const OFFLINE: &str = "offline";
pub const SIGNED_OUT: &str = "signed out";
pub const STOPPED: &str = "stopped";
/// Both are public by design: Row Level Security protects the data, and every key stays on the server.
pub const SERVER: &str = "https://fylqlenmittrkeksbmyw.supabase.co";
const KEY: &str = "sb_publishable_Y5QWrq6JsFb824tDzddhzQ_rqTtEWPU";

struct Session { access: String, refresh: String, until: Instant }

pub struct Engine {
    http: reqwest::Client,
    /// For your own keys: it never follows a redirect, so a key cannot end up somewhere else.
    plain: reqwest::Client,
    weather: String,
    google: String,
    own: Quick<Option<Value>>,
    server: String,
    folder: PathBuf,
    port: u16,
    session: Mutex<Option<Session>>,
    waiting: Quick<Arc<Notify>>,
    lines: Quick<HashMap<String, Arc<line::Slot>>>,
    /// Steps of the chain that failed, and when. They get a rest, so nobody waits for them twice.
    tired: Quick<HashMap<usize, Instant>>,
    /// When the server was last awake.
    woken: Quick<Option<Instant>>,
}

impl Engine {
    pub fn new(folder: impl AsRef<Path>) -> Self { Self::at(SERVER, folder, 53682) }

    pub fn at(server: &str, folder: impl AsRef<Path>, port: u16) -> Self {
        let _ = std::fs::create_dir_all(&folder);
        let http = reqwest::Client::builder().connect_timeout(Duration::from_secs(8)).timeout(Duration::from_secs(20)).pool_idle_timeout(Duration::from_secs(90)).build().unwrap_or_default();
        let plain = reqwest::Client::builder().connect_timeout(Duration::from_secs(4)).redirect(reqwest::redirect::Policy::none()).pool_idle_timeout(Duration::from_secs(90)).build().unwrap_or_default();
        let google = if server == SERVER { "https://generativelanguage.googleapis.com" } else { server }.into();      // the tests have a pretend Google too
        let weather = if server == SERVER { "https://api.open-meteo.com" } else { server }.into();
        Self { http, plain, weather, google, own: Default::default(), server: server.into(), folder: folder.as_ref().into(), port, session: Default::default(), waiting: Default::default(), lines: Default::default(), tired: Default::default(), woken: Default::default() }
    }

    // ---------- saved chats, only on this device ----------

    pub fn load(&self) -> Value {
        ["rocks.json", "rocks.old.json"].iter().find_map(|n| serde_json::from_slice(&std::fs::read(self.folder.join(n)).ok()?).ok()).unwrap_or(Value::Null)
    }

    /// Written next to the old one and then swapped, so a dead battery can't eat the chats.
    pub fn save(&self, all: &Value) -> Result<(), String> {
        let (new, now, old) = (self.folder.join("rocks.new.json"), self.folder.join("rocks.json"), self.folder.join("rocks.old.json"));
        keep_private(&new, all.to_string().as_bytes()).map_err(|e| e.to_string())?;
        let _ = std::fs::rename(&now, &old);
        std::fs::rename(&new, &now).map_err(|e| e.to_string())
    }

    // ---------- who you are ----------

    /// Who was signed in last, without asking the server.
    pub fn me(&self) -> Option<Value> { self.kept().map(|k| k["user"].clone()) }
    fn kept(&self) -> Option<Value> { serde_json::from_slice(&std::fs::read(self.folder.join("session")).ok()?).ok() }

    async fn auth(&self, path: &str, body: Value) -> Result<Value, (u16, String)> {
        let sent = self.http.post(format!("{}/auth/v1/{path}", self.server)).header("apikey", KEY).json(&body).send().await.map_err(|_| (0, OFFLINE.to_string()))?;
        let (status, data) = (sent.status().as_u16(), sent.json::<Value>().await.unwrap_or_default());
        if status < 400 { return Ok(data) }
        Err((status, ["msg", "error_description", "message"].iter().find_map(|k| data[k].as_str()).unwrap_or("Sign-in failed.").into()))
    }

    fn keep(&self, slot: &mut Option<Session>, data: &Value) -> Result<Value, String> {
        let (Some(access), Some(refresh)) = (data["access_token"].as_str(), data["refresh_token"].as_str()) else { return Err("Sign-in failed.".into()) };
        let about = &data["user"]["user_metadata"];
        let name = ["full_name", "name", "user_name"].iter().find_map(|k| about[k].as_str().filter(|n| !n.trim().is_empty())).unwrap_or_default();
        let user = json!({ "name": name.split_whitespace().next().unwrap_or_default(), "email": data["user"]["email"] });
        let _ = keep_private(&self.folder.join("session"), json!({ "user": user, "refresh": refresh }).to_string().as_bytes());
        *slot = Some(Session { access: access.into(), refresh: refresh.into(), until: Instant::now() + Duration::from_secs(data["expires_in"].as_u64().unwrap_or(3600).saturating_sub(60)) });
        Ok(user)
    }

    /// A working pass for our own server. Only a refused one is thrown away: being offline must not sign anyone out.
    async fn token(&self) -> Result<String, String> {
        let mut slot = self.session.lock().await;
        if let Some(s) = slot.as_ref().filter(|s| s.until > Instant::now()) { return Ok(s.access.clone()) }
        let old = slot.as_ref().map(|s| s.refresh.clone()).or_else(|| self.kept()?["refresh"].as_str().map(Into::into)).ok_or(SIGNED_OUT)?;
        match self.auth("token?grant_type=refresh_token", json!({ "refresh_token": old })).await {
            Ok(data) => { self.keep(&mut slot, &data)?; slot.as_ref().map(|s| s.access.clone()).ok_or(SIGNED_OUT.into()) }
            Err((400 | 401 | 403, _)) => { *slot = None; let _ = std::fs::remove_file(self.folder.join("session")); Err(SIGNED_OUT.into()) }
            Err((_, why)) => Err(why),
        }
    }

    /// With Google or GitHub in the browser, or with a link by email. `open` opens the browser, and isn't called for email.
    pub async fn sign_in(&self, how: &str, email: &str, open: impl FnOnce(String) -> Result<(), String>) -> Result<Value, String> {
        let stop = Arc::new(Notify::new());
        std::mem::replace(&mut *self.waiting.lock().unwrap(), stop.clone()).notify_one();
        let listener = door::listen(self.port).await?;
        let (verifier, challenge) = door::secret()?;
        let back = format!("http%3A%2F%2F127.0.0.1%3A{}%2Fcallback", self.port);
        match how {
            "google" | "github" => open(format!("{}/auth/v1/authorize?provider={how}&redirect_to={back}&code_challenge={challenge}&code_challenge_method=s256", self.server))?,
            "email" if email.contains('@') => { self.auth(&format!("otp?redirect_to={back}"), json!({ "email": email.trim(), "create_user": true, "code_challenge": challenge, "code_challenge_method": "s256" })).await.map_err(|e| e.1)?; }
            _ => return Err("That is not an email.".into()),
        }
        let code = tokio::select! {
            code = door::wait(listener) => code?,
            _ = stop.notified() => return Err(STOPPED.into()),
            _ = tokio::time::sleep(Duration::from_secs(900)) => return Err("That took too long. Try again.".into()),
        };
        let data = self.auth("token?grant_type=pkce", json!({ "auth_code": code, "code_verifier": verifier })).await.map_err(|e| e.1)?;
        self.keep(&mut *self.session.lock().await, &data)
    }
    pub fn never_mind(&self) { self.waiting.lock().unwrap().notify_one(); }

    pub async fn sign_out(&self) {
        let _ = std::fs::remove_file(self.folder.join("session")); self.forget();
        self.lines.lock().unwrap().clear();
        if let Some(s) = self.session.lock().await.take() {
            let _ = self.http.post(format!("{}/auth/v1/logout?scope=local", self.server)).header("apikey", KEY).bearer_auth(s.access).send().await;
        }
    }
}

/// Writes a file only this user may read.
fn keep_private(file: &Path, bytes: &[u8]) -> std::io::Result<()> {
    let mut how = std::fs::OpenOptions::new();
    how.write(true).create(true).truncate(true);
    #[cfg(unix)]
    std::os::unix::fs::OpenOptionsExt::mode(&mut how, 0o600);
    let mut open = how.open(file)?;
    std::io::Write::write_all(&mut open, bytes)?;
    open.sync_all()
}

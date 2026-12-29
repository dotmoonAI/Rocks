//! Talking. The whole chat goes to our server with every message, the best brain that is awake answers, and nothing is kept there.
use crate::{line::Slot, Engine, OFFLINE, SIGNED_OUT, STOPPED};
use serde_json::{json, Value};
use std::time::{Duration, Instant};

/// What you send: words, a voice note (16 bit, 16 kHz, base64), or a picture (jpeg, base64).
#[derive(Clone, Default)]
pub struct Say { pub text: String, pub voice: Vec<String>, pub picture: String }
/// What happens, the moment it happens: heard, react, reply, choose, remember, soul, call, browse, bye, raw, sound, hand, done, end.
pub type Act = Value;

const FRESH: Duration = Duration::from_secs(45);
const TROUBLE: &str = "That did not work. Try again.";

impl Engine {
    async fn post(&self, body: &Value, wait: u64) -> Result<Value, String> {
        let sent = self.http.post(format!("{}/functions/v1/rocks", self.server)).bearer_auth(self.token().await?).timeout(Duration::from_secs(wait)).json(body).send().await.map_err(|e| if e.is_timeout() && !e.is_connect() { "That took too long. Try again." } else { OFFLINE })?;
        let (status, back) = (sent.status().as_u16(), sent.json::<Value>().await.map_err(|_| TROUBLE));
        match status { 200 => Ok(back?), 401 => Err(SIGNED_OUT.into()), _ => Err(back.ok().and_then(|b| b["error"].as_str().map(Into::into)).unwrap_or(TROUBLE.into())) }
    }

    /// Wakes the server while you type, so the first answer is as fast as the rest. Also how he finds out the wifi is back.
    pub async fn warm(&self) -> Result<(), String> {
        if self.woken.lock().unwrap().is_some_and(|t| t.elapsed() < FRESH) { return Ok(()) }
        self.post(&json!({ "warm": true }), 10).await?; *self.woken.lock().unwrap() = Some(Instant::now()); Ok(())
    }

    /// How much of today is used up, for the bar in settings.
    pub async fn usage(&self) -> Result<Value, String> { self.post(&json!({ "usage": true }), 10).await }

    /// The first time in: your language, and the code of the friend who sent you.
    pub async fn join(&self, lang: &str, friend: &str) -> Result<Value, String> { self.post(&json!({ "join": { "lang": lang, "friend": friend } }), 15).await }

    /// One turn: you say something, he does something. `tell` hears about it as it happens.
    pub async fn turn(&self, id: &str, wish: &Value, say: Say, tell: impl Fn(Act)) -> Result<(), String> {
        let slot = self.slot(id); let stop = slot.stop.notified(); tokio::pin!(stop); stop.as_mut().enable();
        tokio::select! { done = async { if wish["read"] == true { self.read(&slot, wish, &say.text, &tell).await } else { self.think(&slot, wish, say, &tell).await } } => done, _ = stop => Err(STOPPED.into()) }
    }

    async fn think(&self, slot: &Slot, wish: &Value, mut say: Say, tell: &impl Fn(Act)) -> Result<(), String> {
        if !say.voice.is_empty() {
            let words = self.listen(slot, &say.voice).await?; if words.is_empty() { return Err("I didn't hear anything. Try again?".into()) }
            tell(json!({ "heard": words })); say.text = words;
        }
        // Your own brain. The page already wrote everything down for it, and reads the answer itself.
        if wish["messages"].is_array() {
            let mut messages = wish["messages"].clone(); let last = messages.as_array_mut().and_then(|m| m.last_mut()).ok_or(TROUBLE)?;
            if let Some(t) = last["content"].as_str() { last["content"] = json!(t.replacen("{{heard}}", &say.text, 1)); }
            tell(json!({ "raw": self.mind(&messages).await? })); return Ok(())
        }
        let mut talk = wish.clone(); talk["text"] = json!(say.text);
        if !say.picture.is_empty() { talk["picture"] = json!(say.picture); }
        let back = self.post(&json!({ "talk": talk }), 60).await; if back.as_ref().is_err_and(|e| e == OFFLINE) { *self.woken.lock().unwrap() = None; }
        for act in back?["acts"].as_array().ok_or(TROUBLE)? { tell(act.clone()); } Ok(())
    }
}

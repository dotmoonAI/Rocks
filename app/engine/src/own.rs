//! Your own brain: a key you pay for yourself, or a model on your own computer. Then the chat goes straight there and never touches our server.
//! Also your own Google key, for the voice, the ears and the hands. Keys stay on this device, are never shown again, and only go to the address they belong to.
use crate::{keep_private, Engine, OFFLINE};
use serde_json::{json, Value};
use std::{net::IpAddr, time::Duration};

const NOBODY: &str = "I can't reach your computer. Is it on, on the same wifi, and is the model app open to the network?";
fn text(v: &Value, k: &str) -> String { v[k].as_str().unwrap_or_default().trim().to_string() }
fn host(url: &str) -> String { reqwest::Url::parse(url).ok().and_then(|u| u.host_str().map(|h| h.trim_matches(['[', ']']).to_lowercase())).unwrap_or_default() }

/// Something in your own house, where there is no https.
fn home(url: &str) -> bool {
    let h = host(url);
    match h.parse::<IpAddr>() { Ok(IpAddr::V4(a)) => a.is_private() || a.is_loopback() || a.is_link_local() || (a.octets()[0] == 100 && a.octets()[1] & 0xc0 == 64), Ok(IpAddr::V6(a)) => a.is_loopback() || a.segments()[0] & 0xfe00 == 0xfc00, Err(_) => !h.is_empty() && (!h.contains('.') || h.ends_with(".local") || h.ends_with(".lan") || h.ends_with(".home") || h.ends_with(".ts.net")) }
}
/// Whose key it is, by how it starts.
fn whose(key: &str) -> Option<&'static str> {
    [("sk-or-", "https://openrouter.ai/api/v1"), ("sk-ant-", "https://api.anthropic.com/v1"), ("AIza", "https://generativelanguage.googleapis.com/v1beta/openai"), ("AQ.", "https://generativelanguage.googleapis.com/v1beta/openai"), ("gsk_", "https://api.groq.com/openai/v1"), ("xai-", "https://api.x.ai/v1"), ("sk-", "https://api.openai.com/v1")].iter().find(|(p, _)| key.starts_with(p)).map(|x| x.1)
}
/// Every address your computer may answer on. Ollama and LM Studio have their own ports.
fn doors(at: &str) -> Vec<String> {
    let at = at.trim().trim_end_matches('/'); if at.is_empty() { return vec![] }
    let full = if at.contains("://") { at.to_string() } else { format!("http://{at}") }; let Ok(u) = reqwest::Url::parse(&full) else { return vec![] };
    let end = |x: String| if x.ends_with("/v1") || x.ends_with("/openai") { x } else { format!("{x}/v1") };
    if u.port().is_some() || !home(&full) { return vec![end(full)] }
    [11434, 1234, 8080].iter().filter_map(|p| { let mut u = u.clone(); u.set_port(Some(*p)).ok()?; Some(end(u.as_str().trim_end_matches('/').to_string())) }).collect()
}

impl Engine {
    pub(crate) fn own(&self) -> Value { self.own.lock().unwrap().get_or_insert_with(|| std::fs::read(self.folder.join("own.json")).ok().and_then(|b| serde_json::from_slice(&b).ok()).unwrap_or_else(|| json!({}))).clone() }
    /// What the page may know about it. Never a key.
    pub fn mine(&self) -> Value { let o = self.own(); json!({ "on": if text(&o, "on").is_empty() { "rocks".into() } else { text(&o, "on") }, "url": text(&o, "url"), "model": text(&o, "model"), "key": !text(&o, "key").is_empty(), "google": !text(&o, "google").is_empty() }) }

    fn asks(&self, how: reqwest::RequestBuilder, url: &str, key: &str) -> reqwest::RequestBuilder {
        if key.is_empty() { return how }
        match host(url).as_str() { "generativelanguage.googleapis.com" => how.header("x-goog-api-key", key), "api.anthropic.com" => how.header("x-api-key", key).header("anthropic-version", "2023-06-01").bearer_auth(key), _ => how.bearer_auth(key) }
    }

    /// Knocks, and gives back the address that answers and every model it has.
    pub async fn find(&self, at: &str, key: &str) -> Result<Value, String> {
        let (at, mut key) = (at.trim(), key.trim().to_string()); let o = self.own();
        if key.is_empty() && at == text(&o, "url") { key = text(&o, "key"); }
        let list = if at.is_empty() { vec![whose(&key).ok_or("I don't know whose key this is. Add its address.")?.to_string()] } else { doors(at) };
        if list.is_empty() { return Err("That is not an address.".into()) }
        let mut why = String::new();
        for url in list {
            let near = home(&url); if !near && !url.starts_with("https://") { return Err("That address has to start with https.".into()) }
            let sent = self.asks(self.plain.get(format!("{url}/models")), &url, &key).timeout(Duration::from_secs(if near { 4 } else { 12 })).send().await;
            let Ok(sent) = sent else { if why.is_empty() { why = if near { NOBODY.into() } else { OFFLINE.into() } } continue };
            let status = sent.status().as_u16(); let back = sent.json::<Value>().await.unwrap_or_default();
            if status >= 400 { why = if matches!(status, 400 | 401 | 403) { "That key was not accepted.".into() } else { format!("Nobody there speaks my language ({status}).") }; continue }
            let models: Vec<String> = back["data"].as_array().into_iter().flatten().filter_map(|m| m["id"].as_str().map(|m| m.trim_start_matches("models/").to_string())).filter(|m| !["embed", "tts", "whisper", "image", "imagen", "veo", "moderation", "rerank"].iter().any(|x| m.contains(x))).collect();
            if models.is_empty() { why = "It answers, but it has no models yet.".into(); continue }
            return Ok(json!({ "url": url, "models": models }));
        }
        Err(why)
    }

    /// Keeps your choice. An empty key means: the one I already gave you, but only for the same address.
    pub fn choose(&self, new: &Value) -> Result<Value, String> {
        let old = self.own(); let mut o = old.clone(); let on = text(new, "on");
        if let Some(g) = new["google"].as_str() { o["google"] = json!(g.trim()); }
        if !on.is_empty() {
            o["on"] = json!(on);
            if on != "rocks" {
                let (url, model, mut key) = (text(new, "url"), text(new, "model"), text(new, "key")); if url.is_empty() || model.is_empty() { return Err("Pick a model first.".into()) }
                if !url.starts_with("https://") && !home(&url) { return Err("That address has to start with https.".into()) }
                if key.is_empty() && url == text(&old, "url") { key = text(&old, "key"); }
                o["url"] = json!(url); o["model"] = json!(model); o["key"] = json!(key);
            }
        }
        keep_private(&self.folder.join("own.json"), o.to_string().as_bytes()).map_err(|_| "I could not save that.")?;
        *self.own.lock().unwrap() = Some(o); self.tired.lock().unwrap().clear(); self.lines.lock().unwrap().clear(); Ok(self.mine())
    }
    /// Signing out takes the keys along.
    pub(crate) fn forget(&self) { let _ = std::fs::remove_file(self.folder.join("own.json")); *self.own.lock().unwrap() = None; }

    /// The whole chat goes to your own model, and what it wrote comes back as it is.
    pub(crate) async fn mind(&self, messages: &Value) -> Result<String, String> {
        let o = self.own(); let (url, key) = (text(&o, "url"), text(&o, "key")); let near = home(&url);
        let sent = self.asks(self.plain.post(format!("{url}/chat/completions")), &url, &key).timeout(Duration::from_secs(if near { 240 } else { 90 })).json(&json!({ "model": o["model"], "messages": messages, "stream": false })).send().await
            .map_err(|e| if e.is_timeout() && !e.is_connect() { "Your model took too long." } else if near { NOBODY } else { OFFLINE })?;
        let status = sent.status().as_u16(); let back = sent.json::<Value>().await.unwrap_or_default();
        match status {
            200 => back["choices"][0]["message"]["content"].as_str().filter(|t| !t.trim().is_empty()).map(Into::into).ok_or("Your model said nothing. Try another one in settings.".into()),
            401 | 403 => Err("Your key was not accepted. Look at it in settings.".into()), 402 | 429 => Err("Your key is out of credit, or too busy right now.".into()), 404 => Err("That model is not there any more. Pick another one in settings.".into()),
            _ => Err(format!("Your model did not answer ({status}).")),
        }
    }

    /// The same door our server opens, but with your own Google key. The key only goes to Google.
    pub(crate) async fn my_door(&self, plan: &Value) -> Result<Option<Value>, String> {
        let key = text(&self.own(), "google"); let body = json!({ "uses": 1, "bidiGenerateContentSetup": plan["setup"] });
        let sent = self.plain.post(format!("{}/v1beta/auth_tokens", self.google)).header("x-goog-api-key", key).timeout(Duration::from_secs(10)).json(&body).send().await.map_err(|_| OFFLINE)?;
        let status = sent.status().as_u16(); let back = sent.json::<Value>().await.unwrap_or_default();
        if matches!(status, 401 | 403) || back.to_string().contains("API_KEY_INVALID") { return Err("Google did not take your key. Look at it in settings.".into()) }
        let Some(name) = back["name"].as_str().filter(|_| status == 200) else { return Ok(None) };
        let live = self.google.replacen("http", "ws", 1);
        Ok(Some(json!({ "model": plan["model"], "url": format!("{live}/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token={name}"), "hello": { "setup": { "model": format!("models/{}", plan["model"].as_str().unwrap_or_default()) } } })))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn knows_home_from_the_internet() {
        for u in ["http://192.168.1.20:11434/v1", "http://10.0.0.2", "http://my-pc:1234", "http://pc.local", "http://127.0.0.1", "http://100.80.1.1"] { assert!(home(u), "{u}") }
        for u in ["http://8.8.8.8", "http://example.com", "http://192.168.1.20.evil.com", "http://100.20.1.1", "http://"] { assert!(!home(u), "{u}") }
        assert_eq!(doors("192.168.1.20"), ["http://192.168.1.20:11434/v1", "http://192.168.1.20:1234/v1", "http://192.168.1.20:8080/v1"]); assert_eq!(doors("192.168.1.20:5000/"), ["http://192.168.1.20:5000/v1"]); assert_eq!(doors("https://api.x.ai/v1"), ["https://api.x.ai/v1"]);
        assert_eq!(whose("sk-or-v1-x"), Some("https://openrouter.ai/api/v1")); assert!(whose("AQ.x").unwrap().contains("googleapis")); assert!(whose("sk-x").unwrap().contains("openai.com")); assert_eq!(whose("hello"), None);
    }
}

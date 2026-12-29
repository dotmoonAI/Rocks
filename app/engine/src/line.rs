//! The line to Google's Live models. They do three things: hear a voice note, read his messages out loud, and be the hands in Rocky Browser.
//! Our server opens the door, then this device talks to Google itself. When one model fails, the next one steps in.
use crate::{brain::Act, Engine, OFFLINE, STOPPED};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::{sync::{Arc, Mutex as Quick}, time::{Duration, Instant}};
use tokio::sync::{mpsc, Mutex, Notify};
use tokio_tungstenite::tungstenite::Message;

#[derive(Default)]
pub(crate) struct Slot { line: Mutex<Option<Line>>, pub(crate) stop: Notify, did: Quick<Option<mpsc::UnboundedSender<(String, String)>>> }
struct Line { out: mpsc::UnboundedSender<Value>, from: mpsc::UnboundedReceiver<Value>, step: usize, model: String, who: String }

const REST: Duration = Duration::from_secs(600);
const IDLE: Duration = Duration::from_secs(100);
/// A job in the browser may take this many moves, and this long. Waiting for you does not count.
const MOVES: usize = 45;
const LONG: Duration = Duration::from_secs(360);
struct Next;

fn who(w: &Value) -> String { ["rock", "voice", "ears"].map(|k| w[k].to_string()).join("|") }

impl Engine {
    pub(crate) fn slot(&self, id: &str) -> Arc<Slot> { self.lines.lock().unwrap().entry(id.into()).or_default().clone() }
    /// Stops what he is doing and hangs up.
    pub fn stop(&self, id: &str) { if let Some(s) = self.lines.lock().unwrap().remove(id) { s.stop.notify_waiters(); } }

    /// Reads one message out loud, exactly as it is written.
    pub(crate) async fn read(&self, slot: &Slot, wish: &Value, text: &str, tell: &impl Fn(Act)) -> Result<(), String> {
        let mut held = slot.line.lock().await; let mut from = 0;
        loop {
            let fresh = match held.take().filter(|l| !l.out.is_closed() && l.who == who(wish)) { Some(l) => l, None => self.any(wish, from).await? };
            let line = held.insert(fresh); let step = line.step;
            if aloud(line, text, tell).await.is_ok() { return Ok(()) }
            *held = None; self.tired.lock().unwrap().insert(step, Instant::now()); from = step + 1;
        }
    }

    /// The words of a voice note.
    pub(crate) async fn listen(&self, slot: &Slot, voice: &[String]) -> Result<String, String> {
        let mut held = slot.line.lock().await; let (mut from, wish) = (0, json!({ "ears": true }));
        loop {
            let fresh = match held.take().filter(|l| !l.out.is_closed() && l.who == who(&wish)) { Some(l) => l, None => self.any(&wish, from).await? };
            let line = held.insert(fresh); let step = line.step;
            if let Ok(words) = hear(line, voice).await { return Ok(words) }
            *held = None; self.tired.lock().unwrap().insert(step, Instant::now()); from = step + 1;
        }
    }

    /// The hands. They get a job and the page, and make one move at a time. The app does the move and says how it went with `did`.
    pub async fn hands(&self, id: &str, wish: &Value, job: &str, page: &str, tell: impl Fn(Act)) -> Result<(), String> {
        let slot = self.slot(id); let (say, mut hear) = mpsc::unbounded_channel(); *slot.did.lock().unwrap() = Some(say);
        let stop = slot.stop.notified(); tokio::pin!(stop); stop.as_mut().enable();
        let work = async {
            let (mut from, mut moves, mut busy, mut past, mut page) = (0, 0, Duration::ZERO, vec![], page.to_string());
            loop {
                let mut line = self.any(wish, from).await?; let step = line.step;
                match self.work(&mut line, job, &mut page, &mut past, &mut moves, &mut busy, &mut hear, &tell).await {
                    Ok(done) => { tell(json!({ "done": done })); return Ok(()) }
                    Err(Next) => { self.tired.lock().unwrap().insert(step, Instant::now()); from = step + 1; }
                }
            }
        };
        tokio::select! { done = work => done, _ = stop => Err(STOPPED.into()) }
    }
    /// How a move went: what the page looks like now.
    pub fn did(&self, id: &str, call: String, how: String) { if let Some(d) = self.slot(id).did.lock().unwrap().as_ref() { let _ = d.send((call, how)); } }

    #[allow(clippy::too_many_arguments)]
    async fn work(&self, line: &mut Line, job: &str, page: &mut String, past: &mut Vec<String>, moves: &mut usize, busy: &mut Duration, hear: &mut mpsc::UnboundedReceiver<(String, String)>, tell: &impl Fn(Act)) -> Result<String, Next> {
        let done = if past.is_empty() { String::new() } else { format!("\n\nYou already did this, go on from here:\n{}", past.join("\n")) };
        line.write(&format!("The job: {job}{done}\n\nThe browser now:\n{page}"))?; let mut quiet = 0;
        loop {
            let began = Instant::now(); let m = line.next(Duration::from_secs(25)).await; *busy += began.elapsed(); let m = m?;
            for c in m["toolCall"]["functionCalls"].as_array().into_iter().flatten() {
                let (name, a, call) = (c["name"].as_str().unwrap_or_default(), &c["args"], c["id"].as_str().unwrap_or_default());
                if name == "done" { return Ok(clean(a["summary"].as_str().unwrap_or_default()).to_string()) }
                *moves += 1; quiet = 0; while hear.try_recv().is_ok() {}
                let how = if *moves > MOVES || *busy > LONG { "Time is up. Call done now, and say what you found and what is still open.".into() } else {
                    tell(json!({ "hand": name, "args": a, "id": call }));
                    // As long as it takes: maybe he is waiting for you to sign in. Stop always works.
                    loop { match hear.recv().await { Some((c, how)) if c == call => break how, Some(_) => {}, None => return Err(Next) } } };
                if *moves > MOVES + 3 { return Ok("I ran out of time on that one.".into()) }
                past.push(format!("- {name} {}", a.to_string().chars().take(200).collect::<String>())); *page = how.clone();
                line.send(json!({ "toolResponse": { "functionResponses": [{ "id": call, "name": name, "response": { "result": how } }] } }))?;
            }
            // Said something out loud instead of doing it. Nobody hears that.
            if m["serverContent"]["turnComplete"] == true && m.get("toolCall").is_none() { quiet += 1; if quiet > 3 { return Err(Next) } if quiet > 1 { line.write("Go on. Make the next move with a tool, or call done.")?; } }
            if m.get("goAway").is_some() { return Err(Next) }
        }
    }

    /// The best line that opens, from this step of the chain on.
    async fn any(&self, wish: &Value, from: usize) -> Result<Line, String> {
        let mut step = from; let mut again = from > 0;
        loop {
            while self.tired.lock().unwrap().get(&step).is_some_and(|t| t.elapsed() < REST) { step += 1; }
            let mut ask = wish.clone(); ask["step"] = json!(step); let mine = self.mine()["google"] == true; if mine { ask["plan"] = json!(true); }
            let sent = self.http.post(format!("{}/functions/v1/rocks", self.server)).bearer_auth(self.token().await?).json(&ask).send().await.map_err(|_| OFFLINE)?;
            let (status, door) = (sent.status().as_u16(), sent.json::<Value>().await.unwrap_or_default());
            match status {
                200 => { let door = if mine { self.my_door(&door).await? } else { Some(door) }; if let Some(door) = door { if let Some(line) = open(&door, step, who(wish)).await { return Ok(line) } } }
                502 => {}
                410 => { // that was the last one. If some were only resting, wake them up once
                    let mut tired = self.tired.lock().unwrap(); let any = !tired.is_empty(); tired.clear();
                    if again || !any { return Err(door["error"].as_str().unwrap_or("Everyone is asleep. Try again in a minute.").into()) }
                    again = true; step = 0; continue;
                }
                401 => return Err(crate::SIGNED_OUT.into()),
                _ => return Err(door["error"].as_str().unwrap_or("That did not work. Try again.").into()),
            }
            self.tired.lock().unwrap().insert(step, Instant::now()); step += 1;
        }
    }
}

async fn open(door: &Value, step: usize, who: String) -> Option<Line> {
    let (mut socket, _) = tokio::time::timeout(Duration::from_secs(6), tokio_tungstenite::connect_async(door["url"].as_str()?)).await.ok()?.ok()?;
    socket.send(Message::text(door["hello"].to_string())).await.ok()?;
    tokio::time::timeout(Duration::from_secs(6), async { loop { match socket.next().await?.ok()? { m if m.is_text() || m.is_binary() => return serde_json::from_slice::<Value>(&m.into_data()).ok()?.get("setupComplete").map(|_| ()), m if m.is_close() => return None, _ => {} } } }).await.ok()??;
    let ((out, mut ours), (theirs, from)) = (mpsc::unbounded_channel::<Value>(), mpsc::unbounded_channel());
    tokio::spawn(async move {
        let (mut last, mut alive) = (Instant::now(), tokio::time::interval(Duration::from_secs(20)));
        loop {
            let sent = tokio::select! {
                m = ours.recv() => match m { Some(m) => { last = Instant::now(); socket.send(Message::text(m.to_string())).await } None => break },
                m = socket.next() => match m {
                    Some(Ok(m)) if m.is_text() || m.is_binary() => { last = Instant::now(); if let Ok(v) = serde_json::from_slice::<Value>(&m.into_data()) { if theirs.send(v).is_err() { break } } continue }
                    Some(Ok(m)) if !m.is_close() => continue,
                    _ => break,
                },
                _ = alive.tick() => { if last.elapsed() > IDLE { break } socket.send(Message::Ping(Default::default())).await }
            };
            if sent.is_err() { break }
        }
        let _ = socket.close(None).await;
    });
    Some(Line { out, from, step, model: door["model"].as_str().unwrap_or_default().into(), who })
}

/// Some models let their thinking slip into what they write. Everything from there on goes.
fn clean(text: &str) -> &str { text.split("<ctrl").next().unwrap_or_default().trim() }

impl Line {
    fn send(&self, v: Value) -> Result<(), Next> { self.out.send(v).map_err(|_| Next) }
    fn write(&self, text: &str) -> Result<(), Next> {
        if self.model.starts_with("gemini-2.5") { self.send(json!({ "clientContent": { "turns": [{ "role": "user", "parts": [{ "text": text }] }], "turnComplete": true } })) } else { self.send(json!({ "realtimeInput": { "text": text } })) }
    }
    async fn next(&mut self, wait: Duration) -> Result<Value, Next> { tokio::time::timeout(wait, self.from.recv()).await.ok().flatten().ok_or(Next) }
}

async fn hear(line: &mut Line, voice: &[String]) -> Result<String, Next> {
    while line.from.try_recv().is_ok() {} // late leftovers of the note before
    let by_hand = !line.model.starts_with("gemini-3.1");
    if by_hand { line.send(json!({ "realtimeInput": { "activityStart": {} } }))?; }
    for piece in voice { line.send(json!({ "realtimeInput": { "audio": { "mimeType": "audio/pcm;rate=16000", "data": piece } } }))?; }
    line.send(json!({ "realtimeInput": if by_hand { json!({ "activityEnd": {} }) } else { json!({ "audioStreamEnd": true }) } }))?;
    let began = Instant::now(); let mut heard = String::new();
    loop {
        let m = line.next(Duration::from_secs(14)).await?; let s = &m["serverContent"];
        if let Some(t) = s["inputTranscription"]["text"].as_str() { heard += t; }
        for c in m["toolCall"]["functionCalls"].as_array().into_iter().flatten() {
            let _ = line.send(json!({ "toolResponse": { "functionResponses": [{ "id": c["id"], "name": c["name"], "response": { "result": "ok" } }] } }));
            if let Some(t) = c["args"]["text"].as_str() { let t = clean(t); return Ok(if t.is_empty() { clean(&heard) } else { t }.to_string()) }
        }
        // Forgot the tool, but the words came along on their own.
        if s["turnComplete"] == true && !heard.trim().is_empty() { return Ok(clean(&heard).to_string()) }
        if m.get("goAway").is_some() || began.elapsed() > Duration::from_secs(25) { return Err(Next) }
    }
}

async fn aloud(line: &mut Line, text: &str, tell: &impl Fn(Act)) -> Result<(), Next> {
    while line.from.try_recv().is_ok() {} // late leftovers of the message before
    line.write(text)?; let began = Instant::now(); let mut sound = false;
    loop {
        let m = match line.next(Duration::from_secs(if sound { 12 } else { 9 })).await { Ok(m) => m, Err(_) if sound => { tell(json!({ "end": true })); return Ok(()) } Err(e) => return Err(e) };
        let s = &m["serverContent"];
        for p in s["modelTurn"]["parts"].as_array().into_iter().flatten() { if let Some(d) = p["inlineData"]["data"].as_str() { sound = true; tell(json!({ "sound": d })); } }
        if s["turnComplete"] == true && sound { tell(json!({ "end": true })); return Ok(()) }
        if !sound && (began.elapsed() > Duration::from_secs(9) || m.get("goAway").is_some()) { return Err(Next) }
    }
}

#[cfg(test)]
mod tests {
    #[test]
    fn keeps_thoughts_to_itself() { assert_eq!(super::clean("Easy. <ctrl94>thought\nConstraints"), "Easy."); assert_eq!(super::clean("a < b"), "a < b"); }

    /// Two encryption libraries at once would crash the app on its first secure line.
    #[tokio::test]
    async fn can_open_a_secure_line() {
        let door = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap(); let at = format!("wss://{}", door.local_addr().unwrap());
        tokio::spawn(async move { let _ = door.accept().await; });
        assert!(tokio_tungstenite::connect_async(at).await.is_err());
    }
}

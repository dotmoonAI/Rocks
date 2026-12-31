//! The line to Google's Live models. They do three things: hear a voice note, read his messages out loud, and be the hands, in Rocky Browser or on your computer.
//! Our server opens the door, then this device talks to Google itself. When one model fails, the next one steps in.
use crate::{brain::Act, Engine, OFFLINE, STOPPED};
use futures_util::{SinkExt, StreamExt};
use serde_json::{json, Value};
use std::{sync::{Arc, Mutex as Quick}, time::{Duration, Instant}};
use tokio::sync::{mpsc, Mutex, Notify};
use tokio_tungstenite::tungstenite::Message;

#[derive(Default)]
pub(crate) struct Slot { line: Mutex<Option<Line>>, pub(crate) stop: Notify, eyes: Quick<Option<mpsc::UnboundedSender<Seen>>> }
struct Line { out: mpsc::UnboundedSender<Value>, from: mpsc::UnboundedReceiver<Value>, step: usize, model: String, who: String }

/// How long a picture needs before the words about it.
const LOOK: Duration = Duration::from_millis(300);
const REST: Duration = Duration::from_secs(600);
const IDLE: Duration = Duration::from_secs(100);
/// A job in the browser may take this many moves, and this long. Waiting for you does not count.
const MOVES: usize = 160;
const LONG: Duration = Duration::from_secs(900);
/// The hands go down the chain in their own order, so who is tired is written down apart.
const APART: usize = 100;
struct Next;
/// What the page tells the hands: how a move went, or just how it looks right now.
enum Seen { Did { call: String, how: String, page: String, picture: String }, Look(String) }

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

    /// The hands. They get a job, see the page live, and make one move at a time. The app does the move and says how it went with `did`, and `see` shows them how it looks in between.
    pub async fn hands(&self, id: &str, wish: &Value, job: &str, page: &str, picture: &str, tell: impl Fn(Act)) -> Result<(), String> {
        let slot = self.slot(id); let (say, mut hear) = mpsc::unbounded_channel(); *slot.eyes.lock().unwrap() = Some(say);
        let stop = slot.stop.notified(); tokio::pin!(stop); stop.as_mut().enable();
        let work = async {
            let (mut from, mut moves, mut busy, mut past, mut now, mut fresh) = (0, 0, Duration::ZERO, vec![], (page.to_string(), picture.to_string()), 0);
            loop {
                let mut line = self.any(wish, from).await?; let (step, before) = (line.step, moves);
                match self.work(&mut line, wish["desk"] == true, job, &mut now, &mut past, &mut moves, &mut busy, &mut hear, &tell).await {
                    Ok(done) => { tell(json!({ "done": done })); return Ok(()) }
                    // A line only lasts so long. Hung up in the middle of good work, he calls the same one again.
                    Err(Next) if moves > before + 3 && fresh < 8 => { fresh += 1; from = step; }
                    Err(Next) => { self.tired.lock().unwrap().insert(APART + step, Instant::now()); from = step + 1; }
                }
            }
        };
        tokio::select! { done = work => done, _ = stop => Err(STOPPED.into()) }
    }
    /// How a move went, and what the page is like now, in words and as a picture.
    pub fn did(&self, id: &str, call: String, how: String, page: String, picture: String) { self.seen(id, Seen::Did { call, how, page, picture }) }
    /// How the page looks right now.
    pub fn see(&self, id: &str, picture: String) { self.seen(id, Seen::Look(picture)) }
    fn seen(&self, id: &str, what: Seen) { if let Some(s) = self.lines.lock().unwrap().get(id) { if let Some(d) = s.eyes.lock().unwrap().as_ref() { let _ = d.send(what); } } }

    #[allow(clippy::too_many_arguments)]
    async fn work(&self, line: &mut Line, desk: bool, job: &str, now: &mut (String, String), past: &mut Vec<String>, moves: &mut usize, busy: &mut Duration, hear: &mut mpsc::UnboundedReceiver<Seen>, tell: &impl Fn(Act)) -> Result<String, Next> {
        let done = if past.is_empty() { String::new() } else { format!("\n\nYou already did this, go on from here:\n{}", past[past.len().saturating_sub(40)..].join("\n")) };
        if !now.1.is_empty() { line.show(&now.1)?; tokio::time::sleep(LOOK).await; } line.write(&format!("The job: {job}{done}\n\nThe {} now:\n{}", if desk { "computer" } else { "browser" }, now.0))?; let mut quiet = 0;
        loop {
            let began = Instant::now(); let late = began + Duration::from_secs(30);
            let m = loop { tokio::select! { m = line.next(late.saturating_duration_since(Instant::now())) => break m, s = hear.recv() => if let Some(Seen::Look(p)) = s { line.show(&p)?; } } }; *busy += began.elapsed(); let m = m?;
            let calls = m["toolCall"]["functionCalls"].as_array().map_or(&[][..], |c| c);
            if let Some(c) = calls.first() {
                let (name, a, call) = (c["name"].as_str().unwrap_or_default(), &c["args"], c["id"].as_str().unwrap_or_default());
                if name == "done" { return Ok(clean(a["summary"].as_str().unwrap_or_default()).to_string()) }
                *moves += 1; quiet = 0;
                let how = if *moves > MOVES || *busy > LONG { *now = Default::default(); "Time is up. Call done now, and say what you found and what is still open.".to_string() } else {
                    tell(json!({ "hand": name, "args": a, "id": call }));
                    // As long as it takes: maybe he is waiting for you to sign in. Stop always works.
                    loop { match hear.recv().await { Some(Seen::Did { call: c, how, page, picture }) if c == call => { *now = (page, picture); break how } Some(Seen::Look(p)) => line.show(&p)?, Some(_) => {}, None => return Err(Next) } } };
                if *moves > MOVES + 3 { return Ok("I ran out of time on that one.".into()) }
                past.push(format!("- {name} {}", a.to_string().chars().take(200).collect::<String>()));
                let words = format!("{how}{}{}", if how.is_empty() || now.0.is_empty() { "" } else { "\n\n" }, now.0);
                // The order matters. A picture that comes before the answer is one he never looks at, and then he guesses where things are.
                let said = if now.1.is_empty() { words.as_str() } else if how.is_empty() { "Done. Here comes the screen." } else { &how };
                line.send(json!({ "toolResponse": { "functionResponses": calls.iter().enumerate().map(|(i, c)| json!({ "id": c["id"], "name": c["name"], "response": { "result": if i == 0 { said } else { "Not done. One move at a time." } } })).collect::<Vec<_>>() } }))?;
                if !now.1.is_empty() {
                    line.show(&now.1)?; let look = Instant::now() + LOOK;
                    while let Ok(Some(_)) = tokio::time::timeout(look.saturating_duration_since(Instant::now()), line.from.recv()).await {}   // what he wanted before he saw it does not count
                    line.write(&format!("The screen now, look at the picture first. As text:\n{words}"))?;
                }
            }
            // Said something out loud instead of doing it. Nobody hears that.
            if m["serverContent"]["turnComplete"] == true && m.get("toolCall").is_none() { quiet += 1; if quiet > 3 { return Err(Next) } if quiet > 1 { line.write("Go on. Make the next move with a tool, or call done.")?; } }
            if m.get("goAway").is_some() { return Err(Next) }
        }
    }

    /// The best line that opens, from this step of the chain on.
    async fn any(&self, wish: &Value, from: usize) -> Result<Line, String> {
        let mut step = from; let mut again = from > 0; let apart = if wish["hands"] == true { APART } else { 0 };
        loop {
            while self.tired.lock().unwrap().get(&(apart + step)).is_some_and(|t| t.elapsed() < REST) { step += 1; }
            let mut ask = wish.clone(); ask["step"] = json!(step); let mine = self.mine()["google"] == true; if mine { ask["plan"] = json!(true); }
            let sent = self.http.post(format!("{}/functions/v1/rocks", self.server)).bearer_auth(self.token().await?).json(&ask).send().await.map_err(|_| OFFLINE)?;
            let (status, door) = (sent.status().as_u16(), sent.json::<Value>().await.unwrap_or_default());
            match status {
                // A server from before this would hand out hands for the browser, and they do not fit here.
                200 if wish["desk"] == true && door["desk"] != true => return Err("The Rocks server cannot help with a computer yet. Update Rocks, or try again later.".into()),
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
            self.tired.lock().unwrap().insert(apart + step, Instant::now()); step += 1;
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
    fn show(&self, picture: &str) -> Result<(), Next> { if picture.is_empty() { Ok(()) } else { self.send(json!({ "realtimeInput": { "video": { "data": picture, "mimeType": "image/jpeg" } } })) } }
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

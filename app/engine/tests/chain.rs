//! A pretend server and a pretend brain, to see the chain, the tools and the saved chats work without anyone's quota.
use futures_util::{SinkExt, StreamExt};
use rocks_engine::{Engine, Say};
use serde_json::{json, Value};
use std::{sync::{Arc, Mutex}, time::{Duration, Instant}};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::TcpListener};
use tokio_tungstenite::tungstenite::Message;

/// Model 0 opens and says nothing useful, 1 has no door, 2 works.
async fn world() -> (String, Arc<Mutex<Vec<Value>>>) {
    let (http, ws) = (TcpListener::bind("127.0.0.1:0").await.unwrap(), TcpListener::bind("127.0.0.1:0").await.unwrap());
    let (base, brain, asked) = (format!("http://{}", http.local_addr().unwrap()), format!("ws://{}", ws.local_addr().unwrap()), Arc::new(Mutex::new(vec![])));
    let log = asked.clone();
    tokio::spawn(async move { loop {
        let (mut s, _) = http.accept().await.unwrap(); let (log, brain) = (log.clone(), brain.clone());
        tokio::spawn(async move {
            let mut got = vec![]; let mut b = [0; 8192];
            let body = loop { let n = s.read(&mut b).await.unwrap(); if n == 0 { return } got.extend(&b[..n]); let t = String::from_utf8_lossy(&got).into_owned();
                if let Some((h, rest)) = t.split_once("\r\n\r\n") { let long = h.lines().find_map(|l| l.to_lowercase().strip_prefix("content-length: ").map(|n| n.trim().parse::<usize>().unwrap())).unwrap_or(0); if rest.len() >= long { break (h.to_string(), rest.to_string()) } } };
            let (status, out) = if body.0.contains("/auth/v1/otp") { (200, json!({})) } else if body.0.contains("/auth/v1/token") { (200, json!({ "access_token": "a", "refresh_token": "r", "expires_in": 3600, "user": { "email": "p@x.y", "user_metadata": { "full_name": "Pat Stone" } } })) } else {
                let w: Value = serde_json::from_str(&body.1).unwrap(); if let Some(q) = w["look"].as_str() { let out = json!({ "found": if q == "nothing" { String::new() } else { format!("{q}: sunny") }, "sites": ["yr.no"] }).to_string(); s.write_all(format!("HTTP/1.1 200 X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{out}", out.len()).as_bytes()).await.unwrap(); return }
                let step = w["step"].as_u64().unwrap(); log.lock().unwrap().push(w);
                match step { 0 | 2 => (200, json!({ "url": format!("{brain}/{step}"), "hello": { "setup": step }, "model": "gemini-3.8-live" })), 1 => (502, json!({ "more": true })), _ => (410, json!({ "error": "Everyone is asleep." })) } };
            let out = out.to_string(); s.write_all(format!("HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{out}", out.len()).as_bytes()).await.unwrap();
        });
    }});
    tokio::spawn(async move { loop {
        let (s, _) = ws.accept().await.unwrap();
        tokio::spawn(async move {
            let mut w = tokio_tungstenite::accept_async(s).await.unwrap(); let (mut step, mut seen) = (9, false);
            while let Some(Ok(m)) = w.next().await {
                let Ok(v) = serde_json::from_slice::<Value>(&m.into_data()) else { continue }; let mut out = vec![];
                if let Some(s) = v["setup"].as_u64() { step = s; out.push(json!({ "setupComplete": {} })); }
                if let Some(t) = v["realtimeInput"]["text"].as_str() {
                    let call = |n: &str, a: Value| json!({ "toolCall": { "functionCalls": [{ "id": n, "name": n, "args": a }] } });
                    if step == 0 { out.push(call("reply", json!({ "text": "[[>>happy]] Ea<ctrl94>thought" }))) } else { match t {
                        "loud" => { out.push(json!({ "serverContent": { "outputTranscription": { "text": "Said " } } })); out.push(json!({ "serverContent": { "outputTranscription": { "text": "it." }, "turnComplete": true } })); }
                        "read me" => { out.push(json!({ "serverContent": { "modelTurn": { "parts": [{ "inlineData": { "data": "AAAA" } }] } } })); out.push(json!({ "serverContent": { "turnComplete": true } })); }
                        "slow" => {}
                        "nod" => out.push(call("reply", json!({ "text": "[[>>nod]]" }))), "ok bye" => out.push(call("reply", json!({ "text": "[[>>love]]", "react": "love" }))), "i fell" => out.push(call("reply", json!({ "text": "[[>>laugh]] Again?", "react": "laugh" }))),
                        "weather" => out.push(call("search", json!({ "query": "lisbon weather" }))), "nothing" => out.push(call("search", json!({ "query": "nothing" }))),
                        _ => { out.push(call("remember", json!({ "fact": "Has a sister" }))); out.push(call("reply", json!({ "text": format!("[[>>wink]] {t}!") }))); out.push(call("call", json!({ "rock": "Tiny Chef", "message": "eggs?" }))); }
                    } }
                }
                // it reads what the search brought back, then writes
                for r in v["toolResponse"]["functionResponses"].as_array().into_iter().flatten().filter(|r| r["name"] == "search") { let t = r["response"]["result"].as_str().unwrap(); out.push(json!({ "toolCall": { "functionCalls": [{ "id": "s", "name": "reply", "args": { "text": if t.contains("lisbon weather: sunny") { "Sunny." } else { "Found nothing." } } }] } })); }
                // it only sees a picture that comes inside the message, like the real ones
                let parts = &v["clientContent"]["turns"][0]["parts"]; if parts[0]["inlineData"]["data"] == "PIC" && parts[0]["inlineData"]["mimeType"] == "image/jpeg" {
                    if v["clientContent"]["turnComplete"] == true { out.push(json!({ "toolCall": { "functionCalls": [{ "id": "p", "name": "reply", "args": { "text": format!("Saw it. {}", parts[1]["text"].as_str().unwrap()) } }] } })); } else { seen = true; }
                }
                if v["realtimeInput"].get("activityEnd").is_some() { out.push(json!({ "toolCall": { "functionCalls": [{ "id": "h", "name": "reply", "args": { "text": if seen { "Saw and heard it." } else { "Heard it." } } }] } })); }
                for o in out { w.send(Message::text(o.to_string())).await.unwrap(); }
            }
        });
    }});
    (base, asked)
}

fn folder(n: &str) -> std::path::PathBuf { let f = std::env::temp_dir().join(format!("rocks-{n}-{}", std::process::id())); let _ = std::fs::remove_dir_all(&f); f }
async fn go(e: &Engine, id: &str, w: Value, text: &str) -> (Result<(), String>, Vec<Value>) { let got = Mutex::new(vec![]); let r = e.turn(id, &w, Say { text: text.into(), ..Default::default() }, |a| got.lock().unwrap().push(a)).await; (r, got.into_inner().unwrap()) }

#[tokio::test(flavor = "multi_thread")]
async fn a_whole_day() {
    let (base, asked) = world().await; let dir = folder("day"); let e = Arc::new(Engine::at(&base, &dir, 53911));
    assert!(e.me().is_none()); assert_eq!(go(&e, "a", json!({ "rock": "P" }), "hi").await.0, Err("signed out".into()));

    // signing in: the browser comes back to this device
    let sign = { let e = e.clone(); tokio::spawn(async move { e.sign_in("google", "", |u| { assert!(u.contains("code_challenge=")); Ok(()) }).await }) };
    tokio::time::sleep(Duration::from_millis(120)).await;
    let page = reqwest::get("http://127.0.0.1:53911/callback?code=c").await.unwrap().text().await.unwrap(); assert!(page.contains("You're in."));
    assert_eq!(sign.await.unwrap().unwrap()["name"], "Pat"); assert_eq!(e.me().unwrap()["email"], "p@x.y");

    // the first leaks its thoughts, the second has no door, the third answers
    let (r, got) = go(&e, "a", json!({ "rock": "P" }), "hi").await; r.unwrap();
    assert_eq!(got, [json!({ "remember": "Has a sister" }), json!({ "reply": "[[>>wink]] hi!" }), json!({ "call": "Tiny Chef", "message": "eggs?", "id": "call" })]);
    assert_eq!(asked.lock().unwrap().iter().map(|w| w["step"].as_u64().unwrap()).collect::<Vec<_>>(), [0, 1, 2]);

    // the same line again: no new door, and fast
    let t = Instant::now(); go(&e, "a", json!({ "rock": "P" }), "again").await.0.unwrap(); assert!(t.elapsed() < Duration::from_millis(500)); assert_eq!(asked.lock().unwrap().len(), 3);
    // somebody else goes straight to the one that works, and one who changed gets a new line
    go(&e, "b", json!({ "rock": "Q" }), "yo").await.0.unwrap(); go(&e, "a", json!({ "rock": "P", "good": ["yo"] }), "x").await.0.unwrap();
    assert_eq!(asked.lock().unwrap().iter().skip(3).map(|w| w["step"].as_u64().unwrap()).collect::<Vec<_>>(), [2, 2]);

    assert_eq!(go(&e, "b", json!({ "rock": "Q" }), "loud").await.1, [json!({ "reply": "Said it." })]);
    assert_eq!(go(&e, "v", json!({ "read": true }), "read me").await.1, [json!({ "sound": "AAAA" }), json!({ "end": true })]);
    // a picture, and a picture with a voice note
    for (voice, answer) in [(vec![], "Saw it. what is this"), (vec!["AAAA".to_string()], "Saw and heard it.")] {
        let got = Mutex::new(vec![]); e.turn("b", &json!({ "rock": "Q" }), Say { text: "what is this".into(), picture: "PIC".into(), voice, ..Default::default() }, |a| got.lock().unwrap().push(a)).await.unwrap(); assert_eq!(got.into_inner().unwrap(), [json!({ "reply": answer })]);
    }
    // he looks something up, and says so when there is nothing
    assert_eq!(go(&e, "b", json!({ "rock": "Q" }), "weather").await.1, [json!({ "search": "lisbon weather" }), json!({ "found": ["yr.no"] }), json!({ "reply": "Sunny." })]);
    assert_eq!(go(&e, "b", json!({ "rock": "Q" }), "nothing").await.1, [json!({ "search": "nothing" }), json!({ "reply": "Found nothing." })]);
    // he reacts to what you wrote, sometimes without a word
    assert_eq!(go(&e, "b", json!({ "rock": "Q" }), "ok bye").await.1, [json!({ "react": "love", "also": false })]);
    assert_eq!(go(&e, "b", json!({ "rock": "Q", "react": true }), "nod").await.1, [json!({ "react": "nod", "also": false })]);
    assert_eq!(go(&e, "b", json!({ "rock": "Q" }), "i fell").await.1, [json!({ "react": "laugh", "also": true }), json!({ "reply": "[[>>laugh]] Again?" })]);
    // stop means stop
    let late = { let e = e.clone(); tokio::spawn(async move { go(&e, "b", json!({ "rock": "Q" }), "slow").await.0 }) }; tokio::time::sleep(Duration::from_millis(80)).await; e.stop("b"); assert_eq!(late.await.unwrap(), Err("stopped".into()));

    e.save(&json!({ "n": 1 })).unwrap(); e.save(&json!({ "n": 2 })).unwrap(); assert_eq!(e.load()["n"], 2);
    std::fs::write(dir.join("rocks.json"), "{ half").unwrap(); assert_eq!(e.load()["n"], 1);
    e.sign_out().await; assert!(e.me().is_none()); let _ = std::fs::remove_dir_all(dir);
}

#[tokio::test]
async fn no_wifi_is_not_a_sign_out() {
    let dir = folder("off"); std::fs::create_dir_all(&dir).unwrap(); std::fs::write(dir.join("session"), r#"{"user":{"name":"Pat"},"refresh":"r"}"#).unwrap();
    let e = Engine::at("http://127.0.0.1:9", &dir, 53912); assert_eq!(go(&e, "a", json!({}), "hi").await.0, Err("offline".into())); assert_eq!(e.me().unwrap()["name"], "Pat"); let _ = std::fs::remove_dir_all(dir);
}

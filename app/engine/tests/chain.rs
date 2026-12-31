//! A pretend server, a pretend brain and pretend hands, to see the talking, the chain and the saved chats work without anyone's quota.
use futures_util::{SinkExt, StreamExt};
use rocks_engine::{Engine, Say};
use serde_json::{json, Value};
use std::{sync::{Arc, Mutex}, time::{Duration, Instant}};
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::TcpListener};
use tokio_tungstenite::tungstenite::Message;

/// Live model 0 opens and says nothing useful, 1 has no door, 2 works.
async fn world() -> (String, Arc<Mutex<Vec<Value>>>) {
    let (http, ws) = (TcpListener::bind("127.0.0.1:0").await.unwrap(), TcpListener::bind("127.0.0.1:0").await.unwrap());
    let (base, live, asked) = (format!("http://{}", http.local_addr().unwrap()), format!("ws://{}", ws.local_addr().unwrap()), Arc::new(Mutex::new(vec![])));
    let log = asked.clone();
    tokio::spawn(async move { loop {
        let (mut s, _) = http.accept().await.unwrap(); let (log, live) = (log.clone(), live.clone());
        tokio::spawn(async move {
            let mut got = vec![]; let mut b = [0; 8192];
            let body = loop { let n = s.read(&mut b).await.unwrap(); if n == 0 { return } got.extend(&b[..n]); let t = String::from_utf8_lossy(&got).into_owned();
                if let Some((h, rest)) = t.split_once("\r\n\r\n") { let long = h.lines().find_map(|l| l.to_lowercase().strip_prefix("content-length: ").map(|n| n.trim().parse::<usize>().unwrap())).unwrap_or(0); if rest.len() >= long { break (h.to_string(), rest.to_string()) } } };
            let (status, out) = if body.0.contains("/auth/v1/otp") { (200, json!({})) } else if body.0.contains("/auth/v1/token") { (200, json!({ "access_token": "a", "refresh_token": "r", "expires_in": 3600, "user": { "email": "p@x.y", "user_metadata": { "full_name": "Pat Stone" } } })) } else {
                let head = body.0.to_lowercase(); if head.starts_with("get /v1/forecast?latitude=-25.4&longitude=-49.3&") { (200, json!({ "current": { "temperature_2m": 21, "apparent_temperature": 22.4, "weather_code": 61, "wind_speed_10m": 9 }, "daily": { "weather_code": [63, 0], "temperature_2m_max": [24, 27], "temperature_2m_min": [16, 15], "precipitation_probability_max": [80, null] } })) } else if head.starts_with("get /v1/models") { (if head.contains("bearer good") { 200 } else { 401 }, json!({ "data": [{ "id": "models/llama" }, { "id": "embed-x" }] })) } else {
                let w: Value = serde_json::from_str(&body.1).unwrap(); log.lock().unwrap().push(w.clone());
                if head.starts_with("post /v1/chat/completions") { assert!(head.contains("bearer good")); (200, json!({ "choices": [{ "message": { "content": format!("[[>>wink]] own {}", w["messages"][0]["content"].as_str().unwrap()) } }] })) }
                else if head.starts_with("post /v1beta/auth_tokens") { if head.contains("x-goog-api-key: aq.good") { (200, json!({ "name": "auth_tokens/x" })) } else { (400, json!({ "error": { "details": [{ "reason": "API_KEY_INVALID" }] } })) } }
                else if w["join"].is_object() { (200, json!({ "code": "ABC234", "thanked": w["join"]["friend"] == "PAL" })) }
                else if w["usage"] == true { (200, json!({ "used": 3, "limit": 200 })) }
                else if w["plan"] == true { (200, json!({ "model": "gemini-3.8-live", "setup": {} })) } else
                if w["warm"] == true { (200, json!({ "ok": true })) } else if w["talk"].is_object() {
                    let t = w["talk"]["text"].as_str().unwrap(); if t == "slow" { tokio::time::sleep(Duration::from_secs(9)).await; }
                    match t { "sleep" => (410, json!({ "error": "Everyone is asleep." })), "gone" => (401, json!({ "error": "Sign in again." })), "broken" => (200, json!("?")),
                        _ => (200, json!({ "acts": [{ "react": "love", "also": true }, { "reply": format!("[[>>wink]] {t}!") }], "by": "x" })) }
                } else { let step = w["step"].as_u64().unwrap(); match step { 0 | 2 => (200, json!({ "url": format!("{live}/{step}"), "hello": { "setup": step }, "model": "gemini-3.8-live" })), 1 => (502, json!({ "more": true })), _ => (410, json!({ "error": "Everyone is asleep." })) } } } };
            let out = out.to_string(); let _ = s.write_all(format!("HTTP/1.1 {status} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{out}", out.len()).as_bytes()).await;
        });
    }});
    tokio::spawn(async move { loop {
        let (s, _) = ws.accept().await.unwrap();
        tokio::spawn(async move {
            let mut w = tokio_tungstenite::accept_async(s).await.unwrap(); let (mut step, mut n, mut eyes) = (9, 0, 0);
            while let Some(Ok(m)) = w.next().await {
                let Ok(v) = serde_json::from_slice::<Value>(&m.into_data()) else { continue }; let mut out = vec![];
                let mut call = |name: &str, a: Value| { n += 1; json!({ "toolCall": { "functionCalls": [{ "id": format!("c{n}"), "name": name, "args": a }] } }) };
                if let Some(s) = v["setup"].as_u64() { step = s; out.push(json!({ "setupComplete": {} })); }
                // The picture has to come after the answer and before the words, or he does not look at it.
                if v["realtimeInput"]["video"]["mimeType"] == "image/jpeg" && eyes == 1 { eyes = 2; }
                if let Some(t) = v["realtimeInput"]["text"].as_str().filter(|t| t.starts_with("The screen now")) { assert_eq!(eyes, 2); eyes = 0; out.push(call("done", json!({ "summary": t.split("As text:\n").nth(1).unwrap() }))); }
                else if let Some(t) = v["realtimeInput"]["text"].as_str() {
                    if step == 0 { out.push(json!({ "goAway": {} })) }
                    else if t == "read me" { out.push(json!({ "serverContent": { "modelTurn": { "parts": [{ "inlineData": { "data": "AAAA" } }] } } })); out.push(json!({ "serverContent": { "turnComplete": true } })); }
                    else if t.contains("The job: talk first") && !t.starts_with("Go on.") { for _ in 0..2 { out.push(json!({ "serverContent": { "turnComplete": true } })); } }
                    else if t.starts_with("Go on.") { out.push(call("done", json!({ "summary": "Fine, done." }))); }
                    else if t.contains("The job: forever") { out.push(call("scroll", json!({ "way": "down" }))); }
                    else { assert!(t.contains("The browser now:\nblank")); out.push(call("go", json!({ "address": "lisbon weather" }))); }
                }
                if v["realtimeInput"].get("activityEnd").is_some() { out.push(if step == 0 { json!({ "goAway": {} }) } else { call("wrote", json!({ "text": "oi tudo bem" })) }); }
                for r in v["toolResponse"]["functionResponses"].as_array().into_iter().flatten().filter(|r| r["name"] != "wrote") { let how = r["response"]["result"].as_str().unwrap();
                    out.push(if how.starts_with("Done. Here comes") { eyes = 1; call("tap", json!({ "early": true })) } else if how == "more" { call("scroll", json!({ "way": "down" })) } else if how.starts_with("Time is up") { call("done", json!({ "summary": "Half of it." })) } else { call("done", json!({ "summary": format!("{how}<ctrl94>thought") })) }); }
                for o in out { let _ = w.send(Message::text(o.to_string())).await; }
            }
        });
    }});
    (base, asked)
}

fn folder(n: &str) -> std::path::PathBuf { let f = std::env::temp_dir().join(format!("rocks-{n}-{}", std::process::id())); let _ = std::fs::remove_dir_all(&f); f }
async fn go(e: &Engine, id: &str, w: Value, text: &str) -> (Result<(), String>, Vec<Value>) { let got = Mutex::new(vec![]); let r = e.turn(id, &w, Say { text: text.into(), ..Default::default() }, |a| got.lock().unwrap().push(a)).await; (r, got.into_inner().unwrap()) }
/// The app's side of the browser: it does each move and says what the page looks like.
async fn job(e: &Arc<Engine>, id: &str, job: &str, page: &'static str, picture: &'static str) -> (Result<(), String>, Vec<Value>) {
    let got = Mutex::new(vec![]); let (e2, id2) = (e.clone(), id.to_string());
    let r = e.hands(id, &json!({ "hands": true }), job, "blank", picture, |a| { if let Some(c) = a["id"].as_str() { e2.did(&id2, "old".into(), "".into(), "late".into(), "".into()); if !picture.is_empty() { e2.see(&id2, "MOVING".into()); } e2.did(&id2, c.into(), "".into(), page.into(), picture.into()); } got.lock().unwrap().push(a) }).await; (r, got.into_inner().unwrap())
}

#[tokio::test(flavor = "multi_thread")]
async fn a_whole_day() {
    let (base, asked) = world().await; let dir = folder("day"); let e = Arc::new(Engine::at(&base, &dir, 53911));
    assert!(e.me().is_none()); assert_eq!(go(&e, "a", json!({ "rock": "P" }), "hi").await.0, Err("signed out".into()));

    // signing in: the browser comes back to this device
    let sign = { let e = e.clone(); tokio::spawn(async move { e.sign_in("google", "", |u| { assert!(u.contains("code_challenge=")); Ok(()) }).await }) };
    tokio::time::sleep(Duration::from_millis(120)).await;
    let page = reqwest::get("http://127.0.0.1:53911/callback?code=c").await.unwrap().text().await.unwrap(); assert!(page.contains("You're in."));
    assert_eq!(sign.await.unwrap().unwrap()["name"], "Pat"); assert_eq!(e.me().unwrap()["email"], "p@x.y");

    // talking: the wish goes along whole, the acts come back in order
    let (r, got) = go(&e, "a", json!({ "rock": "P", "soul": ["Short."] }), "hi").await; r.unwrap();
    assert_eq!(got, [json!({ "react": "love", "also": true }), json!({ "reply": "[[>>wink]] hi!" })]);
    assert_eq!(asked.lock().unwrap()[0], json!({ "talk": { "rock": "P", "soul": ["Short."], "text": "hi" } }));
    // a voice note with a picture: the ears write it down, the brain gets the words
    let got = Mutex::new(vec![]); e.turn("n", &json!({}), Say { picture: "PIC".into(), voice: vec!["AAAB".into()], ..Default::default() }, |a| got.lock().unwrap().push(a)).await.unwrap();
    assert_eq!(got.into_inner().unwrap()[0], json!({ "heard": "oi tudo bem" })); assert_eq!(asked.lock().unwrap().last().unwrap(), &json!({ "talk": { "text": "oi tudo bem", "picture": "PIC" } }));
    // when it goes wrong, it says how
    for (t, how) in [("sleep", "Everyone is asleep."), ("gone", "signed out"), ("broken", "That did not work. Try again.")] { assert_eq!(go(&e, "a", json!({}), t).await.0, Err(how.into())); }
    // waking the server once is enough
    let before = asked.lock().unwrap().len(); e.warm().await.unwrap(); e.warm().await.unwrap(); assert_eq!(asked.lock().unwrap().len(), before + 1);
    // stop means stop
    let late = { let e = e.clone(); tokio::spawn(async move { go(&e, "b", json!({ "rock": "Q" }), "slow").await.0 }) }; tokio::time::sleep(Duration::from_millis(80)).await; e.stop("b"); assert_eq!(late.await.unwrap(), Err("stopped".into()));

    // his voice. The ears found out that the first two are no good, so it goes straight to the one that works
    { let l = asked.lock().unwrap(); assert_eq!(l.iter().filter_map(|w| w["step"].as_u64()).collect::<Vec<_>>(), [0, 1, 2]); } asked.lock().unwrap().clear(); let steps = || asked.lock().unwrap().iter().map(|w| w["step"].as_u64().unwrap()).collect::<Vec<_>>();
    assert_eq!(go(&e, "v", json!({ "read": true }), "read me").await.1, [json!({ "sound": "AAAA" }), json!({ "end": true })]); assert_eq!(steps(), [2]);
    let t = Instant::now(); go(&e, "v", json!({ "read": true }), "read me").await.0.unwrap(); assert!(t.elapsed() < Duration::from_millis(500)); assert_eq!(steps().len(), 1);
    go(&e, "v", json!({ "read": true, "voice": "Puck" }), "read me").await.0.unwrap(); assert_eq!(steps(), [2, 2]);

    // the hands: a move, the new page, and how it went
    let (r, got) = job(&e, "web", "weather", "sunny", "").await; r.unwrap();
    assert_eq!(got, [json!({ "hand": "go", "args": { "address": "lisbon weather" }, "id": "c1" }), json!({ "done": "sunny" })]);
    assert_eq!(job(&e, "web", "talk first", "", "").await.1, [json!({ "done": "Fine, done." })]);
    // with eyes: he looks first, and what he wanted before he looked is not done
    let (r, got) = job(&e, "web", "weather", "rain", "PIC").await; r.unwrap(); assert_eq!(got.len(), 2); assert_eq!(got[1], json!({ "done": "rain" }));
    // it never runs around forever
    let (r, got) = job(&e, "web", "forever", "more", "").await; r.unwrap(); assert_eq!(got.len(), 161); assert_eq!(got[160], json!({ "done": "Half of it." }));
    // waiting for you to sign in: only stop ends it
    let wait = { let e = e.clone(); tokio::spawn(async move { e.hands("w2", &json!({ "hands": true }), "weather", "blank", "", |_| {}).await }) }; tokio::time::sleep(Duration::from_millis(300)).await; assert!(!wait.is_finished()); e.stop("w2"); assert_eq!(wait.await.unwrap(), Err("stopped".into()));

    e.save(&json!({ "n": 1 })).unwrap(); e.save(&json!({ "n": 2 })).unwrap(); assert_eq!(e.load()["n"], 2);
    std::fs::write(dir.join("rocks.json"), "{ half").unwrap(); assert_eq!(e.load()["n"], 1);
    e.sign_out().await; assert!(e.me().is_none()); let _ = std::fs::remove_dir_all(dir);
}

#[tokio::test]
async fn no_wifi_is_not_a_sign_out() {
    let dir = folder("off"); std::fs::create_dir_all(&dir).unwrap(); std::fs::write(dir.join("session"), r#"{"user":{"name":"Pat"},"refresh":"r"}"#).unwrap();
    let e = Engine::at("http://127.0.0.1:9", &dir, 53912); assert_eq!(go(&e, "a", json!({}), "hi").await.0, Err("offline".into())); assert_eq!(e.warm().await, Err("offline".into())); assert_eq!(e.me().unwrap()["name"], "Pat"); let _ = std::fs::remove_dir_all(dir);
}

/// The app is closed: the letter the page left, the time, and the weather where you are.
#[tokio::test(flavor = "multi_thread")]
async fn a_routine_without_the_app() {
    let (server, asked) = world().await; let f = folder("due"); let e = Engine::at(&server, &f, 0); let here = json!({ "city": "Curitiba", "lat": -25.4, "lon": -49.3 });
    let letter = json!({ "text": "(do: a \"quoted\" thing)", "wish": { "rock": "P", "now": "{{now}}" } }).to_string();
    assert_eq!(e.errand(&letter, "Friday", &json!({})).await["oops"], "signed out");
    std::fs::write(f.join("session"), json!({ "user": {}, "refresh": "r" }).to_string()).unwrap();
    let did = e.errand(&letter, "Friday", &here).await; assert_eq!(did["acts"][1]["reply"], "[[>>wink]] (do: a \"quoted\" thing)!");
    assert_eq!(asked.lock().unwrap().last().unwrap()["talk"]["now"], "Friday. They are in Curitiba. Weather there in Celsius: 21 now, feels like 22, rain, wind 9 km/h. Today rain, 16 to 24, 80% chance of rain. Tomorrow clear, 15 to 27, 0% chance of rain");
    assert_eq!(e.errand(&json!({ "text": "sleep", "wish": {} }).to_string(), "", &json!({})).await, json!({ "full": false, "oops": "Everyone is asleep." })); assert_eq!(e.errand("{ half", "", &json!({})).await["oops"], "");
    e.choose(&json!({ "on": "key", "url": format!("{server}/v1"), "model": "llama", "key": "good" })).unwrap();
    let own = json!({ "text": "x", "wish": { "messages": [{ "role": "user", "content": "({{now}}) x" }] } }).to_string(); assert_eq!(e.errand(&own, "Friday \"8\"", &json!({})).await, json!({ "raw": "[[>>wink]] own (Friday \"8\") x" })); let _ = std::fs::remove_dir_all(f);
}

#[tokio::test(flavor = "multi_thread")]
async fn your_own_brain() {
    let (server, asked) = world().await; let f = folder("own"); let e = Engine::at(&server, &f, 0);
    std::fs::write(f.join("session"), json!({ "user": {}, "refresh": "r" }).to_string()).unwrap();
    assert_eq!(e.mine(), json!({ "on": "rocks", "url": "", "model": "", "key": false, "google": false }));
    assert_eq!(e.join("pt", "PAL").await.unwrap()["thanked"], true); assert_eq!(e.usage().await.unwrap()["used"], 3);
    assert_eq!(e.sky(-25.43, -49.27).await.unwrap()["current"]["temperature_2m"], 21); assert!(e.sky(200.0, 0.0).await.is_err());
    assert_eq!(e.find(&server, "bad").await, Err("That key was not accepted.".into()));
    let there = e.find(&server, "good").await.unwrap(); assert_eq!(there, json!({ "url": format!("{server}/v1"), "models": ["llama"] }));
    assert!(e.choose(&json!({ "on": "key", "url": "http://example.com/v1", "model": "x", "key": "k" })).is_err(), "no key without https");
    let mine = e.choose(&json!({ "on": "key", "url": there["url"], "model": "llama", "key": "good" })).unwrap(); assert_eq!(mine["key"], true); assert!(!mine.to_string().contains("good"));
    let (r, got) = go(&e, "a", json!({ "messages": [{ "role": "user", "content": "hi {{heard}}" }] }), "there").await; assert!(r.is_ok()); assert_eq!(got, [json!({ "raw": "[[>>wink]] own hi there" })]);
    assert!(asked.lock().unwrap().iter().all(|w| w.get("talk").is_none()), "our server never saw it");
    // it is still there next time, and the same address does not need the key again. Another one does.
    let e = Engine::at(&server, &f, 0); assert_eq!(e.mine()["model"], "llama"); e.choose(&json!({ "on": "key", "url": there["url"], "model": "other" })).unwrap(); assert_eq!(e.mine()["key"], true);
    assert_eq!(e.choose(&json!({ "on": "computer", "url": "http://192.168.1.9:1234/v1", "model": "m" })).unwrap()["key"], false);
    e.choose(&json!({ "google": "AQ.bad" })).unwrap(); let (r, _) = go(&e, "v", json!({ "read": true }), "read me").await; assert_eq!(r, Err("Google did not take your key. Look at it in settings.".into()));
    e.sign_out().await; assert_eq!(e.mine()["on"], "rocks"); assert!(!f.join("own.json").exists());
}

//! Waits on this device for the browser to come back from signing in.
use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use sha2::{Digest, Sha256};
use std::time::Duration;
use tokio::{io::{AsyncReadExt, AsyncWriteExt}, net::TcpListener};

/// A secret only we know, and its fingerprint for the browser. So a stolen code is worth nothing.
pub fn secret() -> Result<(String, String), String> {
    let mut random = [0u8; 32];
    getrandom::fill(&mut random).map_err(|_| "This device gave no random numbers.")?;
    let verifier = URL_SAFE_NO_PAD.encode(random);
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(&verifier));
    Ok((verifier, challenge))
}

pub async fn listen(port: u16) -> Result<TcpListener, String> {
    for _ in 0..30 { // a sign-in we just replaced may still hold it for a moment
        if let Ok(l) = TcpListener::bind(("127.0.0.1", port)).await { return Ok(l) }
        tokio::time::sleep(Duration::from_millis(30)).await;
    }
    Err("Another app is signing in right now. Close it and try again.".into())
}

pub async fn wait(listener: TcpListener) -> Result<String, String> {
    loop {
        let Ok((mut stream, _)) = listener.accept().await else { continue };
        let mut buffer = vec![0u8; 8192];
        let Ok(Ok(n)) = tokio::time::timeout(Duration::from_secs(2), stream.read(&mut buffer)).await else { continue };
        let answer = String::from_utf8_lossy(&buffer[..n]).lines().next().and_then(read);
        let (status, page) = match &answer { Some(a) => ("200 OK", landing(a.is_ok())), None => ("404 Not Found", String::new()) };
        let _ = stream.write_all(format!("HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\n\r\n{page}", page.len()).as_bytes()).await;
        let _ = stream.shutdown().await;
        if let Some(answer) = answer { return answer }
    }
}

fn read(line: &str) -> Option<Result<String, String>> {
    let link = reqwest::Url::parse("http://127.0.0.1").ok()?.join(line.strip_prefix("GET ")?.split(' ').next()?).ok()?;
    if link.path() != "/callback" { return None }
    let get = |key| link.query_pairs().find(|(k, _)| k == key).map(|(_, v)| v.into_owned());
    match (get("code"), get("error_description").or(get("error"))) { (Some(code), _) => Some(Ok(code)), (_, Some(why)) => Some(Err(why)), _ => None }
}

/// On a phone the button goes straight back into the app.
fn landing(worked: bool) -> String {
    let (title, text, eyes) = if worked { ("You're in.", "Pebble is waiting.", "<path d='M62 96q12-20 24 0M114 96q12-20 24 0'/>") } else { ("That didn't work.", "Go back to Rocks and try again.", "<path d='M62 88q12 12 24 0M114 88q12 12 24 0'/>") };
    let back = if cfg!(target_os = "android") { "<a href='intent://back#Intent;scheme=rocksapp;package=com.dotmoon.rocks;end'>Back to Rocks</a><script>location.href=document.querySelector('a').href</script>" } else { "" };
    format!("<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Rocks</title><style>body{{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;background:#17171a;color:#fff;font:500 17px Inter,system-ui,sans-serif;text-align:center}}h1{{font-size:40px;letter-spacing:-.04em;font-weight:500;margin:26px 0 4px}}p{{margin:0;color:#9b9ba6}}a{{margin-top:34px;background:#fff;color:#17171a;text-decoration:none;padding:17px 30px;border-radius:99px}}</style><svg width=150 viewBox='0 0 200 200' fill=none stroke='#17171a' stroke-width=11 stroke-linecap=round><circle cx=100 cy=100 r=100 fill='#fff' stroke=none />{eyes}</svg><h1>{title}</h1><p>{text}</p>{back}")
}

#[cfg(test)]
mod tests {
    #[test]
    fn reads_the_way_back() {
        assert_eq!(super::read("GET /callback?code=abc HTTP/1.1"), Some(Ok("abc".into())));
        assert_eq!(super::read("GET /callback?error=x&error_description=No%20way HTTP/1.1"), Some(Err("No way".into())));
        assert_eq!(super::read("GET /favicon.ico HTTP/1.1"), None);
    }
}

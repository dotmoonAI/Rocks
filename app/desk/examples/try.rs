//! Tries eyes and hands on the screen that is open: cargo run -p rocks-desk --example try -- look | type "text" | key ctrl+a | tap 3 | open "Mousepad" | watch
fn main() -> Result<(), String> {
    #[cfg(any(target_os = "linux", windows))]
    {
        use rocks_desk::{words, Button, Desk}; use std::{sync::Arc, time::{Duration, Instant}}; let a: Vec<String> = std::env::args().skip(1).collect(); let arg = |i: usize| a.get(i).cloned().unwrap_or_default(); let d = Desk::open(Arc::default())?;
        match arg(0).as_str() {
            "type" => d.text(&arg(1), Duration::from_millis(8))?, "key" => d.key(&arg(1))?, "tap" => { let t = d.things(); let (x, y) = t[arg(1).parse::<usize>().unwrap() - 1].at.mid(); d.tap(x, y, Button::Left, 1)? }
            "open" => { let app = d.find(&arg(1)).ok_or("No such app.")?; println!("{app:?}"); d.launch(&app)? }
            "watch" => { Desk::watch(|y| println!("{y:?}"))?; std::thread::sleep(Duration::from_secs(arg(1).parse().unwrap_or(10))) }
            _ => { let t = Instant::now(); let s = d.grab()?; let took = t.elapsed(); let small = s.small(1280).jpeg(); println!("screen {:?}, picture {took:?}, {} KB, packed after {:?}", d.size(), small.len() * 3 / 4096, t.elapsed()); let t = Instant::now(); let (f, th) = (d.front(), d.things()); println!("{} things in {:?}\n{}", th.len(), t.elapsed(), words(&f, &th, d.size())) }
        }
    }
    Ok(())
}

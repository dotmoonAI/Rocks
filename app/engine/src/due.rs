//! A routine with the app closed. There is no page, so the letter was written before, and only the time and the weather are filled in here.
use crate::{Engine, Say};
use serde_json::{json, Value};
use std::sync::Mutex;

/// The same words as SKY in design/live.js.
fn word(code: i64) -> &'static str { [(0, "clear"), (2, "some clouds"), (3, "cloudy"), (48, "fog"), (57, "drizzle"), (67, "rain"), (77, "snow"), (82, "showers"), (86, "snow showers"), (99, "thunderstorm")].iter().find(|x| code <= x.0).map_or("unclear", |x| x.1) }

fn weather(city: &str, sky: &Value) -> Option<String> {
    let (n, d) = (&sky["current"], &sky["daily"]); let num = |v: &Value| v.as_f64().map(|x| x.round() as i64);
    let day = |i: usize| Some(format!("{}, {} to {}, {}% chance of rain", word(d["weather_code"][i].as_i64()?), num(&d["temperature_2m_min"][i])?, num(&d["temperature_2m_max"][i])?, num(&d["precipitation_probability_max"][i]).unwrap_or(0)));
    Some(format!(". They are in {city}. Weather there in Celsius: {} now, feels like {}, {}, wind {} km/h. Today {}. Tomorrow {}", num(&n["temperature_2m"])?, num(&n["apparent_temperature"])?, word(n["weather_code"].as_i64()?), num(&n["wind_speed_10m"])?, day(0)?, day(1)?))
}

impl Engine {
    /// letter: { text, wish }, with {{now}} where the time goes. Gives back { acts } from our server, { raw } from your own brain, or { oops }.
    pub async fn errand(&self, letter: &str, now: &str, place: &Value) -> Value {
        let city = place["city"].as_str().unwrap_or_default(); let mut now = now.to_string();
        if let (Some(lat), Some(lon), false) = (place["lat"].as_f64(), place["lon"].as_f64(), city.is_empty()) { now += &self.sky(lat, lon).await.ok().and_then(|s| weather(city, &s)).unwrap_or_else(|| format!(". They are in {city}.")); }
        let quoted = json!(now).to_string(); let Ok(letter) = serde_json::from_str::<Value>(&letter.replace("{{now}}", &quoted[1..quoted.len() - 1])) else { return json!({ "oops": "" }) };
        let did = Mutex::new(vec![]); let say = Say { text: letter["text"].as_str().unwrap_or_default().into(), ..Default::default() };
        match self.turn("due", &letter["wish"], say, |a| did.lock().unwrap().push(a)).await {
            Err(e) => json!({ "full": e.starts_with("That is all for today"), "oops": e }),
            Ok(()) => { let acts = did.into_inner().unwrap(); match acts.iter().find_map(|a| a["raw"].as_str()) { Some(raw) => json!({ "raw": raw }), None => json!({ "acts": acts }) } }
        }
    }
}

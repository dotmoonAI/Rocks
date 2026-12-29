//! The weather, straight from this device. Open-Meteo gets a rounded place and nothing about you.
use crate::{Engine, OFFLINE};
use serde_json::Value;
use std::time::Duration;

impl Engine {
    pub async fn sky(&self, lat: f64, lon: f64) -> Result<Value, String> {
        if !(-90.0..=90.0).contains(&lat) || !(-180.0..=180.0).contains(&lon) { return Err("That is nowhere.".into()) }
        let url = format!("{}/v1/forecast?latitude={lat:.1}&longitude={lon:.1}&current=temperature_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=2&timezone=auto", self.weather);
        let sent = self.plain.get(url).timeout(Duration::from_secs(8)).send().await.map_err(|_| OFFLINE)?;
        if !sent.status().is_success() { return Err("No weather right now.".into()) } sent.json().await.map_err(|_| "No weather right now.".into())
    }
}

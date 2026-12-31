//! One picture of the screen. What is yours gets painted over before it is packed, so it never leaves the computer.
use crate::Spot;
use base64::{engine::general_purpose::STANDARD, Engine as _};

/// Red, green, blue, row by row.
#[derive(Clone, Default)]
pub struct Shot { pub w: usize, pub h: usize, pub rgb: Vec<u8> }

impl Shot {
    /// From what screens give: blue, green, red and one to spare.
    pub fn from_bgrx(w: usize, h: usize, data: &[u8], row: usize) -> Self {
        let mut rgb = Vec::with_capacity(w * h * 3); for y in 0..h { for p in data[y * row..y * row + w * 4].chunks_exact(4) { rgb.extend([p[2], p[1], p[0]]) } } Self { w, h, rgb }
    }
    /// Your own fields and windows become one flat grey.
    pub fn veil(&mut self, spots: &[Spot]) {
        for s in spots { let s = Spot { x: s.x - 3, y: s.y - 3, w: s.w + 6, h: s.h + 6 }.both(&Spot { x: 0, y: 0, w: self.w as i32, h: self.h as i32 }); if s.empty() { continue }
            for y in s.y..s.y + s.h { let a = (y as usize * self.w + s.x as usize) * 3; self.rgb[a..a + s.w as usize * 3].fill(0x8a) } }
    }
    /// Smaller, so it is quick to send and still easy to read. Every new pixel is the middle of the ones it stands for.
    pub fn small(&self, most: usize) -> Self {
        let long = self.w.max(self.h); if long <= most || long == 0 { return self.clone() }
        let (w, h) = ((self.w * most / long).max(1), (self.h * most / long).max(1)); let mut rgb = Vec::with_capacity(w * h * 3);
        for y in 0..h { let (a, b) = (y * self.h / h, ((y + 1) * self.h / h).max(y * self.h / h + 1)); for x in 0..w { let (c, d) = (x * self.w / w, ((x + 1) * self.w / w).max(x * self.w / w + 1)); let mut sum = [0u32; 3];
            for v in a..b { for p in self.rgb[(v * self.w + c) * 3..(v * self.w + d) * 3].chunks_exact(3) { for k in 0..3 { sum[k] += p[k] as u32 } } } let n = ((b - a) * (d - c)) as u32; rgb.extend(sum.map(|s| (s / n) as u8)); } }
        Self { w, h, rgb }
    }
    /// Packed the way the line to him wants it.
    pub fn jpeg(&self) -> String { let mut out = vec![]; match jpeg_encoder::Encoder::new(&mut out, 72).encode(&self.rgb, self.w as u16, self.h as u16, jpeg_encoder::ColorType::Rgb) { Ok(()) => STANDARD.encode(out), Err(_) => String::new() } }
    /// Changes only when something on the screen moved.
    pub fn mark(&self) -> u64 { self.rgb.iter().step_by(7).fold(0xcbf29ce484222325, |h, b| (h ^ *b as u64).wrapping_mul(0x100000001b3)) }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn paints_over_what_is_yours() {
        let mut s = Shot { w: 100, h: 50, rgb: vec![255; 15000] }; s.veil(&[Spot { x: 90, y: 40, w: 40, h: 40 }, Spot { x: -20, y: -20, w: 25, h: 25 }, Spot { x: 500, y: 0, w: 9, h: 9 }]);
        let at = |x: usize, y: usize| s.rgb[(y * 100 + x) * 3]; assert_eq!([at(99, 49), at(87, 37), at(86, 40), at(0, 0), at(7, 7), at(50, 20)], [0x8a, 0x8a, 255, 0x8a, 0x8a, 255]);
        let t = s.small(50); assert_eq!((t.w, t.h, t.rgb.len()), (50, 25, 3750)); assert!(t.jpeg().starts_with("/9j/"));
    }
}

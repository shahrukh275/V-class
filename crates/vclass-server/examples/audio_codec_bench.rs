//! Release-mode timing for the C++ relay audio hot path.
//!
//! Run with: cargo run --release -p vclass-server --example audio_codec_bench
//! The frame is 60 ms of 16 kHz speech-band sine, the shape the browser publishes.

#[path = "../src/audio_codec.rs"]
mod audio_codec;

use std::time::Instant;

fn main() {
    const SAMPLES: usize = 960;
    const ROUNDS: usize = 100_000;
    let pcm: Vec<i16> = (0..SAMPLES)
        .map(|i| (12_000.0 * (2.0 * std::f64::consts::PI * 220.0 * i as f64 / 16_000.0).sin()) as i16)
        .collect();

    let encode_start = Instant::now();
    let mut bytes = 0usize;
    for _ in 0..ROUNDS {
        bytes += audio_codec::encode(&pcm).map(|frame| frame.len()).unwrap_or(0);
    }
    let encode = encode_start.elapsed();

    let level_start = Instant::now();
    let mut level = 0.0f64;
    for _ in 0..ROUNDS {
        level += audio_codec::rms(&pcm);
    }
    let level_time = level_start.elapsed();

    let frame = audio_codec::encode(&pcm).expect("encoded");
    let decode_start = Instant::now();
    for _ in 0..ROUNDS {
        let _ = audio_codec::decode(&frame);
    }
    let decode = decode_start.elapsed();

    println!("frame: {SAMPLES} samples, {bytes} encoded bytes over {ROUNDS} rounds");
    println!("encode + level: {:.2} µs/frame", encode.as_secs_f64() * 1e6 / ROUNDS as f64);
    println!("level only:     {:.2} µs/frame (sum {level:.1})", level_time.as_secs_f64() * 1e6 / ROUNDS as f64);
    println!("decode:         {:.2} µs/frame", decode.as_secs_f64() * 1e6 / ROUNDS as f64);
    println!("ADPCM frame size: {} bytes for {} PCM bytes", frame.len(), SAMPLES * 2);
}

//! Safe Rust wrapper around the C++ IMA ADPCM kernel (`cpp/audio_codec.cpp`).
//!
//! The kernel is allocation-free and stateless per frame. Rust still owns validation, limits and
//! the relay; C++ only does the sample loop, which is the audio hot path in `Languages.md` §1.3.

use std::os::raw::c_uchar;

const MAX_SAMPLES: usize = 0xffff;

extern "C" {
    fn vclass_adpcm_encode(
        pcm: *const i16,
        samples: usize,
        out: *mut c_uchar,
        capacity: usize,
    ) -> usize;
    fn vclass_adpcm_decode(
        data: *const c_uchar,
        bytes: usize,
        out: *mut i16,
        capacity: usize,
    ) -> usize;
    fn vclass_pcm16_rms(pcm: *const i16, samples: usize) -> f64;
}

/// Normalised RMS of one PCM16 frame (0..1), computed in the C++ hot path.
pub fn rms(pcm: &[i16]) -> f64 {
    if pcm.is_empty() {
        return 0.0;
    }
    unsafe { vclass_pcm16_rms(pcm.as_ptr(), pcm.len()).clamp(0.0, 1.0) }
}

/// Encodes one PCM16 frame. Returns `None` for an empty/oversized frame or an undersized buffer.
pub fn encode(pcm: &[i16]) -> Option<Vec<u8>> {
    if pcm.is_empty() || pcm.len() > MAX_SAMPLES {
        return None;
    }
    let capacity = 6 + (pcm.len() - 1 + 1) / 2;
    let mut out = vec![0u8; capacity];
    let written = unsafe { vclass_adpcm_encode(pcm.as_ptr(), pcm.len(), out.as_mut_ptr(), out.len()) };
    if written == 0 {
        None
    } else {
        out.truncate(written);
        Some(out)
    }
}

/// Decodes one frame produced by `encode`. Used by tests and by a future server-side recorder.
#[allow(dead_code)]
pub fn decode(frame: &[u8]) -> Option<Vec<i16>> {
    if frame.len() < 6 {
        return None;
    }
    let samples = usize::from(u16::from_le_bytes([frame[4], frame[5]]));
    if samples == 0 {
        return None;
    }
    let mut out = vec![0i16; samples];
    let produced = unsafe { vclass_adpcm_decode(frame.as_ptr(), frame.len(), out.as_mut_ptr(), out.len()) };
    if produced == 0 {
        None
    } else {
        out.truncate(produced);
        Some(out)
    }
}

/// A frame's declared sample count, checked against the frame length before allocation.
#[allow(dead_code)]
pub fn declared_samples(frame: &[u8]) -> Option<usize> {
    if frame.len() < 6 {
        return None;
    }
    let samples = usize::from(u16::from_le_bytes([frame[4], frame[5]]));
    let needed = 6 + samples.saturating_sub(1).div_ceil(2);
    if samples == 0 || samples > MAX_SAMPLES || frame.len() < needed {
        return None;
    }
    Some(samples)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sine(samples: usize, amplitude: f64) -> Vec<i16> {
        (0..samples)
            .map(|i| (amplitude * (2.0 * std::f64::consts::PI * 440.0 * i as f64 / 16_000.0).sin()) as i16)
            .collect()
    }

    #[test]
    fn adpcm_round_trip_keeps_speech_band_signal() {
        let pcm = sine(960, 12_000.0);
        let encoded = encode(&pcm).expect("encoded");
        assert!(encoded.len() < pcm.len() * 2 / 3, "4-bit codec must shrink PCM16");
        let decoded = decode(&encoded).expect("decoded");
        assert_eq!(decoded.len(), pcm.len());
        let (mut dot, mut aa, mut bb) = (0.0f64, 0.0f64, 0.0f64);
        for (a, b) in pcm.iter().zip(decoded.iter()) {
            dot += f64::from(*a) * f64::from(*b);
            aa += f64::from(*a) * f64::from(*a);
            bb += f64::from(*b) * f64::from(*b);
        }
        assert!(dot / (aa * bb).sqrt() > 0.99);
    }

    #[test]
    fn level_matches_the_signal_and_silence_is_zero() {
        let pcm = sine(960, 16_000.0);
        let level = rms(&pcm);
        assert!((level - 16_000.0 / 32_768.0 / 2f64.sqrt()).abs() < 0.01, "{level}");
        assert_eq!(rms(&[]), 0.0);
        assert_eq!(rms(&vec![0i16; 320]), 0.0);
        assert!((rms(&vec![32_767i16; 320]) - 1.0).abs() < 0.001);
    }

    #[test]
    fn malformed_frames_are_refused() {
        assert!(encode(&[]).is_none());
        assert!(decode(&[]).is_none());
        assert!(decode(&[0, 0, 0, 0, 0, 0]).is_none());
        assert!(declared_samples(&[0, 0, 0, 0, 2, 0]).is_none());
    }

    #[test]
    fn declared_sample_count_matches_header() {
        let pcm = sine(320, 8_000.0);
        let encoded = encode(&pcm).unwrap();
        assert_eq!(declared_samples(&encoded), Some(320));
    }
}

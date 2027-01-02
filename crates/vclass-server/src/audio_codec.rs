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
    fn vclass_decimate(
        pcm: *const i16,
        samples: usize,
        factor: usize,
        out: *mut i16,
        capacity: usize,
    ) -> usize;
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

/// The relay's sample rate. The teacher's voice is always broadcast at 16 kHz PCM16.
pub const RELAY_RATE: u32 = 16_000;

/// Rates the C++ kernel can reach by integer decimation. 44.1 kHz is not one of them: it needs a fractional ratio, and
/// aliasing a teacher's voice to avoid a resampler would trade a dialect for a whistle.
pub fn decimation_factor(input_rate: u32) -> Option<usize> {
    if input_rate < RELAY_RATE || input_rate % RELAY_RATE != 0 {
        return None;
    }
    let factor = (input_rate / RELAY_RATE) as usize;
    (2..=8).contains(&factor).then_some(factor)
}

/// One teacher frame at its recorded rate → the relay's 16 kHz, through the C++ kernel.
/// `None` when the rate is not an integer multiple or the frame is too short to decimate.
pub fn downsample_to_relay_rate(pcm: &[i16], input_rate: u32) -> Option<Vec<i16>> {
    if input_rate == RELAY_RATE {
        return Some(pcm.to_vec());
    }
    let factor = decimation_factor(input_rate)?;
    let produced = pcm.len() / factor;
    if produced == 0 {
        return None;
    }
    let mut out = vec![0i16; produced];
    let written = unsafe { vclass_decimate(pcm.as_ptr(), pcm.len(), factor, out.as_mut_ptr(), out.len()) };
    if written == 0 {
        return None;
    }
    out.truncate(written);
    Some(out)
}

#[cfg(test)]
mod decimation_tests {
    use super::*;

    /// A constant frame must survive decimation as the same constant: this is the whole correctness claim of the box
    /// filter, and it catches an off-by-one in the tap loop.
    #[test]
    fn decimation_keeps_a_constant_frame_constant() {
        let pcm = vec![1234i16; 480];
        let out = downsample_to_relay_rate(&pcm, 48_000).expect("48 kHz decimates");
        assert_eq!(out.len(), 160);
        assert!(out.iter().all(|sample| *sample == 1234));
    }

    #[test]
    fn decimation_keeps_the_shape_of_a_tone() {
        // 1 kHz at 48 kHz for 20 ms: 960 samples, three cycles. After decimation it is 320 samples at 16 kHz, still
        // three cycles, so the peak-to-peak swing is unchanged and the sample count is a third.
        let pcm: Vec<i16> = (0..960)
            .map(|i| (12_000.0 * (2.0 * std::f64::consts::PI * 1000.0 * (i as f64) / 48_000.0).sin()) as i16)
            .collect();
        let out = downsample_to_relay_rate(&pcm, 48_000).expect("48 kHz decimates");
        assert_eq!(out.len(), 320);
        let peak = out.iter().map(|s| s.unsigned_abs()).max().unwrap_or(0);
        assert!(peak > 9_000, "the tone lost its amplitude: {peak}");
    }

    #[test]
    fn a_fractional_rate_is_refused_rather_than_aliased() {
        assert_eq!(decimation_factor(44_100), None);
        assert_eq!(decimation_factor(16_000), None);
        assert_eq!(decimation_factor(128_000), Some(8));
        assert_eq!(decimation_factor(144_000), None);
        assert_eq!(decimation_factor(32_000), Some(2));
        assert_eq!(decimation_factor(48_000), Some(3));
        assert_eq!(decimation_factor(64_000), Some(4));
        assert!(downsample_to_relay_rate(&[1, 2, 3, 4, 5, 6], 44_100).is_none());
    }

    #[test]
    fn the_relay_rate_itself_is_passed_through() {
        let pcm = vec![7i16; 12];
        assert_eq!(downsample_to_relay_rate(&pcm, RELAY_RATE), Some(pcm));
    }

    #[test]
    fn a_frame_too_short_to_decimate_is_refused() {
        assert!(downsample_to_relay_rate(&[1, 2], 48_000).is_none());
    }
}

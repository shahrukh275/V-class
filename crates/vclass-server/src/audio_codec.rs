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
    fn vclass_resample_to_16k(
        pcm: *const i16,
        samples: usize,
        rate: u32,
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

/// A rate the C++ kernel resamples by an integer factor: 32/48/64/96 kHz, or the relay rate itself.
pub fn decimation_factor(input_rate: u32) -> Option<usize> {
    if input_rate < RELAY_RATE || input_rate % RELAY_RATE != 0 {
        return None;
    }
    let factor = (input_rate / RELAY_RATE) as usize;
    (2..=8).contains(&factor).then_some(factor)
}

/// A rate the kernel reaches with a fractional ratio: 44.1 kHz, the one a laptop microphone really uses.
pub fn fractional_rate(input_rate: u32) -> bool {
    input_rate == 44_100
}

/// Every rate `/api/health` advertises, so a page only sends its native samples when the server can take them.
pub fn supported_rates() -> Vec<u32> {
    let mut rates = vec![RELAY_RATE];
    rates.extend((2..=8).map(|factor| factor as u32 * RELAY_RATE));
    rates.push(44_100);
    rates
}

/// One teacher frame at its recorded rate → the relay's 16 kHz, through the C++ kernel.
/// `None` when the rate is one the kernel cannot take or the frame is too short to convert.
pub fn resample_to_relay_rate(pcm: &[i16], input_rate: u32) -> Option<Vec<i16>> {
    if input_rate == RELAY_RATE {
        return Some(pcm.to_vec());
    }
    let produced = (pcm.len() as u64 * RELAY_RATE as u64 / input_rate as u64) as usize;
    if produced == 0 {
        return None;
    }
    let mut out = vec![0i16; produced];
    let written = if let Some(factor) = decimation_factor(input_rate) {
        unsafe { vclass_decimate(pcm.as_ptr(), pcm.len(), factor, out.as_mut_ptr(), out.len()) }
    } else if fractional_rate(input_rate) {
        unsafe {
            vclass_resample_to_16k(pcm.as_ptr(), pcm.len(), input_rate, out.as_mut_ptr(), out.len())
        }
    } else {
        return None;
    };
    if written == 0 {
        return None;
    }
    out.truncate(written);
    Some(out)
}

/// The integer-decimation path on its own, kept named for the tests that pin the box filter.
#[cfg(test)]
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

#[cfg(test)]
mod resample_tests {
    use super::*;

    fn tone(rate: u32, hertz: f64, milliseconds: u32, amplitude: f64) -> Vec<i16> {
        let count = (rate as f64 * milliseconds as f64 / 1000.0) as usize;
        (0..count)
            .map(|i| (amplitude * (2.0 * std::f64::consts::PI * hertz * i as f64 / rate as f64).sin()) as i16)
            .collect()
    }

    fn peak(pcm: &[i16]) -> i32 {
        pcm.iter().map(|s| (*s as i32).abs()).max().unwrap_or(0)
    }

    /// 44.1 kHz is the rate a laptop microphone really uses, and it is the one rate with no integer factor to 16 kHz.
    #[test]
    fn forty_four_one_becomes_sixteen_with_the_right_sample_count() {
        // 20 ms at 44.1 kHz is 882 samples; at 16 kHz it is 320
        let pcm = tone(44_100, 440.0, 20, 12_000.0);
        assert_eq!(pcm.len(), 882);
        let out = resample_to_relay_rate(&pcm, 44_100).expect("44.1 kHz resamples");
        assert_eq!(out.len(), 320);
    }

    /// The whole point of interpolation instead of dropping samples: a voice in the passband keeps its amplitude.
    #[test]
    fn a_voice_in_the_passband_survives_at_its_own_pitch() {
        let pcm = tone(44_100, 1_000.0, 100, 12_000.0);
        let out = resample_to_relay_rate(&pcm, 44_100).expect("44.1 kHz resamples");
        // 100 ms of 1 kHz is 100 cycles in both rates
        assert_eq!(out.len(), 1_600);
        let level = peak(&out);
        assert!((level as f64 - 12_000.0).abs() / 12_000.0 < 0.1, "the tone lost its amplitude: {level}");
        // and it is still a sine, not a staircase: the sign changes about twice per cycle
        let crossings = out.windows(2).filter(|pair| (pair[0] < 0) != (pair[1] < 0)).count();
        assert!((190..=210).contains(&crossings), "1 kHz at 16 kHz should cross zero ~200 times, saw {crossings}");
    }

    /// A tone above the 16 kHz Nyquist must be filtered, not folded back as a whistle. This is exactly what the old
    /// "44.1 kHz is refused" rule protected, and the windowed-sinc has to keep that promise — measured over the whole
    /// frame, edges included, because a spike at a block boundary is a click every 20 ms.
    #[test]
    fn a_tone_above_the_new_nyquist_is_removed() {
        let pcm = tone(44_100, 12_000.0, 100, 12_000.0);
        let out = resample_to_relay_rate(&pcm, 44_100).expect("44.1 kHz resamples");
        let level = peak(&out);
        assert!(level < 240, "12 kHz was not filtered out: peak {level} of 12000");
    }

    /// A flat frame must stay flat through the whole block, which is what makes a sustained vowel sound steady. The
    /// first and last ~12 output samples are tapered (a block cannot see its neighbours), so the claim is about the
    /// body of the frame, and the taper itself is measured.
    #[test]
    fn a_constant_frame_stays_constant() {
        let pcm = vec![1_000i16; 882];
        let out = resample_to_relay_rate(&pcm, 44_100).expect("44.1 kHz resamples");
        assert_eq!(out.len(), 320);
        assert!(
            out[16..out.len() - 16].iter().all(|sample| (sample - 1_000i16).abs() <= 2),
            "a flat frame gained a ripple in its body: {:?}",
            &out[12..20]
        );
        // the taper is short and smooth: 32 kernel samples at 44.1 kHz is ~12 output samples, 0.7 ms
        assert!(out[0] < 20, "the first sample should be faded in, not a step: {}", out[0]);
        assert_eq!(out[12], 1_000);
        assert!(out[out.len() - 1] < 20);
    }

    #[test]
    fn the_integer_rates_go_through_the_box_filter_unchanged() {
        let pcm = vec![900i16; 960];
        let through_resampler = resample_to_relay_rate(&pcm, 48_000).expect("48 kHz");
        let through_decimation = downsample_to_relay_rate(&pcm, 48_000).expect("48 kHz");
        assert_eq!(through_resampler, through_decimation);
        assert_eq!(through_resampler.len(), 320);
    }

    #[test]
    fn a_rate_the_kernel_does_not_own_is_refused() {
        assert!(resample_to_relay_rate(&[1, 2, 3, 4], 22_050).is_none());
        assert!(resample_to_relay_rate(&[1, 2, 3, 4], 8_000).is_none());
        // a frame shorter than one output sample has nothing to convert
        assert!(resample_to_relay_rate(&[1, 2], 44_100).is_none());
    }

    #[test]
    fn the_health_list_is_the_kernel_list() {
        let rates = supported_rates();
        assert!(rates.contains(&16_000));
        assert!(rates.contains(&44_100));
        assert!(rates.contains(&48_000));
        assert!(!rates.contains(&22_050));
        for rate in rates {
            assert!(resample_to_relay_rate(&tone(rate, 440.0, 20, 1_000.0), rate).is_some(), "{rate} is advertised but refused");
        }
    }
}

// IMA ADPCM (4-bit) for the classroom audio relay.
//
// The relay carries a teacher's 16 kHz mono PCM16 frames to every student. Sending raw PCM is
// ~256 kbit/s per student; this codec cuts that to ~64 kbit/s while keeping the encode/decode
// stateless per frame. It is deliberately a small C++ kernel with no allocation and no external
// library: Rust owns the socket, security and lifecycle, and TypeScript owns playback.
//
// Frame layout (little endian):
//   bytes 0..1  predictor (int16)
//   byte  2     step index (0..88)
//   byte  3     reserved (0)
//   bytes 4..5  sample count (uint16)
//   bytes 6..   packed 4-bit nibbles, low nibble first
//
// Licence: MIT, same as this repository.

#include <cmath>
#include <cstddef>
#include <cstdint>

namespace {

const int kIndexTable[16] = {
    -1, -1, -1, -1, 2, 4, 6, 8,
    -1, -1, -1, -1, 2, 4, 6, 8,
};

const int kStepTable[89] = {
    7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 19, 21, 23, 25, 28, 31, 34, 37, 41, 45,
    50, 55, 60, 66, 73, 80, 88, 97, 107, 118, 130, 143, 157, 173, 190, 209, 230,
    253, 279, 307, 337, 371, 408, 449, 494, 544, 598, 658, 724, 796, 876, 963,
    1060, 1166, 1282, 1411, 1552, 1707, 1878, 2066, 2272, 2499, 2749, 3024, 3327,
    3660, 4026, 4428, 4871, 5358, 5894, 6484, 7132, 7845, 8630, 9493, 10442,
    11487, 12635, 13899, 15289, 16818, 18500, 20350, 22385, 24623, 27086, 29794,
    32767,
};

inline int clamp16(int value) {
    if (value < -32768) return -32768;
    if (value > 32767) return 32767;
    return value;
}

inline int clampIndex(int value) {
    if (value < 0) return 0;
    if (value > 88) return 88;
    return value;
}

}  // namespace

extern "C" {

// Returns the number of bytes written, or 0 when the input is empty or the output buffer is too
// small. `samples` is the number of int16 samples, not bytes.
std::size_t vclass_adpcm_encode(const std::int16_t* pcm, std::size_t samples,
                                std::uint8_t* out, std::size_t capacity) {
    if (pcm == nullptr || out == nullptr || samples == 0 || samples > 0xffff) return 0;
    const std::size_t needed = 6 + (samples - 1 + 1) / 2;
    if (capacity < needed) return 0;

    int predictor = pcm[0];
    int index = 0;
    out[0] = static_cast<std::uint8_t>(predictor & 0xff);
    out[1] = static_cast<std::uint8_t>((predictor >> 8) & 0xff);
    out[2] = static_cast<std::uint8_t>(index);
    out[3] = 0;
    out[4] = static_cast<std::uint8_t>(samples & 0xff);
    out[5] = static_cast<std::uint8_t>((samples >> 8) & 0xff);

    std::size_t at = 6;
    int packed = 0;
    int nibble = 0;
    for (std::size_t i = 1; i < samples; i += 1) {
        const int step = kStepTable[index];
        int diff = static_cast<int>(pcm[i]) - predictor;
        int code = 0;
        if (diff < 0) {
            code = 8;
            diff = -diff;
        }
        int delta = step >> 3;
        if (diff >= step) {
            code |= 4;
            diff -= step;
            delta += step;
        }
        if (diff >= (step >> 1)) {
            code |= 2;
            diff -= step >> 1;
            delta += step >> 1;
        }
        if (diff >= (step >> 2)) {
            code |= 1;
            delta += step >> 2;
        }
        predictor = clamp16((code & 8) ? predictor - delta : predictor + delta);
        index = clampIndex(index + kIndexTable[code]);

        packed |= (code & 0x0f) << (nibble * 4);
        if (nibble == 1) {
            out[at++] = static_cast<std::uint8_t>(packed);
            packed = 0;
            nibble = 0;
        } else {
            nibble = 1;
        }
    }
    if (nibble == 1) out[at++] = static_cast<std::uint8_t>(packed);
    return at;
}

// Returns the decoded sample count, or 0 for a malformed frame / too-small output buffer.
std::size_t vclass_adpcm_decode(const std::uint8_t* data, std::size_t bytes,
                                std::int16_t* out, std::size_t capacity) {
    if (data == nullptr || out == nullptr || bytes < 6) return 0;
    const int predictor0 = static_cast<std::int16_t>(
        static_cast<std::uint16_t>(data[0]) | (static_cast<std::uint16_t>(data[1]) << 8));
    int index = data[2];
    const std::size_t samples = static_cast<std::size_t>(data[4]) |
                                (static_cast<std::size_t>(data[5]) << 8);
    if (index > 88 || samples == 0 || samples > capacity) return 0;
    const std::size_t needed = 6 + (samples - 1 + 1) / 2;
    if (bytes < needed) return 0;

    int predictor = predictor0;
    out[0] = static_cast<std::int16_t>(predictor);
    std::size_t produced = 1;
    for (std::size_t at = 6; at < needed && produced < samples; at += 1) {
        const std::uint8_t packed = data[at];
        for (int half = 0; half < 2 && produced < samples; half += 1) {
            const int code = (packed >> (half * 4)) & 0x0f;
            const int step = kStepTable[index];
            int delta = step >> 3;
            if (code & 4) delta += step;
            if (code & 2) delta += step >> 1;
            if (code & 1) delta += step >> 2;
            predictor = clamp16((code & 8) ? predictor - delta : predictor + delta);
            index = clampIndex(index + kIndexTable[code]);
            out[produced++] = static_cast<std::int16_t>(predictor);
        }
    }
    return produced;
}

// Rate conversion for the teacher's microphone. A browser records at 48 kHz; resampling that in JavaScript costs the
// teacher's device a sample loop on every 20 ms block, which is exactly the latency budget this project cares about.
// The client may therefore send its native rate with `x-vclass-rate`, and this kernel — the audio hot path next to the
// ADPCM code — decimates it to the relay's 16 kHz.
//
// The decimation is an integer ratio (48/32/64 kHz → 16 kHz) with a box pre-filter of the same width as the factor:
// cheap, allocation-free, and it keeps the passband a voice lives in. It is not a polyphase resampler, and 44.1 kHz —
// which needs a fractional ratio — is refused rather than aliased.
std::size_t vclass_decimate(const std::int16_t* pcm, std::size_t samples, std::size_t factor,
                            std::int16_t* out, std::size_t capacity) {
    if (pcm == nullptr || out == nullptr || factor < 2 || factor > 8) return 0;
    const std::size_t produced = samples / factor;
    if (produced == 0 || produced > capacity) return 0;
    for (std::size_t i = 0; i < produced; i += 1) {
        std::int64_t sum = 0;
        const std::size_t base = i * factor;
        for (std::size_t tap = 0; tap < factor; tap += 1) sum += pcm[base + tap];
        out[i] = static_cast<std::int16_t>(clamp16(static_cast<int>(sum / static_cast<std::int64_t>(factor))));
    }
    return produced;
}

// Normalised root-mean-square level of one PCM16 frame (0..1). The relay sends this beside the
// encoded frame so every student can move the teacher's mouth without scanning the samples again.
double vclass_pcm16_rms(const std::int16_t* pcm, std::size_t samples) {
    if (pcm == nullptr || samples == 0) return 0.0;
    std::uint64_t sum = 0;
    for (std::size_t i = 0; i < samples; i += 1) {
        const std::int64_t sample = pcm[i];
        sum += static_cast<std::uint64_t>(sample * sample);
    }
    const double mean = static_cast<double>(sum) / static_cast<double>(samples);
    const double level = std::sqrt(mean) / 32768.0;
    return level > 1.0 ? 1.0 : level;
}

}  // extern "C"

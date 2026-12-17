"""
Generate original, gentle acoustic-modeled peacock calls and studio chimes as local WAV assets.
Stored in frontend/public/audio/ (served at /audio/*) and assets/audio/.
Zero external dependencies — uses Python standard library math + wave + struct.
"""
from __future__ import annotations

import math
import random
import struct
import wave
from pathlib import Path

SAMPLE_RATE = 44100
ROOT = Path(__file__).resolve().parents[1]
OUT_DIRS = [ROOT / "frontend" / "public" / "audio", ROOT / "assets" / "audio"]


def _write_wav(filename: str, samples: list[float]) -> None:
    peak = max((abs(s) for s in samples), default=1.0)
    norm = 0.65 / peak if peak > 0 else 1.0
    pcm = bytearray()
    for s in samples:
        val = max(-32767, min(32767, int(s * norm * 32767)))
        pcm.extend(struct.pack("<h", val))

    for d in OUT_DIRS:
        d.mkdir(parents=True, exist_ok=True)
        with wave.open(str(d / filename), "wb") as wf:
            wf.setnchannels(1)
            wf.setsampwidth(2)
            wf.setframerate(SAMPLE_RATE)
            wf.writeframes(pcm)


def _add_soft_reverb(samples: list[float], decay: float = 0.28) -> list[float]:
    out = list(samples)
    taps = [int(0.037 * SAMPLE_RATE), int(0.079 * SAMPLE_RATE), int(0.131 * SAMPLE_RATE)]
    gains = [decay, decay * 0.58, decay * 0.32]
    for delay, g in zip(taps, gains):
        for i in range(delay, len(out)):
            out[i] += out[i - delay] * g
    return out


def _synth_peacock_phrase(
    duration: float,
    syllables: list[tuple[float, float, float, float, float]],
    shimmer_notes: list[tuple[float, float, float]],
    seed: int = 42,
) -> list[float]:
    """
    Synthesize natural soft avian formant phrases:
    syllables: (start_sec, dur_sec, f_start, f_peak, f_end)
    shimmer_notes: (start_sec, dur_sec, freq_hz)
    """
    rng = random.Random(seed)
    n = int(duration * SAMPLE_RATE)
    buf = [0.0] * n

    for start_s, dur_s, f0, f_pk, f1 in syllables:
        s0 = int(start_s * SAMPLE_RATE)
        slen = int(dur_s * SAMPLE_RATE)
        phase1 = 0.0
        phase2 = 0.0
        phase3 = 0.0
        breath_lp = 0.0

        for i in range(slen):
            idx = s0 + i
            if idx >= n:
                break
            u = i / max(1, slen - 1)
            # Smooth rise-and-glide contour characteristic of peafowl calls, softened into musical register
            if u < 0.35:
                k = math.sin((u / 0.35) * math.pi * 0.5)
                freq = f0 + (f_pk - f0) * k
            else:
                k = (u - 0.35) / 0.65
                freq = f_pk + (f1 - f_pk) * (k * k)

            # Subtle organic vibrato
            freq *= 1.0 + 0.012 * math.sin(2.0 * math.pi * 5.8 * (i / SAMPLE_RATE))

            # Attack/release envelope (soft entry, natural taper)
            att = min(1.0, u / 0.14)
            rel = min(1.0, (1.0 - u) / 0.32)
            env = math.sin(att * math.pi * 0.5) * (rel ** 1.3)

            phase1 += (2.0 * math.pi * freq) / SAMPLE_RATE
            phase2 += (2.0 * math.pi * freq * 2.0) / SAMPLE_RATE
            phase3 += (2.0 * math.pi * freq * 3.0) / SAMPLE_RATE

            # Warm formant body + gentle airy breathiness
            tone = (
                0.56 * math.sin(phase1)
                + 0.28 * math.sin(phase2 + 0.2)
                + 0.11 * math.sin(phase3 + 0.4)
            )
            breath_lp = 0.85 * breath_lp + 0.15 * (rng.random() * 2.0 - 1.0)
            buf[idx] += env * (0.28 * tone + 0.03 * breath_lp)

    # Gentle celesta / shimmer accompaniment
    for st_s, d_s, hz in shimmer_notes:
        s0 = int(st_s * SAMPLE_RATE)
        slen = int(d_s * SAMPLE_RATE)
        for i in range(slen):
            idx = s0 + i
            if idx >= n:
                break
            t = i / SAMPLE_RATE
            u = i / max(1, slen - 1)
            env = min(1.0, u / 0.05) * math.exp(-3.6 * u)
            buf[idx] += env * 0.12 * (
                0.75 * math.sin(2.0 * math.pi * hz * t)
                + 0.25 * math.sin(2.0 * math.pi * (hz * 2.0) * t)
            )

    out = _add_soft_reverb(buf, decay=0.26)
    # Anti-click fade at ends
    fade = min(len(out) // 10, int(0.03 * SAMPLE_RATE))
    for i in range(fade):
        out[i] *= i / max(1, fade)
        out[-1 - i] *= i / max(1, fade)
    return out


def main() -> None:
    # 1. Soft Intro Peacock Call 1
    _write_wav(
        "mayura-call-soft-1.wav",
        _synth_peacock_phrase(
            1.35,
            syllables=[(0.04, 0.42, 620.0, 920.0, 740.0), (0.48, 0.56, 700.0, 1020.0, 640.0)],
            shimmer_notes=[(0.05, 0.9, 587.33), (0.22, 0.95, 880.0)],
            seed=11,
        ),
    )

    # 2. Soft Intro Peacock Call 2 (warmer alternate variation)
    _write_wav(
        "mayura-call-soft-2.wav",
        _synth_peacock_phrase(
            1.40,
            syllables=[(0.04, 0.36, 580.0, 860.0, 710.0), (0.44, 0.62, 660.0, 980.0, 600.0)],
            shimmer_notes=[(0.06, 0.85, 523.25), (0.24, 0.95, 783.99)],
            seed=22,
        ),
    )

    # 3. Rare Special Mayura Gala Peacock Fanfare
    _write_wav(
        "mayura-call-gala.wav",
        _synth_peacock_phrase(
            1.85,
            syllables=[
                (0.04, 0.4, 640.0, 960.0, 780.0),
                (0.46, 0.68, 740.0, 1120.0, 680.0),
            ],
            shimmer_notes=[
                (0.05, 1.1, 440.0),
                (0.18, 1.1, 554.37),
                (0.32, 1.2, 659.25),
                (0.48, 1.3, 880.0),
            ],
            seed=33,
        ),
    )

    # 4. Short Gentle Code Studio Arrival Cue
    _write_wav(
        "mayura-studio-chime-1.wav",
        _synth_peacock_phrase(
            0.82,
            syllables=[(0.02, 0.38, 640.0, 890.0, 720.0)],
            shimmer_notes=[(0.04, 0.65, 659.25), (0.14, 0.62, 987.77)],
            seed=44,
        ),
    )

    # 5. Subtle Project Open Variation
    _write_wav(
        "mayura-project-chime-1.wav",
        _synth_peacock_phrase(
            0.88,
            syllables=[(0.02, 0.42, 590.0, 840.0, 680.0)],
            shimmer_notes=[(0.04, 0.62, 587.33), (0.14, 0.65, 880.0), (0.24, 0.58, 1174.66)],
            seed=55,
        ),
    )

    # 6. Gentle Descending Farewell Peacock Call
    _write_wav(
        "mayura-farewell.wav",
        _synth_peacock_phrase(
            1.55,
            syllables=[(0.04, 0.72, 840.0, 890.0, 520.0)],
            shimmer_notes=[(0.08, 1.1, 587.33), (0.28, 1.15, 440.0)],
            seed=66,
        ),
    )
    print("Generated 6 original Mayura WAV audio assets cleanly.")


if __name__ == "__main__":
    main()

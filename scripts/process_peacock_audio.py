"""
Process the user's real peacock recording into a clean 2.000-second natural signature asset
with smooth fade-out while preserving the original untouched MP3 inside assets/audio/.
"""
from __future__ import annotations

import array
import math
import shutil
import wave
from pathlib import Path
import miniaudio

ROOT = Path(__file__).resolve().parents[1]
UPLOADED_MP3 = Path(
    r"C:\Users\admin\.gemini\antigravity\brain\c45962d1-518a-4618-b3c3-f048bd775325\.user_uploaded\uploaded_media_1797534624468.mp3"
)

TARGET_DIRS = [
    ROOT / "assets" / "audio",
    ROOT / "frontend" / "public" / "audio",
    ROOT / "mobile" / "assets" / "audio",
]


def main() -> None:
    if not UPLOADED_MP3.is_file():
        raise FileNotFoundError(f"Uploaded peacock recording not found: {UPLOADED_MP3}")

    # Remove previously generated synthetic audio files so only real natural bird sound is used
    for d in (ROOT / "assets" / "audio", ROOT / "frontend" / "public" / "audio"):
        if d.exists():
            for old_f in d.glob("mayura-*.wav"):
                if old_f.name != "mayura-peacock-signature.wav":
                    old_f.unlink()

    dec = miniaudio.decode_file(str(UPLOADED_MP3), output_format=miniaudio.SampleFormat.SIGNED16)
    sr = dec.sample_rate
    ch = dec.nchannels
    samples = dec.samples  # array('h') interleaved PCM16

    # Trim dead leading silence (0.15s) so Mayura's call aligns crisply, lasting exactly 2.000s (88,200 frames)
    start_frame = int(0.15 * sr)
    target_frames = int(2.0 * sr)  # exact 2.000 seconds
    start_idx = start_frame * ch
    end_idx = start_idx + target_frames * ch

    sliced = array.array("h", samples[start_idx:end_idx])
    while len(sliced) < target_frames * ch:
        sliced.append(0)

    # Anti-click 15ms fade-in + smooth 220ms cosine fade-out preserving the natural bird sound
    fade_in_frames = int(0.015 * sr)
    fade_out_frames = int(0.220 * sr)

    for f in range(fade_in_frames):
        gain = f / max(1, fade_in_frames)
        for c in range(ch):
            idx = f * ch + c
            sliced[idx] = int(round(sliced[idx] * gain))

    for f in range(fade_out_frames):
        frame_idx = target_frames - fade_out_frames + f
        u = f / max(1, fade_out_frames - 1)
        gain = 0.5 * (1.0 + math.cos(math.pi * u))
        for c in range(ch):
            idx = frame_idx * ch + c
            sliced[idx] = int(round(sliced[idx] * gain))

    # Save untouched original inside project assets/audio/
    (ROOT / "assets" / "audio").mkdir(parents=True, exist_ok=True)
    shutil.copy2(UPLOADED_MP3, ROOT / "assets" / "audio" / "mayura-peacock-original.mp3")

    pcm_bytes = sliced.tobytes()
    for d in TARGET_DIRS:
        d.mkdir(parents=True, exist_ok=True)
        out_wav = d / "mayura-peacock-signature.wav"
        with wave.open(str(out_wav), "wb") as wf:
            wf.setnchannels(ch)
            wf.setsampwidth(2)
            wf.setframerate(sr)
            wf.writeframes(pcm_bytes)
        print(f"Wrote {out_wav} ({target_frames / sr:.3f}s, {sr}Hz, {ch}ch)")


if __name__ == "__main__":
    main()

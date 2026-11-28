"""Genera los fondos originales de La Fortaleza. Requiere Python 3 y ffmpeg."""
import array
import math
import pathlib
import random
import subprocess
import tempfile
import wave

RATE = 22050
BEAT = 0.8
LENGTH = round(RATE * 32 * BEAT)
TAU = math.tau
OUTPUT = pathlib.Path(__file__).resolve().parent.parent / "public/assets/audio"


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def instrument(bus, start, beats, note, volume, attack, release, bright, pan):
    frequency = hz(note)
    length = round(beats * BEAT * RATE)
    offset = round(start * BEAT * RATE)
    left = math.sqrt((1 - pan) * 0.5)
    right = math.sqrt((1 + pan) * 0.5)
    for sample in range(length):
        time = sample / RATE
        remaining = (length - sample) / RATE
        envelope = min(1, time / attack, remaining / release) ** 1.4
        phase = TAU * frequency * time
        vibrato = 0.17 * math.sin(TAU * 4.2 * time)
        signal = (
            0.69 * math.sin(phase + vibrato)
            + 0.23 * math.sin(phase * 1.003 - 0.15)
            + bright * 0.28 * math.sin(2 * phase + vibrato)
            + bright * 0.13 * math.sin(3 * phase)
        ) * envelope * volume
        frame = ((offset + sample) % LENGTH) * 2
        bus[frame] += signal * left
        bus[frame + 1] += signal * right


def foundations(bus, interior):
    chords = (
        [(45, 52, 57), (43, 50, 55), (41, 48, 52), (40, 47, 55)]
        if interior else
        [(38, 45, 50), (36, 43, 50), (34, 41, 46), (33, 40, 48)]
    )
    melody = (
        [(2, 64), (5, 60), (10, 62), (15, 59), (19, 57), (23, 55), (28, 64), (30, 59)]
        if interior else
        [(1, 62), (5, 65), (11, 60), (14, 62), (17, 58), (22, 57), (26, 60), (29, 55)]
    )
    for index, chord in enumerate(chords):
        for voice, note in enumerate(chord):
            instrument(bus, index * 8 - 0.6, 9.2, note, 0.075, 1.4, 1.8, 0.32, (voice - 1) * .30)
    for beat, note in melody:
        instrument(bus, beat, 3.1, note, 0.07, 0.026, 1.9, 0.7, -0.18)
        instrument(bus, beat + .31, 2.8, note, 0.017, 0.09, 1.7, 0.35, 0.43)


def ambience(bus, interior):
    rng = random.Random(319 if interior else 97)
    wash = drip = 0.0
    for index in range(LENGTH):
        time = index / LENGTH
        fade = min(1, index / (RATE * .1), (LENGTH - index) / (RATE * .1))
        sample = rng.uniform(-1, 1)
        wash += (.035 if interior else .09) * (sample - wash)
        drip += .32 * (sample - drip)
        whorl = .46 + .16 * math.sin(TAU * (3 * time - 0.2)) + .26 * math.sin(TAU * 7 * time)
        air = (.28 * wash + (.021 if interior else .055) * drip) * whorl * fade
        room = .007 * math.sin(TAU * 711 * time) if interior else 0.0
        bus[index * 2] = air + room
        bus[index * 2 + 1] = air * 0.85 - room / 3
    if interior:
        for beat in [1.7, 7.5, 8.1, 15.1, 21.4, 29.5]:
            instrument(bus, beat, .75, 83, .019, .004, .5, .46, (beat % 2) / 2 - .5)


def pressure(bus):
    for beat in (0, 2, 3.5, 6, 8, 10, 11.5, 14, 16, 18, 19.5, 22, 24, 26, 27.5, 31):
        instrument(bus, beat, .75, 33 if beat % 8 == 0 else 31, .14, .017, .55, .65, 0)
        instrument(bus, beat + .16, .58, 45, .03, .012, .39, .55, .25)


def render(name, mix):
    bus = array.array("f", [0.0]) * (LENGTH * 2)
    mix(bus)
    data = array.array("h", (round(max(-1, min(1, value)) * 32767) for value in bus))
    with tempfile.TemporaryDirectory() as temporary:
        source = pathlib.Path(temporary) / "mix.wav"
        with wave.open(str(source), "wb") as track:
            track.setparams((2, 2, RATE, LENGTH, "NONE", "not compressed"))
            track.writeframes(data.tobytes())
        subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(source),
             "-c:a", "libmp3lame", "-b:a", "56k", str(OUTPUT / f"{name}.mp3")],
            check=True,
        )


if __name__ == "__main__":
    OUTPUT.mkdir(parents=True, exist_ok=True)
    render("vigilia", lambda bus: foundations(bus, False))
    render("claustro", lambda bus: foundations(bus, True))
    render("viento", lambda bus: ambience(bus, False))
    render("boveda", lambda bus: ambience(bus, True))
    render("asedio", pressure)

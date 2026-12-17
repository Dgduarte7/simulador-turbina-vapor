"""Trilha do filme da turbina a vapor: uma base calma (Dm9, 84 bpm) no mesmo nível do começo ao fim, um clique em cada
botão que o operador aperta, um sopro suave em cada movimento de câmera, o chiado do vapor e um ronco grave subindo
enquanto a válvula abre de 35 % a 100 %, um baque macio quando a tampa da turbina sobe e outro quando os cascos são
cortados. Todos os tempos vêm de ../turbina-film/timeline.json (os mesmos do SCRIPT em film.js).

    python run_sfx.py <pasta>/turbina-shared/score.py
"""

import os

from sfx.score_kit import airy, bed, chords, hiss, hz, rumble, thud
from sfx.synth import click

TIMELINE = "../turbina-film/timeline.json"
OUT = os.path.join(os.environ.get("TEARDOWN_OUT", "teardown-out"), "turbina-score.wav")
TARGET_LUFS = -14.0
SEED = 21

CHORDS = chords("Dm9:D3 F3 A3 C4 E4/D2", "Bbmaj7:Bb2 D3 F3 A3/Bb1", "Fmaj7:F2 C3 E3 A3/F1", "C6:C3 E3 G3 A3/C2")
MOTIF = [(0.5, hz("A4")), (1.5, hz("F4")), (2.5, hz("E4"))]


def score(mix, tl):
    dur = tl["duration"]
    left, right, low, drums = bed(dur, 84, CHORDS, MOTIF, motif_voice="epiano", kicks=(0,), snares=(), hats=4, swing=0.0, keys_vel=0.65, keys_lp=3200)
    mix.put_stereo(0, left, right, 0.12)
    mix.put(0, low, 0.11)
    mix.put(0, drums, 0.03)
    v = tl["valve"]
    presses = sorted(tl["cams"] + tl["cuts"] + tl["tracks"] + [v["t"]])
    for t in presses:
        mix.put(t, click(2400, 0.025), 0.055)
    for t in tl["cams"]:
        mix.put(t, airy(1.4, 600, 1500, 0.6), 0.02)
    # a válvula: o vapor entra chiando e o turbogerador ganha carga (o ronco sobe uma quinta)
    t0, d = v["t"], v["duration"]
    mix.put(t0, hiss(d + 0.9, 4200, 0.8), 0.022)
    mix.put(t0 - 0.2, rumble(d + 1.6, lambda s: 55 + 27 * min(1.0, max(0.0, (s - 0.2) / d))), 0.05)
    mix.put(tl["lid"], thud(70, 0.06, 0.35), 0.05)
    for t in tl["cuts"]:
        mix.put(t + 0.05, thud(90, 0.04, 0.25), 0.035)

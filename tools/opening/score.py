"""小剑仙开场的原创配乐与拟音。运行 python tools/opening/score.py [输出.wav]。"""

from pathlib import Path
import sys
import wave

import numpy as np


RATE = 48_000
FRAMES = RATE * 15
rng = np.random.default_rng(121)
mix = np.zeros((FRAMES, 2))
room = np.zeros(FRAMES)


def time(duration):
    return np.arange(round(RATE * duration)) / RATE


def sine(t, hz):
    phase = hz * t if np.isscalar(hz) else np.cumsum(hz) / RATE
    return np.sin(2 * np.pi * phase)


def noise(t, low, high):
    # 软边带通，用不同频段的噪声做风、拨弦和打击的瞬态。
    f = np.fft.rfftfreq(len(t), 1 / RATE)
    band = (1 + (f / high) ** 4) * (1 + (low / (f + 1)) ** 4)
    x = np.fft.irfft(np.fft.rfft(rng.normal(size=len(t))) / band, n=len(t))
    return x / x.std()


def play(at, x, pan=0, send=.2):
    start = round(at * RATE)
    length = min(len(x), FRAMES - start)
    sl = slice(start, start + length)
    ends = np.minimum(np.arange(length), np.arange(length)[::-1])
    sig = x[:length] * np.minimum(ends / 70, 1)
    p = pan if np.isscalar(pan) else pan[:length]
    mix[sl, 0] += sig * np.sqrt(1 - p)
    mix[sl, 1] += sig * np.sqrt(1 + p)
    room[sl] += sig * send


def pluck(at, note, gain, length=1.6, pan=0, bend=0):
    """筝弦的泛音稍微偏高，短音模拟手掌止弦。bend 是左手按音的半音数。"""
    t = time(length)
    press = np.interp(t, [0, .16, .28, .47, .6], [0, 0, 1, 1, .3])
    hz = 440 * 2 ** ((note - 69 + bend * press) / 12)
    hz *= 1 + .008 * np.exp(-t * 50) + .002 * sine(t, 5.1)
    x = .35 * noise(t, 880, 6100) * np.exp(-125 * t)
    for n, level in enumerate([1, -.64, .53, -.19, .08, .23, -.19, .15, .09, -.12, .075], 1):
        x += level * sine(t, hz * n * (1 + .00014 * n * n)) * np.exp(-n * t * 1.26)
    play(at, gain * x * np.exp(-2.7 * t / length), pan, .34)


def flute(at, notes, length, gain, pan):
    t = time(length)
    pitch = np.interp(t, *zip(*notes))
    hz = 440 * 2 ** ((pitch - 69 + .08 * sine(t, 5.4)) / 12)
    x = sine(t, hz) + .35 * sine(t, 2 * hz) + .19 * sine(t, 3 * hz) + .08 * sine(t, 4 * hz)
    breath = noise(t, 890, 3900) * (.13 + .5 * np.exp(-t * 28))
    env = np.interp(t, [0, .06, length - .12, length], [0, 1, .83, 0])
    play(at, gain * (x + breath) * env * (1 + .09 * sine(t, 5.4)), pan, .44)


def ring(at, hz, gain, length, pan=0, gong=False):
    t = time(length)
    f = hz * (1 - (.18 if gong else .014) * np.exp(-t * 9))
    modes = [1, 1.46, 2.14, 2.75, 3.87, 5.23] if gong else [1, 2.01, 2.69, 4.1, 5.42]
    x = sum(sine(t, f * k) * np.exp(-t * (3 + k) / length) / k for k in modes)
    x += noise(t, 800, 7100) * (.55 if gong else .14) * np.exp(-t * (11 if gong else 82))
    play(at, gain * x, pan, .46)


def drum(at, hz, gain, length=.6, pan=0):
    t = time(length)
    pitch = hz * (1 + 2.5 * np.exp(-95 * t) + .24 * np.exp(-9 * t))
    x = sine(t, pitch) + .45 * sine(t, 1.58 * pitch) + .21 * sine(t, 2.22 * pitch)
    x += noise(t, 310, 3600) * .29 * np.exp(-57 * t)
    play(at, gain * x * np.exp(-5 * t / length), pan, .25)


def wind(at, length, peak, gain, low, high, pan=0):
    t = time(length)
    env = np.interp(t / length, [0, peak, 1], [0, 1, 0]) ** 1.6
    play(at, gain * noise(t, low, high) * env, np.linspace(-pan, pan, len(t)), .28)


def whistle(at, length, pitches, gain, pan=0):
    t = time(length)
    u = t / length
    hz = np.interp(u, np.linspace(0, 1, len(pitches)), pitches)
    x = sine(t, hz) + .21 * sine(t, 2 * hz) + .055 * noise(t, 950, 3900)
    play(at, gain * x * (1 - u) ** 1.25 * np.minimum(t * 95, 1), (2 * u - 1) * pan, .17)


def dream():
    # D 宫五声。远处的风与低音空五度，前景用筝、笛和金属泛音。
    t = time(5.16)
    env = np.interp(t, [0, .4, 2.8, 3.1, 3.55, 5.16], [0, 1, .6, 0, 1, .32])
    for i, hz in enumerate([73.42, 110, 146.83, 220]):
        x = sine(t, hz) + .47 * sine(t, hz * 1.006) + .25 * sine(t, hz * 2)
        play(0, .042 * x * env, (-1) ** i * .46, .6)
    wind(0, 3.12, .32, .042, 120, 1050, .47)
    drum(.05, 64, .32, 1.8)
    for i, note in enumerate([50, 57, 62, 69, 74]):
        pluck(.045 + .086 * i, note, .145, 2.6, -.55 + .21 * i)
    flute(.48, [(0, 73), (.04, 76), (.09, 74), (.51, 74), (.54, 71), (.66, 71), (.70, 69)], 1.14, .124, -.22)
    pluck(1.07, 66, .14, bend=3)

    # 剑身出鞘，音高和鼓点加速，在斩击之前留出很短的真空。
    wind(1.49, .53, .29, .105, 1700, 7200, .72)
    ring(1.65, 1174.66, .14, 1.78, .24)
    ring(1.68, 1760, .066, 1.23, -.36)
    wind(1.67, 1.26, .94, .08, 80, 800)
    for at in [1.65, 2.12, 2.46, 2.68, 2.8]:
        drum(at, 98, .205, .36)
    for i, note in enumerate([50, 54, 57, 59, 62, 64, 66, 69, 71, 74, 76, 78]):
        pluck(2.11 + .067 * i, note, .108, .49, -.46 + .085 * i)

    wind(2.78, .44, .48, .26, 110, 1450, .76)
    wind(2.91, .38, .31, .12, 2300, 8400, .92)
    whistle(2.943, .31, [1980, 980, 520, 170], .13, .9)
    ring(3.17, 585, .21, 2.2, gong=True)
    drum(3.175, 51, .65, 1.58)
    wind(3.16, .85, .03, .22, 170, 5200)
    for pan in [-.59, .59]:
        wind(3.17, 2.02, .09, .08, 45, 150, pan)
        wind(3.22, 1.64, .28, .054, 380, 1800, pan)
    for i, note in enumerate([50, 57, 62, 66, 69, 74]):
        pluck(3.42 + i * .085, note, .143, 2, .6 - i * .22)
    flute(3.75, [(0, 69), (.09, 71), (.2, 71), (.24, 74), (.89, 74), (.93, 76), (1.03, 76), (1.08, 78)], 1.6, .151, .12)


def morning():
    # 怒气球从云里弹出，向镜头加速，撞击落在木鱼上。
    drum(5.18, 185, .28, .37)
    whistle(5.18, .58, [172, 562, 259, 445, 310, 379, 346], .31)
    pluck(5.67, 50, .195, .22)
    wind(5.77, .69, .84, .158, 100, 1700)
    whistle(5.83, .64, [235, 256, 312, 506, 1130], .16)
    drum(6.35, 83, .49, .47)
    drum(6.357, 503, .19, .19)
    ring(6.386, 783, .114, .62, -.33)
    whistle(6.77, .49, [517, 465, 395, 409], .092, -.43)
    pluck(6.91, 57, .12, .47)
    pluck(7.33, 62, .14, .42, -.24)
    pluck(7.74, 64, .135, .52, .27, 2)
    whistle(7.8, .36, [570, 575, 710, 956], .102)

    # 戏曲锣鼓的两次重音，短促的拨弦答句，然后是抬脚蓄势。
    for at, key in [(8.30, 57), (8.85, 50)]:
        drum(at, 89, .42)
        ring(at, 332 if key == 57 else 252, .223, 1.08, gong=True)
        for i, interval in enumerate([12, 7, 0]):
            pluck(at + i * .036, key + interval, .17, .56)
    wind(8.75, .67, .16, .12, 110, 1900, -.51)
    for i, note in enumerate([69, 69, 66, 62]):
        pluck(9.39 + i * .153, note, .185, .26, .34 - i * .2)
        drum(9.39 + i * .153, 380, .094, .125)
    for i, at in enumerate([10.25, 10.41, 10.53, 10.62, 10.69, 10.75]):
        drum(at, 120 + i * 12, .11 + i * .021, .18, (-1) ** i * .35)
    wind(10.23, .59, .88, .091, 310, 2150)

    # 踹出门。用滑音、过耳的气流声衔接最后一句与瓶子落点。
    wind(10.77, .24, .48, .19, 450, 3900, .77)
    drum(10.92, 60, .68, .84)
    drum(10.928, 159, .36, .27)
    wind(10.915, .39, .04, .26, 300, 6200)
    ring(10.94, 469, .18, 1.01, gong=True)
    whistle(11.04, .43, [145, 180, 320, 620, 990], .218, .5)
    wind(11.12, 1.83, .23, .13, 140, 1610, .87)
    whistle(11.34, 1.86, [1130, 1260, 1190, 940, 620, 300, 192], .119, .81)
    for i, note in enumerate([50, 57, 62, 69, 66, 69, 74, 71, 74, 69, 66, 64]):
        at = 11.45 + i / 6
        pluck(at, note, .146, .39, (-1) ** i * .24)
        if i % 3 == 0:
            drum(at, 114, .21, .31)
    ring(12.45, 439, .154, .74, gong=True)
    whistle(13.45, .28, [360, 1050, 820], .22)
    for i, note in enumerate([62, 69, 74]):
        at = 13.45 + i * .19
        ring(at, 440 * 2 ** ((note - 57) / 12), .14 - i * .018, .75, .3 - i * .23)
        pluck(at, note - 12, .15, .86)
    pluck(14.36, 69, .115, .57)
    ring(14.55, 1174.66, .17, .64)
    ring(14.584, 1760, .067, .5, .39)


def reverb(duration):
    tail = time(duration)
    for side in range(2):
        ir = noise(tail, 100, 4100) * np.exp(-4.8 * tail) * (tail > .034)
        ir *= .62 / np.linalg.norm(ir)
        size = FRAMES + len(ir)
        wet = np.fft.irfft(np.fft.rfft(room, size) * np.fft.rfft(ir, size), size)
        mix[:, side] += wet[:FRAMES]
    room.fill(0)


def render(path):
    dream()
    reverb(1.8)
    # 在梦境总线上一起掐断笛声、雷声与尾响。
    mix[:] *= np.interp(time(15), [5.05, 5.132], [1, 0])[:, None]
    morning()
    reverb(.44)
    x = .88 * np.tanh(mix * 1.21)
    x *= np.interp(time(15), [14.82, 15], [1, 0])[:, None]
    path.parent.mkdir(exist_ok=True, parents=True)
    with wave.open(str(path), "wb") as file:
        file.setparams((2, 2, RATE, FRAMES, "NONE", ""))
        file.writeframes((x * 32767).round().astype("<i2").tobytes())


if __name__ == "__main__":
    render(Path(sys.argv[1]) if sys.argv[1:] else Path(__file__).resolve().parents[2] / "dist/intro-audio.wav")

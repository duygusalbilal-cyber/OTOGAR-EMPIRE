#!/usr/bin/env python3
"""
OTOGAR EMPIRE — Ses efekti üretici
Tüm sesler sentezle üretilir (telifsiz), assets/sfx/*.mp3 olarak kaydedilir.
Kullanım:  python3 tools/sfx_uret.py      (numpy, scipy, ffmpeg gerekir)
"""
import os, subprocess, tempfile
import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 44100
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sfx')
rng = np.random.default_rng(7)

# ---------------- Yardımcılar ----------------
def t_(d): return np.arange(int(d * SR)) / SR
def noise(d): return rng.standard_normal(int(d * SR))
def bp(x, lo, hi, o=2): return signal.sosfilt(signal.butter(o, [lo, hi], 'bandpass', fs=SR, output='sos'), x)
def lp(x, f, o=2): return signal.sosfilt(signal.butter(o, f, 'lowpass', fs=SR, output='sos'), x)
def hp(x, f, o=2): return signal.sosfilt(signal.butter(o, f, 'highpass', fs=SR, output='sos'), x)
def env(n, a, r, sustain=None):
    """Atak-salınım zarfı (saniye)"""
    e = np.ones(n); na = max(1, int(a * SR)); nr = max(1, int(r * SR))
    e[:na] = np.linspace(0, 1, na) ** 1.5
    e[-nr:] *= np.linspace(1, 0, nr) ** 2
    return e
def expdec(n, tau): return np.exp(-np.arange(n) / (tau * SR))
def resonator(x, f, q):
    b, a = signal.iirpeak(min(f, SR / 2 - 100), q, fs=SR); return signal.lfilter(b, a, x)
def reverb(x, size=1.2, mix=0.25, damp=4000):
    n = int(size * SR); ir = rng.standard_normal(n) * np.exp(-np.arange(n) / (size * SR / 6.5))
    ir = lp(ir, damp); ir[:int(0.01 * SR)] *= np.linspace(0, 1, int(0.01 * SR)); ir /= np.sqrt(np.sum(ir ** 2))
    wet = signal.fftconvolve(x, ir)[:len(x) + n]
    dry = np.concatenate([x, np.zeros(len(wet) - len(x))])
    return dry * (1 - mix) + wet * mix
def fit(x, peak=0.89):
    x = x - np.mean(x); m = np.max(np.abs(x)) or 1; return x / m * peak
def trim(x, d):
    x = x[:int(d * SR)]; f = int(0.03 * SR); x[-f:] *= np.linspace(1, 0, f); return x
def save(name, x, br='96k'):
    os.makedirs(OUT, exist_ok=True)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as f: path = f.name
    wavfile.write(path, SR, (np.clip(x, -1, 1) * 32767).astype(np.int16))
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', path, '-ac', '1', '-b:a', br, os.path.join(OUT, name + '.mp3')], check=True)
    os.remove(path); print('✓', name, f'{len(x)/SR:.2f} sn')
def loopify(x, cross=0.6):
    """Döngü için uçları çapraz geçişle birleştir"""
    c = int(cross * SR); head, body = x[:c], x[c:]
    body[-c:] = body[-c:] * np.linspace(1, 0, c) + head * np.linspace(0, 1, c)
    return body

# ---------------- Dizel motor ----------------
def diesel(rpm_curve, d, cyl=6, load=0.5):
    """rpm_curve(t) → devir; ateşleme darbeleri + mekanik tıkırtı + egzoz uğultusu"""
    t = t_(d); rpm = rpm_curve(t)
    fire = rpm / 60 * cyl / 2                                  # ateşleme frekansı (Hz)
    phase = np.cumsum(fire / SR)
    idx = np.where(np.diff(np.floor(phase)) > 0)[0]
    out = np.zeros(len(t) + SR)
    pulse_n = int(0.045 * SR); k = np.arange(pulse_n)
    for j, i in enumerate(idx):
        amp = 0.7 + 0.3 * rng.random() * (1 if j % cyl else 1.3)   # silindirler arası düzensizlik
        thump = np.sin(2 * np.pi * (55 + 25 * rng.random()) * k / SR) * np.exp(-k / (0.012 * SR))
        burst = rng.standard_normal(pulse_n) * np.exp(-k / (0.005 * SR)) * 0.25
        out[i:i + pulse_n] += amp * (thump + burst)
    out = out[:len(t)]
    # Tonal gövde: ateşleme frekansının harmonikleri (motor "uğultusu")
    ph = 2 * np.pi * np.cumsum(fire) / SR
    tonal = sum(np.sin(k * ph + rng.random() * 6) / k ** 0.9 for k in range(1, 10)) * 0.35
    body = lp(out, 420, 4) * 1.0 + bp(out, 420, 1400) * 0.12 * load + lp(tonal, 700, 2)
    rattle = bp(noise(d), 1500, 3500) * 0.012 * (0.5 + 0.5 * np.sin(ph) ** 8)
    rumble = lp(noise(d), 110, 2) * 0.3
    return lp(body + rattle + rumble, 2200, 2)

def air_hiss(d=0.7, f0=6000, f1=2500, peak=1.0):
    t = t_(d); x = noise(d)
    out = np.zeros_like(x); seg = int(0.02 * SR)
    for s in range(0, len(x), seg):                              # süpürmeli bant filtresi
        f = f0 + (f1 - f0) * s / len(x)
        out[s:s + seg] = bp(x[max(0, s - 200):s + seg], f * 0.55, min(f * 1.6, 18000))[-len(x[s:s + seg]):]
    e = np.minimum(1, t / 0.015) * np.exp(-t / (d * 0.35))
    return out * e * peak

# ---------------- Sesler ----------------
def engine_start():
    d = 4.6
    def rpm(t):
        r = np.where(t < 0.9, 150 + 40 * np.sin(2 * np.pi * 3 * t), 0)          # marş
        r = np.where((t >= 0.9) & (t < 1.6), 200 + (t - 0.9) / 0.7 * 1400, r)    # tutuşma + gaz
        r = np.where((t >= 1.6) & (t < 2.6), 1600 - (t - 1.6) * 900, r)
        r = np.where(t >= 2.6, 700 + 40 * np.sin(2 * np.pi * 0.7 * t), r)        # rölanti
        return r
    eng = diesel(rpm, d, load=0.9)
    t = t_(d)
    starter = (np.sign(np.sin(2 * np.pi * 190 * t)) * 0.15 + bp(noise(d), 300, 1200) * 0.3) * (np.sin(2 * np.pi * 6 * t) * 0.5 + 0.5)
    starter *= np.where(t < 1.0, 1, 0) * np.minimum(1, t / 0.05)
    eng *= np.where(t < 0.85, 0.35, 1.0)
    x = eng + lp(starter, 1800) * 0.7
    x *= env(len(x), 0.02, 0.6)
    return fit(reverb(x, 0.6, 0.12))[:int(d * SR)]

def engine_idle():
    d = 3.2
    x = diesel(lambda t: 680 + 25 * np.sin(2 * np.pi * 0.9 * t), d + 0.6, load=0.4)
    return fit(loopify(x, 0.6), 0.8)

def bus_depart():
    d = 3.4
    rpm = lambda t: np.where(t < 0.5, 700, 700 + np.minimum(1, (t - 0.5) / 1.4) * 1300 - np.maximum(0, t - 2.2) * 600)
    x = diesel(rpm, d, load=1.0) * env(int(d * SR), 0.05, 1.2)
    hiss = np.zeros_like(x); h = air_hiss(0.6, 7000, 3000, 0.45); hiss[:len(h)] += h
    return fit(reverb(x + hiss, 0.7, 0.15))[:int(d * SR)]

def air_brake():
    x = air_hiss(0.9, 8000, 2800, 1.0)
    t = t_(0.9); clunk = np.sin(2 * np.pi * 85 * t) * np.exp(-t / 0.03) * 0.6
    return fit(reverb(x + clunk, 0.5, 0.15))

def door():
    d = 1.0; t = t_(d)
    h = air_hiss(0.45, 5000, 2000, 0.8); x = np.zeros(len(t)); x[:len(h)] += h
    thunk = np.sin(2 * np.pi * 110 * t) * np.exp(-np.maximum(0, t - 0.42) / 0.04) * (t > 0.42) * 0.8
    knock = bp(noise(d), 200, 900) * np.exp(-np.maximum(0, t - 0.42) / 0.02) * (t > 0.42) * 0.6
    return fit(reverb(x + thunk + knock, 0.4, 0.15))

def horn():
    d = 0.9; t = t_(d)
    vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t)
    x = np.zeros(len(t))
    for f in (311, 392):                                          # iki tonlu otobüs kornası
        ph = 2 * np.pi * np.cumsum(f * vib) / SR
        saw = signal.sawtooth(ph, 0.5) * 0.6 + signal.sawtooth(ph * 1.003) * 0.4
        x += saw
    x = resonator(x, 750, 3) * 1.0 + resonator(x, 1900, 4) * 0.6 + lp(x, 3500) * 0.3
    x *= env(len(x), 0.03, 0.12)
    return fit(reverb(x, 1.0, 0.22))

def bell(freq, d, partials=((1, 1, 1.0), (2.0, .5, .7), (2.76, .35, .5), (5.4, .15, .3), (8.9, .08, .15))):
    t = t_(d); x = np.zeros(len(t))
    for r, a, dec in partials: x += a * np.sin(2 * np.pi * freq * r * t) * np.exp(-t / (dec * d / 2))
    return x * np.minimum(1, t / 0.003)

def chime():
    """Terminal anons gongu: ding-dong-ding"""
    d = 3.2; x = np.zeros(int(d * SR))
    for i, f in enumerate((659.25, 523.25, 783.99)):
        s = int(i * 0.42 * SR); b = bell(f, d - i * 0.42, ((1, 1, 1.2), (2.0, .35, .8), (3.0, .12, .4), (4.2, .05, .25)))
        x[s:s + len(b)] += b
    x *= env(len(x), 0.001, 1.2)
    return fit(reverb(x, 2.2, 0.35))

def coin():
    """Yazar kasa 'ka-çing' + bozuk para"""
    d = 0.9; t = t_(d); x = np.zeros(len(t))
    ka = bp(noise(0.06), 800, 5000) * expdec(int(0.06 * SR), 0.012); x[:len(ka)] += ka * 0.6
    for st, f in ((0.05, 2637), (0.11, 3520)):
        b = bell(f, d - st, ((1, 1, .6), (2.4, .4, .35), (3.9, .2, .2))); s = int(st * SR); x[s:s + len(b)] += b * 0.5
    for i in range(5):
        s = int((0.12 + i * 0.05 + rng.random() * 0.02) * SR); b = bell(4000 + rng.random() * 2500, 0.15, ((1, 1, .3), (1.7, .5, .2)))
        x[s:s + len(b)] += b * 0.12
    x *= env(len(x), 0.001, 0.35)
    return fit(reverb(x, 0.6, 0.15))

def click():
    d = 0.08; t = t_(d)
    x = np.sin(2 * np.pi * (1400 - 6000 * t) * t) * np.exp(-t / 0.012) + bp(noise(d), 2000, 8000) * np.exp(-t / 0.003) * 0.3
    return fit(x, 0.6)

def ticket():
    """Bilet yazıcısı 'vırrt' + damga"""
    d = 0.55; t = t_(d)
    printer = bp(noise(d), 1500, 5000) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 60 * t))) * (t < 0.32) * 0.5
    printer += np.sin(2 * np.pi * 120 * t) * 0.15 * (t < 0.32)
    stamp = (lp(noise(d), 600) * 1.5 + np.sin(2 * np.pi * 90 * t) * 0.8) * np.exp(-np.maximum(0, t - 0.36) / 0.025) * (t > 0.36)
    return fit(reverb(printer + stamp, 0.4, 0.12))

def build():
    """İnşaat: üç çekiç vuruşu + parıltı"""
    d = 1.7; x = np.zeros(int(d * SR))
    for i in range(3):
        s = int(i * 0.16 * SR); n = int(0.12 * SR); k = np.arange(n)
        hit = (bell(880 + i * 60, 0.12, ((1, 1, .2), (2.7, .6, .1), (5.1, .3, .05))) + bp(noise(0.12), 400, 3000) * np.exp(-k / (0.01 * SR)))
        x[s:s + n] += hit * (0.9 - i * 0.1)
    for i, f in enumerate((1046.5, 1318.5, 1568, 2093)):
        s = int((0.5 + i * 0.07) * SR); b = bell(f, 0.8, ((1, 1, .5), (2, .3, .3))); x[s:s + len(b)] += b * 0.3
    return fit(reverb(x, 1.0, 0.25))

def level():
    """Fanfar: yükselen akorlar (bakır nefesli tınısı)"""
    d = 2.6; x = np.zeros(int(d * SR))
    notes = ((0.0, (392, 494, 587)), (0.18, (440, 554, 659)), (0.36, (523, 659, 784, 1047)))
    for st, ch in notes:
        dur = 0.5 if st < 0.3 else 1.9; t = t_(dur)
        for f in ch:
            ph = 2 * np.pi * f * t * (1 + 0.003 * np.sin(2 * np.pi * 5 * t))
            tone = signal.sawtooth(ph) * 0.5 + np.sin(ph) * 0.5
            tone = lp(tone, 2500) * env(len(t), 0.04, 0.3 if dur < 1 else 1.0)
            s = int(st * SR); x[s:s + len(tone)] += tone
    return fit(reverb(x, 1.6, 0.3))

def err():
    d = 0.3; t = t_(d)
    x = (signal.square(2 * np.pi * 140 * t) * 0.4 + signal.square(2 * np.pi * 147 * t) * 0.4)
    return fit(lp(x, 1200) * env(len(t), 0.01, 0.1), 0.5)

def ambient():
    """Otogar ortamı: kalabalık uğultusu (formantlı sentetik konuşma) + uzak trafik"""
    d = 12.6; n = int(d * SR); x = np.zeros(n)
    vowels = ((730, 1090), (270, 2290), (530, 1840), (570, 840), (300, 870), (440, 1020), (660, 1700))
    for v in range(26):
        f0 = rng.uniform(95, 240); dist = rng.uniform(0.25, 1.0)
        voice = np.zeros(n); pos = int(rng.uniform(0, 2) * SR)
        while pos < n:
            talk = int(rng.uniform(0.8, 3.0) * SR)                         # konuşma bölümü
            for s in range(pos, min(n, pos + talk), int(SR / rng.uniform(4, 6.5))):  # heceler
                L = int(SR * rng.uniform(0.09, 0.2)); L = min(L, n - s)
                if L <= 10: break
                F1, F2 = vowels[rng.integers(len(vowels))]
                tt = np.arange(L) / SR
                glott = signal.sawtooth(2 * np.pi * f0 * (1 + 0.08 * np.sin(2 * np.pi * 3 * tt)) * tt, 0.1) + rng.standard_normal(L) * 0.25
                syl = resonator(glott, F1, 6) + resonator(glott, F2, 9) * 0.5
                syl *= np.sin(np.pi * np.arange(L) / L) ** 2
                voice[s:s + L] += syl
            pos += talk + int(rng.uniform(0.6, 2.5) * SR)
        x += lp(voice, 1800 + 1500 * (1 - dist)) * (1 - dist * 0.8) * 0.15
    x = hp(x, 140)
    traffic = lp(noise(d), 180, 2) * (0.6 + 0.4 * np.sin(2 * np.pi * t_(d) / 6.3)) * 1.2
    steps = np.zeros(n)
    for _ in range(40):
        s = int(rng.uniform(0, d - 0.1) * SR); k = np.arange(int(0.04 * SR)); steps[s:s + len(k)] += bp(rng.standard_normal(len(k)), 300, 2500) * np.exp(-k / (0.005 * SR)) * 0.25
    mix = reverb(x + steps, 2.0, 0.45, 3000)[:n] + traffic * 0.35
    return fit(loopify(mix, 0.6), 0.75)

# ---------------- Günlük hayat sesleri ----------------
def bavul():
    """Bavul tekerleği: karo derzlerinden geçen tıkırtılar + yuvarlanma"""
    d = 2.2; t = t_(d); x = lp(noise(d), 300) * 0.5 * (0.6 + 0.4 * np.sin(2 * np.pi * 0.5 * t))
    p = 0.0
    while p < d - 0.05:
        s = int(p * SR); k = np.arange(int(0.03 * SR)); x[s:s + len(k)] += bp(rng.standard_normal(len(k)), 800, 3500) * np.exp(-k / (0.004 * SR)) * 0.9
        p += 0.16 + rng.random() * 0.02
    x *= env(len(x), 0.3, 0.6)
    return fit(reverb(x, 1.2, 0.3))

def cay_bardak():
    """İnce belli çay bardağına kaşık: iki üç tık"""
    d = 1.0; x = np.zeros(int(d * SR))
    for i, st in enumerate((0.0, 0.12, 0.31)):
        b = bell(2950 + i * 40, 0.5, ((1, 1, .5), (2.32, .5, .3), (4.1, .25, .15))); s = int(st * SR); x[s:s + len(b)] += b * (1 - i * 0.2)
    x *= env(len(x), 0.001, 0.3)
    return fit(reverb(x, 0.8, 0.25), 0.7)

def marti():
    """Martı: 3 'kyow' çağrısı (frekans süpürmeli, pürüzlü)"""
    d = 2.0; x = np.zeros(int(d * SR))
    for i in range(3):
        L = 0.32 - i * 0.04; t = t_(L); f = 1500 - 700 * (t / L) ** 0.7 + 120 * np.sin(2 * np.pi * 30 * t)
        ph = 2 * np.pi * np.cumsum(f) / SR
        call = (np.sin(ph) + 0.6 * np.sin(2 * ph) + 0.35 * np.sin(3 * ph) + 0.2 * np.sin(4 * ph)) * (1 + 0.3 * rng.standard_normal(len(t)))
        call = bp(call, 700, 6000) * np.sin(np.pi * t / L) ** 0.6
        s = int((0.05 + i * 0.42) * SR); x[s:s + len(call)] += call * (1 - i * 0.15)
    return fit(reverb(x, 1.5, 0.35), 0.6)

def guvercin():
    """Güvercin: kanat çırpma + 'guruldama'"""
    d = 2.4; x = np.zeros(int(d * SR))
    for i in range(7):
        s = int((0.05 + i * 0.075) * SR); k = np.arange(int(0.05 * SR)); x[s:s + len(k)] += bp(rng.standard_normal(len(k)), 400, 3000) * np.sin(np.pi * k / len(k)) * 0.8
    t = t_(1.0); coo = np.sin(2 * np.pi * (330 + 40 * np.sin(2 * np.pi * 2.2 * t)) * t) * (0.5 + 0.5 * np.sin(2 * np.pi * 9 * t)) * np.sin(np.pi * t)
    s = int(1.1 * SR); x[s:s + len(coo)] += lp(coo, 900) * 0.6
    return fit(reverb(x, 1.0, 0.25), 0.6)

def klakson():
    """Uzaktan araba kornası (iki kısa bip)"""
    d = 1.2; x = np.zeros(int(d * SR))
    for st, L in ((0.0, 0.18), (0.28, 0.35)):
        t = t_(L); ph = 2 * np.pi * 420 * t
        h = (signal.square(ph) * 0.5 + signal.square(ph * 1.26) * 0.4) * env(len(t), 0.01, 0.04)
        s = int(st * SR); x[s:s + len(h)] += resonator(h, 900, 2) + lp(h, 2000) * 0.3
    return fit(reverb(lp(x, 2500), 1.4, 0.45), 0.5)

if __name__ == '__main__':
    for name, fn in [('engine_start', engine_start), ('engine_idle', engine_idle), ('bus_depart', bus_depart), ('air_brake', air_brake),
                     ('door', door), ('horn', horn), ('chime', chime), ('coin', coin), ('click', click), ('ticket', ticket),
                     ('build', build), ('level', level), ('err', err), ('ambient', ambient),
                     ('bavul', bavul), ('cay_bardak', cay_bardak), ('marti', marti), ('guvercin', guvercin), ('klakson', klakson)]:
        save(name, fn(), '64k' if name in ('ambient', 'engine_idle') else '96k')

"""Small sound-making helpers (numpy + scipy). Everything is 48 000 samples a second; stereo sounds are (samples, 2) arrays."""
import numpy as np
from scipy import signal

SR = 48000
TAU = 2 * np.pi


def t_axis(seconds):
    return np.arange(int(round(seconds * SR))) / SR


def db(x):
    return 10.0 ** (np.asarray(x, dtype=float) / 20.0)


def to_db(x):
    return 20.0 * np.log10(np.maximum(x, 1e-9))


def midi(m):
    """A note number (69 = the A above middle C) as a frequency in Hz."""
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def _sos(kind, freq, order):
    return signal.butter(order, freq, kind, fs=SR, output="sos")


def lowpass(x, f, order=2):
    return signal.sosfilt(_sos("lowpass", f, order), x, axis=0)


def highpass(x, f, order=2):
    return signal.sosfilt(_sos("highpass", f, order), x, axis=0)


def bandpass(x, lo, hi, order=2):
    return signal.sosfilt(_sos("bandpass", [lo, hi], order), x, axis=0)


def fade(x, a=0.003, b=0.006):
    """Short fades at both ends, so no sound starts or stops with a click."""
    n = len(x)
    na, nb = min(int(a * SR), n // 2), min(int(b * SR), n // 2)
    y = np.array(x, dtype=float, copy=True)
    shape = (-1, 1) if y.ndim == 2 else (-1,)
    if na:
        y[:na] *= np.linspace(0, 1, na).reshape(shape)
    if nb:
        y[n - nb:] *= np.linspace(1, 0, nb).reshape(shape)
    return y


def pan(mono, p=0.0):
    """Constant-power pan: p = -1 is fully left, +1 fully right."""
    a = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(a), mono * np.sin(a)], axis=1)


def put(buf, snd, t, gain=1.0):
    """Mix a sound into the buffer, starting at t seconds."""
    if snd.ndim == 1:
        snd = pan(snd, 0.0)
    i = int(round(t * SR))
    a, b = max(i, 0), min(i + len(snd), len(buf))
    if b > a:
        buf[a:b] += snd[a - i:b - i] * gain


def env_exp(t, tau, attack=0.002):
    return np.exp(-t / tau) * np.minimum(1.0, t / attack)


def svf_band(x, fc, q):
    """A band-pass filter whose centre frequency (fc, one value per sample) moves: this makes a whoosh."""
    f = (2 * np.sin(np.pi * np.clip(fc, 20, SR * 0.2) / SR)).tolist()
    d = 1.0 / q
    xs = x.tolist()
    y = np.empty(len(xs))
    low = band = 0.0
    for i in range(len(xs)):
        low += f[i] * band
        high = xs[i] - low - d * band
        band += f[i] * high
        y[i] = band
    return y


def reverb_ir(seconds=1.6, damp=5000, predelay=0.012, seed=7):
    """A made-up room: noise that dies away, with the highs dying first."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    for ch in range(2):
        x = rng.standard_normal(n) * np.exp(-t * 6.9 / seconds) * np.minimum(1.0, t / 0.02)
        x = lowpass(x, damp)
        pd = int(predelay * SR) + ch * 23
        ir[pd:, ch] = x[: n - pd]
    ir /= np.sqrt((ir ** 2).sum(axis=0, keepdims=True))
    return ir


def reverb(x, ir, wet=0.2):
    """The sound plus some of itself bounced round the room."""
    out = signal.fftconvolve(x, ir, axes=0)[: len(x)]
    return x + wet * out


def rms_db(x):
    return float(to_db(np.sqrt(np.mean(np.square(x)) + 1e-18)))


def follow(x, attack=0.02, release=0.3):
    """How loud a sound is from moment to moment (0 and up), quick to rise and slow to fall."""
    a = np.abs(x if x.ndim == 1 else x.max(axis=1))
    up = signal.lfilter([1 - np.exp(-1 / (attack * SR))], [1, -np.exp(-1 / (attack * SR))], a)
    down = signal.lfilter([1 - np.exp(-1 / (release * SR))], [1, -np.exp(-1 / (release * SR))], a)
    return np.maximum(up, down)

/* sound.js — 効果音 */
/* =========================================================
 * 3. 効果音（Web Audio API）
 * ========================================================= */
const SFX = (() => {
  let ctx = null;
  const get = () => { if (!S.sound) return null; if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (A) ctx = new A(); } if (ctx && ctx.state === 'suspended') ctx.resume(); return ctx; };
  function tone(f, d, type = 'sine', v = 0.12, dl = 0, to = null) { const c = get(); if (!c) return; const n = c.currentTime + dl, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); if (to) o.frequency.exponentialRampToValueAtTime(to, n + d); g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(v, n + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, n + d); o.connect(g); g.connect(c.destination); o.start(n); o.stop(n + d + 0.02); }
  function noise(d, v = 0.1, dl = 0, ff = 1600) { const c = get(); if (!c) return; const n = c.currentTime + dl, len = Math.floor(c.sampleRate * d), b = c.createBuffer(1, len, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < len; i++) x[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; const fl = c.createBiquadFilter(); fl.type = 'bandpass'; fl.frequency.value = ff; const g = c.createGain(); g.gain.setValueAtTime(v, n); g.gain.exponentialRampToValueAtTime(0.0001, n + d); s.connect(fl); fl.connect(g); g.connect(c.destination); s.start(n); }
  return {
    tap() { tone(540, 0.07, 'sine', 0.07, 0, 720); },
    boing() { tone(340, 0.12, 'sine', 0.09, 0, 560); tone(520, 0.1, 'triangle', 0.05, 0.06, 680); },
    crank() { [0, 0.1, 0.2, 0.31, 0.42].forEach((d, i) => { tone(220 + i * 32, 0.045, 'triangle', 0.12, d, 140); noise(0.03, 0.06, d, 2400); }); },
    jam() { tone(150, 0.12, 'sawtooth', 0.13, 0, 95); tone(125, 0.14, 'sawtooth', 0.13, 0.18, 70); },
    drop() { tone(170, 0.14, 'triangle', 0.15, 0, 75); noise(0.06, 0.08, 0, 900); tone(260, 0.09, 'triangle', 0.11, 0.28, 160); tone(320, 0.07, 'triangle', 0.08, 0.46, 220); },
    pop(i) { tone(420 + i * 35, 0.08, 'triangle', 0.08, 0, 580 + i * 35); },
    gold() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone(f, 0.35, 'triangle', 0.1, i * 0.055)); },
    crack() { noise(0.18, 0.18, 0, 3400); tone(980, 0.14, 'sawtooth', 0.1, 0, 260); tone(1480, 0.22, 'sine', 0.09, 0.07, 1980); },
    puchun() { tone(1600, 0.18, 'sine', 0.16, 0, 55); noise(0.08, 0.12, 0, 1200); },
    glitch() { noise(0.24, 0.2, 0, 2200); tone(110, 0.22, 'sawtooth', 0.14, 0, 880); tone(660, 0.16, 'square', 0.09, 0.06, 180); },
    openSR() { tone(523.25, 0.16, 'triangle', 0.11); tone(659.25, 0.18, 'triangle', 0.11, 0.08); tone(783.99, 0.32, 'sine', 0.12, 0.16); },
    openSSR() { noise(0.14, 0.1, 0, 2600); [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { tone(f, 0.48, 'triangle', 0.11, i * 0.055); tone(f * 2, 0.28, 'sine', 0.04, i * 0.055 + 0.02); }); },
    openUR() { tone(130.81, 0.9, 'sawtooth', 0.09); noise(0.22, 0.13, 0, 3200); [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => { tone(f, 0.75, 'triangle', 0.1, i * 0.048); tone(f * 1.5, 0.45, 'sine', 0.035, i * 0.048 + 0.04); }); },
  };
})();

(function (root) {
  let ctx = null;
  let muted = false;

  function ensure() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, dur, type, gain, when) {
    const audio = ensure();
    if (!audio || muted) return;
    const t = audio.currentTime + (when || 0);
    const osc = audio.createOscillator();
    const g = audio.createGain();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain || 0.05, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(audio.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  root.QuazzleAudio = {
    unlock: ensure,
    setMuted(value) {
      muted = !!value;
    },
    isMuted() {
      return muted;
    },
    tap() {
      tone(420, 0.05, "triangle", 0.03);
    },
    select() {
      tone(520, 0.06, "sine", 0.035);
    },
    bad() {
      tone(160, 0.12, "sawtooth", 0.03);
    },
    clear() {
      tone(480, 0.08, "triangle", 0.045);
      tone(640, 0.1, "triangle", 0.04, 0.06);
      tone(820, 0.14, "sine", 0.035, 0.12);
    },
    row() {
      tone(300, 0.1, "square", 0.025);
      tone(450, 0.12, "triangle", 0.04, 0.05);
      tone(700, 0.16, "sine", 0.04, 0.12);
    },
    undo() {
      tone(360, 0.08, "sine", 0.035);
      tone(280, 0.1, "sine", 0.03, 0.05);
    },
    over() {
      tone(240, 0.18, "triangle", 0.04);
      tone(180, 0.24, "triangle", 0.035, 0.12);
    },
  };
})(window);

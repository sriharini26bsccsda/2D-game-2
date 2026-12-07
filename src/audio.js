(() => {
  "use strict";

  class DynamoAudio {
    constructor() {
      this.ctx = null;
      this.muted = false;
    }

    ensureContext() {
      if (this.muted) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    toggleMute() {
      this.muted = !this.muted;
      return this.muted;
    }

    tone(freq, duration, type = "sine", gainVal = 0.08, endFreq = null) {
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (endFreq !== null) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
      }
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    playRotorClick(aligned = false) {
      this.tone(aligned ? 660 : 380, 0.06, "triangle", 0.07, aligned ? 880 : 320);
    }

    playAirflowAdjust(up = true) {
      this.tone(up ? 290 : 230, 0.055, "sine", 0.055, up ? 340 : 190);
    }

    playToggle(active) {
      this.tone(active ? 220 : 340, 0.11, "triangle", 0.07, active ? 440 : 160);
    }

    playJump() {
      this.tone(170, 0.09, "sine", 0.05, 310);
    }

    playTorqueWarn() {
      this.tone(420, 0.14, "sawtooth", 0.045, 520);
    }

    playTorqueSpike() {
      this.tone(190, 0.24, "sawtooth", 0.08, 65);
    }

    playDampen() {
      this.tone(520, 0.14, "triangle", 0.08, 780);
    }

    playGroupLock() {
      this.tone(523.25, 0.12, "triangle", 0.07);
      setTimeout(() => this.tone(659.25, 0.18, "triangle", 0.07), 75);
    }

    playShadowHit() {
      this.tone(140, 0.22, "sawtooth", 0.09, 55);
    }

    playVictory() {
      const notes = [392.0, 493.88, 587.33, 783.99];
      notes.forEach((n, idx) => {
        setTimeout(() => this.tone(n, 0.28, "triangle", 0.07), idx * 90);
      });
    }
  }

  window.DynamoAudio = new DynamoAudio();
})();

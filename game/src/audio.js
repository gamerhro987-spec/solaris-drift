// Procedural WebAudio synthesizer for Solaris Drift (zero external audio files).

export function createAudioEngine() {
  let ctx = null;
  let masterGain = null;
  let engineOsc = null;
  let engineGain = null;
  let driftNoise = null;
  let driftGain = null;
  let muted = false;
  let musicTimer = 0;
  let musicStep = 0;

  const MELODY_NOTES = [
    523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33,
    523.25, 659.25, 783.99, 1046.5, 880.0, 783.99, 659.25, 783.99,
  ];
  const BASS_NOTES = [130.81, 130.81, 164.81, 164.81, 174.61, 174.61, 196.0, 196.0];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = muted ? 0 : 0.34;
      masterGain.connect(ctx.destination);

      // Continuous engine tone
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 65;
      const engineFilter = ctx.createBiquadFilter();
      engineFilter.type = 'lowpass';
      engineFilter.frequency.value = 260;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engineOsc.connect(engineFilter);
      engineFilter.connect(engineGain);
      engineGain.connect(masterGain);
      engineOsc.start();

      // Continuous filtered noise for drift tire screech
      const bufSize = ctx.sampleRate;
      const noiseBuf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      driftNoise = ctx.createBufferSource();
      driftNoise.buffer = noiseBuf;
      driftNoise.loop = true;
      const driftFilter = ctx.createBiquadFilter();
      driftFilter.type = 'bandpass';
      driftFilter.frequency.value = 1400;
      driftFilter.Q.value = 3.5;
      driftGain = ctx.createGain();
      driftGain.gain.value = 0;
      driftNoise.connect(driftFilter);
      driftFilter.connect(driftGain);
      driftGain.connect(masterGain);
      driftNoise.start();
      return true;
    } catch {
      return false;
    }
  }

  function playTone(freq, duration, type = 'triangle', volume = 0.22, slideTo = null) {
    if (muted || !ensureContext()) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    unlock() {
      ensureContext();
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      muted = !muted;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.34, ctx.currentTime, 0.03);
      }
      return muted;
    },
    updateContinuous(speedRatio, isDrifting, driftStage, isRacing, dt) {
      if (!ctx || !engineOsc || !engineGain || !driftGain) return;
      const now = ctx.currentTime;
      if (!isRacing || muted) {
        engineGain.gain.setTargetAtTime(0, now, 0.08);
        driftGain.gain.setTargetAtTime(0, now, 0.05);
        return;
      }
      const targetFreq = 58 + Math.min(1.35, Math.max(0, speedRatio)) * 125;
      engineOsc.frequency.setTargetAtTime(targetFreq, now, 0.06);
      engineGain.gain.setTargetAtTime(0.09 + Math.min(1, speedRatio) * 0.06, now, 0.08);

      const targetDriftVol = isDrifting ? 0.06 + driftStage * 0.025 : 0;
      driftGain.gain.setTargetAtTime(targetDriftVol, now, 0.04);

      // Upbeat coastal synth pulse while racing
      musicTimer += dt;
      if (musicTimer >= 0.19) {
        musicTimer -= 0.19;
        const note = MELODY_NOTES[musicStep % MELODY_NOTES.length];
        playTone(note, 0.14, 'triangle', 0.055);
        if (musicStep % 2 === 0) {
          const bass = BASS_NOTES[(musicStep / 2) % BASS_NOTES.length];
          playTone(bass, 0.24, 'sine', 0.075);
        }
        musicStep++;
      }
    },
    playCountdown(isGo) {
      playTone(isGo ? 880 : 440, isGo ? 0.42 : 0.18, isGo ? 'square' : 'triangle', isGo ? 0.25 : 0.2);
    },
    playDriftStage(stage) {
      if (stage === 1) playTone(660, 0.16, 'triangle', 0.22, 880);
      if (stage === 2) playTone(880, 0.22, 'sawtooth', 0.24, 1320);
    },
    playBoost(isSuper) {
      playTone(isSuper ? 320 : 240, isSuper ? 0.45 : 0.3, 'sawtooth', 0.24, isSuper ? 920 : 640);
    },
    playItemPickup() {
      playTone(587.33, 0.09, 'square', 0.16, 880);
      setTimeout(() => playTone(1046.5, 0.14, 'triangle', 0.18), 85);
    },
    playItemUse() {
      playTone(520, 0.18, 'sawtooth', 0.2, 260);
    },
    playSpinout() {
      playTone(420, 0.42, 'sawtooth', 0.26, 95);
    },
    playLap(isFinal) {
      playTone(523.25, 0.14, 'triangle', 0.22);
      setTimeout(() => playTone(659.25, 0.14, 'triangle', 0.22), 110);
      if (isFinal) {
        setTimeout(() => playTone(1046.5, 0.34, 'square', 0.22), 220);
      }
    },
    playVictory() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, idx) => {
        setTimeout(() => playTone(n, idx === 3 ? 0.55 : 0.16, 'triangle', 0.24), idx * 120);
      });
    },
  };
}

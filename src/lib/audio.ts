let audioCtx: AudioContext | null = null;

export const initAudio = () => {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
      audioCtx = new AudioContextClass();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume();
  }
};

const playTone = (freq: number, type: OscillatorType, duration: number, vol: number = 0.1, sweepFreq?: number) => {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (sweepFreq) {
      osc.frequency.exponentialRampToValueAtTime(sweepFreq, audioCtx.currentTime + duration);
    }
    
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    console.error("Audio play error", e);
  }
};

export const playReveal = () => playTone(600, 'sine', 0.1, 0.05, 300);
export const playFlag = () => playTone(1200, 'square', 0.05, 0.03);
export const playUnflag = () => playTone(600, 'square', 0.05, 0.03);

export const playCombo = (combo: number) => {
  // Pitch goes up with combo, creating excitement
  const baseFreq = Math.min(300 + (combo * 25), 2000); 
  playTone(baseFreq, 'triangle', 0.15, 0.08, baseFreq * 1.5);
};

export const playExplosion = () => {
  if (!audioCtx) return;
  try {
    const bufferSize = audioCtx.sampleRate * 0.5;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1000, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.5);
    
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.5, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.5);
    
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    
    noise.start();
  } catch (e) {
    console.error("Explosion audio error", e);
  }
};

export const playWin = () => {
  if (!audioCtx) return;
  const notes = [523.25, 659.25, 783.99, 1046.50]; // C5, E5, G5, C6
  notes.forEach((freq, i) => {
    setTimeout(() => playTone(freq, 'square', 0.15, 0.05), i * 120);
  });
  setTimeout(() => {
    playTone(1046.50, 'square', 0.3, 0.05);
    playTone(1318.51, 'square', 0.3, 0.05); // E6
  }, 480);
};

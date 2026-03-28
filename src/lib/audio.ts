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

const playTone = (freq: number, type: OscillatorType, duration: number, vol: number = 0.1, sweepFreq?: number, sweepTime?: number) => {
  if (!audioCtx) return;
  try {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    if (sweepFreq) {
      osc.frequency.exponentialRampToValueAtTime(sweepFreq, audioCtx.currentTime + (sweepTime || duration));
    }
    
    // 8-bit style sharp envelope
    gain.gain.setValueAtTime(vol, audioCtx.currentTime);
    gain.gain.setValueAtTime(vol, audioCtx.currentTime + duration * 0.8);
    gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  } catch (e) {
    console.error("Audio play error", e);
  }
};

export const playReveal = () => playTone(880, 'square', 0.05, 0.05); // High short blip
export const playFlag = () => playTone(440, 'square', 0.08, 0.05, 880, 0.04); // Ascending blip
export const playUnflag = () => playTone(880, 'square', 0.08, 0.05, 440, 0.04); // Descending blip

export const playCombo = (combo: number) => {
  // 8-bit coin/combo sound: rapid ascending arpeggio effect
  const baseFreq = 440 + (combo * 50);
  playTone(baseFreq, 'square', 0.05, 0.05);
  setTimeout(() => playTone(baseFreq * 1.5, 'square', 0.1, 0.05), 50);
};

export const playExplosion = () => {
  if (!audioCtx) return;
  try {
    // 8-bit explosion: low square wave sweep + noise
    playTone(150, 'sawtooth', 0.3, 0.1, 40, 0.3);
    
    const bufferSize = audioCtx.sampleRate * 0.3;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    // Crunchier noise by stepping
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) > 0 ? 1 : -1; // 1-bit noise
    }
    
    const noise = audioCtx.createBufferSource();
    noise.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(800, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(100, audioCtx.currentTime + 0.3);
    
    const gain = audioCtx.createGain();
    gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.3);
    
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
  // 8-bit victory fanfare
  const notes = [
    { f: 523.25, d: 0.1 }, // C5
    { f: 523.25, d: 0.1 }, // C5
    { f: 523.25, d: 0.1 }, // C5
    { f: 698.46, d: 0.3 }, // F5
    { f: 587.33, d: 0.3 }, // D5
    { f: 523.25, d: 0.1 }, // C5
    { f: 587.33, d: 0.1 }, // D5
    { f: 698.46, d: 0.4 }, // F5
  ];
  
  let time = 0;
  notes.forEach((note) => {
    setTimeout(() => playTone(note.f, 'square', note.d * 0.8, 0.05), time * 1000);
    time += note.d;
  });
};

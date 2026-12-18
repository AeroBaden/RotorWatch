import { Capacitor } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';
import type { ChimeId } from '../types';

type SynthChime = Exclude<ChimeId, 'custom' | 'system'>;

let audioContext: AudioContext | null = null;
let customAudio: HTMLAudioElement | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioContext) audioContext = new Ctor();
  return audioContext;
}

/** Call from a user gesture so later proximity alerts are allowed to make sound. */
export async function unlockAudio(): Promise<void> {
  const context = getAudioContext();
  if (!context) return;
  if (context.state === 'suspended') {
    try {
      await context.resume();
    } catch {
      // The next user gesture will try again.
    }
  }
}

interface ToneOptions {
  freq: number;
  start: number;
  duration: number;
  gain: number;
  type?: OscillatorType;
  endFreq?: number;
  attack?: number;
  harmonic?: number;
}

function scheduleTone(context: AudioContext, options: ToneOptions): void {
  const osc = context.createOscillator();
  const gain = context.createGain();
  const attack = options.attack ?? 0.008;
  const end = options.start + options.duration;

  osc.type = options.type ?? 'sine';
  osc.frequency.setValueAtTime(options.freq, options.start);
  if (options.endFreq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endFreq), end);
  }

  gain.gain.setValueAtTime(0.0001, options.start);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, options.gain), options.start + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, end);

  osc.connect(gain);
  gain.connect(context.destination);
  osc.start(options.start);
  osc.stop(end + 0.05);

  if (options.harmonic) {
    const harmonic = context.createOscillator();
    const harmonicGain = context.createGain();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(options.freq * 2, options.start);
    harmonicGain.gain.setValueAtTime(0.0001, options.start);
    harmonicGain.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, options.gain * options.harmonic),
      options.start + attack,
    );
    harmonicGain.gain.exponentialRampToValueAtTime(0.0001, end);
    harmonic.connect(harmonicGain);
    harmonicGain.connect(context.destination);
    harmonic.start(options.start);
    harmonic.stop(end + 0.05);
  }
}

function scheduleSonar(context: AudioContext, t: number): void {
  scheduleTone(context, { freq: 1040, start: t, duration: 0.9, gain: 0.3, harmonic: 0.12 });
  scheduleTone(context, { freq: 780, start: t + 0.36, duration: 0.8, gain: 0.19, harmonic: 0.08 });
  scheduleTone(context, { freq: 1040, start: t + 0.72, duration: 0.7, gain: 0.1 });
}

function scheduleCockpit(context: AudioContext, t: number): void {
  scheduleTone(context, { freq: 1174.66, start: t, duration: 0.3, gain: 0.22, harmonic: 0.16 });
  scheduleTone(context, { freq: 880, start: t + 0.25, duration: 0.66, gain: 0.26, harmonic: 0.14 });
  scheduleTone(context, { freq: 1760, start: t + 0.25, duration: 0.4, gain: 0.035 });
}

function scheduleSiren(context: AudioContext, t: number): void {
  for (let i = 0; i < 6; i += 1) {
    scheduleTone(context, {
      freq: i % 2 === 0 ? 740 : 988,
      start: t + i * 0.22,
      duration: 0.24,
      gain: 0.18,
      type: 'triangle',
      attack: 0.02,
    });
  }
}

export async function playSynthChime(chime: SynthChime): Promise<boolean> {
  await unlockAudio();
  const context = getAudioContext();
  if (!context) return false;
  if (context.state === 'suspended') {
    try {
      await context.resume();
    } catch {
      return false;
    }
  }
  if (context.state !== 'running') return false;

  const t = context.currentTime + 0.02;
  if (chime === 'sonar') scheduleSonar(context, t);
  else if (chime === 'cockpit') scheduleCockpit(context, t);
  else scheduleSiren(context, t);
  return true;
}

export async function playCustomAudio(url: string): Promise<boolean> {
  try {
    if (customAudio) {
      customAudio.pause();
      customAudio.currentTime = 0;
    }
    customAudio = new Audio(url);
    customAudio.volume = 0.9;
    await customAudio.play();
    return true;
  } catch {
    return false;
  }
}

/**
 * Play the selected in-app tone. "system" is intentionally silent here because
 * the native Android notification channel plays the system default tone.
 */
export async function playChime(chime: ChimeId, customUrl?: string | null): Promise<boolean> {
  if (chime === 'system') return false;
  if (chime === 'custom') {
    if (customUrl) return playCustomAudio(customUrl);
    return playSynthChime('sonar');
  }
  return playSynthChime(chime);
}

export async function vibrateAlert(): Promise<void> {
  const pattern = [180, 90, 180, 90, 320];
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
      return;
    }
  } catch {
    // Fall through to native haptics.
  }
  if (Capacitor.isNativePlatform()) {
    try {
      await Haptics.vibrate({ duration: 500 });
    } catch {
      // Vibration is best-effort.
    }
  }
}

export function stopCustomAudio(): void {
  if (customAudio) {
    customAudio.pause();
    customAudio.currentTime = 0;
  }
}

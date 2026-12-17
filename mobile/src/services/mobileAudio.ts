import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';

const MUTE_KEY = 'gamers_coding_audio_muted';
const SIGNATURE_SOUND = require('../../assets/audio/mayura-peacock-signature.wav');

let activeSound: Audio.Sound | null = null;
let lastCueMs = 0;

export async function isMobileAudioMuted(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(MUTE_KEY)) === 'true';
  } catch {
    return false;
  }
}

export async function setMobileAudioMuted(muted: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(MUTE_KEY, muted ? 'true' : 'false');
    if (muted && activeSound) {
      await activeSound.stopAsync();
      await activeSound.unloadAsync();
      activeSound = null;
    }
  } catch {
    // ignore storage failures
  }
}

/**
 * Plays Mayura's trimmed 2.0s real peacock signature recording at a gentle studio volume
 * when appropriate (app welcome or opening Code Studio / Project on mobile).
 */
export async function playMayuraSignatureMobile(volume = 0.22): Promise<void> {
  try {
    if (await isMobileAudioMuted()) return;
    const now = Date.now();
    if (now - lastCueMs < 3500) return;
    lastCueMs = now;

    if (activeSound) {
      await activeSound.stopAsync();
      await activeSound.unloadAsync();
      activeSound = null;
    }

    const { sound } = await Audio.Sound.createAsync(SIGNATURE_SOUND, {
      shouldPlay: true,
      volume: Math.min(0.4, Math.max(0, volume)),
    });
    activeSound = sound;
    sound.setOnPlaybackStatusUpdate((st) => {
      if (st.isLoaded && st.didJustFinish) {
        void sound.unloadAsync();
        if (activeSound === sound) activeSound = null;
      }
    });
  } catch {
    // Safe fallback if audio device or asset fails
  }
}

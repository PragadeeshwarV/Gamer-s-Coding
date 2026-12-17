import AsyncStorage from '@react-native-async-storage/async-storage';
import { Audio } from 'expo-av';

const MUTE_KEY = 'gamers_coding_audio_muted';
const SIGNATURE_SOUND = require('../../assets/audio/mayura-peacock-signature.wav');

let activeSound: Audio.Sound | null = null;
let hasPlayedIntroCall = false;
let isLoadingOrPlaying = false;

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
 * Plays Mayura's trimmed 2.0s real peacock signature recording strictly once
 * during initial app launch, without overlapping or restarting.
 */
export async function playMayuraSignatureMobile(volume = 0.24): Promise<void> {
  if (hasPlayedIntroCall || isLoadingOrPlaying) return;
  isLoadingOrPlaying = true;
  try {
    if (await isMobileAudioMuted()) {
      hasPlayedIntroCall = true;
      isLoadingOrPlaying = false;
      return;
    }
    hasPlayedIntroCall = true;

    const { sound } = await Audio.Sound.createAsync(SIGNATURE_SOUND, {
      shouldPlay: true,
      volume: Math.min(0.4, Math.max(0, volume)),
    });
    activeSound = sound;
    sound.setOnPlaybackStatusUpdate((st) => {
      if (st.isLoaded && st.didJustFinish) {
        isLoadingOrPlaying = false;
        void sound.unloadAsync();
        if (activeSound === sound) activeSound = null;
      }
    });
  } catch {
    isLoadingOrPlaying = false;
    // Safe fallback if audio device or asset fails
  }
}

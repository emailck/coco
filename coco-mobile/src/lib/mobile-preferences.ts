import AsyncStorage from '@react-native-async-storage/async-storage';
import type { AiUpstreamPreference, StoryStylePreference } from '../types';

export const STORY_STYLE_PREFERENCE_STORAGE_KEY = 'coco.mobile.storyStylePreference';
export const DEFAULT_STORY_STYLE_PREFERENCE: StoryStylePreference = 'auto';
export const DEFAULT_AI_UPSTREAM_PREFERENCE: AiUpstreamPreference = {
  provider: 'default',
  baseUrl: '',
  apiKey: '',
  model: '',
};

export async function loadStoryStylePreference() {
  const raw = await AsyncStorage.getItem(STORY_STYLE_PREFERENCE_STORAGE_KEY);

  if (
    raw === 'auto' ||
    raw === 'fairy' ||
    raw === 'fantasy_adventure' ||
    raw === 'science' ||
    raw === 'popular_science' ||
    raw === 'animal_friends' ||
    raw === 'life_growth' ||
    raw === 'bedtime'
  ) {
    return raw;
  }

  if (raw) {
    await AsyncStorage.removeItem(STORY_STYLE_PREFERENCE_STORAGE_KEY);
  }

  return DEFAULT_STORY_STYLE_PREFERENCE;
}

export async function saveStoryStylePreference(value: StoryStylePreference) {
  await AsyncStorage.setItem(STORY_STYLE_PREFERENCE_STORAGE_KEY, value);
}

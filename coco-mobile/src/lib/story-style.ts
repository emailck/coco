import type { StoryStylePreference } from '../types';

export type StoryStyleOption = {
  id: StoryStylePreference;
  label: string;
  shortLabel: string;
  description: string;
  promptStyle: string | null;
};

export const STORY_STYLE_OPTIONS: StoryStyleOption[] = [
  {
    id: 'auto',
    label: '默认',
    shortLabel: '默认',
    description: '根据孩子输入自动判断，保持自然生长。',
    promptStyle: null,
  },
  {
    id: 'fairy',
    label: '童话',
    shortLabel: '童话',
    description: '温柔、明亮，小动物、森林和魔法道具常常会出现。',
    promptStyle: '童话',
  },
  {
    id: 'fantasy_adventure',
    label: '奇幻冒险',
    shortLabel: '奇幻冒险',
    description: '有魔法世界、伙伴同行和任务挑战，但不恐怖。',
    promptStyle: '奇幻冒险',
  },
  {
    id: 'science',
    label: '科幻启蒙',
    shortLabel: '科幻启蒙',
    description: '机器人、星球、飞船和未来想象，孩子也能轻松听懂。',
    promptStyle: '科幻启蒙',
  },
  {
    id: 'popular_science',
    label: '科普',
    shortLabel: '科普',
    description: '把自然、身体、宇宙和生活里的知识讲成清楚有趣的小故事。',
    promptStyle: '科普',
  },
  {
    id: 'animal_friends',
    label: '动物朋友',
    shortLabel: '动物朋友',
    description: '小动物做主角，讲友谊、陪伴和彼此照顾。',
    promptStyle: '动物朋友',
  },
  {
    id: 'life_growth',
    label: '生活成长',
    shortLabel: '生活成长',
    description: '围绕上学、交朋友、害怕、勇敢和分享展开。',
    promptStyle: '生活成长',
  },
  {
    id: 'bedtime',
    label: '温柔睡前',
    shortLabel: '温柔睡前',
    description: '节奏慢、冲突弱，适合睡前静静听。',
    promptStyle: '温柔睡前',
  },
];

const STORY_STYLE_OPTION_BY_ID = Object.fromEntries(STORY_STYLE_OPTIONS.map((option) => [option.id, option])) as Record<
  StoryStylePreference,
  StoryStyleOption
>;

export function getStoryStyleOption(preference: StoryStylePreference) {
  return STORY_STYLE_OPTION_BY_ID[preference] || STORY_STYLE_OPTION_BY_ID.auto;
}

export function getStoryStylePromptValue(preference: StoryStylePreference) {
  return getStoryStyleOption(preference).promptStyle;
}

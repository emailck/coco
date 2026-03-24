export type StoryOutput = {
  title: string;
  sparkSummary: string;
  seedCard: {
    genre: string;
    protagonist: string;
    conflict: string;
    nextStep: string;
  };
  microStory: string;
  parentQuestions: string[];
  universeHints: {
    likelyAssetType: string;
    possibleTags: string[];
  };
};

export async function generateStoryFromIdea(idea: string): Promise<StoryOutput> {
  const cleaned = idea.trim();
  const title = cleaned.includes('龙')
    ? '操场下面的呼吸声'
    : cleaned.includes('机器人')
      ? '机器人老师今天没有眨眼'
      : cleaned.includes('死亡') || cleaned.includes('星球')
        ? '在太阳熄灭之前出发'
        : '今天长出来的小故事';

  return {
    title,
    sparkSummary: `这条灵感把孩子对死亡、宇宙和未来身体的想象揉在了一起，有很强的哲思感，也有很强的个人愿望。原始灵感：${cleaned}`,
    seedCard: {
      genre: '科幻 / 宇宙 / 成长',
      protagonist: '一个害怕死亡、但开始想象未来出路的孩子',
      conflict: '他既害怕终结，又想找到一种能够继续活下去、继续看宇宙的方法。',
      nextStep: '适合继续写成一个关于未来身体、离开地球和宇宙旅行的短篇开头。',
    },
    microStory: `那天晚上，他一直盯着窗外的天空。爸爸说，太阳有一天也会死去，只是那已经是很久很久以后的事了。可他还是觉得难过，好像连光都会有结束的时候。后来爸爸又说，也许以后人可以变成机器人，不再害怕死亡。

他忽然不那么想哭了。他开始想，如果那时候自己已经换上一副新的身体，会不会就能在太阳熄灭前坐上飞船，去别的星球继续看天？也许宇宙并不是在告诉他“总有一天会结束”，而是在悄悄对他说：你要不要提前出发？`,
    parentQuestions: [
      '如果真的可以变成机器人，你最想先去看哪颗星球？',
      '你觉得害怕死亡的时候，最想抓住的是什么？',
      '在你的故事里，未来的“你”会长成什么样子？',
    ],
    universeHints: {
      likelyAssetType: 'story',
      possibleTags: ['太阳', '机器人', '其他星球'],
    },
  };
}

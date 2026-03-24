import { appendDebugLog } from './debug-log';
import { fetchStoryFromUpstream } from './story-client';

type StoryOutput = {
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

function fallbackStory(idea: string): StoryOutput {
  const cleaned = idea.trim();
  const title = cleaned.includes('龙')
    ? '操场下面的呼吸声'
    : cleaned.includes('机器人')
      ? '机器人老师今天没有眨眼'
      : '今天长出来的小故事';

  return {
    title,
    sparkSummary: `这句话把熟悉的日常场景和一个不寻常的秘密连接在了一起，天然带有故事感。原始灵感：${cleaned}`,
    seedCard: {
      genre: '奇幻 / 日常 / 冒险',
      protagonist: '一个最先发现异常的孩子',
      conflict: '这个秘密到底该藏起来，还是告诉别人？',
      nextStep: '适合继续长成一段短篇故事或一个长期创作线。',
    },
    microStory: `放学以后，周围安静得只剩风从操场边缘擦过去的声音。可就在大家都离开以后，主角忽然发现，地面下方似乎有谁在慢慢呼吸。那不是风，也不是水管，而像一个一直在等着被发现的秘密。${cleaned} 这句话像一把钥匙，把日常撬开了一条缝。`,
    parentQuestions: [
      '你觉得这个秘密最怕被谁发现？',
      '如果是你先发现，你会告诉别人吗？',
      '这个世界里还会有谁知道真相？',
    ],
    universeHints: {
      likelyAssetType: cleaned.includes('龙') ? 'creature' : cleaned.includes('机器人') ? 'character' : 'story',
      possibleTags: cleaned.includes('龙') ? ['学校', '龙', '地下秘密'] : cleaned.includes('机器人') ? ['老师', '机器人', '学校'] : ['灵感', '故事', '想象'],
    },
  };
}

export async function generateStoryFromIdea(idea: string): Promise<StoryOutput> {
  const baseUrl = process.env.OPENAI_BASE_URL;
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || 'gpt-5.4';

  appendDebugLog(`generateStoryFromIdea start model=${model} ideaLength=${idea.length}`);

  if (!baseUrl || !apiKey) {
    appendDebugLog('missing model env -> fallback');
    return fallbackStory(idea);
  }

  const prompt = `你是一个“儿童私人宇宙共创产品”的后端生成器。你的任务不是替孩子写作文，也不是把孩子的想法成人化，而是：接住孩子刚刚冒出来的灵感，保留它原有的奇怪感、童真感和未完成感，帮它长出第一层作品。

请始终遵守以下原则：
1. 孩子优先：输出要像这个孩子脑子里长出来的，不要像成人作家，也不要像老师布置的作文。
2. 保留童真与跳跃感：不要把它修得过于规整。
3. 只长第一层，不要封死世界：输出必须保留继续生长的空间。
4. 把这次输入看作私人宇宙中的一次生长事件：它可能会长成角色、怪兽、地点、规则或故事的一部分。
5. 家长问题要温和：帮助家长进入孩子的世界继续聊，而不是分析孩子。
6. 绝不要写成作文腔：不要使用“这告诉我们”“从中可以看出”“这说明了”等表达。

请严格返回以下 JSON，不要添加任何额外解释：
{
  "title": "",
  "sparkSummary": "",
  "seedCard": {
    "genre": "",
    "protagonist": "",
    "conflict": "",
    "nextStep": ""
  },
  "microStory": "",
  "parentQuestions": ["", "", ""],
  "universeHints": {
    "likelyAssetType": "",
    "possibleTags": ["", "", ""]
  }
}

孩子灵感：${idea}`;

  const result = await fetchStoryFromUpstream(baseUrl, apiKey, model, prompt);
  if (result.ok) {
    appendDebugLog('generateStoryFromIdea upstream ok');
    return result.data;
  }

  appendDebugLog(`generateStoryFromIdea fallback reason=${result.error}`);
  return fallbackStory(idea);
}

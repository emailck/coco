import { logInfo } from '../lib/logger';
import { generateStoryWithProvider, reviseStoryWithProvider } from './story-provider';
import type { SessionStoryConfig } from './session-config';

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

export type StoryGenerationProvider = 'openai' | 'anthropic' | 'fallback';

export type StoryGenerationResult = {
  provider: StoryGenerationProvider;
  story: StoryOutput;
};

type StoredStoryLike = {
  title: string | null;
  sparkSummary: string | null;
  seedCardJson: unknown;
  microStory: string | null;
  parentQuestionsJson: unknown;
  universeHintsJson: unknown;
};

export function buildStoryOutputFromStoredItem(item: StoredStoryLike): StoryOutput {
  return {
    title: item.title || '今天长出来的小故事',
    sparkSummary: item.sparkSummary || '',
    seedCard: (item.seedCardJson as StoryOutput['seedCard']) || {
      genre: '未指定',
      protagonist: '未指定',
      conflict: '未指定',
      nextStep: '未指定',
    },
    microStory: item.microStory || '',
    parentQuestions: (item.parentQuestionsJson as string[]) || [],
    universeHints: (item.universeHintsJson as StoryOutput['universeHints']) || {
      likelyAssetType: 'story',
      possibleTags: [],
    },
  };
}

function buildFallbackMicroStory(idea: string, config: SessionStoryConfig) {
  const photoLead = config.referenceImages?.length ? '孩子还添加了一张照片，虽然当前离线故事无法真正看清照片细节，但这一版会把它当作故事灵感的一部分。' : '';
  const latestAssistantTurn = [...(config.contextTurns ?? [])].reverse().find((turn) => turn.role === 'assistant');
  if (latestAssistantTurn) {
    const styleLead = config.style ? `这次仍然保持“${config.style}”的感觉。` : '';
    const promptLead = config.systemPrompt ? `额外要求是：${config.systemPrompt}。` : '';
    return `${photoLead}${styleLead}${promptLead}接着前面的故事，孩子又补充说：“${idea.trim()}”。于是上一版里已经出现的角色和秘密没有消失，而是继续往前长了一小步。${latestAssistantTurn.text.slice(0, 140)}新的这一句像一把小钥匙，让故事知道：现在不是重新开始，而是继续打开那扇还没完全看清的门。`;
  }

  const styleLead = config.style ? `这次想要更偏“${config.style}”的感觉。` : '';
  const promptLead = config.systemPrompt ? `额外要求是：${config.systemPrompt}。` : '';
  const base = `那天晚上，他一直看着窗外的天空。爸爸说，太阳也会有结束的一天，只是那已经是非常非常久以后了。可他还是有点难过，因为连最亮的东西都会熄灭。

后来爸爸又说，也许以后人可以变成机器人，不再害怕死亡。他一下子安静下来，开始想，如果自己真的换上一副新的身体，是不是就可以在太阳熄灭之前坐上飞船，去别的星球继续看光？也许宇宙不是在告诉他“总会结束”，而是在问：你想不想先出发？`;

  const styled = `${photoLead}${styleLead}${promptLead}${base}`.trim();

  if (config.length === 'short') {
    return `${photoLead}${styleLead}${promptLead}他一边走一边回头看，月亮也跟着挪了一点。起初他有点怕，后来又觉得，也许不是月亮在追人，而是它怕自己把谁跟丢了。`.trim();
  }

  if (config.length === 'long') {
    return `${styled}

他没有立刻说出来，只是把这件事藏在心里，像藏了一颗会发光的小石头。等到第二天再抬头看天的时候，他忽然觉得，原来世界上有些东西不是为了吓人，而是为了提醒人：你看见了吗？你愿不愿意继续问下去？`;
  }

  return styled;
}

function fallbackStory(idea: string, config: SessionStoryConfig = {}): StoryOutput {
  const cleaned = idea.trim();
  const latestAssistantTurn = [...(config.contextTurns ?? [])].reverse().find((turn) => turn.role === 'assistant');
  const latestTitle = latestAssistantTurn?.text.match(/《(.+?)》/)?.[1];
  const title = cleaned.includes('龙')
    ? '操场下面的呼吸声'
    : cleaned.includes('机器人')
      ? '机器人老师今天没有眨眼'
      : cleaned.includes('死亡') || cleaned.includes('星球')
        ? '在太阳熄灭之前出发'
        : latestTitle
          ? `${latestTitle}（继续）`
        : '今天长出来的小故事';

  return {
    title,
    sparkSummary: `${latestAssistantTurn ? '这次是在同一条创作线里接着前文继续展开。' : '这条灵感把熟悉的生活场景和一个不普通的问题连在了一起，天然带着故事感。'}${config.style ? `当前风格：${config.style}。` : ''}${config.systemPrompt ? `额外提示：${config.systemPrompt}。` : ''}原始灵感：${cleaned}`,
    seedCard: {
      genre: config.style || '科幻 / 宇宙 / 成长',
      protagonist: '一个正在认真思考宇宙和未来身体的孩子',
      conflict: '他害怕终结，但又开始想象继续活下去、继续看宇宙的方法。',
      nextStep: `${config.length ? `当前长度偏好：${config.length}。` : ''}适合继续长成一个关于未来身体、离开地球和宇宙旅行的短篇开头。`,
    },
    microStory: buildFallbackMicroStory(cleaned, config),
    parentQuestions: [
      '如果真的可以变成机器人，你最想先去看哪颗星球？',
      '你觉得害怕死亡的时候，最想抓住的是什么？',
      '如果未来的你已经出发了，他会带上什么一起走？',
    ],
    universeHints: {
      likelyAssetType: 'story',
      possibleTags: ['太阳', '机器人', '其他星球'],
    },
  };
}

function buildRevisedTitle(currentStory: StoryOutput, instruction: string) {
  if (instruction.includes('标题')) {
    return `${currentStory.title}（新题目版）`;
  }

  if (instruction.includes('温柔')) {
    return `${currentStory.title}（更温柔）`;
  }

  if (instruction.includes('好笑') || instruction.includes('幽默')) {
    return `${currentStory.title}（好笑版）`;
  }

  if (instruction.includes('短')) {
    return `${currentStory.title}（短一点）`;
  }

  if (instruction.includes('长')) {
    return `${currentStory.title}（长一点）`;
  }

  return `${currentStory.title}（调整版）`;
}

function fallbackRevisedStory(
  currentStory: StoryOutput,
  instruction: string,
  config: SessionStoryConfig = {},
): StoryOutput {
  const revisedLead = `这次不是开启新故事，而是根据“${instruction.trim()}”把上一版结果调一调。`;
  const revisedSummary = `${revisedLead}${config.style ? ` 当前风格仍偏向：${config.style}。` : ''}${currentStory.sparkSummary}`;
  let revisedMicroStory = `${revisedLead}${currentStory.microStory}`;

  if (instruction.includes('温柔')) {
    revisedMicroStory = `${revisedLead}月亮没有再紧紧追着他，而是把光放轻了一点，像有人在后面悄悄护着。${currentStory.microStory}`;
  } else if (instruction.includes('好笑') || instruction.includes('幽默')) {
    revisedMicroStory = `${revisedLead}他跑一步，月亮就慢半拍地学一步，像一个总是学不准动作的笨拙伙伴。${currentStory.microStory}`;
  } else if (instruction.includes('短')) {
    revisedMicroStory = `${revisedLead}${currentStory.microStory.slice(0, 90)}`;
  } else if (instruction.includes('长')) {
    revisedMicroStory = `${revisedLead}${currentStory.microStory} 他后来又故意绕了一圈，想看看月亮会不会继续跟。结果那团白白的光还是慢慢贴着他走，像在说：我知道你还想再试一次。`;
  }

  return {
    ...currentStory,
    title: buildRevisedTitle(currentStory, instruction),
    sparkSummary: revisedSummary,
    microStory: revisedMicroStory,
    parentQuestions: currentStory.parentQuestions.map((question, index) =>
      index === 0 ? `如果按“${instruction.trim()}”再改一改，这个故事还会变成什么样？` : question,
    ),
  };
}

export async function generateStoryFromIdeaDetailed(idea: string, config: SessionStoryConfig = {}): Promise<StoryGenerationResult> {
  const upstream = await generateStoryWithProvider(idea, config);
  if (upstream.provider !== 'fallback' && upstream.story) {
    logInfo('story-generator', `using ${upstream.provider} provider`, { title: upstream.story.title });
    return {
      provider: upstream.provider,
      story: upstream.story,
    };
  }

  const fallback = fallbackStory(idea, config);
  logInfo('story-generator', 'using fallback provider', { title: fallback.title });
  return {
    provider: 'fallback',
    story: fallback,
  };
}

export async function generateStoryFromIdea(idea: string, config: SessionStoryConfig = {}): Promise<StoryOutput> {
  const result = await generateStoryFromIdeaDetailed(idea, config);
  return result.story;
}

export async function reviseStoryDetailed(
  currentStory: StoryOutput,
  instruction: string,
  config: SessionStoryConfig = {},
): Promise<StoryGenerationResult> {
  const upstream = await reviseStoryWithProvider(currentStory, instruction, config);
  if (upstream.provider !== 'fallback' && upstream.story) {
    logInfo('story-generator', `using ${upstream.provider} revision provider`, { title: upstream.story.title });
    return {
      provider: upstream.provider,
      story: upstream.story,
    };
  }

  const fallback = fallbackRevisedStory(currentStory, instruction, config);
  logInfo('story-generator', 'using fallback revision provider', { title: fallback.title });
  return {
    provider: 'fallback',
    story: fallback,
  };
}

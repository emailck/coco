import type { SessionStoryConfig } from './session-config';
import { formatSessionContextTurns } from './session-context';
import type { StoryOutput } from './story-generator';
import { CHILD_SAFE_PROMPT_REQUIREMENTS, CHILD_SAFE_SYSTEM_INSTRUCTION } from './story-safety';

/**
 * 故事生成的全部提示词。所有 provider（OpenAI / Anthropic）与所有形态（结构化 JSON / 流式 NDJSON）
 * 共用同一套风格、长度、安全要求，避免各路径提示词悄悄分叉。
 */

const NO_ASCII_QUOTES_EN = 'Do not use literal ASCII double quotes inside JSON string values; use Chinese corner quotes instead.';

/** 结构化生成 / 改写共用的系统提示；安全指令必须位于最前 */
export const STORY_JSON_SYSTEM = `${CHILD_SAFE_SYSTEM_INSTRUCTION} You generate structured JSON for a children private universe creativity product. Always write Chinese text in Simplified Chinese, never Traditional Chinese. Output valid JSON only. ${NO_ASCII_QUOTES_EN}`;

export const STORY_REVISION_SYSTEM = `${CHILD_SAFE_SYSTEM_INSTRUCTION} You revise previously generated structured JSON for a children private universe creativity product. Always write Chinese text in Simplified Chinese, never Traditional Chinese. Output valid JSON only. ${NO_ASCII_QUOTES_EN}`;

export const STORY_STREAM_SYSTEM = `${CHILD_SAFE_SYSTEM_INSTRUCTION} Output only valid NDJSON lines. Every sentence event must contain one complete Simplified Chinese sentence. ${NO_ASCII_QUOTES_EN}`;

const STYLE_INSTRUCTIONS: Record<string, string> = {
  童话: '整体写成温柔明亮的童话气质，多用小动物、森林、发光道具、轻巧魔法，不要黑暗惊悚。',
  奇幻冒险: '整体偏奇幻冒险：有伙伴同行、任务挑战和探索感，但风险可控，不制造恐怖压迫。',
  科幻启蒙: '整体偏科幻启蒙：出现机器人、星球、飞船、未来想象，但表达要具体易懂，适合孩子。',
  科普: '整体偏科普故事：围绕自然、身体、宇宙、生活常识或简单科学原理展开，把知识点讲准确、具体、容易懂，同时保留故事感和童趣。',
  动物朋友: '整体偏动物朋友：小动物做主角，突出友谊、陪伴、互相帮助和被理解的感觉。',
  生活成长: '整体偏生活成长：围绕上学、交朋友、害怕、勇敢、分享等日常成长议题，保持温和。',
  温柔睡前: '整体偏温柔睡前：节奏慢、冲突弱、语言轻柔安静，适合临睡前听。',
};

export function buildStyleInstruction(style?: string) {
  if (!style) return '根据孩子输入自动判断故事风格，优先保留童真、温柔和可继续生长的感觉。';
  return STYLE_INSTRUCTIONS[style] || `当前故事风格偏向：${style}。请围绕这个风格组织语气、意象和情节，同时保持适合儿童。`;
}

/** 结构化输出按字数控制长度 */
function buildJsonLengthInstruction(length?: SessionStoryConfig['length']) {
  if (length === 'short') return 'microStory 控制在 80-140 字中文';
  if (length === 'long') return 'microStory 控制在 220-420 字中文';
  return 'microStory 控制在 120-220 字中文';
}

/** 流式输出按句数控制长度（每句会单独送去 TTS） */
function buildStreamLengthInstruction(length?: SessionStoryConfig['length']) {
  if (length === 'short') return '故事正文分 3-5 句，每句 15-35 个中文字符';
  if (length === 'long') return '故事正文分 8-12 句，每句 15-45 个中文字符';
  return '故事正文分 5-8 句，每句 15-40 个中文字符';
}

/** 仅当本次请求确实会把照片发给模型时才加这条说明，避免模型臆测不存在的照片 */
function buildReferenceImageLine(withImages: boolean) {
  return withImages
    ? '- 用户这次附带了一张或多张照片。请先理解照片里的主体、场景、颜色、动作和可见文字，再结合孩子输入生成故事；不要凭空断言照片里看不清的身份、隐私或地点。\n'
    : '';
}

function buildSystemPromptLine(config: SessionStoryConfig) {
  return config.systemPrompt ? `- 额外系统提示词要求：${config.systemPrompt}\n` : '';
}

function buildHistoryBlock(config: SessionStoryConfig) {
  const history = formatSessionContextTurns(config.contextTurns);
  return history ? `同一创作线历史上下文（按时间顺序）：\n${history}\n` : '';
}

const STORY_JSON_SCHEMA = `{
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
}`;

const CONTINUE_HISTORY_RULE = '- 如果提供了同一创作线的历史上下文，本次必须接着历史设定、人物、地点和上一版故事推进，不要把本次输入当成全新的无关故事';

export function buildStoryJsonPrompt(idea: string, config: SessionStoryConfig, options: { withImages: boolean }) {
  return `你是一个“儿童私人宇宙共创产品”的后端生成器。你的任务不是替孩子写作文，也不是把孩子的想法成人化，而是：接住孩子刚刚冒出来的灵感，保留它原有的奇怪感、童真感和未完成感，帮它长出第一层作品。

请严格只返回 JSON，不要 Markdown：
${STORY_JSON_SCHEMA}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文字段必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 不要成人化
- 不要作文腔
- ${buildJsonLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
${buildReferenceImageLine(options.withImages)}- parentQuestions 温和，不分析孩子
- universeHints.likelyAssetType 从 character / creature / place / rule / story 中选一个
${CONTINUE_HISTORY_RULE}
${buildSystemPromptLine(config)}
${buildHistoryBlock(config)}
孩子灵感：${idea}`;
}

export function buildStoryRevisionPrompt(currentStory: StoryOutput, instruction: string, config: SessionStoryConfig) {
  return `你是一个“儿童私人宇宙共创产品”的后端生成器。现在不要把下面这段语音调整要求当成新的灵感，而是把它理解为：孩子想改一改刚刚生成出来的这一版结果。

请严格只返回 JSON，不要 Markdown：
${STORY_JSON_SCHEMA}

当前结果：
${JSON.stringify(currentStory, null, 2)}

本次调整要求：
${instruction}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文字段必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 这是“调整当前结果”，不是“开启新故事”
- 尽量保留原来这条创作线的核心设定
- 只根据调整要求去改 tone、长度、标题、细节或结尾
- ${buildJsonLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
- ${config.systemPrompt ? `额外系统提示词要求：${config.systemPrompt}` : '不额外补充系统要求'}
- 不要成人化
- 不要作文腔`;
}

export function buildStoryStreamPrompt(idea: string, config: SessionStoryConfig, options: { withImages: boolean }) {
  return `你是儿童私人宇宙共创产品的流式故事生成器。

请不要返回 Markdown，不要返回完整 JSON 对象。
你必须逐行输出 NDJSON，每行都是一个 JSON 对象，并严格按这个顺序：
{"type":"title","text":"标题"}
{"type":"summary","text":"一句简短总结"}
{"type":"sentence","text":"第一句故事正文"}
{"type":"sentence","text":"第二句故事正文"}
...继续逐句输出...
{"type":"question","text":"给家长和孩子的温和问题1"}
{"type":"question","text":"给家长和孩子的温和问题2"}
{"type":"question","text":"给家长和孩子的温和问题3"}
{"type":"done"}

要求：
${CHILD_SAFE_PROMPT_REQUIREMENTS}
- 所有中文必须使用简体中文，不要输出繁体字
- JSON 字符串内容里不要出现英文双引号 "，需要引用时使用中文引号「」
- 每个 sentence 必须是完整一句话，适合直接拿去 TTS 播放
- ${buildStreamLengthInstruction(config.length)}
- ${buildStyleInstruction(config.style)}
${buildReferenceImageLine(options.withImages)}${CONTINUE_HISTORY_RULE}
- 不要成人化，不要作文腔
- 问题要温和，不分析孩子
${buildSystemPromptLine(config)}
${buildHistoryBlock(config)}
孩子灵感：${idea}`;
}

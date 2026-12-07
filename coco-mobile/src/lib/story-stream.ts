import type { StoryStreamData, StreamingGeneratedItem } from '../types';

/** 流式生成过程中占位展示的结果卡片 */
export function createStreamingPlaceholder(title: string | null = null): StreamingGeneratedItem {
  return {
    id: 'streaming',
    sourceMessageId: null,
    title,
    sparkSummary: null,
    microStory: '',
    parentQuestionsJson: [],
    universeHintsJson: null,
    createdAt: new Date().toISOString(),
    isStreaming: true,
  };
}

/** 带文本、需要合并进卡片的故事事件；done / reset 属于控制事件，由调用方处理 */
export type StoryContentEvent = Extract<StoryStreamData, { text: string }>;

/** 把一条 NDJSON 故事事件合并进流式结果卡片：句子追加到正文，问题追加到问题列表 */
export function applyStoryStreamEvent(
  current: StreamingGeneratedItem | null,
  event: StoryContentEvent,
): StreamingGeneratedItem {
  const base = current || createStreamingPlaceholder();
  switch (event.type) {
    case 'title':
      return { ...base, title: event.text };
    case 'summary':
      return { ...base, sparkSummary: event.text };
    case 'sentence':
      return { ...base, microStory: `${base.microStory || ''}${event.text}` };
    case 'question':
      return { ...base, parentQuestionsJson: [...(base.parentQuestionsJson || []), event.text] };
    default:
      // 服务端新增的未知事件类型：保持卡片不变，避免旧客户端崩溃
      return base;
  }
}

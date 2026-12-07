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

/** 把一条 NDJSON 故事事件合并进流式结果卡片：句子追加到正文，问题追加到问题列表 */
export function applyStoryStreamEvent(
  current: StreamingGeneratedItem | null,
  event: Exclude<StoryStreamData, { type: 'done' }>,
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
  }
}

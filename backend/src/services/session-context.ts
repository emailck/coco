import type { MessageRole } from '../generated/prisma/enums';
import type { SessionStoryContextTurn } from './session-config';

type MessageLike = {
  role: MessageRole;
  rawText: string | null;
  transcript: string | null;
  mediaUrl?: string | null;
  type?: string;
  createdAt: Date;
};

type GeneratedItemLike = {
  title: string | null;
  sparkSummary: string | null;
  microStory: string | null;
  createdAt: Date;
};

function clampText(value: string, maxLength: number) {
  const normalized = value.replace(/\s+/g, ' ').trim();
  if (normalized.length <= maxLength) return normalized;
  return `${normalized.slice(0, maxLength - 1)}…`;
}

function roleLabel(role: SessionStoryContextTurn['role']) {
  if (role === 'child') return '孩子/用户';
  if (role === 'parent') return '家长';
  if (role === 'system') return '系统设置';
  return '上一版生成';
}

export function formatSessionContextTurns(turns?: SessionStoryContextTurn[]) {
  if (!turns?.length) return '';

  return turns.map((turn, index) => `${index + 1}. ${roleLabel(turn.role)}：${turn.text}`).join('\n');
}

/** 续写时带入模型的历史轮数上限；数据库查询也按此限量，避免长会话全量加载 */
export const SESSION_CONTEXT_MAX_TURNS = 10;

export function buildSessionContextTurns(
  messages: MessageLike[],
  generatedItems: GeneratedItemLike[],
  options: { maxTurns?: number; maxTextLength?: number } = {},
): SessionStoryContextTurn[] {
  const maxTurns = options.maxTurns ?? SESSION_CONTEXT_MAX_TURNS;
  const maxTextLength = options.maxTextLength ?? 360;
  const turns = [
    ...messages.map((message) => ({
      createdAt: message.createdAt,
      role: message.role,
      text:
        message.transcript ||
        message.rawText ||
        (message.type === 'image' && message.mediaUrl ? '孩子刚刚添加了一张照片，后续灵感可能会围绕这张照片展开。' : ''),
    })),
    ...generatedItems.map((item) => {
      const title = item.title ? `《${item.title}》` : '';
      const summary = item.sparkSummary ? `摘要：${item.sparkSummary}` : '';
      const body = item.microStory ? `正文：${item.microStory}` : '';
      return {
        createdAt: item.createdAt,
        role: 'assistant' as const,
        text: [title, summary, body].filter(Boolean).join(' '),
      };
    }),
  ]
    .filter((turn) => turn.text.trim())
    .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .slice(-maxTurns)
    .map((turn) => ({
      role: turn.role,
      text: clampText(turn.text, maxTextLength),
    }));

  return turns;
}

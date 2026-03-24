import type { SessionStoryConfig, StoryLengthMode } from './session-config';

export type SlashCommandResult =
  | {
      type: 'help';
      systemMessage: string;
    }
  | {
      type: 'show';
      systemMessage: string;
    }
  | {
      type: 'update';
      configPatch: Partial<SessionStoryConfig>;
      systemMessage: string;
    };

function normalizeLength(input: string): StoryLengthMode | null {
  const value = input.trim().toLowerCase();
  if (value === 'short' || value === 'medium' || value === 'long') {
    return value;
  }

  return null;
}

export function tryParseSlashCommand(text: string, currentConfig: SessionStoryConfig): SlashCommandResult | null {
  const trimmed = text.trim();
  if (!trimmed.startsWith('/')) {
    return null;
  }

  const [command, ...rest] = trimmed.slice(1).split(/\s+/);
  const value = rest.join(' ').trim();
  const normalized = command.toLowerCase();

  if (normalized === 'help') {
    return {
      type: 'help',
      systemMessage:
        '可用指令：/style <风格>，/length <short|medium|long>，/prompt <系统提示词>，/show，/help',
    };
  }

  if (normalized === 'show' || normalized === 'config') {
    return {
      type: 'show',
      systemMessage: `当前生成设置：style=${currentConfig.style || 'default'}，length=${currentConfig.length || 'medium'}，prompt=${currentConfig.systemPrompt || 'default'}`,
    };
  }

  if (normalized === 'style') {
    if (!value) {
      return {
        type: 'help',
        systemMessage: '用法：/style 温柔奇幻 或 /style 幽默冒险',
      };
    }

    return {
      type: 'update',
      configPatch: { style: value },
      systemMessage: `已更新故事风格：${value}`,
    };
  }

  if (normalized === 'prompt') {
    if (!value) {
      return {
        type: 'help',
        systemMessage: '用法：/prompt 在生成时更强调诗意、留白或某种叙事视角',
      };
    }

    return {
      type: 'update',
      configPatch: { systemPrompt: value },
      systemMessage: `已更新系统提示词附加要求：${value}`,
    };
  }

  if (normalized === 'length') {
    const parsed = normalizeLength(value);
    if (!parsed) {
      return {
        type: 'help',
        systemMessage: '用法：/length short 或 /length medium 或 /length long',
      };
    }

    return {
      type: 'update',
      configPatch: { length: parsed },
      systemMessage: `已更新故事长度：${parsed}`,
    };
  }

  return {
    type: 'help',
    systemMessage: `未识别指令：/${normalized}。可用指令：/style、/length、/prompt、/show、/help`,
  };
}

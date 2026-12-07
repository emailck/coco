/**
 * 解析请求中的故事风格（三态）：
 * - 字段缺省 → undefined：沿用会话已保存的风格（如 /style 指令设置的）
 * - null / 空字符串 → null：显式恢复"自动"（移动端选择"默认"时发送 null）
 * - 非空字符串 → 指定该风格
 */
export function pickStyle(value: unknown): string | null | undefined {
  if (value === undefined) return undefined;
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

/** 解析参考照片消息 id，最多保留最后 3 张 */
export function pickPhotoMessageIds(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && Boolean(item.trim())).map((item) => item.trim()).slice(-3)
    : [];
}

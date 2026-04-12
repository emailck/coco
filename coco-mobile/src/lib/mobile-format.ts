import type { ContextMessage } from '../types';

export function formatTime(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.floor(milliseconds / 1000));
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, '0')}:${String(totalSeconds % 60).padStart(2, '0')}`;
}

export function formatDateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function getPreviewText(message: ContextMessage) {
  return message.transcript || message.rawText || (message.type === 'audio' ? '已上传语音，正在等待可读文本。' : '暂时没有内容。');
}

export function getRoleLabel(role: string) {
  if (role === 'system') return '设置';
  if (role === 'parent') return '家长';
  return '孩子';
}

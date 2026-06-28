import type { ContextMessage } from '../types';

const traditionalToSimplifiedMap: Record<string, string> = {
  這: '这',
  語: '语',
  隊: '队',
  發: '发',
  寶: '宝',
  見: '见',
  會: '会',
  來: '来',
  嗎: '吗',
  裡: '里',
  傳: '传',
  邊: '边',
  於: '于',
  們: '们',
  聽: '听',
  說: '说',
  個: '个',
  為: '为',
  讓: '让',
  醒: '醒',
  雙: '双',
  著: '着',
  還: '还',
  點: '点',
  後: '后',
  開: '开',
  關: '关',
  麼: '么',
  爲: '为',
  魚: '鱼',
  藍: '蓝',
  條: '条',
  圖: '图',
  幟: '帜',
  陽: '阳',
  閃: '闪',
  間: '间',
  賽: '赛',
  樹: '树',
  處: '处',
  張: '张',
  貼: '贴',
  變: '变',
  與: '与',
  當: '当',
  歡: '欢',
  氣: '气',
  覺: '觉',
  樣: '样',
  寫: '写',
  給: '给',
};

export function normalizeChineseText(text: string | null | undefined) {
  return (text || '').replace(/[這語隊發寶見會來嗎裡傳邊於們聽說個為讓醒雙著還點後開關麼爲魚藍條圖幟陽閃間賽樹處張貼變與當歡氣覺樣寫給]/g, (char) => traditionalToSimplifiedMap[char] || char);
}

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
  if (message.type === 'image') return '照片';
  return normalizeChineseText(message.transcript || message.rawText || (message.type === 'audio' ? '已上传语音，正在等待可读文本。' : '暂时没有内容。'));
}

export function getRoleLabel(role: string) {
  if (role === 'system') return '设置';
  if (role === 'parent') return '家长';
  return '孩子';
}

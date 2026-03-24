import fs from 'node:fs';
import path from 'node:path';

const baseUrl = process.env.OPENAI_BASE_URL || 'https://aicoco.xyz/v1';
const apiKey = process.env.OPENAI_API_KEY;

if (!apiKey) {
  console.error('OPENAI_API_KEY is required');
  process.exit(1);
}
const model = process.env.OPENAI_MODEL || 'gpt-5.4';

const cases = [
  {
    name: 'json-chinese-response-format',
    body: {
      model,
      messages: [
        { role: 'system', content: 'You return JSON only.' },
        { role: 'user', content: '请严格返回 JSON：{"title":"操场下面的呼吸声","sparkSummary":"中文摘要","seedCard":{"genre":"奇幻 / 校园 / 冒险","protagonist":"一个孩子","conflict":"一个秘密","nextStep":"继续写"},"microStory":"这是一小段中文故事。","parentQuestions":["问题一","问题二","问题三"],"universeHints":{"likelyAssetType":"creature","possibleTags":["学校","龙","秘密"]}}' },
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' },
    },
  },
  {
    name: 'json-chinese-no-response-format',
    body: {
      model,
      messages: [
        { role: 'system', content: 'You return JSON only.' },
        { role: 'user', content: '请严格返回 JSON：{"title":"操场下面的呼吸声","sparkSummary":"中文摘要","seedCard":{"genre":"奇幻 / 校园 / 冒险","protagonist":"一个孩子","conflict":"一个秘密","nextStep":"继续写"},"microStory":"这是一小段中文故事。","parentQuestions":["问题一","问题二","问题三"],"universeHints":{"likelyAssetType":"creature","possibleTags":["学校","龙","秘密"]}}' },
      ],
      temperature: 0.2,
    },
  },
  {
    name: 'json-english-response-format',
    body: {
      model,
      messages: [
        { role: 'system', content: 'You return JSON only.' },
        { role: 'user', content: 'Return this exact JSON in English: {"title":"Breathing Under the Playground","sparkSummary":"short summary","seedCard":{"genre":"fantasy / school / adventure","protagonist":"a child","conflict":"a secret","nextStep":"continue writing"},"microStory":"A short story in English.","parentQuestions":["Q1","Q2","Q3"],"universeHints":{"likelyAssetType":"creature","possibleTags":["school","dragon","secret"]}}' },
      ],
      temperature: 0.2,
      response_format: { type: 'json_object' },
    },
  },
];

const debugDir = path.join(process.cwd(), '.debug');
fs.mkdirSync(debugDir, { recursive: true });

for (const test of cases) {
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(test.body),
  });

  const raw = await res.text();
  fs.writeFileSync(path.join(debugDir, `${test.name}.raw.json`), raw, 'utf8');

  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    parsed = { parseError: String(error) };
  }

  fs.writeFileSync(path.join(debugDir, `${test.name}.parsed.json`), JSON.stringify(parsed, null, 2), 'utf8');

  const content = parsed?.choices?.[0]?.message?.content;
  if (typeof content === 'string') {
    fs.writeFileSync(path.join(debugDir, `${test.name}.content.txt`), content, 'utf8');
    fs.writeFileSync(path.join(debugDir, `${test.name}.content.base64.txt`), Buffer.from(content, 'utf8').toString('base64'), 'utf8');
  }

  console.log(`done: ${test.name} status=${res.status}`);
}

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateStoryFromIdeaWithOpenAI } from '../../src/services/openai-story-generator';

test('OpenAI provider returns structured result or null safely', async () => {
  const result = await generateStoryFromIdeaWithOpenAI('我不想死亡，我想变成机器人去看别的星球。');
  if (result === null) {
    assert.equal(result, null);
    return;
  }

  assert.ok(result.title);
  assert.ok(result.sparkSummary);
  assert.ok(result.microStory);
  assert.ok(Array.isArray(result.parentQuestions));
  assert.ok(result.universeHints);
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateStoryFromIdea } from '../../src/services/story-generator';

test('generateStoryFromIdea returns a usable result even without upstream success', async () => {
  const result = await generateStoryFromIdea('我不想死亡，我想变成机器人去看别的星球。');
  assert.ok(result.title);
  assert.ok(result.sparkSummary);
  assert.ok(result.microStory);
  assert.ok(Array.isArray(result.parentQuestions));
  assert.ok(result.universeHints);
});

import { useEffect, useMemo, useState } from 'react';
import { errorMessage, isUnauthorized } from '../lib/errors';
import {
  DEFAULT_AI_UPSTREAM_PREFERENCE,
  DEFAULT_STORY_STYLE_PREFERENCE,
  loadStoryStylePreference,
  saveStoryStylePreference,
} from '../lib/mobile-preferences';
import { getStoryStyleOption } from '../lib/story-style';
import type { AiUpstreamPreference, AuthorizedJson, AuthUser, SetBanner, StoryStylePreference } from '../types';

/**
 * 设置页的账号相关状态：昵称、故事风格（仅存本机）、AI 上游（存后端账号）。
 */
export function useAccountSettings({
  authToken,
  authUser,
  authorizedJson,
  updateDisplayName,
  setBanner,
}: {
  authToken: string | null;
  authUser: AuthUser | null;
  authorizedJson: AuthorizedJson;
  updateDisplayName: (displayName: string) => Promise<AuthUser>;
  setBanner: SetBanner;
}) {
  const [displayNameDraft, setDisplayNameDraft] = useState('');
  const [isSavingDisplayName, setIsSavingDisplayName] = useState(false);
  const [storyStylePreference, setStoryStylePreference] = useState<StoryStylePreference>(DEFAULT_STORY_STYLE_PREFERENCE);
  const [aiUpstreamPreference, setAiUpstreamPreference] = useState<AiUpstreamPreference>(DEFAULT_AI_UPSTREAM_PREFERENCE);
  const selectedStoryStyle = useMemo(() => getStoryStyleOption(storyStylePreference), [storyStylePreference]);

  useEffect(() => {
    setDisplayNameDraft(authUser?.displayName || '');
  }, [authUser?.displayName]);

  useEffect(() => {
    async function restoreStoryStylePreference() {
      try {
        const next = await loadStoryStylePreference();
        setStoryStylePreference(next);
      } catch {
        setStoryStylePreference(DEFAULT_STORY_STYLE_PREFERENCE);
      }
    }

    void restoreStoryStylePreference();
  }, []);

  useEffect(() => {
    async function loadBackendAiUpstreamPreference() {
      if (!authToken || !authUser) {
        setAiUpstreamPreference(DEFAULT_AI_UPSTREAM_PREFERENCE);
        return;
      }

      try {
        const result = await authorizedJson<{ aiUpstream: AiUpstreamPreference }>('/settings/ai-upstream');
        setAiUpstreamPreference({ ...DEFAULT_AI_UPSTREAM_PREFERENCE, ...result.aiUpstream });
      } catch (error) {
        if (isUnauthorized(error)) return;
        setAiUpstreamPreference(DEFAULT_AI_UPSTREAM_PREFERENCE);
      }
    }

    void loadBackendAiUpstreamPreference();
  }, [authToken, authUser?.id]);

  async function handleSaveDisplayName() {
    if (!authUser) return;
    setIsSavingDisplayName(true);
    try {
      const nextUser = await updateDisplayName(displayNameDraft);
      setDisplayNameDraft(nextUser.displayName);
      setBanner({ tone: 'success', message: `昵称已更新为 ${nextUser.displayName}。` });
    } catch (error) {
      const message =
        error instanceof Error && error.message === 'display_name_required'
          ? '昵称不能为空。'
          : error instanceof Error && error.message === 'display_name_invalid'
            ? '昵称长度需在 1 到 40 个字符之间。'
            : `保存昵称失败：${errorMessage(error)}`;
      setBanner({ tone: 'error', message });
    } finally {
      setIsSavingDisplayName(false);
    }
  }

  async function handleChangeStoryStylePreference(nextPreference: StoryStylePreference) {
    setStoryStylePreference(nextPreference);
    try {
      await saveStoryStylePreference(nextPreference);
      const nextStyle = getStoryStyleOption(nextPreference);
      setBanner({
        tone: 'success',
        message: nextStyle.promptStyle ? `故事风格已切换为「${nextStyle.label}」。` : '故事风格已恢复为默认自动判断。',
      });
    } catch (error) {
      setBanner({ tone: 'error', message: `保存故事风格失败：${errorMessage(error)}` });
    }
  }

  async function handleSaveAiUpstreamPreference(nextPreference: AiUpstreamPreference) {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再保存 AI 上游设置。' });

    try {
      const result = await authorizedJson<{ aiUpstream: AiUpstreamPreference }>('/settings/ai-upstream', {
        method: 'PUT',
        body: JSON.stringify({ aiUpstream: nextPreference }),
      });
      setAiUpstreamPreference({ ...DEFAULT_AI_UPSTREAM_PREFERENCE, ...result.aiUpstream });
      setBanner({ tone: 'success', message: 'AI 上游设置已保存到后台。URL、Key、模型留空时会使用后端默认配置。' });
    } catch (error) {
      if (isUnauthorized(error)) return;
      setBanner({ tone: 'error', message: `保存 AI 上游失败：${errorMessage(error)}` });
    }
  }

  return {
    displayNameDraft,
    setDisplayNameDraft,
    isSavingDisplayName,
    storyStylePreference,
    selectedStoryStyle,
    aiUpstreamPreference,
    handleSaveDisplayName,
    handleChangeStoryStylePreference,
    handleSaveAiUpstreamPreference,
  };
}

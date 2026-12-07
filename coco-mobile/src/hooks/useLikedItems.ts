import { useCallback, useEffect, useState } from 'react';
import { errorMessage, isUnauthorized } from '../lib/errors';
import type { AuthorizedJson, GeneratedItem, LikedGeneratedItem, SetBanner, WorkspaceScreen } from '../types';

/**
 * “我的点心”：后端账号级的故事段落收藏。
 * 进入点心页且列表为空时自动加载；点心/取消后刷新当前创作线，使卡片状态同步。
 */
export function useLikedItems({
  authToken,
  authorizedJson,
  setBanner,
  workspaceScreen,
  selectedContextId,
  loadContextDetail,
}: {
  authToken: string | null;
  authorizedJson: AuthorizedJson;
  setBanner: SetBanner;
  workspaceScreen: WorkspaceScreen;
  selectedContextId: string | null;
  loadContextDetail: (contextId: string) => Promise<boolean>;
}) {
  const [likedItems, setLikedItems] = useState<LikedGeneratedItem[]>([]);
  const [isLoadingLikes, setIsLoadingLikes] = useState(false);

  useEffect(() => {
    if (!authToken || workspaceScreen !== 'likes' || likedItems.length || isLoadingLikes) return;
    void loadLikedItems();
  }, [authToken, workspaceScreen, likedItems.length, isLoadingLikes]);

  async function loadLikedItems(showSuccess = false) {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再查看点心列表。' });
    setIsLoadingLikes(true);
    try {
      const result = await authorizedJson<{ likes: LikedGeneratedItem[] }>('/likes');
      setLikedItems(result.likes || []);
      if (showSuccess) setBanner({ tone: 'success', message: '已刷新点心列表。' });
    } catch (error) {
      if (isUnauthorized(error)) return;
      setBanner({ tone: 'error', message: `读取点心列表失败：${errorMessage(error)}` });
    } finally {
      setIsLoadingLikes(false);
    }
  }

  async function handleToggleGeneratedLike(item: GeneratedItem) {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再点心喜欢的故事。' });
    const nextLiked = !item.likedByMe;
    try {
      await authorizedJson<{ generatedItemId: string; liked: boolean }>(`/generated-items/${encodeURIComponent(item.id)}/like`, {
        method: 'POST',
        body: JSON.stringify({ liked: nextLiked }),
      });
      const contextId = item.contextId || selectedContextId;
      if (contextId) await loadContextDetail(contextId);
      if (workspaceScreen === 'likes' || nextLiked) void loadLikedItems();
      setBanner({ tone: 'success', message: nextLiked ? '已加入点心列表。' : '已从点心列表移除。' });
    } catch (error) {
      if (isUnauthorized(error)) return;
      setBanner({ tone: 'error', message: `点心失败：${errorMessage(error)}` });
    }
  }

  /** 登出或切换账号时清空，避免串号显示 */
  const resetLikedItems = useCallback(() => setLikedItems([]), []);

  return {
    likedItems,
    isLoadingLikes,
    loadLikedItems,
    handleToggleGeneratedLike,
    resetLikedItems,
  };
}

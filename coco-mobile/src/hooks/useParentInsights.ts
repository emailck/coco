import { useCallback, useEffect, useState } from 'react';
import { errorMessage, isUnauthorized } from '../lib/errors';
import type { AuthorizedJson, ParentInsightData, SetBanner, WorkspaceScreen } from '../types';

/**
 * 家长端洞察：进入家长页且无缓存时自动加载。
 * 孩子每产生新内容都应调用 invalidateParentInsights，下次进入家长页时重新拉取。
 */
export function useParentInsights({
  authToken,
  authorizedJson,
  setBanner,
  workspaceScreen,
}: {
  authToken: string | null;
  authorizedJson: AuthorizedJson;
  setBanner: SetBanner;
  workspaceScreen: WorkspaceScreen;
}) {
  const [parentInsightData, setParentInsightData] = useState<ParentInsightData | null>(null);
  const [isLoadingParentInsights, setIsLoadingParentInsights] = useState(false);

  useEffect(() => {
    if (!authToken || workspaceScreen !== 'parent' || parentInsightData || isLoadingParentInsights) return;
    void loadParentInsights();
  }, [authToken, workspaceScreen, parentInsightData, isLoadingParentInsights]);

  async function loadParentInsights(showSuccess = false) {
    if (!authToken) return void setBanner({ tone: 'warning', message: '先登录，再查看家长端。' });
    setIsLoadingParentInsights(true);
    try {
      const data = await authorizedJson<ParentInsightData>('/parent/insights');
      setParentInsightData(data);
      if (showSuccess) setBanner({ tone: 'success', message: '已刷新家长端洞察。' });
    } catch (error) {
      if (isUnauthorized(error)) return;
      setBanner({ tone: 'error', message: `读取家长端失败：${errorMessage(error)}` });
    } finally {
      setIsLoadingParentInsights(false);
    }
  }

  /** 丢弃缓存的洞察：新内容产生、登出或切换账号时调用 */
  const invalidateParentInsights = useCallback(() => setParentInsightData(null), []);

  return {
    parentInsightData,
    isLoadingParentInsights,
    loadParentInsights,
    invalidateParentInsights,
  };
}

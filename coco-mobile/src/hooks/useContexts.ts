import { useCallback, useEffect, useState } from 'react';
import type { BannerTone, ContextDetail, ContextSummary, WorkspaceScreen } from '../types';

export function useContexts({
  backendUrl,
  authToken,
  hasLoadedBackendUrl,
  hasLoadedAuthSession,
  authorizedJson,
  setBanner,
  workspaceScreen,
  setWorkspaceScreen,
}: {
  backendUrl: string;
  authToken: string | null;
  hasLoadedBackendUrl: boolean;
  hasLoadedAuthSession: boolean;
  authorizedJson: <T>(pathname: string, init?: RequestInit) => Promise<T>;
  setBanner: (value: { tone: BannerTone; message: string }) => void;
  workspaceScreen: WorkspaceScreen;
  setWorkspaceScreen: (screen: WorkspaceScreen) => void;
}) {
  const [contexts, setContexts] = useState<ContextSummary[]>([]);
  const [selectedContextId, setSelectedContextId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ContextDetail | null>(null);
  const [isLoadingContexts, setIsLoadingContexts] = useState(false);

  async function loadContexts() {
    if (!authToken) {
      setContexts([]);
      setSelectedContextId(null);
      setDetail(null);
      return;
    }
    setIsLoadingContexts(true);
    try {
      const data = await authorizedJson<{ contexts: ContextSummary[] }>('/contexts');
      const nextContexts = data.contexts ?? [];
      setContexts(nextContexts);
      if (selectedContextId && !nextContexts.some((item) => item.id === selectedContextId)) {
        const fallbackContextId = nextContexts[0]?.id ?? null;
        if (fallbackContextId) {
          await loadContextDetail(fallbackContextId);
          if (workspaceScreen === 'detail') setWorkspaceScreen('capture');
        } else {
          setSelectedContextId(null);
          setDetail(null);
          if (workspaceScreen === 'detail') setWorkspaceScreen('library');
        }
        return;
      }

      if (!selectedContextId && !detail && nextContexts[0]) {
        await loadContextDetail(nextContexts[0].id);
      }
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return;
      setBanner({ tone: 'error', message: `读取创作线失败：${error instanceof Error ? error.message : 'unknown_error'}` });
    } finally {
      setIsLoadingContexts(false);
    }
  }

  async function loadContextDetail(contextId: string) {
    if (!authToken) return false;
    try {
      const data = await authorizedJson<ContextDetail>(`/contexts/${encodeURIComponent(contextId)}`);
      setDetail(data);
      setSelectedContextId(contextId);
      return true;
    } catch (error) {
      if (error instanceof Error && error.message === 'unauthorized') return false;
      setBanner({ tone: 'error', message: `读取创作详情失败：${error instanceof Error ? error.message : 'unknown_error'}` });
      return false;
    }
  }

  async function refreshAfterMutation(targetContextId: string, successMessage: string, tone: BannerTone = 'success') {
    await loadContexts();
    await loadContextDetail(targetContextId);
    setBanner({ tone, message: successMessage });
  }

  const clearCurrentContext = useCallback(() => {
    setSelectedContextId(null);
    setDetail(null);
  }, []);

  const resetContextsState = useCallback(() => {
    setContexts([]);
    setSelectedContextId(null);
    setDetail(null);
  }, []);

  useEffect(() => {
    if (!hasLoadedBackendUrl || !hasLoadedAuthSession || !authToken) return;
    void loadContexts();
  }, [backendUrl, hasLoadedBackendUrl, hasLoadedAuthSession, authToken]);

  return {
    contexts,
    selectedContextId,
    detail,
    isLoadingContexts,
    setSelectedContextId,
    loadContexts,
    loadContextDetail,
    refreshAfterMutation,
    clearCurrentContext,
    resetContextsState,
  };
}

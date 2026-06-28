import 'server-only';
import { cookies } from 'next/headers';
import { AUTH_ACCESS_COOKIE_NAME } from './auth-session';

const DEFAULT_BACKEND_URL = 'http://127.0.0.1:3001';

export type ContextSummary = {
  id: string;
  childId: string;
  title: string | null;
  summary: string | null;
  status: string;
  updatedAt: string;
};

export type ContextMessage = {
  id: string;
  role: string;
  type: string;
  rawText: string | null;
  transcript: string | null;
  mediaUrl: string | null;
  createdAt: string;
};

export type GeneratedSeedCard = {
  genre?: string;
  protagonist?: string;
  conflict?: string;
  nextStep?: string;
};

export type GeneratedUniverseHints = {
  likelyAssetType?: string;
  possibleTags?: string[];
};

export type GeneratedItem = {
  id: string;
  contextId: string;
  sourceMessageId: string | null;
  title: string | null;
  sparkSummary: string | null;
  seedCardJson: GeneratedSeedCard | null;
  microStory: string | null;
  parentQuestionsJson: string[] | null;
  universeHintsJson: GeneratedUniverseHints | null;
  createdAt: string;
  likedByMe?: boolean;
};


export type LikedGeneratedItem = {
  id: string;
  generatedItemId: string;
  contextId: string;
  title: string | null;
  summary: string | null;
  microStory: string | null;
  parentQuestions: string[];
  createdAt: string;
  likedAt: string;
  contextTitle: string | null;
  childId: string;
};

export type ToggleGeneratedItemLikeResult = {
  generatedItemId: string;
  liked: boolean;
};

export type ContextDetail = {
  session: {
    id: string;
    childId: string;
    title: string | null;
    summary: string | null;
    configJson?: {
      systemPrompt?: string;
      style?: string;
      length?: 'short' | 'medium' | 'long';
    } | null;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  messages: ContextMessage[];
  generatedItems: GeneratedItem[];
};

export type CreateContextInput = {
  childId: string;
  text: string;
};

export type CreateContextResult = {
  contextId: string;
  title: string | null;
  generatedId: string | null;
  storyProvider?: 'openai' | 'anthropic' | 'fallback' | null;
  commandApplied?: boolean;
  commandMessage?: string | null;
  config?: {
    systemPrompt?: string;
    style?: string;
    length?: 'short' | 'medium' | 'long';
  } | null;
};

export type AppendContextMessageInput = {
  role?: 'child' | 'parent' | 'system';
  type?: 'text' | 'audio' | 'image';
  text: string;
};

export type AppendContextMessageResult = {
  messageId: string;
  generatedId: string | null;
  title: string;
  storyProvider?: 'openai' | 'anthropic' | 'fallback' | null;
  commandApplied?: boolean;
  commandMessage?: string | null;
  config?: {
    systemPrompt?: string;
    style?: string;
    length?: 'short' | 'medium' | 'long';
  } | null;
};

export type UploadAudioInput = {
  filename: string;
  contentBase64: string;
  childId: string;
  contextId?: string;
  role?: 'child' | 'parent' | 'system';
  intent?: 'continue' | 'adjust';
};

export type UploadAudioResult = {
  ok: boolean;
  filename: string;
  contextId: string;
  messageId: string;
  transcript: string | null;
  transcriptionStatus: 'success' | 'unavailable';
  transcriptionProvider: 'local' | 'openai' | 'azure' | null;
  transcriptionMode: 'local-first' | 'openai-first' | 'azure-first';
  generatedId: string | null;
  storyStatus: 'generated' | 'skipped';
  storyProvider: 'openai' | 'anthropic' | 'fallback' | null;
  intent?: 'continue' | 'adjust';
  config?: {
    systemPrompt?: string;
    style?: string;
    length?: 'short' | 'medium' | 'long';
  } | null;
};

export type AddToUniverseResult = {
  assetId: string;
  title: string;
  type: string;
};

export type UniverseAsset = {
  id: string;
  userId?: string | null;
  childId: string;
  contextId?: string | null;
  type: 'character' | 'creature' | 'place' | 'rule' | 'story';
  title: string;
  summary?: string | null;
  metadataJson?: {
    tags?: string[];
    sourceGeneratedItemId?: string;
    sourceContextId?: string;
  } | null;
  createdAt: string;
};

export type UniverseListResult = {
  assets: UniverseAsset[];
  grouped: {
    character: UniverseAsset[];
    creature: UniverseAsset[];
    place: UniverseAsset[];
    rule: UniverseAsset[];
    story: UniverseAsset[];
  };
};



export type StoryPreference = {
  style?: string;
  length?: 'short' | 'medium' | 'long';
  systemPrompt?: string;
};

export type AiUpstreamPreference = {
  provider: 'default' | 'openai' | 'anthropic';
  baseUrl?: string;
  apiKey?: string;
  model?: string;
};

export type ParentInsightData = {
  child: { name: string; childCount: number };
  stats: {
    sessionCount: number;
    messageCount: number;
    childMessageCount: number;
    creationCount: number;
    questionCount: number;
    activeDays: number;
    assetCount: number;
    childCount: number;
    topInterests: string[];
  };
  analysis: {
    provider: 'openai' | 'anthropic' | 'heuristic';
    createdAt?: string;
    insight: {
      interests: string[];
      strengths: string[];
      questions: string[];
      attentionSignals: string[];
      concernLevel: 'none' | 'watch' | 'attention';
      possibleConcerns: string[];
      conversationStarters: string[];
      summary: string;
    };
  } | null;
  recentSessions: Array<{
    id: string;
    childId: string;
    title: string | null;
    summary: string | null;
    updatedAt: string;
    messageCount: number;
    creationCount: number;
    latestCreationTitle: string | null;
  }>;
  recentMessages: Array<{
    id: string;
    contextId: string;
    contextTitle: string | null;
    childId: string;
    role: string;
    type: string;
    text: string;
    createdAt: string;
  }>;
  recentCreations: Array<{
    id: string;
    contextId: string;
    childId: string;
    title: string | null;
    summary: string | null;
    microStory: string | null;
    parentQuestions: string[];
    createdAt: string;
  }>;
};
export type ReviseContextResult = {
  messageId: string;
  generatedId: string;
  title: string;
  storyProvider?: 'openai' | 'anthropic' | 'fallback' | null;
  revisionApplied?: boolean;
  config?: {
    systemPrompt?: string;
    style?: string;
    length?: 'short' | 'medium' | 'long';
  } | null;
};

export type AuthUser = {
  id: string;
  displayName: string;
  account: string | null;
};

export type RegisterWithInviteInput = {
  inviteCode: string;
  displayName: string;
  account: string;
  password: string;
};

export type LoginInput = {
  account: string;
  password: string;
};

export type AuthResult = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
  inviteCode?: string;
};

export class BackendError extends Error {
  status: number;
  body: unknown;

  constructor(message: string, status: number, body: unknown) {
    super(message);
    this.name = 'BackendError';
    this.status = status;
    this.body = body;
  }
}

function getBackendBaseUrl() {
  return (process.env.COCO_BACKEND_URL?.trim() || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
}

function buildBackendUrl(pathname: string) {
  return new URL(pathname, `${getBackendBaseUrl()}/`).toString();
}

function safeJsonParse(raw: string) {
  try {
    return JSON.parse(raw) as unknown;
  } catch {
    return raw;
  }
}

async function backendJson<T>(pathname: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!headers.has('Authorization')) {
    const token = (await cookies()).get(AUTH_ACCESS_COOKIE_NAME)?.value;
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
  }

  const response = await fetch(buildBackendUrl(pathname), {
    ...init,
    headers,
    cache: 'no-store',
  });

  const raw = await response.text();
  const data = raw ? safeJsonParse(raw) : null;

  if (!response.ok) {
    throw new BackendError(`backend_request_failed_${response.status}`, response.status, data);
  }

  return data as T;
}

export async function registerWithInvite(input: RegisterWithInviteInput) {
  return backendJson<AuthResult>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function loginWithPassword(input: LoginInput) {
  return backendJson<AuthResult>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function refreshAuthTokens(refreshToken: string) {
  return backendJson<AuthResult>('/auth/refresh', {
    method: 'POST',
    body: JSON.stringify({ refreshToken }),
  });
}

export async function getCurrentUser() {
  const data = await backendJson<{ user: AuthUser }>('/auth/me');
  return data.user;
}

export async function logoutSession(accessToken?: string, refreshToken?: string) {
  const headers = accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined;
  return backendJson<{ ok: boolean }>('/auth/logout', {
    method: 'POST',
    headers,
    body: JSON.stringify({ refreshToken }),
  });
}

export async function listInviteCodes(adminKey: string) {
  return backendJson<{ inviteCodes: Array<{ id: string; code: string; note: string | null; createdAt: string; user?: AuthUser | null }> }>('/admin/invite-codes', {
    headers: {
      'x-admin-key': adminKey,
    },
  });
}

export async function createInviteCodes(adminKey: string, input?: { count?: number; note?: string }) {
  return backendJson<{ inviteCodes: Array<{ id: string; code: string; note: string | null; createdAt: string }> }>('/admin/invite-codes', {
    method: 'POST',
    headers: {
      'x-admin-key': adminKey,
    },
    body: JSON.stringify(input || {}),
  });
}

export async function listContexts() {
  const data = await backendJson<{ contexts: ContextSummary[] }>('/contexts');
  return data.contexts ?? [];
}

export async function createContext(input: CreateContextInput) {
  return backendJson<CreateContextResult>('/contexts', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function getContextDetail(id: string) {
  return backendJson<ContextDetail>(`/contexts/${encodeURIComponent(id)}`);
}

export async function appendContextMessage(id: string, input: AppendContextMessageInput) {
  return backendJson<AppendContextMessageResult>(`/contexts/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function reviseContextResult(id: string, instruction: string) {
  return backendJson<ReviseContextResult>(`/contexts/${encodeURIComponent(id)}/revise`, {
    method: 'POST',
    body: JSON.stringify({ instruction }),
  });
}

export async function addContextToUniverse(id: string) {
  return backendJson<AddToUniverseResult>(`/contexts/${encodeURIComponent(id)}/add-to-universe`, {
    method: 'POST',
  });
}

export async function getUniverseByChildId(childId: string) {
  return backendJson<UniverseListResult>(`/universe/${encodeURIComponent(childId)}`);
}

export async function uploadAudio(input: UploadAudioInput) {
  return backendJson<UploadAudioResult>('/media/upload-audio', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}
export async function getParentInsights(options?: { analyze?: boolean }) {
  return backendJson<ParentInsightData>(options?.analyze ? '/parent/insights?analyze=1' : '/parent/insights');
}
export async function getAiUpstreamSettings() {
  return backendJson<{ aiUpstream: AiUpstreamPreference }>('/settings/ai-upstream');
}

export async function updateAiUpstreamSettings(aiUpstream: AiUpstreamPreference) {
  return backendJson<{ aiUpstream: AiUpstreamPreference }>('/settings/ai-upstream', {
    method: 'PUT',
    body: JSON.stringify({ aiUpstream }),
  });
}
export async function getStoryPreferenceSettings() {
  return backendJson<{ storyPreference: StoryPreference }>('/settings/story-preference');
}

export async function updateStoryPreferenceSettings(storyPreference: StoryPreference) {
  return backendJson<{ storyPreference: StoryPreference }>('/settings/story-preference', {
    method: 'PUT',
    body: JSON.stringify({ storyPreference }),
  });
}

export async function listLikedGeneratedItems() {
  const data = await backendJson<{ likes: LikedGeneratedItem[] }>('/likes');
  return data.likes ?? [];
}

export async function toggleGeneratedItemLike(generatedItemId: string, liked: boolean) {
  return backendJson<ToggleGeneratedItemLikeResult>(`/generated-items/${encodeURIComponent(generatedItemId)}/like`, {
    method: 'POST',
    body: JSON.stringify({ liked }),
  });
}

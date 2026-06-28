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

export type GeneratedItem = {
  id: string;
  contextId?: string;
  sourceMessageId: string | null;
  title: string | null;
  sparkSummary: string | null;
  microStory: string | null;
  parentQuestionsJson: string[] | null;
  universeHintsJson: { likelyAssetType?: string; possibleTags?: string[] } | null;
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

export type StreamingGeneratedItem = GeneratedItem & {
  isStreaming?: boolean;
};

export type StoryStreamData =
  | { type: 'title'; text: string }
  | { type: 'summary'; text: string }
  | { type: 'sentence'; text: string }
  | { type: 'question'; text: string }
  | { type: 'done' };

export type StoryStreamDone = {
  messageId: string;
  generatedId: string;
  title: string;
  storyProvider: 'openai' | 'anthropic' | 'fallback' | null;
};

export type ContextDetail = {
  session: {
    id: string;
    childId: string;
    title: string | null;
    summary: string | null;
    configJson?: { systemPrompt?: string; style?: string; length?: 'short' | 'medium' | 'long' } | null;
    status: string;
    createdAt: string;
    updatedAt: string;
  };
  messages: ContextMessage[];
  generatedItems: GeneratedItem[];
};

export type UploadImageResult = {
  contextId: string;
  messageId: string;
  filename: string;
  mimeType: string;
};

export type UploadAudioResult = {
  contextId: string;
  generatedId: string | null;
  transcript: string | null;
  transcriptionStatus: 'success' | 'unavailable';
  transcriptionProvider: 'local' | 'openai' | 'azure' | null;
  storyStatus: 'generated' | 'skipped';
  storyProvider: 'openai' | 'anthropic' | 'fallback' | null;
  intent: 'continue' | 'adjust';
};

export type ReviseResult = {
  generatedId: string;
  storyProvider: 'openai' | 'anthropic' | 'fallback' | null;
  revisionApplied: boolean;
};

export type AuthUser = { id: string; displayName: string; account: string | null };

export type AuthResult = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string;
  user: AuthUser;
  inviteCode?: string;
};

export type BannerTone = 'info' | 'success' | 'warning' | 'error';
export type BannerState = { tone: BannerTone; message: string } | null;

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
    insight: {
      interests: string[];
      strengths: string[];
      questions: string[];
      possibleConcerns: string[];
      conversationStarters: string[];
      summary: string;
    };
  };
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
export type WorkspaceScreen = 'capture' | 'library' | 'detail' | 'parent' | 'likes' | 'settings';
export type ComposerMode = 'continue' | 'adjust';
export type AuthMode = 'register' | 'login';
export type AudioIntent = 'continue' | 'adjust';
export type StoryStylePreference =
  | 'auto'
  | 'fairy'
  | 'fantasy_adventure'
  | 'science'
  | 'popular_science'
  | 'animal_friends'
  | 'life_growth'
  | 'bedtime';

export type AiUpstreamProviderPreference = 'default' | 'openai' | 'anthropic';

export type AiUpstreamPreference = {
  provider: AiUpstreamProviderPreference;
  baseUrl: string;
  apiKey: string;
  model: string;
};

export type PendingAudioRetry = {
  filename: string;
  contentBase64: string;
  childId: string;
  contextId?: string;
  intent: AudioIntent;
  style?: string | null;
  aiUpstream?: unknown;
  photoMessageIds?: string[];
};

export type RecordingTarget = {
  contextId?: string;
  childId: string;
  intent: AudioIntent;
  title: string;
  bannerMessage: string;
  storyStyle?: string | null;
  aiUpstream?: unknown;
  photoMessageIds?: string[];
};


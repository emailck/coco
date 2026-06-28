import { useEffect, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { formatDateLabel, getPreviewText, getRoleLabel, normalizeChineseText } from '../lib/mobile-format';
import { STORY_STYLE_OPTIONS } from '../lib/story-style';
import { styles } from '../styles/mobileStyles';
import type { AiUpstreamPreference, AuthUser, ComposerMode, ContextDetail, ContextSummary, GeneratedItem, LikedGeneratedItem, ParentInsightData, StoryStylePreference, StreamingGeneratedItem } from '../types';
import { ConnectionCard } from './mobile-ui';

export function CaptureScreen({
  childName,
  onChangeChildName,
  newIdea,
  onChangeNewIdea,
  isSubmittingText,
  isRecording,
  isUploadingAudio,
  recordingDurationMillis,
  detail,
  latestGenerated,
  streamingGenerated,
  pendingThought,
  pendingVoice,
  selectedPhoto,
  isUploadingPhoto,
  ttsStatusByGeneratedId,
  onReplayTts,
  onStopTts,
  onToggleGeneratedLike,
  onReplayPendingVoice,
  onPickPhoto,
  onRemovePhoto,
  onNewConversation,
  selectedSummary,
  onCreateText,
  onGoDetail,
  canContinueRecording,
  onStartCreateRecording,
  onStartContinueRecording,
  onStopRecording,
  onCancelRecording,
}: {
  childName: string;
  onChangeChildName: (value: string) => void;
  newIdea: string;
  onChangeNewIdea: (value: string) => void;
  isSubmittingText: boolean;
  isRecording: boolean;
  isUploadingAudio: boolean;
  recordingDurationMillis: number;
  detail: ContextDetail | null;
  latestGenerated: GeneratedItem | null;
  streamingGenerated: StreamingGeneratedItem | null;
  pendingThought: { text: string; startedAt: number } | null;
  pendingVoice: { uri: string; startedAt: number; intent: 'continue' | 'adjust' } | null;
  selectedPhoto: { uri: string; messageId?: string; contextId?: string } | null;
  isUploadingPhoto: boolean;
  ttsStatusByGeneratedId: Record<string, 'idle' | 'loading' | 'ready' | 'error'>;
  onReplayTts: (item: GeneratedItem) => void;
  onStopTts: () => void;
  onToggleGeneratedLike: (item: GeneratedItem) => void;
  onReplayPendingVoice: (uri: string) => void;
  onPickPhoto: () => void;
  onRemovePhoto: () => void;
  onNewConversation: () => void;
  selectedSummary: ContextSummary | null;
  onCreateText: () => void;
  onGoDetail: () => void;
  canContinueRecording: boolean;
  onStartCreateRecording: () => void;
  onStartContinueRecording: () => void;
  onStopRecording: () => void;
  onCancelRecording: () => void;
}) {
  void childName;
  void onChangeChildName;
  void selectedSummary;
  void onGoDetail;

  const [inputMode, setInputMode] = useState<'voice' | 'text'>('voice');
  const messageScrollRef = useRef<ScrollView | null>(null);
  const waveformHeights = [8, 14, 20, 28, 36, 24, 16, 30, 42, 34, 22, 15, 27, 38, 26, 18, 12, 8];
  const waveformOffset = Math.floor(recordingDurationMillis / 160);
  const messageCount = detail?.messages.length ?? 0;
  const generatedCount = (detail?.generatedItems.length ?? 0) + (streamingGenerated ? 1 : 0);

  useEffect(() => {
    const timer = setTimeout(() => {
      messageScrollRef.current?.scrollToEnd({ animated: true });
    }, 80);
    return () => clearTimeout(timer);
  }, [messageCount, generatedCount, pendingThought?.startedAt, pendingVoice?.startedAt, isUploadingAudio]);

  return (
    <View style={styles.chatCapture}>
      <ScrollView
        ref={messageScrollRef}
        style={styles.chatMessageScroll}
        contentContainerStyle={styles.chatMessageContent}
        keyboardShouldPersistTaps="handled"
        onContentSizeChange={() => messageScrollRef.current?.scrollToEnd({ animated: true })}
      >
        <ChatTranscript detail={detail} latestGenerated={latestGenerated} streamingGenerated={streamingGenerated} pendingThought={pendingThought} pendingVoice={pendingVoice} ttsStatusByGeneratedId={ttsStatusByGeneratedId} onReplayTts={onReplayTts} onStopTts={onStopTts} onToggleGeneratedLike={onToggleGeneratedLike} onReplayPendingVoice={onReplayPendingVoice} />
      </ScrollView>
      {selectedPhoto ? (
        <View style={styles.selectedPhotoBar}>
          <Image source={{ uri: selectedPhoto.uri }} style={styles.selectedPhotoThumb} />
          <Text style={styles.selectedPhotoText}>{isUploadingPhoto ? '正在添加照片…' : '这张照片会参与下一次故事生成'}</Text>
          <Pressable style={styles.selectedPhotoRemove} onPress={onRemovePhoto}>
            <Text style={styles.selectedPhotoRemoveText}>×</Text>
          </Pressable>
        </View>
      ) : null}
      {isRecording || isUploadingAudio ? (
        <View style={styles.recordingComposer}>
          <Pressable style={styles.composerRoundButton} onPress={onPickPhoto}>
            <Text style={styles.composerRoundButtonText}>＋</Text>
          </Pressable>
          <View style={styles.recordingWaveform}>
            {isUploadingAudio ? (
              <Text style={styles.recordingProcessingText}>正在处理语音</Text>
            ) : (
              waveformHeights.map((height, index) => (
                <View
                  key={`${height}-${index}`}
                  style={[styles.recordingWaveBar, { height: waveformHeights[(index + waveformOffset) % waveformHeights.length] }]}
                />
              ))
            )}
          </View>
          <Pressable style={[styles.recordingStopButton, isUploadingAudio ? styles.buttonDisabled : null]} onPress={isUploadingAudio ? undefined : onCancelRecording}>
            <Text style={styles.recordingStopIcon}>□</Text>
          </Pressable>
          <Pressable style={[styles.composerSendButton, isUploadingAudio ? styles.buttonDisabled : null]} onPress={isUploadingAudio ? undefined : onStopRecording}>
            <Text style={styles.composerSendButtonText}>↑</Text>
          </Pressable>
        </View>
      ) : inputMode === 'voice' ? (
        <View style={styles.voiceDock}>
          <View style={styles.voiceComposer}>
            <Pressable style={[styles.composerRoundButton, styles.composerLeftSlot]} onPress={onPickPhoto}>
              <Text style={styles.composerRoundButtonText}>＋</Text>
            </Pressable>
            <Pressable style={styles.voicePrimaryButton} onPress={canContinueRecording ? onStartContinueRecording : onStartCreateRecording}>
              <View style={styles.microphoneIcon}>
                <View style={styles.microphoneHead} />
                <View style={styles.microphoneArc} />
                <View style={styles.microphoneStem} />
                <View style={styles.microphoneBase} />
              </View>
            </Pressable>
            <Pressable style={[styles.voiceTextButton, styles.composerRightSlot]} onPress={() => setInputMode('text')}>
              <Text style={styles.composerTextToggle}>文字</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.textDock}>
          <View style={styles.chatComposer}>
            <Pressable style={styles.composerRoundButton} onPress={onPickPhoto}>
              <Text style={styles.composerRoundButtonText}>＋</Text>
            </Pressable>
            <TextInput
              value={newIdea}
              onChangeText={onChangeNewIdea}
              style={styles.chatInput}
              multiline
              autoFocus
              placeholder="问问 coco"
              placeholderTextColor="#8f8f8f"
            />
            <Pressable style={styles.composerVoiceToggle} onPress={() => setInputMode('voice')}>
              <View style={styles.microphoneIconSmall}>
                <View style={styles.microphoneHeadSmall} />
                <View style={styles.microphoneArcSmall} />
                <View style={styles.microphoneStemSmall} />
                <View style={styles.microphoneBaseSmall} />
              </View>
            </Pressable>
            <Pressable style={[styles.composerSendButton, isSubmittingText ? styles.buttonDisabled : null]} onPress={onCreateText}>
              <Text style={styles.composerSendButtonText}>{isSubmittingText ? '…' : '↑'}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}


function ChatTranscript({
  detail,
  latestGenerated,
  streamingGenerated,
  pendingThought,
  pendingVoice,
  ttsStatusByGeneratedId,
  onReplayTts,
  onStopTts,
  onToggleGeneratedLike,
  onReplayPendingVoice,
}: {
  detail: ContextDetail | null;
  latestGenerated: GeneratedItem | null;
  streamingGenerated: StreamingGeneratedItem | null;
  pendingThought: { text: string; startedAt: number } | null;
  pendingVoice: { uri: string; startedAt: number; intent: 'continue' | 'adjust' } | null;
  ttsStatusByGeneratedId: Record<string, 'idle' | 'loading' | 'ready' | 'error'>;
  onReplayTts: (item: GeneratedItem) => void;
  onStopTts: () => void;
  onToggleGeneratedLike: (item: GeneratedItem) => void;
  onReplayPendingVoice: (uri: string) => void;
}) {
  const [thinkingFrame, setThinkingFrame] = useState(0);

  useEffect(() => {
    if (!pendingThought) return;
    const timer = setInterval(() => setThinkingFrame((value) => (value + 1) % 4), 420);
    return () => clearInterval(timer);
  }, [pendingThought]);

  const thinkingDots = '.'.repeat(thinkingFrame || 1);
  const currentDetail = detail;

  const generatedByMessageId = new Map<string, GeneratedItem[]>();
  const orphanGeneratedItems: GeneratedItem[] = [];

  for (const item of currentDetail?.generatedItems || []) {
    if (item.sourceMessageId) {
      const current = generatedByMessageId.get(item.sourceMessageId) || [];
      current.push(item);
      generatedByMessageId.set(item.sourceMessageId, current);
    } else {
      orphanGeneratedItems.push(item);
    }
  }

  function renderGeneratedItem(item: GeneratedItem) {
    return (
      <View key={item.id} style={styles.chatRowAssistant}>
        <View style={styles.chatResultBlock}>
          <Text style={styles.chatResultTitle}>{normalizeChineseText(item.title || currentDetail?.session.title || '新的结果')}</Text>
          <Text style={styles.chatResultText}>{normalizeChineseText(item.microStory || item.sparkSummary || '已经生成新的内容。')}</Text>
          {(item.parentQuestionsJson || []).slice(0, 2).map((question) => (
            <Text key={question} style={styles.chatResultQuestion}>{normalizeChineseText(question)}</Text>
          ))}
          {(item as StreamingGeneratedItem).isStreaming ? null : (
            <View style={styles.chatAudioActionRow}>
              <Pressable style={[styles.chatLikeButton, item.likedByMe ? styles.chatLikeButtonActive : null]} onPress={() => onToggleGeneratedLike(item)}>
                <Text style={[styles.chatLikeButtonText, item.likedByMe ? styles.chatLikeButtonTextActive : null]}>{item.likedByMe ? '♥ 已点心' : '♡ 点心'}</Text>
              </Pressable>
              <Pressable style={styles.chatReplayButton} onPress={() => onReplayTts(item)}>
                <Text style={styles.chatReplayButtonText}>
                  {ttsStatusByGeneratedId[item.id] === 'loading'
                    ? '正在生成语音…'
                    : ttsStatusByGeneratedId[item.id] === 'error'
                      ? '重试语音'
                      : latestGenerated?.id === item.id
                        ? '↻ 重播最新'
                        : '↻ 重播这一段'}
                </Text>
              </Pressable>
              <Pressable style={styles.chatReplayButton} onPress={onStopTts}>
                <Text style={styles.chatReplayButtonText}>停止播放</Text>
              </Pressable>
            </View>
          )}
        </View>
      </View>
    );
  }

  return (
    <View style={styles.chatThread}>
      {(currentDetail?.messages || []).slice(-8).flatMap((message) => [
        <View key={message.id} style={message.role === 'child' ? styles.chatRowUser : styles.chatRowAssistant}>
          <View style={message.role === 'child' ? styles.chatBubbleUser : styles.chatBubbleAssistant}>
            <Text style={message.role === 'child' ? styles.chatBubbleUserText : styles.chatBubbleAssistantText}>{getPreviewText(message)}</Text>
          </View>
        </View>,
        ...(generatedByMessageId.get(message.id) || []).map(renderGeneratedItem),
      ])}
      {orphanGeneratedItems.map(renderGeneratedItem)}
      {pendingThought ? (
        <>
          <View key={`pending-user-${pendingThought.startedAt}`} style={styles.chatRowUser}>
            {pendingVoice ? (
              <Pressable style={styles.voiceMessageBubble} onPress={() => onReplayPendingVoice(pendingVoice.uri)}>
                <Text style={styles.voiceMessageIcon}>▶</Text>
                <View style={styles.voiceMessageBars}>
                  <View style={[styles.voiceMessageBar, styles.voiceMessageBarShort]} />
                  <View style={[styles.voiceMessageBar, styles.voiceMessageBarTall]} />
                  <View style={[styles.voiceMessageBar, styles.voiceMessageBarMid]} />
                  <View style={[styles.voiceMessageBar, styles.voiceMessageBarTall]} />
                </View>
                <Text style={styles.voiceMessageText}>语音</Text>
              </Pressable>
            ) : (
              <View style={styles.chatBubbleUser}>
                <Text style={styles.chatBubbleUserText}>{pendingThought.text}</Text>
              </View>
            )}
          </View>
          {streamingGenerated ? renderGeneratedItem(streamingGenerated) : (
            <View key={`pending-thinking-${pendingThought.startedAt}`} style={styles.chatRowAssistant}>
              <View style={styles.thinkingBubble}>
                <View style={styles.thinkingDot} />
                <Text style={styles.thinkingText}>coco 正在思考中{thinkingDots}</Text>
              </View>
            </View>
          )}
        </>
      ) : streamingGenerated ? renderGeneratedItem(streamingGenerated) : null}
    </View>
  );
}

export function LibraryScreen({
  contexts,
  selectedContextId,
  isLoadingContexts,
  onRefresh,
  onSelectContext,
  onGoCapture,
}: {
  contexts: ContextSummary[];
  selectedContextId: string | null;
  isLoadingContexts: boolean;
  onRefresh: () => void;
  onSelectContext: (contextId: string) => void;
  onGoCapture: () => void;
}) {
  return (
    <View style={styles.libraryPage}>
      <View style={styles.libraryHeader}>
        <View style={styles.libraryTitleBlock}>
          <Text style={styles.libraryEyebrow}>内容库</Text>
          <Text style={styles.libraryTitle}>最近对话</Text>
        </View>
        <Pressable style={styles.libraryRefreshButton} onPress={onRefresh}>
          <Text style={styles.libraryRefreshText}>{isLoadingContexts ? '刷新中…' : '刷新'}</Text>
        </Pressable>
      </View>

      <View style={styles.librarySearchBox}>
        <Text style={styles.librarySearchIcon}>⌕</Text>
        <Text style={styles.librarySearchText}>搜索对话内容</Text>
      </View>

      {contexts.length === 0 ? (
        <View style={styles.libraryEmptyCard}>
          <Text style={styles.chatResultTitle}>还没有对话</Text>
          <Text style={styles.chatResultQuestion}>先回到主界面，说一句或输入一句，新的故事会出现在这里。</Text>
          <Pressable style={styles.settingsPrimaryButton} onPress={onGoCapture}>
            <Text style={styles.settingsPrimaryButtonText}>去创建第一条</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.libraryListGroup}>
          {contexts.map((item) => (
            <Pressable
              key={item.id}
              style={[styles.libraryRow, selectedContextId === item.id ? styles.libraryRowActive : null]}
              onPress={() => onSelectContext(item.id)}
            >
              <View style={styles.libraryRowContent}>
                <Text style={styles.libraryRowTitle} numberOfLines={1}>{item.title || '未命名对话'}</Text>
                <Text style={styles.libraryRowSummary} numberOfLines={2}>{item.summary || '这条对话正在等待下一句灵感。'}</Text>
                <Text style={styles.libraryRowMeta}>{formatDateLabel(item.updatedAt)} · {item.childId}{selectedContextId === item.id ? ' · 当前' : ''}</Text>
              </View>
              <Text style={styles.libraryRowChevron}>›</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

function InsightSection({ title, items, emptyText }: { title: string; items: string[]; emptyText: string }) {
  return (
    <View style={styles.parentInsightSection}>
      <Text style={styles.parentSectionTitle}>{title}</Text>
      {items.length ? items.map((item) => <Text key={item} style={styles.parentBulletText}>• {normalizeChineseText(item)}</Text>) : <Text style={styles.parentMutedText}>{emptyText}</Text>}
    </View>
  );
}

export function ParentInsightScreen({
  data,
  isLoading,
  onRefresh,
  onSelectContext,
  onGoCapture,
}: {
  data: ParentInsightData | null;
  isLoading: boolean;
  onRefresh: () => void;
  onSelectContext: (contextId: string) => void;
  onGoCapture: () => void;
}) {
  const insight = data?.analysis.insight;
  const providerLabel = data?.analysis.provider === 'heuristic' ? '本地分析' : data?.analysis.provider === 'anthropic' ? 'Anthropic 分析' : 'OpenAI 分析';

  return (
    <View style={styles.parentPage}>
      <View style={styles.libraryHeader}>
        <View style={styles.libraryTitleBlock}>
          <Text style={styles.libraryEyebrow}>家长端</Text>
          <Text style={styles.libraryTitle}>了解孩子</Text>
        </View>
        <Pressable style={styles.libraryRefreshButton} onPress={onRefresh}>
          <Text style={styles.libraryRefreshText}>{isLoading ? '分析中…' : '刷新'}</Text>
        </Pressable>
      </View>

      {!data ? (
        <View style={styles.libraryEmptyCard}>
          <Text style={styles.chatResultTitle}>{isLoading ? '正在整理记录' : '还没有记录'}</Text>
          <Text style={styles.chatResultQuestion}>先记录一条孩子的灵感。</Text>
          <Pressable style={styles.settingsPrimaryButton} onPress={onGoCapture}>
            <Text style={styles.settingsPrimaryButtonText}>去记录一条灵感</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.parentHeroCard}>
            <Text style={styles.detailEyebrow}>{data.child.name} 的最近创作</Text>
            <Text style={styles.parentHeroTitle}>{normalizeChineseText(insight?.summary || '查看最近的会话、作品和问题。')}</Text>
            <Text style={styles.parentMutedText}>{data.stats.sessionCount} 条会话 · {data.stats.creationCount} 个作品 · {providerLabel}</Text>
          </View>

          <View style={styles.parentStatsGrid}>
            <View style={styles.parentStatCard}><Text style={styles.parentStatValue}>{data.stats.sessionCount}</Text><Text style={styles.parentStatLabel}>会话</Text></View>
            <View style={styles.parentStatCard}><Text style={styles.parentStatValue}>{data.stats.creationCount}</Text><Text style={styles.parentStatLabel}>作品</Text></View>
            <View style={styles.parentStatCard}><Text style={styles.parentStatValue}>{data.stats.questionCount}</Text><Text style={styles.parentStatLabel}>问题</Text></View>
            <View style={styles.parentStatCard}><Text style={styles.parentStatValue}>{data.stats.activeDays}</Text><Text style={styles.parentStatLabel}>活跃天</Text></View>
          </View>

          <View style={styles.parentInsightCard}>
            <InsightSection title="兴趣线索" items={insight?.interests || data.stats.topInterests || []} emptyText="还需要更多记录来判断兴趣。" />
            <InsightSection title="表达优势" items={insight?.strengths || []} emptyText="继续积累几条创作后会更清楚。" />
            <InsightSection title="孩子问过的问题" items={insight?.questions || []} emptyText="最近暂时没有明显问题句。" />
            <InsightSection title="可能需要留意" items={insight?.possibleConcerns || []} emptyText="暂未看到需要特别留意的线索。" />
            <InsightSection title="可以这样聊" items={insight?.conversationStarters || []} emptyText="继续记录后会生成更贴近孩子的问题。" />
          </View>

          <Text style={styles.detailSectionTitle}>最近会话</Text>
          <View style={styles.libraryListGroup}>
            {data.recentSessions.map((item) => (
              <Pressable key={item.id} style={styles.libraryRow} onPress={() => onSelectContext(item.id)}>
                <View style={styles.libraryRowContent}>
                  <Text style={styles.libraryRowTitle} numberOfLines={1}>{item.title || '未命名对话'}</Text>
                  <Text style={styles.libraryRowSummary} numberOfLines={2}>{item.summary || item.latestCreationTitle || '这条会话还在生长。'}</Text>
                  <Text style={styles.libraryRowMeta}>{formatDateLabel(item.updatedAt)} · {item.childId} · {item.messageCount} 条消息</Text>
                </View>
                <Text style={styles.libraryRowChevron}>›</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.detailSectionTitle}>孩子最近说了什么</Text>
          <View style={styles.detailMessageList}>
            {data.recentMessages.filter((message) => message.role === 'child').slice(0, 8).map((message) => (
              <Pressable key={message.id} style={styles.detailMessageRow} onPress={() => onSelectContext(message.contextId)}>
                <View style={styles.detailMessageTop}>
                  <Text style={styles.detailMessageRole}>{message.childId}</Text>
                  <Text style={styles.detailMessageTime}>{formatDateLabel(message.createdAt)}</Text>
                </View>
                <Text style={styles.detailMessageBody}>{normalizeChineseText(message.text || '暂时没有可读文本。')}</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.detailSectionTitle}>最近作品</Text>
          <View style={styles.parentCreationList}>
            {data.recentCreations.slice(0, 6).map((item) => (
              <Pressable key={item.id} style={styles.detailGeneratedCard} onPress={() => onSelectContext(item.contextId)}>
                <Text style={styles.detailGeneratedTitle}>{item.title || '未命名作品'}</Text>
                <Text style={styles.detailGeneratedText} numberOfLines={4}>{normalizeChineseText(item.summary || item.microStory || '还没有作品摘要。')}</Text>
                {item.parentQuestions.slice(0, 2).map((question) => <Text key={question} style={styles.detailQuestionText}>{normalizeChineseText(question)}</Text>)}
              </Pressable>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

export function LikesScreen({
  likes,
  isLoadingLikes,
  onRefresh,
  onSelectContext,
  onGoCapture,
}: {
  likes: LikedGeneratedItem[];
  isLoadingLikes: boolean;
  onRefresh: () => void;
  onSelectContext: (contextId: string) => void;
  onGoCapture: () => void;
}) {
  return (
    <View style={styles.libraryPage}>
      <View style={styles.libraryHeader}>
        <View style={styles.libraryTitleBlock}>
          <Text style={styles.libraryEyebrow}>我的喜欢</Text>
          <Text style={styles.libraryTitle}>点心列表</Text>
        </View>
        <Pressable style={styles.libraryRefreshButton} onPress={onRefresh}>
          <Text style={styles.libraryRefreshText}>{isLoadingLikes ? '刷新中…' : '刷新'}</Text>
        </Pressable>
      </View>

      {likes.length === 0 ? (
        <View style={styles.libraryEmptyCard}>
          <Text style={styles.chatResultTitle}>还没有点心</Text>
          <Text style={styles.chatResultQuestion}>在 AI 输出的故事下面点一下“♡ 点心”，喜欢的段落会收在这里。</Text>
          <Pressable style={styles.settingsPrimaryButton} onPress={onGoCapture}>
            <Text style={styles.settingsPrimaryButtonText}>去找喜欢的故事</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.parentCreationList}>
          {likes.map((item) => (
            <Pressable key={item.id} style={styles.detailGeneratedCard} onPress={() => onSelectContext(item.contextId)}>
              <View style={styles.likedCardHeader}>
                <Text style={styles.detailGeneratedTitle} numberOfLines={1}>{item.title || item.contextTitle || '未命名作品'}</Text>
                <Text style={styles.likedHeart}>♥</Text>
              </View>
              <Text style={styles.detailGeneratedText} numberOfLines={5}>{normalizeChineseText(item.microStory || item.summary || '还没有作品正文。')}</Text>
              {item.parentQuestions.slice(0, 2).map((question) => <Text key={question} style={styles.detailQuestionText}>{normalizeChineseText(question)}</Text>)}
              <Text style={styles.libraryRowMeta}>{formatDateLabel(item.likedAt)} · {item.childId}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function DetailScreen({
  detail,
  latestGenerated,
  composerMode,
  onChangeComposerMode,
  continueText,
  onChangeContinueText,
  adjustText,
  onChangeAdjustText,
  isSubmittingText,
  isAdjustingText,
  canContinueRecording,
  canAdjustRecording,
  onContinueText,
  onAdjustText,
  onStartContinueRecording,
  onStartAdjustRecording,
  onGoLibrary,
}: {
  detail: ContextDetail | null;
  latestGenerated: GeneratedItem | null;
  composerMode: ComposerMode;
  onChangeComposerMode: (mode: ComposerMode) => void;
  continueText: string;
  onChangeContinueText: (value: string) => void;
  adjustText: string;
  onChangeAdjustText: (value: string) => void;
  isSubmittingText: boolean;
  isAdjustingText: boolean;
  canContinueRecording: boolean;
  canAdjustRecording: boolean;
  onContinueText: () => void;
  onAdjustText: () => void;
  onStartContinueRecording: () => void;
  onStartAdjustRecording: () => void;
  onGoLibrary: () => void;
}) {
  if (!detail) {
    return (
      <View style={styles.libraryEmptyCard}>
        <Text style={styles.chatResultTitle}>还没有选中对话</Text>
        <Text style={styles.chatResultQuestion}>先去内容库选择一条，再查看它的生成内容和消息记录。</Text>
        <Pressable style={styles.settingsPrimaryButton} onPress={onGoLibrary}><Text style={styles.settingsPrimaryButtonText}>去内容库</Text></Pressable>
      </View>
    );
  }

  return (
    <View style={styles.detailPage}>
      <View style={styles.detailHeader}>
        <Text style={styles.detailEyebrow}>当前对话</Text>
        <Text style={styles.detailTitle}>{detail.session.title || '未命名对话'}</Text>
        <Text style={styles.detailSummary}>{detail.session.summary || '这条对话已经建立，等待更多内容长出来。'}</Text>
        <View style={styles.detailMetaRow}>
          <Text style={styles.detailMetaPill}>{detail.session.childId}</Text>
          <Text style={styles.detailMetaPill}>{formatDateLabel(detail.session.updatedAt)}</Text>
          <Text style={styles.detailMetaPill}>{detail.session.configJson?.style || '默认风格'}</Text>
        </View>
      </View>

      <Text style={styles.detailSectionTitle}>最新结果</Text>
      <View style={styles.detailGeneratedCard}>
        <Text style={styles.detailGeneratedTitle}>{latestGenerated?.title || '还没有最新作品'}</Text>
        <Text style={styles.detailGeneratedText}>{latestGenerated?.microStory || latestGenerated?.sparkSummary || '继续输入一条文字或语音，生成结果就会出现在这里。'}</Text>
        {(latestGenerated?.parentQuestionsJson || []).map((question) => <Text key={question} style={styles.detailQuestionText}>{question}</Text>)}
      </View>

      <Text style={styles.detailSectionTitle}>消息记录</Text>
      <View style={styles.detailMessageList}>
        {detail.messages.slice(-8).map((message) => (
          <View key={message.id} style={styles.detailMessageRow}>
            <View style={styles.detailMessageTop}>
              <Text style={styles.detailMessageRole}>{getRoleLabel(message.role)}</Text>
              <Text style={styles.detailMessageTime}>{formatDateLabel(message.createdAt)}</Text>
            </View>
            <Text style={styles.detailMessageBody}>{getPreviewText(message)}</Text>
          </View>
        ))}
      </View>

      <Text style={styles.detailSectionTitle}>下一步</Text>
      <View style={styles.detailActionPanel}>
        <View style={styles.detailModeTabs}>
          <Pressable style={[styles.detailModeTab, composerMode === 'continue' ? styles.detailModeTabActive : null]} onPress={() => onChangeComposerMode('continue')}>
            <Text style={[styles.detailModeTabText, composerMode === 'continue' ? styles.detailModeTabTextActive : null]}>继续</Text>
          </Pressable>
          <Pressable style={[styles.detailModeTab, composerMode === 'adjust' ? styles.detailModeTabActive : null]} onPress={() => onChangeComposerMode('adjust')}>
            <Text style={[styles.detailModeTabText, composerMode === 'adjust' ? styles.detailModeTabTextActive : null]}>调整</Text>
          </Pressable>
        </View>
        {composerMode === 'continue' ? (
          <>
            <Text style={styles.settingsPanelSubtitle}>把新的灵感接进当前这条对话，故事会继续往前长。</Text>
            <TextInput value={continueText} onChangeText={onChangeContinueText} style={[styles.settingsInput, styles.textArea]} multiline placeholder="补一句孩子刚刚又想到的话..." placeholderTextColor="#8f8f8f" />
            <Pressable style={styles.settingsPrimaryButton} onPress={onContinueText}><Text style={styles.settingsPrimaryButtonText}>{isSubmittingText ? '续写中...' : '发送文字继续'}</Text></Pressable>
            <Pressable style={[styles.settingsSecondaryButton, !canContinueRecording ? styles.buttonDisabled : null]} onPress={canContinueRecording ? onStartContinueRecording : undefined}>
              <Text style={styles.settingsSecondaryButtonText}>录音继续这一条</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.settingsPanelSubtitle}>保留核心设定，只针对这一版结果提出修改要求。</Text>
            <TextInput value={adjustText} onChangeText={onChangeAdjustText} style={[styles.settingsInput, styles.textArea]} multiline placeholder="例如：不要那么吓人，改得更温柔一点。" placeholderTextColor="#8f8f8f" />
            <Pressable style={styles.settingsPrimaryButton} onPress={onAdjustText}><Text style={styles.settingsPrimaryButtonText}>{isAdjustingText ? '改写中...' : '发送文字调整'}</Text></Pressable>
            <Pressable style={[styles.settingsSecondaryButton, !canAdjustRecording ? styles.buttonDisabled : null]} onPress={canAdjustRecording ? onStartAdjustRecording : undefined}>
              <Text style={styles.settingsSecondaryButtonText}>录音调整这版结果</Text>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

export function SettingsScreen({
  authUser,
  displayNameDraft,
  onChangeDisplayNameDraft,
  isSavingDisplayName,
  onSaveDisplayName,
  storyStylePreference,
  selectedStoryStyleLabel,
  onChangeStoryStylePreference,
  aiUpstreamPreference,
  onSaveAiUpstreamPreference,
  backendUrlDraft,
  onChangeBackendUrlDraft,
  backendUrl,
  isApplyingBackendUrl,
  onApplyBackendUrl,
  onLogout,
  onBack,
}: {
  authUser: AuthUser;
  displayNameDraft: string;
  onChangeDisplayNameDraft: (value: string) => void;
  isSavingDisplayName: boolean;
  onSaveDisplayName: () => void;
  storyStylePreference: StoryStylePreference;
  selectedStoryStyleLabel: string;
  onChangeStoryStylePreference: (value: StoryStylePreference) => void;
  aiUpstreamPreference: AiUpstreamPreference;
  onSaveAiUpstreamPreference: (value: AiUpstreamPreference) => void;
  backendUrlDraft: string;
  onChangeBackendUrlDraft: (value: string) => void;
  backendUrl: string;
  isApplyingBackendUrl: boolean;
  onApplyBackendUrl: () => void;
  onLogout: () => void;
  onBack: () => void;
}) {
  const [activeSettingsTab, setActiveSettingsTab] = useState<'home' | 'profile' | 'story' | 'ai' | 'connection'>('home');
  const [aiProviderDraft, setAiProviderDraft] = useState<AiUpstreamPreference['provider']>(aiUpstreamPreference.provider);
  const [aiBaseUrlDraft, setAiBaseUrlDraft] = useState(aiUpstreamPreference.baseUrl);
  const [aiApiKeyDraft, setAiApiKeyDraft] = useState(aiUpstreamPreference.apiKey);
  const [aiModelDraft, setAiModelDraft] = useState(aiUpstreamPreference.model);

  useEffect(() => {
    setAiProviderDraft(aiUpstreamPreference.provider);
    setAiBaseUrlDraft(aiUpstreamPreference.baseUrl);
    setAiApiKeyDraft(aiUpstreamPreference.apiKey);
    setAiModelDraft(aiUpstreamPreference.model);
  }, [aiUpstreamPreference]);

  function SettingsTopBar({ title, onPressBack }: { title: string; onPressBack: () => void }) {
    return (
      <View style={styles.settingsTopBar}>
        <Pressable style={styles.settingsBackButton} onPress={onPressBack}>
          <Text style={styles.settingsBackText}>‹</Text>
        </Pressable>
        <Text style={styles.settingsTitleCenter}>{title}</Text>
      </View>
    );
  }

  function SettingsRow({ label, value, onPress }: { label: string; value?: string; onPress?: () => void }) {
    return (
      <Pressable style={styles.settingsListRow} onPress={onPress}>
        <Text style={styles.settingsListRowText}>{label}</Text>
        {value ? <Text style={styles.settingsListRowValue} numberOfLines={1}>{value}</Text> : null}
        <Text style={styles.settingsListChevron}>›</Text>
      </Pressable>
    );
  }

  if (activeSettingsTab === 'profile') {
    return (
      <View style={styles.settingsDetailPage}>
        <SettingsTopBar title="个人资料" onPressBack={() => setActiveSettingsTab('home')} />
        <View style={styles.settingsDetailContent}>
          <View style={styles.settingsInlinePanel}>
            <Text style={styles.settingsPanelTitle} numberOfLines={1} adjustsFontSizeToFit>{authUser.displayName}</Text>
            <Text style={styles.settingsPanelSubtitle}>{authUser.account ? `账号：${authUser.account}` : '当前账号未设置登录名'}</Text>
            <Text style={styles.settingsFieldLabel}>昵称</Text>
            <TextInput
              value={displayNameDraft}
              onChangeText={onChangeDisplayNameDraft}
              autoCorrect={false}
              maxLength={40}
              style={styles.settingsInput}
              placeholder="请输入昵称"
              placeholderTextColor="#9A9A9A"
            />
            <Pressable style={styles.settingsPrimaryButton} onPress={onSaveDisplayName}>
              <Text style={styles.settingsPrimaryButtonText}>{isSavingDisplayName ? '保存中...' : '保存昵称'}</Text>
            </Pressable>
            <Pressable style={styles.settingsSecondaryButton} onPress={onLogout}><Text style={styles.settingsSecondaryButtonText}>退出登录</Text></Pressable>
          </View>
        </View>
      </View>
    );
  }

  if (activeSettingsTab === 'story') {
    return (
      <View style={styles.settingsDetailPage}>
        <SettingsTopBar title="故事风格" onPressBack={() => setActiveSettingsTab('home')} />
        <View style={styles.settingsDetailContent}>
          <View style={styles.settingsInlinePanel}>
            <Text style={styles.settingsPanelSubtitle}>当前选择：{selectedStoryStyleLabel}</Text>
            <View style={styles.storyStyleOptions}>
              {STORY_STYLE_OPTIONS.map((option) => {
                const isActive = option.id === storyStylePreference;
                return (
                  <Pressable
                    key={option.id}
                    style={[styles.storyStyleCard, isActive ? styles.storyStyleCardActive : null]}
                    onPress={() => onChangeStoryStylePreference(option.id)}
                  >
                    <View style={styles.storyStyleHeader}>
                      <Text style={[styles.storyStyleLabel, isActive ? styles.storyStyleLabelActive : null]}>{option.label}</Text>
                      <Text style={[styles.storyStyleChip, isActive ? styles.storyStyleChipActive : null]}>{isActive ? '已选中' : '选择'}</Text>
                    </View>
                    <Text style={[styles.storyStyleDescription, isActive ? styles.storyStyleDescriptionActive : null]}>{option.description}</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>
      </View>
    );
  }

  if (activeSettingsTab === 'ai') {
    const providerOptions: Array<{ value: AiUpstreamPreference['provider']; label: string; description: string }> = [
      { value: 'default', label: '后端默认', description: '完全使用后端 .env 当前配置。' },
      { value: 'openai', label: 'OpenAI', description: '选择 OpenAI 兼容接口；URL/Key/模型留空就用后端默认。' },
      { value: 'anthropic', label: 'Anthropic', description: '选择 Anthropic Messages 接口；URL/Key/模型留空就用后端默认。' },
    ];

    return (
      <View style={styles.settingsDetailPage}>
        <SettingsTopBar title="AI 上游" onPressBack={() => setActiveSettingsTab('home')} />
        <View style={styles.settingsDetailContent}>
          <View style={styles.settingsInlinePanel}>
            <Text style={styles.settingsPanelSubtitle}>上游选择会保存到后台账号设置。只选择 OpenAI/Anthropic、不填 URL/Key/模型时，会直接使用后端默认配置。</Text>
            <View style={styles.aiProviderOptions}>
              {providerOptions.map((option) => {
                const isActive = aiProviderDraft === option.value;
                return (
                  <Pressable
                    key={option.value}
                    style={[styles.aiProviderCard, isActive ? styles.aiProviderCardActive : null]}
                    onPress={() => setAiProviderDraft(option.value)}
                  >
                    <View style={styles.storyStyleHeader}>
                      <Text style={[styles.storyStyleLabel, isActive ? styles.storyStyleLabelActive : null]}>{option.label}</Text>
                      <Text style={[styles.storyStyleChip, isActive ? styles.storyStyleChipActive : null]}>{isActive ? '已选中' : '选择'}</Text>
                    </View>
                    <Text style={[styles.storyStyleDescription, isActive ? styles.storyStyleDescriptionActive : null]}>{option.description}</Text>
                  </Pressable>
                );
              })}
            </View>
            <Text style={styles.settingsFieldLabel}>Base URL（可留空）</Text>
            <TextInput value={aiBaseUrlDraft} onChangeText={setAiBaseUrlDraft} autoCapitalize="none" autoCorrect={false} style={styles.settingsInput} placeholder="留空使用后端默认" placeholderTextColor="#9A9A9A" />
            <Text style={styles.settingsFieldLabel}>API Key（可留空）</Text>
            <TextInput value={aiApiKeyDraft} onChangeText={setAiApiKeyDraft} autoCapitalize="none" autoCorrect={false} secureTextEntry style={styles.settingsInput} placeholder="留空使用后端默认" placeholderTextColor="#9A9A9A" />
            <Text style={styles.settingsFieldLabel}>模型（可留空）</Text>
            <TextInput value={aiModelDraft} onChangeText={setAiModelDraft} autoCapitalize="none" autoCorrect={false} style={styles.settingsInput} placeholder={aiProviderDraft === 'anthropic' ? '例如 claude-sonnet-4-6' : '例如 gpt-5.4'} placeholderTextColor="#9A9A9A" />
            <Pressable
              style={styles.settingsPrimaryButton}
              onPress={() => onSaveAiUpstreamPreference({
                provider: aiProviderDraft,
                baseUrl: aiBaseUrlDraft,
                apiKey: aiApiKeyDraft,
                model: aiModelDraft,
              })}
            >
              <Text style={styles.settingsPrimaryButtonText}>保存 AI 上游</Text>
            </Pressable>
          </View>
        </View>
      </View>
    );
  }

  if (activeSettingsTab === 'connection') {
    return (
      <View style={styles.settingsDetailPage}>
        <SettingsTopBar title="真机联调" onPressBack={() => setActiveSettingsTab('home')} />
        <View style={styles.settingsDetailContent}>
          <ConnectionCard
            variant="settings"
            backendUrlDraft={backendUrlDraft}
            onChangeBackendUrlDraft={onChangeBackendUrlDraft}
            backendUrl={backendUrl}
            isApplyingBackendUrl={isApplyingBackendUrl}
            onApplyBackendUrl={onApplyBackendUrl}
          />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.settingsPage}>
      <SettingsTopBar title="设置" onPressBack={onBack} />
      <View style={styles.settingsSearchBox}>
        <Text style={styles.settingsSearchIcon}>⌕</Text>
        <Text style={styles.settingsSearchText}>搜索</Text>
      </View>

      <View style={styles.settingsSectionHeader}><Text style={styles.settingsSectionHeaderText}>账号</Text></View>
      <View style={styles.settingsListGroup}>
        <SettingsRow label="个人资料" value={authUser.displayName} onPress={() => setActiveSettingsTab('profile')} />
        <SettingsRow label="账号安全" value="已登录" onPress={() => setActiveSettingsTab('profile')} />
        <SettingsRow label="个人信息与权限" onPress={() => setActiveSettingsTab('profile')} />
      </View>

      <View style={styles.settingsSectionHeader}><Text style={styles.settingsSectionHeaderText}>偏好</Text></View>
      <View style={styles.settingsListGroup}>
        <SettingsRow label="故事风格" value={selectedStoryStyleLabel} onPress={() => setActiveSettingsTab('story')} />
        <SettingsRow label="AI 上游" value={aiUpstreamPreference.provider === 'default' ? '后端默认' : aiUpstreamPreference.provider} onPress={() => setActiveSettingsTab('ai')} />
      </View>

      <View style={styles.settingsSectionHeader}><Text style={styles.settingsSectionHeaderText}>设备</Text></View>
      <View style={styles.settingsListGroup}>
        <SettingsRow label="真机联调" value={backendUrl} onPress={() => setActiveSettingsTab('connection')} />
      </View>
    </View>
  );
}


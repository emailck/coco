import { Pressable, Text, TextInput, View } from 'react-native';
import { formatDateLabel, getPreviewText, getRoleLabel } from '../lib/mobile-format';
import { styles } from '../styles/mobileStyles';
import type { ComposerMode, ContextDetail, ContextSummary, GeneratedItem } from '../types';
import { ConnectionCard } from './mobile-ui';

export function CaptureScreen({
  childName,
  onChangeChildName,
  newIdea,
  onChangeNewIdea,
  isSubmittingText,
  selectedSummary,
  onCreateText,
  onGoDetail,
  canContinueRecording,
  onStartCreateRecording,
  onStartContinueRecording,
  backendUrlDraft,
  onChangeBackendUrlDraft,
  backendUrl,
  isApplyingBackendUrl,
  onApplyBackendUrl,
}: {
  childName: string;
  onChangeChildName: (value: string) => void;
  newIdea: string;
  onChangeNewIdea: (value: string) => void;
  isSubmittingText: boolean;
  selectedSummary: ContextSummary | null;
  onCreateText: () => void;
  onGoDetail: () => void;
  canContinueRecording: boolean;
  onStartCreateRecording: () => void;
  onStartContinueRecording: () => void;
  backendUrlDraft: string;
  onChangeBackendUrlDraft: (value: string) => void;
  backendUrl: string;
  isApplyingBackendUrl: boolean;
  onApplyBackendUrl: () => void;
}) {
  return (
    <>
      <View style={styles.cardAccent}>
        <Text style={styles.eyebrow}>新的灵感</Text>
        <Text style={styles.cardTitleLight}>先记录这一刻，不要先想结构</Text>
        <Text style={styles.helperTextLight}>这里保留最短路径：写一句，或者直接说一句。生成之后自动进入结果页。</Text>
        <TextInput value={childName} onChangeText={onChangeChildName} style={styles.inputLight} placeholder="孩子名字" placeholderTextColor="#ccd7d2" />
        <TextInput value={newIdea} onChangeText={onChangeNewIdea} style={[styles.inputLight, styles.textArea]} multiline placeholder="例如：我觉得云后面有一座只在下雨天出现的剧院。" placeholderTextColor="#ccd7d2" />
        <Pressable style={styles.primaryButtonLight} onPress={onCreateText}><Text style={styles.primaryButtonLightText}>{isSubmittingText ? '创建中...' : '用文字开始'}</Text></Pressable>
        <Pressable style={styles.secondaryButtonLight} onPress={onStartCreateRecording}><Text style={styles.secondaryButtonLightText}>直接录音开始</Text></Pressable>
      </View>
      {selectedSummary ? (
        <View style={styles.card}>
          <Text style={styles.eyebrowDark}>继续上次</Text>
          <Text style={styles.cardTitle}>{selectedSummary.title || '未命名创作'}</Text>
          <Text style={styles.helperText}>{selectedSummary.summary || '这条创作线已经建立，还在等待下一条输入。'}</Text>
          <View style={styles.rowWrap}>
            <Text style={styles.tag}>{selectedSummary.childId}</Text>
            <Text style={styles.tag}>{formatDateLabel(selectedSummary.updatedAt)}</Text>
          </View>
          <Pressable style={styles.primaryButton} onPress={onGoDetail}><Text style={styles.primaryButtonText}>回到当前结果页</Text></Pressable>
          <Pressable style={[styles.secondaryButton, !canContinueRecording ? styles.buttonDisabled : null]} onPress={canContinueRecording ? onStartContinueRecording : undefined}>
            <Text style={styles.secondaryButtonText}>继续这一条录音</Text>
          </Pressable>
        </View>
      ) : null}
      <ConnectionCard
        backendUrlDraft={backendUrlDraft}
        onChangeBackendUrlDraft={onChangeBackendUrlDraft}
        backendUrl={backendUrl}
        isApplyingBackendUrl={isApplyingBackendUrl}
        onApplyBackendUrl={onApplyBackendUrl}
      />
    </>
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
    <>
      <View style={styles.card}>
        <View style={styles.cardHeader}>
          <View><Text style={styles.eyebrowDark}>创作线列表</Text><Text style={styles.cardTitle}>先选中，再进入结果页</Text></View>
          <Pressable style={styles.chipButton} onPress={onRefresh}><Text style={styles.chipButtonText}>{isLoadingContexts ? '刷新中...' : '刷新'}</Text></Pressable>
        </View>
        <Text style={styles.helperText}>移动端不再把列表和详情混在一个长页面里。先挑当前任务，再继续或改写。</Text>
      </View>
      {contexts.length === 0 ? (
        <View style={styles.cardDark}>
          <Text style={styles.cardTitleLight}>还没有读到创作线</Text>
          <Text style={styles.helperTextLight}>先去“收灵感”里创建一条，或者检查 backend 地址和登录状态。</Text>
          <Pressable style={styles.primaryButton} onPress={onGoCapture}><Text style={styles.primaryButtonText}>去创建第一条</Text></Pressable>
        </View>
      ) : (
        contexts.map((item) => (
          <Pressable key={item.id} style={[styles.contextCard, selectedContextId === item.id ? styles.contextCardActive : null]} onPress={() => onSelectContext(item.id)}>
            <Text style={styles.contextTitle}>{item.title || '未命名创作'}</Text>
            <Text style={styles.contextTime}>{formatDateLabel(item.updatedAt)}</Text>
            <Text style={styles.helperText}>{item.summary || '这条创作线正在等待下一句灵感。'}</Text>
            <View style={styles.rowWrap}>
              <Text style={styles.tag}>{item.childId}</Text>
              <Text style={styles.tag}>{selectedContextId === item.id ? '当前焦点' : '点按进入'}</Text>
            </View>
          </Pressable>
        ))
      )}
    </>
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
      <View style={styles.cardDark}>
        <Text style={styles.cardTitleLight}>还没有选中创作线</Text>
        <Text style={styles.helperTextLight}>先去创作线列表里选一条，再回来处理当前结果。</Text>
        <Pressable style={styles.primaryButton} onPress={onGoLibrary}><Text style={styles.primaryButtonText}>去选创作线</Text></Pressable>
      </View>
    );
  }

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.eyebrowDark}>当前结果</Text>
        <Text style={styles.cardTitle}>{detail.session.title || '未命名创作'}</Text>
        <Text style={styles.helperText}>{detail.session.summary || '这条创作线已经建立，等待更多内容长出来。'}</Text>
        <View style={styles.rowWrap}>
          <Text style={styles.tag}>{detail.session.childId}</Text>
          <Text style={styles.tag}>{detail.session.status}</Text>
          <Text style={styles.tag}>{formatDateLabel(detail.session.updatedAt)}</Text>
        </View>
        <Text style={styles.metaText}>风格 {detail.session.configJson?.style || 'default'} · 长度 {detail.session.configJson?.length || 'medium'} · 提示词 {detail.session.configJson?.systemPrompt ? 'custom' : 'default'}</Text>
      </View>
      <View style={styles.cardWarm}>
        <Text style={styles.eyebrowDark}>最新生成</Text>
        <Text style={styles.cardTitle}>{latestGenerated?.title || '这条创作线还没有最新作品'}</Text>
        <Text style={styles.helperText}>{latestGenerated?.sparkSummary || latestGenerated?.microStory || '先继续输入一条文字或语音，生成结果就会出现在这里。'}</Text>
        {(latestGenerated?.parentQuestionsJson || []).map((question) => <Text key={question} style={styles.questionText}>{question}</Text>)}
      </View>
      <View style={styles.card}>
        <Text style={styles.eyebrowDark}>消息流</Text>
        <Text style={styles.cardTitle}>最近这一条是怎么长出来的</Text>
        {detail.messages.slice(-6).map((message) => (
          <View key={message.id} style={styles.messageBubble}>
            <View style={styles.messageHeader}>
              <Text style={styles.messageRole}>{getRoleLabel(message.role)}</Text>
              <Text style={styles.messageTime}>{formatDateLabel(message.createdAt)}</Text>
            </View>
            <Text style={styles.messageText}>{getPreviewText(message)}</Text>
          </View>
        ))}
      </View>
      <View style={styles.card}>
        <Text style={styles.eyebrowDark}>下一步</Text>
        <Text style={styles.cardTitle}>继续，或者改这版</Text>
        <View style={styles.tabs}>
          <Pressable style={[styles.tab, composerMode === 'continue' ? styles.tabActive : null]} onPress={() => onChangeComposerMode('continue')}><Text style={[styles.tabText, composerMode === 'continue' ? styles.tabTextActive : null]}>继续这个创作</Text></Pressable>
          <Pressable style={[styles.tab, composerMode === 'adjust' ? styles.tabActive : null]} onPress={() => onChangeComposerMode('adjust')}><Text style={[styles.tabText, composerMode === 'adjust' ? styles.tabTextActive : null]}>调整这次结果</Text></Pressable>
        </View>
        {composerMode === 'continue' ? (
          <>
            <Text style={styles.helperText}>把新的灵感接进当前这条创作线，故事会继续往前长。</Text>
            <TextInput value={continueText} onChangeText={onChangeContinueText} style={[styles.input, styles.textArea]} multiline placeholder="补一句孩子刚刚又想到的话..." />
            <Pressable style={styles.primaryButton} onPress={onContinueText}><Text style={styles.primaryButtonText}>{isSubmittingText ? '续写中...' : '发送文字继续'}</Text></Pressable>
            <Pressable style={[styles.secondaryButton, !canContinueRecording ? styles.buttonDisabled : null]} onPress={canContinueRecording ? onStartContinueRecording : undefined}>
              <Text style={styles.secondaryButtonText}>录音继续这一条</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text style={styles.helperText}>保留当前核心设定，只针对这一版结果提出修改要求，不把它当成新的灵感输入。</Text>
            <TextInput value={adjustText} onChangeText={onChangeAdjustText} style={[styles.input, styles.textArea]} multiline placeholder="例如：不要那么吓人，改得更温柔一点。" />
            <Pressable style={styles.primaryButton} onPress={onAdjustText}><Text style={styles.primaryButtonText}>{isAdjustingText ? '改写中...' : '发送文字调整'}</Text></Pressable>
            <Pressable style={[styles.secondaryButton, !canAdjustRecording ? styles.buttonDisabled : null]} onPress={canAdjustRecording ? onStartAdjustRecording : undefined}>
              <Text style={styles.secondaryButtonText}>录音调整这版结果</Text>
            </Pressable>
          </>
        )}
      </View>
    </>
  );
}

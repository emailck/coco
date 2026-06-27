import { Pressable, Text, TextInput, View } from 'react-native';
import { DEFAULT_BACKEND_URL } from '../lib/mobile-config';
import { formatTime } from '../lib/mobile-format';
import { styles } from '../styles/mobileStyles';
import type { AuthMode, AuthUser, BannerState, PendingAudioRetry, RecordingTarget, WorkspaceScreen } from '../types';

export function Banner({ banner }: { banner: BannerState }) {
  if (!banner) return null;

  const toneStyle =
    banner.tone === 'success'
      ? styles.bannerSuccess
      : banner.tone === 'warning'
        ? styles.bannerWarning
        : banner.tone === 'error'
          ? styles.bannerError
          : styles.bannerInfo;

  return (
    <View style={[styles.banner, toneStyle]}>
      <Text style={styles.bannerText}>{banner.message}</Text>
    </View>
  );
}

export function RecordingPanel({
  isRecording,
  durationMillis,
  isUploadingAudio,
  pendingAudioRetry,
  recordingTarget,
  onPrimaryPress,
}: {
  isRecording: boolean;
  durationMillis: number;
  isUploadingAudio: boolean;
  pendingAudioRetry: PendingAudioRetry | null;
  recordingTarget: RecordingTarget | null;
  onPrimaryPress: () => void;
}) {
  if (!isRecording && !isUploadingAudio && !pendingAudioRetry) return null;

  return (
    <View style={styles.recordingPanel}>
      <Text style={styles.eyebrow}>{isRecording ? '录音中' : isUploadingAudio ? '处理中' : '待重试'}</Text>
      <Text style={styles.panelTitle}>
        {isRecording ? recordingTarget?.title || '正在处理语音输入' : isUploadingAudio ? '正在上传和刷新结果' : '上一次语音还保留着'}
      </Text>
      {isRecording ? <Text style={styles.timer}>{formatTime(durationMillis)}</Text> : null}
      <Text style={styles.helperText}>
        {isRecording
          ? '停下后会立即进入上传和生成链路，不需要再切页面。'
          : isUploadingAudio
            ? '完成后会自动回到对应的结果页。'
            : '修正网络或 backend 地址后，可以直接补发，不需要重新录一遍。'}
      </Text>
      {!isUploadingAudio ? (
        <Pressable style={styles.darkButton} onPress={onPrimaryPress}>
          <Text style={styles.darkButtonText}>{isRecording ? '停止并发送' : '重试这段语音'}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function HeroCard({
  authUser,
  authMode,
  contextsLength,
  hasDetail,
}: {
  authUser: AuthUser | null;
  authMode: AuthMode;
  contextsLength: number;
  hasDetail: boolean;
}) {
  if (!authUser) {
    const isRegister = authMode === 'register';

    return (
      <View style={styles.authHeroCard}>
        <View style={[styles.authHeroBadge, isRegister ? styles.authHeroBadgeRegister : styles.authHeroBadgeLogin]}>
          <Text style={[styles.authHeroBadgeText, isRegister ? styles.authHeroBadgeTextRegister : styles.authHeroBadgeTextLogin]}>
            {isRegister ? '邀请码注册' : '继续创作'}
          </Text>
        </View>
        <Text style={styles.authHeroTitle}>{isRegister ? '开始你的 coco' : '回到 coco'}</Text>
        <Text style={styles.authHeroBody}>
          {isRegister ? '用邀请码创建账户，保存孩子的灵感宇宙。' : '继续记录孩子的灵感与作品。'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.heroCard}>
      <Text style={styles.eyebrow}>coco mobile</Text>
      <Text style={styles.heroTitle}>把移动端操作收束成三个任务：收灵感、选创作线、处理当前结果。</Text>
      <Text style={styles.heroBody}>不再把联调信息、列表和详情堆成一条长页，优先保证单手操作和语音入口的直觉性。</Text>
      <View style={styles.heroStats}>
        <View style={styles.heroStat}><Text style={styles.heroStatLabel}>用户</Text><Text style={styles.heroStatValue}>{authUser.displayName}</Text></View>
        <View style={styles.heroStat}><Text style={styles.heroStatLabel}>创作线</Text><Text style={styles.heroStatValue}>{contextsLength}</Text></View>
        <View style={styles.heroStat}><Text style={styles.heroStatLabel}>当前焦点</Text><Text style={styles.heroStatValue}>{hasDetail ? '结果页' : '收灵感'}</Text></View>
      </View>
    </View>
  );
}

export function ConnectionCard({
  backendUrlDraft,
  onChangeBackendUrlDraft,
  backendUrl,
  isApplyingBackendUrl,
  onApplyBackendUrl,
  variant = 'default',
}: {
  backendUrlDraft: string;
  onChangeBackendUrlDraft: (value: string) => void;
  backendUrl: string;
  isApplyingBackendUrl: boolean;
  onApplyBackendUrl: () => void;
  variant?: 'default' | 'settings';
}) {
  const isSettings = variant === 'settings';

  return (
    <View style={isSettings ? styles.settingsPanel : styles.card}>
      <View style={isSettings ? styles.settingsPanelHeader : styles.cardHeader}>
        <View>
          <Text style={isSettings ? styles.settingsHeroEyebrow : styles.eyebrowDark}>设备连接</Text>
          <Text style={isSettings ? styles.settingsPanelTitle : styles.cardTitle}>真机联调入口</Text>
        </View>
        <Pressable style={isSettings ? styles.settingsPrimaryButton : styles.chipButton} onPress={onApplyBackendUrl}>
          <Text style={isSettings ? styles.settingsPrimaryButtonText : styles.chipButtonText}>{isApplyingBackendUrl ? '保存中...' : '保存地址'}</Text>
        </Pressable>
      </View>
      <Text style={isSettings ? styles.settingsPanelSubtitle : styles.helperText}>真机访问时不要用 `127.0.0.1`。这里应填写手机也能访问到的局域网地址。</Text>
      <TextInput
        value={backendUrlDraft}
        onChangeText={onChangeBackendUrlDraft}
        autoCapitalize="none"
        autoCorrect={false}
        style={isSettings ? styles.settingsInput : styles.input}
        placeholder={DEFAULT_BACKEND_URL}
        placeholderTextColor="#8f8f8f"
      />
      <Text style={isSettings ? styles.settingsPanelSubtitle : styles.metaText}>当前生效地址：{backendUrl}</Text>
    </View>
  );
}

export function AuthForm({
  authMode,
  inviteCodeInput,
  onChangeInviteCodeInput,
  registerAccountInput,
  onChangeRegisterAccountInput,
  registerPasswordInput,
  onChangeRegisterPasswordInput,
  loginAccountInput,
  onChangeLoginAccountInput,
  loginPasswordInput,
  onChangeLoginPasswordInput,
  isAuthenticating,
  onRegister,
  onLogin,
  onSwitchMode,
}: {
  authMode: AuthMode;
  inviteCodeInput: string;
  onChangeInviteCodeInput: (value: string) => void;
  registerAccountInput: string;
  onChangeRegisterAccountInput: (value: string) => void;
  registerPasswordInput: string;
  onChangeRegisterPasswordInput: (value: string) => void;
  loginAccountInput: string;
  onChangeLoginAccountInput: (value: string) => void;
  loginPasswordInput: string;
  onChangeLoginPasswordInput: (value: string) => void;
  isAuthenticating: boolean;
  onRegister: () => void;
  onLogin: () => void;
  onSwitchMode: (mode: AuthMode) => void;
}) {
  if (authMode === 'register') {
    return (
      <View style={styles.authFormCard}>
        <Text style={styles.authFieldLabel}>邀请码</Text>
        <TextInput value={inviteCodeInput} onChangeText={onChangeInviteCodeInput} autoCapitalize="characters" autoCorrect={false} style={styles.input} placeholder="请输入邀请码" placeholderTextColor="#9A9A9A" />
        <Text style={styles.authFieldLabel}>账号</Text>
        <TextInput value={registerAccountInput} onChangeText={onChangeRegisterAccountInput} autoCapitalize="none" autoCorrect={false} style={styles.input} placeholder="请输入账号" placeholderTextColor="#9A9A9A" />
        <Text style={styles.authFieldLabel}>密码</Text>
        <TextInput value={registerPasswordInput} onChangeText={onChangeRegisterPasswordInput} secureTextEntry style={styles.input} placeholder="请输入密码" placeholderTextColor="#9A9A9A" />
        <Pressable style={[styles.authPrimaryButton, styles.authPrimaryButtonRegister]} onPress={onRegister}>
          <Text style={styles.primaryButtonText}>{isAuthenticating ? '创建中...' : '创建账户'}</Text>
        </Pressable>
        <Pressable style={[styles.authSecondaryButton, styles.authSecondaryButtonRegister]} onPress={() => onSwitchMode('login')}>
          <Text style={styles.secondaryButtonText}>回到登录</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.authFormCard}>
      <Text style={styles.authFieldLabel}>账号</Text>
      <TextInput value={loginAccountInput} onChangeText={onChangeLoginAccountInput} autoCapitalize="none" autoCorrect={false} style={styles.input} placeholder="请输入账号" placeholderTextColor="#9A9A9A" />
      <Text style={styles.authFieldLabel}>密码</Text>
      <TextInput value={loginPasswordInput} onChangeText={onChangeLoginPasswordInput} secureTextEntry style={styles.input} placeholder="请输入密码" placeholderTextColor="#9A9A9A" />
      <Pressable style={[styles.authPrimaryButton, styles.authPrimaryButtonLogin]} onPress={onLogin}>
        <Text style={styles.primaryButtonText}>{isAuthenticating ? '进入中...' : '进入 coco'}</Text>
      </Pressable>
      <Pressable style={[styles.authSecondaryButton, styles.authSecondaryButtonLogin]} onPress={() => onSwitchMode('register')}>
        <Text style={styles.secondaryButtonText}>创建账户</Text>
      </Pressable>
    </View>
  );
}

export function WorkspaceTabs({
  workspaceScreen,
  onChange,
}: {
  workspaceScreen: WorkspaceScreen;
  onChange: (screen: WorkspaceScreen) => void;
}) {
  const tabs: Array<{ key: WorkspaceScreen; label: string }> = [
    { key: 'capture', label: '收灵感' },
    { key: 'library', label: '创作线' },
    { key: 'detail', label: '结果' },
    { key: 'settings', label: '设置' },
  ];

  return (
    <View style={styles.tabs}>
      {tabs.map((tab) => (
        <Pressable key={tab.key} style={[styles.tab, workspaceScreen === tab.key ? styles.tabActive : null]} onPress={() => onChange(tab.key)}>
          <Text style={[styles.tabText, workspaceScreen === tab.key ? styles.tabTextActive : null]}>{tab.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

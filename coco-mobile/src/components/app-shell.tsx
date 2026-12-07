import { Pressable, Text, View } from 'react-native';
import { styles } from '../styles/mobileStyles';
import type { AuthUser, ContextSummary, WorkspaceScreen } from '../types';

/** 固定顶栏：菜单 / 标题（回聊天页）/ 详情 / 设置 */
export function AppHeader({
  onOpenDrawer,
  onNavigate,
}: {
  onOpenDrawer: () => void;
  onNavigate: (screen: WorkspaceScreen) => void;
}) {
  return (
    <View style={styles.appHeaderFixed}>
      <Pressable style={styles.headerIconButton} onPress={onOpenDrawer}>
        <View style={styles.menuIconThin}>
          <View style={styles.menuIconThinLine} />
          <View style={styles.menuIconThinLine} />
          <View style={styles.menuIconThinLine} />
        </View>
      </Pressable>
      <Pressable style={styles.headerTitleButton} onPress={() => onNavigate('capture')}>
        <Text style={styles.headerTitle}>coco</Text>
      </Pressable>
      <View style={styles.headerActions}>
        <Pressable style={styles.headerIconButton} onPress={() => onNavigate('detail')}>
          <Text style={styles.headerIconText}>↗</Text>
        </Pressable>
        <Pressable style={styles.headerIconButton} onPress={() => onNavigate('settings')}>
          <Text style={styles.headerIconText}>⋯</Text>
        </Pressable>
      </View>
    </View>
  );
}

function DrawerAction({ icon, label, onPress }: { icon: string; label: string; onPress: () => void }) {
  return (
    <Pressable style={styles.drawerAction} onPress={onPress}>
      <Text style={styles.drawerActionIcon}>{icon}</Text>
      <Text style={styles.drawerActionText}>{label}</Text>
    </Pressable>
  );
}

/**
 * 左侧抽屉。各入口只上报意图，关闭抽屉、清横幅等由调用方统一处理。
 */
export function AppDrawer({
  authUser,
  recentContexts,
  onNewConversation,
  onNavigate,
  onSelectRecent,
  onClose,
}: {
  authUser: AuthUser;
  /** 最近的创作线，第一条高亮 */
  recentContexts: ContextSummary[];
  onNewConversation: () => void;
  onNavigate: (screen: Exclude<WorkspaceScreen, 'capture' | 'detail'>) => void;
  onSelectRecent: (contextId: string) => void;
  onClose: () => void;
}) {
  return (
    <View style={styles.drawerOverlay}>
      <View style={styles.drawerPanel}>
        <Text style={styles.drawerBrand}>coco</Text>
        <DrawerAction icon="✎" label="发起新对话" onPress={onNewConversation} />
        <DrawerAction icon="⌕" label="搜索对话内容" onPress={() => onNavigate('library')} />
        <DrawerAction icon="⌘" label="内容库" onPress={() => onNavigate('library')} />
        <DrawerAction icon="♡" label="我的点心" onPress={() => onNavigate('likes')} />
        <DrawerAction icon="◉" label="家长端" onPress={() => onNavigate('parent')} />
        <Text style={styles.drawerSectionTitle}>笔记本</Text>
        <DrawerAction icon="＋" label="新建笔记本" onPress={onNewConversation} />
        <Text style={styles.drawerSectionTitle}>最近</Text>
        {recentContexts.map((item, index) => (
          <Pressable
            key={item.id}
            style={[styles.drawerRecentItem, index === 0 ? styles.drawerRecentItemActive : null]}
            onPress={() => onSelectRecent(item.id)}
          >
            <Text style={styles.drawerRecentText} numberOfLines={1}>{item.title || '未命名创作'}</Text>
          </Pressable>
        ))}
        <View style={styles.drawerFooter}>
          <View style={styles.drawerAvatar}>
            <Text style={styles.drawerAvatarText}>{(authUser.displayName || 'c').slice(0, 1).toLowerCase()}</Text>
          </View>
          <Text style={styles.drawerUserName} numberOfLines={1}>{authUser.displayName}</Text>
          <Pressable style={styles.drawerGear} onPress={() => onNavigate('settings')}>
            <Text style={styles.drawerGearText}>⚙</Text>
          </Pressable>
        </View>
      </View>
      <Pressable style={styles.drawerScrim} onPress={onClose} />
    </View>
  );
}

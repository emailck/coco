import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormSubmitButton } from '@/components/form-submit-button';
import { GeneratedLikeForm } from '@/components/generated-like-form';
import { HistorySessionPicker } from '@/components/history-session-picker';
import { BackendError, getContextDetail, getCurrentUser, listContexts, type ContextDetail } from '@/lib/backend';

export const dynamic = 'force-dynamic';

function renderCreateError(error?: string) {
  if (!error) return null;

  const message =
    error === 'missing_text'
      ? '请先输入一句孩子刚刚说的话。'
      : error === 'missing_audio'
        ? '请先选择一段语音文件。'
        : error === 'audio_failed'
          ? '语音上传失败，请再试一次。'
          : error === 'append_failed'
            ? '这次续聊失败，请再试一次。'
            : error === 'context_not_found'
              ? '没有找到这条历史会话。'
              : '创建创作失败，请再试一次。';

  return (
    <div className="mx-auto w-full max-w-[760px] rounded-[24px] border border-[#f4d7d7] bg-white px-4 py-3 text-sm text-[#9f3434]">
      {message}
    </div>
  );
}

function RailButton({ href, label, children }: { href: string; label: string; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="flex h-11 w-11 items-center justify-center rounded-full text-[22px] text-[#202020] transition hover:bg-[#f1f1f1]"
    >
      {children}
    </Link>
  );
}

function renderMessageText(message: ContextDetail['messages'][number]) {
  if (message.transcript || message.rawText) {
    return message.transcript || message.rawText;
  }

  if (message.type === 'audio') {
    return '这段语音已经进入会话，但还没有可展示的转写。';
  }

  return '这条消息暂时没有可展示的内容。';
}

type ChatTimelineItem =
  | {
      id: string;
      kind: 'message';
      createdAt: string;
      message: ContextDetail['messages'][number];
    }
  | {
      id: string;
      kind: 'generated';
      createdAt: string;
      generated: ContextDetail['generatedItems'][number];
    };

function buildChatTimeline(context: ContextDetail | null): ChatTimelineItem[] {
  if (!context) return [];

  return [
    ...context.messages.map((message) => ({
      id: `message-${message.id}`,
      kind: 'message' as const,
      createdAt: message.createdAt,
      message,
    })),
    ...context.generatedItems.map((generated) => ({
      id: `generated-${generated.id}`,
      kind: 'generated' as const,
      createdAt: generated.createdAt,
      generated,
    })),
  ].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ contextId?: string; error?: string; notice?: string }>;
}) {
  const params = await searchParams;
  const error = params?.error;
  const notice = params?.notice;
  const activeContextId = params?.contextId?.trim();
  let currentUserName = '';
  let recentContexts: Awaited<ReturnType<typeof listContexts>> = [];
  let activeContext: ContextDetail | null = null;

  try {
    const currentUser = await getCurrentUser();
    currentUserName = currentUser.displayName;
    recentContexts = (await listContexts()).slice(0, 12);
    if (activeContextId) {
      activeContext = await getContextDetail(activeContextId);
    }
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    if (error instanceof BackendError && error.status === 404 && activeContextId) {
      redirect('/?error=context_not_found');
    }
  }

  const latestGenerated = activeContext?.generatedItems[activeContext.generatedItems.length - 1] ?? null;
  const chatTimeline = buildChatTimeline(activeContext);
  const formAction = activeContext ? '/continue-context' : '/create-context';
  const inputPlaceholder = activeContext ? '继续这条会话' : '问问 coco';
  const currentPath = activeContext ? `/?contextId=${encodeURIComponent(activeContext.session.id)}` : '/';

  return (
    <main className="min-h-screen bg-[#fbfbfb] text-[#111111]">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[72px] flex-col items-center border-r border-[#f0f0f0] bg-[#fbfbfb] py-5 md:flex">
        <nav className="flex flex-col items-center gap-3">
          <HistorySessionPicker contexts={recentContexts} />
          <RailButton href="/" label="新对话">＋</RailButton>
          <RailButton href="/admin" label="搜索">⌕</RailButton>
          <RailButton href="/admin" label="内容库">▦</RailButton>
          <RailButton href="/likes" label="我的点心">♡</RailButton>
        </nav>
        <div className="mt-auto flex flex-col items-center gap-3">
          <RailButton href="/settings" label="设置">⚙</RailButton>
          <Link
            href="/settings"
            aria-label="账号设置"
            title={currentUserName || '账号'}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[#8aa0aa] text-lg font-bold text-white"
          >
            {(currentUserName || 'c').slice(0, 1).toUpperCase()}
          </Link>
        </div>
      </aside>

      <header className="fixed inset-x-0 top-0 z-20 flex h-16 items-center justify-between bg-[#fbfbfb] px-4 md:left-[72px] md:px-8">
        <div className="flex items-center gap-2 md:hidden">
          <HistorySessionPicker contexts={recentContexts} />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <Link href="/settings" className="rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)] transition hover:bg-[#f7f7f7] md:hidden">
            设置
          </Link>
          <Link href="/parent" className="rounded-full bg-[#dff2ff] px-5 py-2.5 text-sm font-medium text-[#111111] transition hover:bg-[#cfeaff]">
            家长端
          </Link>
          <Link href="/settings" aria-label="更多" className="hidden h-11 w-11 items-center justify-center rounded-full text-3xl text-[#202020] transition hover:bg-[#f1f1f1] md:flex">
            ⋮
          </Link>
        </div>
      </header>

      <section className="flex min-h-screen flex-col md:pl-[72px]">
        <div className="mx-auto flex w-full max-w-[860px] flex-1 flex-col px-5 pb-36 pt-24 md:pb-40 md:pt-28">
          <div className={activeContext ? 'flex flex-1 flex-col justify-end gap-6' : 'flex flex-1 flex-col justify-center gap-10'}>
            {activeContext ? (
              <>
                <div className="mb-2">
                  <div className="text-sm font-semibold text-[#8f8f8f]">正在继续</div>
                  <h1 className="mt-2 text-[28px] font-bold tracking-[-0.04em] text-[#111111]">
                    {activeContext.session.title || '未命名创作'}
                  </h1>
                  {notice === 'message_added' ? (
                    <div className="mt-4 inline-flex rounded-full bg-[#eff9ff] px-4 py-2 text-sm text-[#555555]">
                      已接上这条历史会话。
                    </div>
                  ) : null}
                  {notice === 'command_updated' ? (
                    <div className="mt-4 inline-flex rounded-full bg-[#eff9ff] px-4 py-2 text-sm text-[#555555]">
                      已更新这条会话的生成设置，下一句会按新设置继续。
                    </div>
                  ) : null}
                </div>

                <div className="space-y-6">
                  {chatTimeline.map((item) => (
                    item.kind === 'message' ? (
                      <div key={item.id} className={item.message.role === 'child' ? 'flex justify-end' : 'flex justify-start'}>
                        <div
                          className={`max-w-[78%] rounded-[28px] px-6 py-4 text-[18px] leading-8 ${
                            item.message.role === 'child'
                              ? 'bg-[#f1f1f1] text-[#202020]'
                              : 'bg-white text-[#202020] shadow-[0_6px_20px_rgba(0,0,0,0.04)]'
                          }`}
                        >
                          {renderMessageText(item.message)}
                        </div>
                      </div>
                    ) : (
                      <div key={item.id} className="space-y-4">
                        <div className="text-[19px] font-semibold leading-8 text-[#202020]">coco</div>
                        <div className="rounded-[28px] bg-white px-6 py-5 text-[18px] leading-8 text-[#202020] shadow-[0_6px_20px_rgba(0,0,0,0.04)]">
                          <div className="font-semibold">{item.generated.title || activeContext.session.title}</div>
                          {item.generated.microStory ? (
                            <p className="mt-3 whitespace-pre-wrap">{item.generated.microStory}</p>
                          ) : (
                            <p className="mt-3">{item.generated.sparkSummary}</p>
                          )}
                          <div className="mt-4 flex flex-wrap gap-2">
                            <GeneratedLikeForm item={item.generated} returnTo={currentPath} compact />
                          </div>
                        </div>
                      </div>
                    )
                  ))}

                  {latestGenerated ? (
                    <Link
                      href={`/result/${activeContext.session.id}`}
                      className="inline-flex rounded-full bg-[#f7f7f7] px-4 py-2 text-sm font-medium text-[#555555] transition hover:bg-[#f1f1f1]"
                    >
                      查看详情
                    </Link>
                  ) : null}
                </div>
              </>
            ) : (
              <>
                <div className="flex justify-end">
                  <div className="max-w-[72%] rounded-[28px] bg-[#f1f1f1] px-7 py-5 text-[20px] leading-8 text-[#202020]">
                    你好，今天想记录什么？
                  </div>
                </div>
                <div className="space-y-5">
                  <div className="text-[19px] font-semibold leading-8 text-[#202020]">coco</div>
                  <p className="max-w-[680px] text-[20px] leading-9 text-[#202020]">
                    可以直接发一句孩子刚刚说的话。我会把它变成一条新的创作线，并在后面继续接住新的灵感。
                  </p>
                </div>
              </>
            )}
              </div>
        </div>
      </section>

      <div className="fixed inset-x-0 bottom-0 z-20 bg-gradient-to-t from-[#fbfbfb] via-[#fbfbfb] to-[#fbfbfb]/0 px-5 pb-8 pt-10 md:left-[72px]">
        <form method="POST" action={formAction} className="mx-auto w-full max-w-[760px] space-y-3">
          {renderCreateError(error)}
          <input type="hidden" name="childName" value="可可" />
          {activeContext ? <input type="hidden" name="contextId" value={activeContext.session.id} /> : null}
          <div className="flex min-h-[76px] items-center gap-3 rounded-[38px] border border-[#ededed] bg-white px-4 py-2 shadow-[0_6px_20px_rgba(0,0,0,0.10)]">
            <button type="button" aria-label="添加" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-4xl font-light text-[#202020] hover:bg-[#f7f7f7]">
              +
            </button>
            <textarea
              name="text"
              rows={1}
              className="max-h-32 min-h-[44px] flex-1 resize-none border-0 bg-transparent px-1 py-2 text-[20px] leading-7 text-[#202020] outline-none placeholder:text-[#8f8f8f]"
              placeholder={inputPlaceholder}
            />
            <span className="hidden rounded-full px-3 py-2 text-sm font-medium text-[#202020] sm:inline-flex">故事</span>
            <FormSubmitButton
              type="submit"
              pendingLabel="…"
              aria-label="发送"
              className="flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-full bg-[#dff2ff] text-3xl font-light text-[#111111] transition hover:bg-[#cfeaff] disabled:cursor-not-allowed disabled:opacity-60"
            >
              ↑
            </FormSubmitButton>
          </div>
          <p className="text-center text-xs text-[#8f8f8f]">coco 可能会出错，请和孩子一起判断内容是否合适。</p>
        </form>
      </div>
    </main>
  );
}

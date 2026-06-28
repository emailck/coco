import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BackendError, getContextDetail } from '@/lib/backend';
import { FormSubmitButton } from '@/components/form-submit-button';
import { GeneratedLikeForm } from '@/components/generated-like-form';
import { AudioCaptureInput } from '@/components/audio-capture-input';
import { FormStatusNote } from '@/components/form-status-note';
import { ResultAdjustModal } from '@/components/result-adjust-modal';
import { addToUniverseAction, continueContextAction } from './actions';

type PageProps = {
  params: Promise<{ id: string }>;
  searchParams?: Promise<{
    notice?: string;
    error?: string;
    assetType?: string;
    transcriptionStatus?: string;
    transcriptionProvider?: string;
    storyStatus?: string;
    storyProvider?: string;
  }>;
};

export const dynamic = 'force-dynamic';

async function fetchContext(id: string) {
  return getContextDetail(id);
}

export default async function ContextResultPage({ params, searchParams }: PageProps) {
  const { id } = await params;
  const query = await searchParams;
  let data = null;

  try {
    data = await fetchContext(id);
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }

    if (error instanceof BackendError && error.status === 404) {
      notFound();
    }

    return (
      <main className="min-h-screen bg-[#fbfbfb] px-6 py-10 text-[#111111]">
        <div className="mx-auto max-w-3xl rounded-[28px] border border-[#ededed] bg-white p-8 text-sm leading-7 text-[#666666]">
          暂时无法读取这条创作线。请确认独立 backend 已启动，并检查 `COCO_BACKEND_URL` 是否指向正确地址。
        </div>
      </main>
    );
  }

  const generated = data.generatedItems[0];
  const submitContinue = continueContextAction.bind(null, id);
  const submitUniverse = addToUniverseAction.bind(null, id);
  const notice = query?.notice;
  const error = query?.error;
  const assetType = query?.assetType;
  const transcriptionStatus = query?.transcriptionStatus;
  const transcriptionProvider = query?.transcriptionProvider;
  const storyStatus = query?.storyStatus;
  const storyProvider = query?.storyProvider;

  if (!data.session) {
    notFound();
  }

  const latestMessage = data.messages[data.messages.length - 1];
  const latestGenerated = generated ?? null;
  const resultPath = `/result/${encodeURIComponent(id)}`;

  function audioNoticeLine() {
    if (transcriptionStatus === 'success') {
      return `这次语音已经转成文字${transcriptionProvider ? `（${transcriptionProvider}）` : ''}。`;
    }

    if (transcriptionStatus === 'unavailable') {
      return '这次语音已经入链，但还没有拿到可用 transcript。';
    }

    return '最近一条语音已经进入创作线。';
  }

  function storyNoticeLine() {
    if (storyStatus === 'generated') {
      return `新的故事结果已经生成${storyProvider ? `（${storyProvider}）` : ''}。`;
    }

    if (storyStatus === 'skipped') {
      return '这次还没有生成新的故事结果，可以继续补文字或再传一段语音。';
    }

    return '这条创作线会继续等待下一次输入。';
  }

  function renderMessageText() {
    if (!latestMessage) {
      return '还没有消息。';
    }

    if (latestMessage.transcript || latestMessage.rawText) {
      return latestMessage.transcript || latestMessage.rawText;
    }

    if (latestMessage.type === 'audio') {
      return '这段语音已经入链，但这次还没有转写出可用文字。';
    }

    return '这条消息还没有可展示的内容。';
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-6 py-10 text-[#111111]">
      <div className="mx-auto max-w-5xl space-y-6">
        <Link href="/" className="inline-block rounded-full bg-white/80 px-4 py-2 text-sm text-[#555555] shadow-sm hover:text-[#111111]">← 返回创作入口</Link>

        {notice === 'message_added' ? (
          <section className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4 text-sm text-[#555555]">
            这条创作线已经继续往前长了一步，最新结果已刷新。
          </section>
        ) : null}
        {notice === 'command_updated' ? (
          <section className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4 text-sm text-[#555555]">
            这条创作线的生成设置已经更新，下一条灵感会按新的指令继续生成。
          </section>
        ) : null}
        {notice === 'universe_added' ? (
          <section className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4 text-sm text-[#555555]">
            <div className="font-medium text-[#111111]">
              这次结果已经沉淀进孩子的宇宙{assetType ? `，资产类型是 ${assetType}` : ''}。
            </div>
            <div className="mt-2">
              <Link href={`/universe/${encodeURIComponent(data.session.childId)}`} className="font-medium text-[#555555] underline underline-offset-4 hover:text-[#111111]">
                去看看这个孩子的宇宙 →
              </Link>
            </div>
          </section>
        ) : null}
        {notice === 'audio_added' ? (
          <section className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4 text-sm leading-7 text-[#555555]">
            <div className="font-medium text-[#111111]">这段语音已经进入创作线。</div>
            <div>{audioNoticeLine()}</div>
            <div>{storyNoticeLine()}</div>
          </section>
        ) : null}
        {notice === 'audio_adjusted' ? (
          <section className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4 text-sm leading-7 text-[#555555]">
            <div className="font-medium">这段语音被当成“调整要求”来处理。</div>
            <div>{audioNoticeLine()}</div>
            <div>{storyNoticeLine()}</div>
          </section>
        ) : null}
        {notice === 'result_adjusted' ? (
          <section className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4 text-sm leading-7 text-[#555555]">
            这次结果已经按照新的要求重写了一版。原来的创作线还在，但当前展示的是更新后的版本。
          </section>
        ) : null}
        {error === 'missing_message' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            先补一句孩子刚刚又说的话，再继续这条创作线。
          </section>
        ) : null}
        {error === 'missing_audio' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            先选择一段语音文件，再继续这条创作线。
          </section>
        ) : null}
        {error === 'append_failed' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            这次续写没有成功，独立 backend 暂时没有返回新的生成结果。
          </section>
        ) : null}
        {error === 'audio_failed' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            这次语音上传没有成功。你可以直接重新录一段，或者改用音频文件上传后再试。
          </section>
        ) : null}
        {error === 'missing_adjustment' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            先选一种你想怎么改，或者说一句你想怎么改，再提交这次调整。
          </section>
        ) : null}
        {error === 'adjust_failed' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            这次结果调整没有成功。你可以换一个推荐按钮，或者再说清楚一点你想怎么改。
          </section>
        ) : null}
        {error === 'universe_failed' ? (
          <section className="rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-4 text-sm text-[#9f3434]">
            宇宙沉淀失败。请确认当前创作线已经有可用的生成结果。
          </section>
        ) : null}

        <section className="rounded-[28px] bg-white p-8 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-xs tracking-[0.18em] text-[#8f8f8f] uppercase">当前创作线</div>
          <h1 className="mt-3 text-3xl font-semibold">{data.session.title}</h1>
          <p className="mt-4 text-sm leading-7 text-[#666666]">{data.session.summary}</p>
          <div className="mt-4">
            <Link
              href={`/universe/${encodeURIComponent(data.session.childId)}`}
              className="inline-flex rounded-full border border-[#dff2ff] bg-[#eff9ff] px-4 py-2 text-sm text-[#555555] transition hover:bg-[#dff2ff]"
            >
              查看 {data.session.childId} 的宇宙
            </Link>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="rounded-full bg-[#fbfbfb] px-3 py-1 text-xs text-[#555555]">
              风格：{data.session.configJson?.style || 'default'}
            </span>
            <span className="rounded-full bg-[#fbfbfb] px-3 py-1 text-xs text-[#555555]">
              长度：{data.session.configJson?.length || 'medium'}
            </span>
            <span className="rounded-full bg-[#fbfbfb] px-3 py-1 text-xs text-[#555555]">
              提示词：{data.session.configJson?.systemPrompt ? 'custom' : 'default'}
            </span>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
            <h2 className="text-lg font-semibold">创作消息流</h2>
            <div className="mt-4 space-y-3">
              {data.messages.map((message) => (
                <div
                  key={message.id}
                  className={`rounded-2xl px-4 py-3 text-sm leading-7 ${
                    message.role === 'child' ? 'bg-[#eff9ff] text-[#202020]' : 'bg-[#fbfbfb] text-[#666666]'
                  }`}
                >
                  <div className="mb-1 text-[11px] uppercase tracking-[0.14em] text-[#8f8f8f]">{message.role}</div>
                  <div>
                    {message.transcript || message.rawText || (message.type === 'audio' ? '已上传语音，暂未转写出文字。' : '暂无内容')}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            {latestGenerated ? (
              <>
                <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
                  <h2 className="text-lg font-semibold">当前生成结果</h2>
                  <p className="mt-3 text-sm leading-7 text-[#555555]">{latestGenerated.sparkSummary}</p>
                  <ul className="mt-4 space-y-2 text-sm leading-7 text-[#555555]">
                    <li><strong>类型：</strong>{latestGenerated.seedCardJson?.genre || '未指定'}</li>
                    <li><strong>主角方向：</strong>{latestGenerated.seedCardJson?.protagonist || '未指定'}</li>
                    <li><strong>冲突方向：</strong>{latestGenerated.seedCardJson?.conflict || '未指定'}</li>
                    <li><strong>下一步：</strong>{latestGenerated.seedCardJson?.nextStep || '未指定'}</li>
                  </ul>
                </div>

                <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
                  <h2 className="text-lg font-semibold">今天长出来的小作品</h2>
                  <p className="mt-3 text-sm leading-8 text-[#555555]">{latestGenerated.microStory}</p>
                  <div className="mt-4">
                    <GeneratedLikeForm item={latestGenerated} returnTo={resultPath} />
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-[28px] border border-[#ededed] bg-white p-6 text-sm leading-7 text-[#666666] shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
                <h2 className="text-lg font-semibold text-[#111111]">这条创作线还没有拿到生成结果</h2>
                <p className="mt-3">
                  最近一条消息已经入链：{renderMessageText()}
                </p>
                <p className="mt-3">
                  你可以继续补一句文字，或者再传一段语音，让这条创作线继续往前长。
                </p>
              </div>
            )}

            <div className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
              <h2 className="text-lg font-semibold">今晚可以这样继续聊</h2>
              {latestGenerated ? (
                <ul className="mt-4 space-y-2 text-sm leading-7 text-[#555555]">
                  {(latestGenerated.parentQuestionsJson || []).map((question) => (
                    <li key={question}>• {question}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-4 text-sm leading-7 text-[#666666]">
                  先让这条创作线拿到一版新的生成结果，再继续看今晚可以怎样往下聊。
                </p>
              )}

              <form action={submitContinue} className="mt-6 space-y-3 rounded-3xl border border-[#ededed] bg-[#f7f7f7] p-4">
                <label className="block text-xs uppercase tracking-[0.16em] text-[#8f8f8f]">
                  补一句孩子刚刚又说的话
                </label>
                <textarea
                  name="text"
                  required
                  className="min-h-28 w-full resize-none rounded-2xl border border-[#ededed] bg-white px-4 py-3 text-sm outline-none focus:border-[#dff2ff]"
                  placeholder="例如：它其实是在等一个能听懂它的人。"
                />
                <div className="flex justify-end">
                  <FormSubmitButton
                    type="submit"
                    pendingLabel="继续生成中..."
                    className="rounded-full border border-[#ededed] bg-white px-5 py-2.5 text-sm text-[#555555] transition hover:border-[#dff2ff] hover:text-[#555555] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    继续这个创作
                  </FormSubmitButton>
                </div>
              </form>

              <form method="POST" action="/upload-audio" encType="multipart/form-data" className="mt-4 space-y-3 rounded-3xl border border-[#ededed] bg-[#f7f7f7] p-4">
                <input type="hidden" name="contextId" value={id} />
                <input type="hidden" name="childName" value={data.session.childId} />
                <input type="hidden" name="intent" value="continue" />
                <label className="block text-xs uppercase tracking-[0.16em] text-[#8f8f8f]">
                  或继续上传一段语音
                </label>
                <AudioCaptureInput name="audio" required />
                <FormStatusNote
                  pendingText="这段语音正在上传并进入当前创作线。后端会先尝试转写，再决定要不要立即生成新的结果。"
                  idleText="如果这次语音没有转出可用文字，创作线也不会丢；你可以继续重录，或者改用文字续写。"
                />
                <div className="flex justify-end">
                  <FormSubmitButton
                    type="submit"
                    pendingLabel="语音上传中..."
                    className="rounded-full border border-[#dff2ff] bg-[#eff9ff] px-5 py-2.5 text-sm text-[#555555] transition hover:bg-[#dff2ff] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    用语音继续这个创作
                  </FormSubmitButton>
                </div>
              </form>

              {latestGenerated ? (
                <div className="mt-4">
                  <ResultAdjustModal contextId={id} childName={data.session.childId} />
                </div>
              ) : null}
            </div>

            {latestGenerated ? (
              <div className="rounded-[28px] border border-white/70 bg-[#eff9ff]/70 p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
                <h2 className="text-lg font-semibold">宇宙沉淀提示</h2>
                <p className="mt-3 text-sm leading-7 text-[#555555]">
                  这次输入更像是在长出一个 <strong>{latestGenerated.universeHintsJson?.likelyAssetType || 'story'}</strong> 资产。
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {(latestGenerated.universeHintsJson?.possibleTags || []).map((tag) => (
                    <span key={tag} className="rounded-full bg-white px-3 py-1 text-xs text-[#555555] shadow-sm">
                      {tag}
                    </span>
                  ))}
                </div>

                <div className="mt-6 flex flex-wrap gap-3">
                  <form action={submitUniverse}>
                    <FormSubmitButton
                      type="submit"
                      pendingLabel="沉淀中..."
                      className="rounded-full bg-[#dff2ff] px-5 py-2.5 text-sm font-medium text-[#111111] transition hover:bg-[#cfeaff] disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      加入我的宇宙
                    </FormSubmitButton>
                  </form>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>
    </main>
  );
}


import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FormSubmitButton } from '@/components/form-submit-button';
import { AudioCaptureInput } from '@/components/audio-capture-input';
import { FormStatusNote } from '@/components/form-status-note';
import { BackendError, getCurrentUser, listContexts, type ContextSummary } from '@/lib/backend';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const error = params?.error;
  let contexts: ContextSummary[] = [];
  let loadError = false;
  let currentUserName = '';

  try {
    const currentUser = await getCurrentUser();
    currentUserName = currentUser.displayName;
    contexts = await listContexts();
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    loadError = true;
  }

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fffdf8_0%,#f8f6ff_100%)] text-zinc-900">
      <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-6 py-10">
        <header className="mb-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm tracking-[0.2em] text-violet-500 uppercase">coco</div>
            <h1 className="mt-2 text-3xl font-semibold">每个点子，都是一条会长大的创作线</h1>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-zinc-600">
              先做极简版：像发消息一样输入孩子的灵感，后台创建一个创作上下文，并生成今天的小作品。
            </p>
            {currentUserName ? (
              <p className="mt-2 text-sm text-zinc-500">当前登录：{currentUserName}</p>
            ) : null}
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href="/admin"
              className="w-full rounded-full border border-zinc-200 bg-white px-4 py-2 text-center text-sm text-zinc-700 shadow-sm transition hover:border-violet-300 hover:text-violet-700 sm:w-auto"
            >
              查看后台
            </Link>
            <form method="POST" action="/logout">
              <button
                type="submit"
                className="w-full rounded-full border border-zinc-200 bg-zinc-50 px-4 py-2 text-center text-sm text-zinc-600 transition hover:border-zinc-300 hover:bg-white sm:w-auto"
              >
                退出登录
              </button>
            </form>
          </div>
        </header>

        <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_10px_40px_rgba(120,96,255,0.08)] backdrop-blur">
            <div className="mb-5">
              <div className="text-xs tracking-[0.18em] text-zinc-400 uppercase">开启一个创作</div>
              <h2 className="mt-2 text-xl font-semibold">发一句孩子刚刚说的话</h2>
              <p className="mt-2 text-sm leading-7 text-zinc-600">
                第一条消息会创建一个新的创作上下文，后面所有补充都会继续挂在这条创作线下面。
              </p>
            </div>

            <div className="rounded-3xl border border-zinc-200 bg-zinc-50 p-4">
              <form method="POST" action="/create-context" encType="multipart/form-data" className="space-y-5">
                <label className="mb-2 block text-xs tracking-[0.16em] text-zinc-400 uppercase">孩子名字</label>
                <input
                  name="childName"
                  defaultValue="可可"
                  className="mb-4 w-full rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm outline-none focus:border-violet-400"
                />

                <label className="mb-2 block text-xs tracking-[0.16em] text-zinc-400 uppercase">新建创作</label>
                <textarea
                  name="text"
                  className="min-h-32 w-full resize-none rounded-2xl border border-zinc-200 bg-white px-4 py-3 text-sm outline-none focus:border-violet-400"
                  placeholder="例如：我觉得操场下面住着一只龙。"
                />

                <label className="mb-2 block text-xs tracking-[0.16em] text-zinc-400 uppercase">或上传一段语音</label>
                <AudioCaptureInput name="audio" />

                <FormStatusNote
                  pendingText="正在把这次输入送进独立 backend。语音会先入链，再判断能不能转写和生成。"
                  idleText="文字和语音都走同一条创作主链。直接录音不可用时，继续用文件上传即可。"
                />

                {error ? (
                  <div className="mt-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-600">
                    {error === 'missing_text'
                      ? '请先输入一句孩子刚刚说的话。'
                      : error === 'missing_audio'
                        ? '请先选择一段语音文件。'
                        : error === 'audio_failed'
                          ? '语音上传失败，请确认独立 backend 可用后再试，或重新录一段再提交。'
                          : '创建创作失败，请再试一次。'}
                  </div>
                ) : null}

                <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                  <FormSubmitButton
                    type="submit"
                    formAction="/upload-audio"
                    pendingLabel="语音上传中..."
                    className="rounded-full border border-violet-200 bg-violet-50 px-4 py-2 text-sm text-violet-700 transition hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    用语音开始这个创作
                  </FormSubmitButton>
                  <FormSubmitButton
                    type="submit"
                    pendingLabel="创建中..."
                    className="rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    开始这个创作
                  </FormSubmitButton>
                </div>
              </form>
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_10px_40px_rgba(120,96,255,0.08)] backdrop-blur">
              <div className="text-xs tracking-[0.18em] text-zinc-400 uppercase">最近创作</div>
              <div className="mt-4 space-y-3">
                {loadError ? (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-700">
                    独立后端暂时不可用，最近创作列表还没有加载出来。
                  </div>
                ) : null}
                {contexts.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-200 bg-zinc-50 px-4 py-6 text-sm text-zinc-500">
                    还没有创作线。从第一句话开始。
                  </div>
                ) : (
                  contexts.map((item) => (
                    <Link
                      href={`/result/${item.id}`}
                      key={item.id}
                      className="block rounded-2xl border border-zinc-100 bg-zinc-50 px-4 py-4 text-sm text-zinc-700 transition hover:border-violet-200 hover:bg-white"
                    >
                      <div className="font-medium text-zinc-900">{item.title || '未命名创作'}</div>
                      <div className="mt-2 text-[11px] uppercase tracking-[0.14em] text-zinc-400">{item.childId}</div>
                    </Link>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-[28px] border border-white/70 bg-zinc-950 p-6 text-white shadow-[0_12px_40px_rgba(24,24,27,0.18)]">
              <div className="text-xs tracking-[0.18em] text-violet-300 uppercase">第一版已接通</div>
              <ul className="mt-4 space-y-2 text-sm leading-7 text-zinc-100">
                <li>• 文字输入创建创作上下文</li>
                <li>• 语音文件上传创建创作上下文</li>
                <li>• 浏览器直接录音创建创作上下文</li>
                <li>• 数据统一写入独立 backend</li>
                <li>• 后台页读取真实上下文列表</li>
                <li>• 结果页读取独立后端的真实数据</li>
              </ul>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

import Link from 'next/link';
import { redirect } from 'next/navigation';
import { GeneratedLikeForm } from '@/components/generated-like-form';
import { BackendError, listLikedGeneratedItems } from '@/lib/backend';

export const dynamic = 'force-dynamic';

function formatDate(value?: string) {
  if (!value) return '';

  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return '';
  }
}

export default async function LikesPage() {
  let likes: Awaited<ReturnType<typeof listLikedGeneratedItems>> = [];

  try {
    likes = await listLikedGeneratedItems();
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    throw error;
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link href="/" className="rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">
            ← 返回
          </Link>
          <Link href="/" className="rounded-full bg-[#dff2ff] px-4 py-2 text-sm text-[#111111]">
            新对话
          </Link>
        </div>

        <section className="rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-sm text-[#8f8f8f]">我的喜欢</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#111111]">点心列表</h1>
          <p className="mt-2 text-sm leading-7 text-[#666666]">AI 输出故事下面点过心的内容，会按最近点心时间收在这里。</p>
        </section>

        <section className="mt-5 space-y-4">
          {likes.length ? likes.map((item) => (
            <article key={item.id} className="rounded-[28px] bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-[#8f8f8f]">{formatDate(item.likedAt)} · {item.childId}</div>
                  <h2 className="mt-2 text-[22px] font-semibold leading-8 text-[#111111]">{item.title || item.contextTitle || '未命名作品'}</h2>
                </div>
                <GeneratedLikeForm item={item} liked returnTo="/likes" compact />
              </div>
              <p className="mt-3 whitespace-pre-wrap text-sm leading-7 text-[#555555]">{item.microStory || item.summary || '还没有作品正文。'}</p>
              {item.parentQuestions.length ? (
                <div className="mt-4 space-y-1 text-sm leading-7 text-[#777777]">
                  {item.parentQuestions.slice(0, 2).map((question) => <p key={question}>• {question}</p>)}
                </div>
              ) : null}
              <div className="mt-5">
                <Link href={`/result/${item.contextId}`} className="inline-flex rounded-full bg-[#f7f7f7] px-4 py-2 text-sm font-medium text-[#555555] transition hover:bg-[#f1f1f1]">
                  查看原创作线
                </Link>
              </div>
            </article>
          )) : (
            <div className="rounded-[28px] bg-white px-5 py-8 text-sm leading-7 text-[#777777] shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
              还没有点心。回到首页，在 AI 输出的故事下面点击“♡ 点心”，喜欢的段落就会出现在这里。
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

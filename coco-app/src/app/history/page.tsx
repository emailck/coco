import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, listContexts } from '@/lib/backend';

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

export default async function HistoryPage() {
  let contexts: Awaited<ReturnType<typeof listContexts>> = [];

  try {
    contexts = await listContexts();
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    throw error;
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-5 flex items-center justify-between gap-3">
          <Link href="/" className="rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">
            ← 返回
          </Link>
          <Link href="/" className="rounded-full bg-[#dff2ff] px-4 py-2 text-sm text-[#111111]">
            新对话
          </Link>
        </div>

        <section className="rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-sm text-[#8f8f8f]">历史会话</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#111111]">选择一条创作线</h1>
          <p className="mt-2 text-sm leading-7 text-[#666666]">手机上点击左上角会直接来到这里，不再依赖弹窗。</p>
        </section>

        <section className="mt-5 overflow-hidden rounded-[28px] bg-white shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          {contexts.length ? contexts.map((session, index) => {
            const updatedAt = formatDate(session.updatedAt);
            return (
              <Link
                key={session.id}
                href={`/?contextId=${encodeURIComponent(session.id)}`}
                className={`flex items-center gap-4 px-5 py-4 transition hover:bg-[#f7f7f7] ${index ? 'border-t border-[#ededed]' : ''}`}
              >
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[17px] font-medium leading-6 text-[#111111]">
                    {session.title || '未命名创作'}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-[#8f8f8f]">
                    <span>{session.childId}</span>
                    {updatedAt ? <span>{updatedAt}</span> : null}
                  </div>
                  {session.summary ? <p className="mt-2 line-clamp-2 text-sm leading-6 text-[#666666]">{session.summary}</p> : null}
                </div>
                <span className="text-2xl text-[#8f8f8f]">›</span>
              </Link>
            );
          }) : (
            <div className="px-5 py-8 text-sm leading-7 text-[#777777]">
              还没有历史会话。先回到首页输入一句孩子刚刚说的话，就会生成新的创作线。
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

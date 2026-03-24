import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getCurrentUser, listContexts, type ContextSummary } from '@/lib/backend';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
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
    <main className="min-h-screen bg-zinc-100 px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs tracking-[0.18em] text-zinc-400 uppercase">后台</div>
            <h1 className="mt-2 text-3xl font-semibold">创作上下文与素材库</h1>
            <p className="mt-2 text-sm text-zinc-600">现在后台读取的是独立 backend 里的真实上下文数据。</p>
            {currentUserName ? <p className="mt-1 text-sm text-zinc-500">当前登录：{currentUserName}</p> : null}
          </div>
          <Link href="/" className="text-sm text-violet-600 hover:text-violet-800">返回前台</Link>
        </div>

        {loadError ? (
          <section className="rounded-[24px] border border-amber-200 bg-amber-50 px-6 py-5 text-sm text-amber-700">
            还没连上独立后端。请先启动 backend，或检查 `COCO_BACKEND_URL` 是否正确。
          </section>
        ) : null}

        <section className="overflow-hidden rounded-[24px] border border-zinc-200 bg-white shadow-sm">
          <div className="grid grid-cols-4 gap-4 border-b border-zinc-100 px-6 py-4 text-xs font-medium uppercase tracking-[0.16em] text-zinc-400">
            <div>上下文标题</div>
            <div>孩子</div>
            <div>最后更新时间</div>
            <div>查看</div>
          </div>

          {contexts.length === 0 ? (
            <div className="px-6 py-8 text-sm text-zinc-500">还没有创作数据。</div>
          ) : (
            contexts.map((item) => (
              <div key={item.id} className="grid grid-cols-4 gap-4 border-b border-zinc-100 px-6 py-5 text-sm text-zinc-700 last:border-b-0">
                <div>{item.title || '未命名创作'}</div>
                <div>{item.childId}</div>
                <div>{new Date(item.updatedAt).toLocaleString('zh-CN')}</div>
                <div>
                  <Link href={`/result/${item.id}`} className="text-violet-600 hover:text-violet-800">
                    查看
                  </Link>
                </div>
              </div>
            ))
          )}
        </section>
      </div>
    </main>
  );
}

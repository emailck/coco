import Link from 'next/link';
import { BackButton } from '@/components/back-button';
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
    <main className="min-h-screen bg-[#fbfbfb] px-6 py-10 text-[#111111]">
      <div className="mx-auto max-w-6xl space-y-6">
        <BackButton
          label="返回"
          className="inline-flex min-h-11 items-center rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)] hover:text-[#111111]"
        />

        <div>
          <div>
            <div className="text-xs tracking-[0.18em] text-[#8f8f8f] uppercase">内容库</div>
            <h1 className="mt-2 text-3xl font-semibold">最近对话</h1>
            <p className="mt-2 text-sm text-[#666666]">这里保存孩子最近的创作对话和生成内容。</p>
            {currentUserName ? <p className="mt-1 text-sm text-[#777777]">当前登录：{currentUserName}</p> : null}
          </div>
        </div>

        {loadError ? (
          <section className="rounded-[24px] border border-[#ededed] bg-white px-6 py-5 text-sm text-[#666666]">
            还没连上独立后端。请先启动 backend，或检查 `COCO_BACKEND_URL` 是否正确。
          </section>
        ) : null}

        <section className="overflow-hidden rounded-[24px] border border-[#ededed] bg-white shadow-sm">
          <div className="grid grid-cols-4 gap-4 border-b border-[#ededed] px-6 py-4 text-xs font-medium uppercase tracking-[0.16em] text-[#8f8f8f]">
            <div>上下文标题</div>
            <div>孩子</div>
            <div>最后更新时间</div>
            <div>查看</div>
          </div>

          {contexts.length === 0 ? (
            <div className="px-6 py-8 text-sm text-[#777777]">还没有创作数据。</div>
          ) : (
            contexts.map((item) => (
              <div key={item.id} className="grid grid-cols-4 gap-4 border-b border-[#ededed] px-6 py-5 text-sm text-[#555555] last:border-b-0">
                <div>{item.title || '未命名创作'}</div>
                <div>{item.childId}</div>
                <div>{new Date(item.updatedAt).toLocaleString('zh-CN')}</div>
                <div>
                  <Link href={`/result/${item.id}`} className="text-[#555555] hover:text-[#111111]">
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

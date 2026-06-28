import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { BackendError, getUniverseByChildId, type UniverseAsset } from '@/lib/backend';

type PageProps = {
  params: Promise<{ childId: string }>;
};

export const dynamic = 'force-dynamic';

const GROUPS: Array<{
  key: keyof Awaited<ReturnType<typeof getUniverseByChildId>>['grouped'];
  label: string;
  emptyText: string;
}> = [
  { key: 'character', label: '角色', emptyText: '这个孩子的宇宙里还没有沉淀出角色。' },
  { key: 'creature', label: '生物', emptyText: '这个孩子的宇宙里还没有沉淀出生物。' },
  { key: 'place', label: '地点', emptyText: '这个孩子的宇宙里还没有沉淀出地点。' },
  { key: 'rule', label: '规则', emptyText: '这个孩子的宇宙里还没有沉淀出规则。' },
  { key: 'story', label: '故事', emptyText: '这个孩子的宇宙里还没有沉淀出故事。' },
];

function renderTags(asset: UniverseAsset) {
  const tags = asset.metadataJson?.tags || [];
  if (tags.length === 0) return null;

  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {tags.map((tag) => (
        <span key={tag} className="rounded-full bg-[#eff9ff] px-3 py-1 text-xs text-[#555555]">
          {tag}
        </span>
      ))}
    </div>
  );
}

export default async function UniversePage({ params }: PageProps) {
  const { childId } = await params;

  if (!childId) {
    notFound();
  }

  let data: Awaited<ReturnType<typeof getUniverseByChildId>>;

  try {
    data = await getUniverseByChildId(childId);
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
          暂时无法读取这个孩子的宇宙。请确认独立 backend 已启动，并检查 `COCO_BACKEND_URL` 是否指向正确地址。
        </div>
      </main>
    );
  }

  const totalCount = data.assets.length;

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-6 py-10 text-[#111111]">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex flex-wrap items-center gap-3">
          <Link href="/" className="inline-block rounded-full bg-white/80 px-4 py-2 text-sm text-[#555555] shadow-sm hover:text-[#111111]">
            ← 返回创作入口
          </Link>
        </div>

        <section className="rounded-[28px] bg-white p-8 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-xs tracking-[0.18em] text-[#8f8f8f] uppercase">私人宇宙</div>
          <h1 className="mt-3 text-3xl font-semibold">{childId} 的宇宙</h1>
          <p className="mt-4 max-w-3xl text-sm leading-7 text-[#666666]">
            这里收着从创作线里慢慢沉淀出来的角色、地点、规则和故事。每一条被加入宇宙的结果，都会在这里继续长成孩子自己的世界。
          </p>

          <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-3xl bg-[#f7f7f7] px-4 py-4">
              <div className="text-xs uppercase tracking-[0.16em] text-[#8f8f8f]">总资产</div>
              <div className="mt-2 text-2xl font-semibold text-[#111111]">{totalCount}</div>
            </div>
            {GROUPS.map((group) => (
              <div key={group.key} className="rounded-3xl bg-[#f7f7f7] px-4 py-4">
                <div className="text-xs uppercase tracking-[0.16em] text-[#8f8f8f]">{group.label}</div>
                <div className="mt-2 text-2xl font-semibold text-[#111111]">{data.grouped[group.key].length}</div>
              </div>
            ))}
          </div>
        </section>

        {totalCount === 0 ? (
          <section className="rounded-[28px] border border-dashed border-[#ededed] bg-white/80 p-10 text-center shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
            <h2 className="text-xl font-semibold text-[#111111]">这个宇宙还没有沉淀出资产</h2>
            <p className="mt-3 text-sm leading-7 text-[#666666]">
              先去结果页点一次“加入我的宇宙”，或者继续创作，让这个孩子的世界慢慢长出来。
            </p>
            <div className="mt-5">
              <Link href="/" className="inline-flex rounded-full bg-[#dff2ff] px-5 py-2.5 text-sm font-medium text-[#111111] hover:bg-[#cfeaff]">
                去继续创作
              </Link>
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            {GROUPS.map((group) => {
              const items = data.grouped[group.key];
              return (
                <div key={group.key} className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <div className="text-xs tracking-[0.16em] text-[#8f8f8f] uppercase">{group.label}</div>
                      <h2 className="mt-2 text-xl font-semibold text-[#111111]">{group.label}资产</h2>
                    </div>
                    <div className="rounded-full bg-[#fbfbfb] px-3 py-1 text-xs text-[#666666]">{items.length} 条</div>
                  </div>

                  {items.length === 0 ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-[#ededed] bg-[#f7f7f7] px-4 py-5 text-sm text-[#777777]">
                      {group.emptyText}
                    </div>
                  ) : (
                    <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                      {items.map((asset) => (
                        <article key={asset.id} className="rounded-3xl border border-[#ededed] bg-[#f7f7f7] p-5">
                          <div className="text-[11px] uppercase tracking-[0.16em] text-[#8f8f8f]">{asset.type}</div>
                          <h3 className="mt-2 text-lg font-semibold text-[#111111]">{asset.title}</h3>
                          <p className="mt-3 text-sm leading-7 text-[#666666]">
                            {asset.summary || '这条宇宙资产暂时还没有摘要。'}
                          </p>
                          {renderTags(asset)}
                          <div className="mt-4 text-xs text-[#8f8f8f]">
                            {asset.contextId ? `来源创作线：${asset.contextId}` : '来源创作线未记录'}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}


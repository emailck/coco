import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getParentInsights, type ParentInsightData } from '@/lib/backend';
import { ParentAnalysisPanel } from './parent-analysis-panel';

export const dynamic = 'force-dynamic';

function formatDateLabel(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getMonth() + 1}月${date.getDate()}日 ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function StatCard({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-[24px] border border-[#ededed] bg-white px-5 py-4 shadow-[0_6px_22px_rgba(0,0,0,0.03)]">
      <div className="text-3xl font-semibold tracking-[-0.04em] text-[#111111]">{value}</div>
      <div className="mt-1 text-sm font-medium text-[#777777]">{label}</div>
    </div>
  );
}

export default async function ParentInsightsPage() {
  let data: ParentInsightData | null = null;
  let loadError = false;

  try {
    data = await getParentInsights();
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
    loadError = true;
  }

  if (loadError || !data) {
    return (
      <main className="min-h-screen bg-[#fbfbfb] px-6 py-10 text-[#111111]">
        <div className="mx-auto max-w-3xl rounded-[28px] border border-[#ededed] bg-white p-8 text-sm leading-7 text-[#666666] shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <Link href="/" className="mb-6 inline-block rounded-full bg-[#fbfbfb] px-4 py-2 text-sm text-[#555555] hover:bg-[#f1f1f1]">← 返回首页</Link>
          <h1 className="text-2xl font-semibold text-[#111111]">暂时无法读取家长端</h1>
          <p className="mt-3">请确认独立 backend 已启动，并检查 `COCO_BACKEND_URL` 是否指向正确地址。</p>
        </div>
      </main>
    );
  }

  const childMessages = data.recentMessages.filter((message) => message.role === 'child').slice(0, 10);

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="text-sm font-medium text-[#8f8f8f]">家长端</div>
            <h1 className="mt-1 text-3xl font-semibold tracking-[-0.04em] text-[#111111] sm:text-4xl">了解孩子</h1>
            <p className="mt-2 text-sm leading-7 text-[#666666]">最近创作和兴趣线索</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/" className="rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)] hover:bg-[#f7f7f7]">返回创作入口</Link>
            <Link href="/parent" className="rounded-full bg-[#dff2ff] px-4 py-2 text-sm font-medium text-[#111111] hover:bg-[#cfeaff]">刷新洞察</Link>
          </div>
        </header>

        <section className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-8">
          <div className="text-sm font-medium text-[#8f8f8f]">{data.child.name} 的最近创作</div>
          <p className="mt-3 max-w-4xl text-2xl font-semibold leading-10 tracking-[-0.03em] text-[#111111]">查看最近的会话、作品和问题。</p>
        </section>

        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard value={data.stats.sessionCount} label="会话" />
          <StatCard value={data.stats.creationCount} label="作品" />
          <StatCard value={data.stats.questionCount} label="问题" />
          <StatCard value={data.stats.activeDays} label="活跃天" />
        </section>

        <ParentAnalysisPanel initialAnalysis={data.analysis} />

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
            <div className="px-5 py-4">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-[#111111]">最近会话</h2>
            </div>
            <div className="border-t border-[#ededed]">
              {data.recentSessions.length ? data.recentSessions.map((item) => (
                <Link key={item.id} href={`/result/${item.id}`} className="flex items-center justify-between gap-4 border-b border-[#ededed] px-5 py-4 text-sm transition last:border-b-0 hover:bg-[#f7f7f7]">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#111111]">{item.title || '未命名对话'}</div>
                    <div className="mt-1 line-clamp-2 text-[#666666]">{item.summary || item.latestCreationTitle || '这条会话还在生长。'}</div>
                    <div className="mt-2 text-xs text-[#8f8f8f]">{formatDateLabel(item.updatedAt)} · {item.childId} · {item.messageCount} 条消息</div>
                  </div>
                  <span className="text-xl text-[#8f8f8f]">›</span>
                </Link>
              )) : (
                <div className="px-5 py-6 text-sm text-[#777777]">还没有会话。</div>
              )}
            </div>
          </div>

          <div className="overflow-hidden rounded-[28px] bg-white shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
            <div className="px-5 py-4">
              <h2 className="text-xl font-semibold tracking-[-0.03em] text-[#111111]">孩子最近说了什么</h2>
            </div>
            <div className="border-t border-[#ededed]">
              {childMessages.length ? childMessages.map((message) => (
                <Link key={message.id} href={`/result/${message.contextId}`} className="block border-b border-[#ededed] px-5 py-4 text-sm transition last:border-b-0 hover:bg-[#f7f7f7]">
                  <div className="flex items-center justify-between gap-4">
                    <div className="font-medium text-[#111111]">{message.childId}</div>
                    <div className="text-xs text-[#8f8f8f]">{formatDateLabel(message.createdAt)}</div>
                  </div>
                  <p className="mt-2 line-clamp-3 leading-7 text-[#555555]">{message.text || '暂时没有可读文本。'}</p>
                </Link>
              )) : (
                <div className="px-5 py-6 text-sm text-[#777777]">还没有孩子原话记录。</div>
              )}
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="px-1 text-xl font-semibold tracking-[-0.03em] text-[#111111]">最近作品</h2>
          <div className="grid gap-4 lg:grid-cols-2">
            {data.recentCreations.length ? data.recentCreations.slice(0, 8).map((item) => (
              <Link key={item.id} href={`/result/${item.contextId}`} className="rounded-[28px] bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,0.04)] transition hover:bg-[#f7f7f7]">
                <div className="text-lg font-semibold text-[#111111]">{item.title || '未命名作品'}</div>
                <p className="mt-3 line-clamp-4 text-sm leading-7 text-[#555555]">{item.summary || item.microStory || '还没有作品摘要。'}</p>
                {item.parentQuestions.slice(0, 2).map((question) => (
                  <p key={question} className="mt-3 text-sm leading-7 text-[#777777]">• {question}</p>
                ))}
              </Link>
            )) : (
              <div className="rounded-[28px] bg-white p-6 text-sm text-[#777777] shadow-[0_8px_30px_rgba(0,0,0,0.04)]">还没有生成作品。</div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}


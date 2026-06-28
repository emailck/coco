import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getCurrentUser, getStoryPreferenceSettings } from '@/lib/backend';

export const dynamic = 'force-dynamic';

function SettingsRow({ label, value, href = '#' }: { label: string; value?: string; href?: string }) {
  return (
    <Link href={href} className="flex min-h-[60px] items-center border-b border-[#ededed] px-[18px] py-4 last:border-b-0">
      <span className="text-[17px] font-medium leading-6 text-[#202020]">{label}</span>
      {value ? <span className="ml-auto min-w-0 flex-1 truncate text-right text-[13px] leading-5 text-[#8f8f8f]">{value}</span> : null}
      <span className="ml-2 text-[23px] font-light leading-7 text-[#b8b8b8]">›</span>
    </Link>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="mt-1 h-8 px-[18px] text-[13px] font-medium leading-8 text-[#777777]">{children}</div>;
}

export default async function SettingsPage() {
  let currentUserName = '';
  let account = '';
  let storyStyle = '默认';

  try {
    const currentUser = await getCurrentUser();
    currentUserName = currentUser.displayName;
    account = currentUser.account || '';
    const storyPreference = await getStoryPreferenceSettings();
    storyStyle = storyPreference.storyPreference.style || '默认';
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) {
      redirect('/login');
    }
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] text-[#111111]">
      <div className="mx-auto min-h-screen w-full max-w-3xl pb-8">
        <header className="relative flex min-h-[68px] items-center justify-center px-[18px]">
          <Link href="/" aria-label="返回" className="absolute left-[18px] top-3 flex h-12 w-12 items-center justify-center rounded-full text-[40px] font-light leading-none text-[#111111] hover:bg-[#f1f1f1]">
            ‹
          </Link>
          <h1 className="text-[21px] font-bold leading-7 text-[#111111]">设置</h1>
        </header>

        <div className="mx-[18px] mb-4 flex h-[52px] items-center justify-center gap-2 rounded-full border border-[#ededed] bg-white text-[#8f8f8f] shadow-[0_4px_12px_rgba(0,0,0,0.05)]">
          <span className="text-[23px] font-light leading-7">⌕</span>
          <span className="text-[18px] leading-7">搜索</span>
        </div>

        <SectionTitle>账号</SectionTitle>
        <section className="border-y border-[#ededed] bg-white">
          <SettingsRow label="个人资料" value={currentUserName || '未命名'} href="/settings/profile" />
          <SettingsRow label="账号" value={account || '未设置登录名'} href="/settings/account" />
        </section>

        <SectionTitle>偏好</SectionTitle>
        <section className="border-y border-[#ededed] bg-white">
          <SettingsRow label="故事风格" value={storyStyle} href="/settings/story-style" />
          <SettingsRow label="AI 上游" value="模型与接口" href="/settings/ai-upstream" />
          <SettingsRow label="家长端" value="洞察与回顾" href="/parent" />
          <SettingsRow label="我的点心" value="喜欢的故事段落" href="/likes" />
        </section>

        <SectionTitle>设备</SectionTitle>
        <section className="border-y border-[#ededed] bg-white">
          <SettingsRow label="内容库" value="最近对话" href="/admin" />
        </section>

        <form method="POST" action="/logout" className="mx-[18px] mt-6">
          <button type="submit" className="w-full rounded-full border border-[#ededed] bg-white px-5 py-4 text-[15px] font-bold text-[#555555] shadow-[0_4px_12px_rgba(0,0,0,0.04)] hover:bg-[#f7f7f7]">
            退出登录
          </button>
        </form>
      </div>
    </main>
  );
}

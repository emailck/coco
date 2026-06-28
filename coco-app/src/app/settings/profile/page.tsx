import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getCurrentUser } from '@/lib/backend';

export const dynamic = 'force-dynamic';

export default async function ProfileSettingsPage() {
  let displayName = '';

  try {
    const user = await getCurrentUser();
    displayName = user.displayName;
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) redirect('/login');
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111]">
      <div className="mx-auto max-w-2xl">
        <Link href="/settings" className="inline-flex rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">← 设置</Link>
        <section className="mt-5 rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-sm text-[#8f8f8f]">个人资料</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#111111]">{displayName || '未命名'}</h1>
          <p className="mt-3 text-sm leading-7 text-[#666666]">这里展示当前家长账号的显示名称。后续可以在这里增加头像和昵称编辑。</p>
        </section>
      </div>
    </main>
  );
}

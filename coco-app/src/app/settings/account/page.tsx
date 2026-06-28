import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getCurrentUser } from '@/lib/backend';

export const dynamic = 'force-dynamic';

export default async function AccountSettingsPage() {
  let account = '';

  try {
    const user = await getCurrentUser();
    account = user.account || '';
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) redirect('/login');
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111]">
      <div className="mx-auto max-w-2xl">
        <Link href="/settings" className="inline-flex rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">← 设置</Link>
        <section className="mt-5 rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-sm text-[#8f8f8f]">账号</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#111111]">{account || '未设置登录名'}</h1>
          <p className="mt-3 text-sm leading-7 text-[#666666]">当前用于登录的账号名。请妥善保存账号和密码，手机与电脑都使用同一套登录信息。</p>
        </section>
      </div>
    </main>
  );
}

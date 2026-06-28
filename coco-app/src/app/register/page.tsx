import { RegisterForm } from '@/components/register-form';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; inviteCode?: string; account?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-8 text-[#111111] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-md rounded-[32px] bg-white p-8 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
        <div className="inline-flex rounded-full bg-[#eff9ff] px-3 py-1 text-xs font-medium tracking-[0.08em] text-[#555555]">
          邀请码注册
        </div>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.04em] text-[#111111]">开始你的 coco</h1>
        <p className="mt-3 text-sm leading-6 text-[#666666]">用邀请码创建账户，保存孩子的灵感宇宙。</p>
        <RegisterForm
          initialInviteCode={params?.inviteCode || ''}
          initialAccount={params?.account || ''}
          initialError={params?.error || null}
        />
      </div>
    </main>
  );
}

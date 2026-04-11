import { RegisterForm } from '@/components/register-form';

export const dynamic = 'force-dynamic';

export default async function RegisterPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; inviteCode?: string; account?: string }>;
}) {
  const params = await searchParams;

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fff9f1_0%,#f9f2ff_52%,#eef8ff_100%)] px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-md rounded-[32px] border border-white/70 bg-white/82 p-8 shadow-[0_24px_80px_rgba(135,116,165,0.12)] backdrop-blur">
        <div className="inline-flex rounded-full bg-[#e8f2ff] px-3 py-1 text-xs font-medium tracking-[0.08em] text-[#4f78b9]">
          邀请码注册
        </div>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.04em] text-zinc-800">开始你的 coco</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-500">用邀请码创建账户，保存孩子的灵感宇宙。</p>
        <RegisterForm
          initialInviteCode={params?.inviteCode || ''}
          initialAccount={params?.account || ''}
          initialError={params?.error || null}
        />
      </div>
    </main>
  );
}

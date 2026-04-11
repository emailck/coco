import { LoginForm } from '@/components/login-form';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; registered?: string; account?: string }>;
}) {
  const params = await searchParams;
  const error = params?.error;
  const registered = params?.registered === '1';
  const successMessage = registered ? '账户已创建，现在回到 coco。' : null;

  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fff9f1_0%,#f9f2ff_52%,#eef8ff_100%)] px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-md rounded-[32px] border border-white/70 bg-white/82 p-8 shadow-[0_24px_80px_rgba(135,116,165,0.12)] backdrop-blur">
        <div className="inline-flex rounded-full bg-[#fde7d7] px-3 py-1 text-xs font-medium tracking-[0.08em] text-[#b8693d]">
          继续创作
        </div>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.04em] text-zinc-800">回到 coco</h1>
        <p className="mt-3 text-sm leading-6 text-zinc-500">继续记录孩子的灵感与作品。</p>
        <LoginForm
          initialAccount={params?.account || ''}
          initialError={error || null}
          successMessage={successMessage}
        />
      </div>
    </main>
  );
}

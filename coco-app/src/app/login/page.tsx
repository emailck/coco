import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/login-form';

export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string; registered?: string; account?: string; password?: string; redirectTo?: string }>;
}) {
  const params = await searchParams;
  if (params?.account && params?.password) {
    const target = new URLSearchParams({
      account: params.account,
      password: params.password,
      redirectTo: params.redirectTo || '/',
    });
    redirect(`/auth/login?${target.toString()}`);
  }

  const error = params?.error;
  const registered = params?.registered === '1';
  const successMessage = registered ? '账户已创建，现在回到 coco。' : null;

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-8 text-[#111111] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-md rounded-[32px] bg-white p-8 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
        <div className="inline-flex rounded-full bg-[#eff9ff] px-3 py-1 text-xs font-medium tracking-[0.08em] text-[#555555]">
          继续创作
        </div>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em] text-[#111111]">回到 <span className="ml-1.5">coco</span></h1>
        <p className="mt-3 text-sm leading-6 text-[#666666]">继续记录孩子的灵感与作品。</p>
        <LoginForm
          initialAccount={params?.account || ''}
          initialError={error || null}
          successMessage={successMessage}
        />
      </div>
    </main>
  );
}

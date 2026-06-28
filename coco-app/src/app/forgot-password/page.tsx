import Link from 'next/link';

export default function ForgotPasswordPage() {
  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-8 text-[#111111] sm:px-6 sm:py-10">
      <div className="mx-auto max-w-md rounded-[32px] bg-white p-8 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
        <div className="inline-flex rounded-full bg-[#eff9ff] px-3 py-1 text-xs font-medium tracking-[0.08em] text-[#555555]">
          找回密码
        </div>
        <h1 className="mt-5 text-4xl font-semibold tracking-[-0.035em] text-[#111111]">需要帮助？</h1>
        <p className="mt-3 text-sm leading-7 text-[#666666]">
          当前试用版暂未开放自助重置密码。请联系 coco 管理员或邀请人协助确认账户并重设密码。
        </p>
        <Link
          href="/login"
          className="mt-8 flex w-full items-center justify-center rounded-full bg-[#dff2ff] px-4 py-3.5 text-sm font-bold text-[#111111] transition hover:bg-[#c8e9ff] active:bg-[#bfe4fb]"
        >
          回到登录
        </Link>
      </div>
    </main>
  );
}

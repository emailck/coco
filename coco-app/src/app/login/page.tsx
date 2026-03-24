export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ error?: string }>;
}) {
  const params = await searchParams;
  const error = params?.error;

  return (
    <main className="min-h-screen bg-[radial-gradient(circle_at_top,#fff7d6_0%,#f7f1e8_45%,#efe8ff_100%)] px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-md rounded-[32px] border border-white/80 bg-white/90 p-8 shadow-[0_20px_70px_rgba(82,63,105,0.12)] backdrop-blur">
        <div className="text-xs uppercase tracking-[0.22em] text-amber-600">coco invite login</div>
        <h1 className="mt-3 text-3xl font-semibold">先输入邀请码，再进入孩子的私人宇宙</h1>
        <p className="mt-3 text-sm leading-7 text-zinc-600">
          第一版先用邀请码完成注册和登录。第一次使用时填昵称；之后同一邀请码可以继续登录回到原来的数据。
        </p>

        <form method="POST" action="/auth/invite-login" className="mt-8 space-y-5">
          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.16em] text-zinc-400">邀请码</label>
            <input
              name="inviteCode"
              required
              autoCapitalize="characters"
              className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none focus:border-amber-400"
              placeholder="例如：ABCD2345"
            />
          </div>

          <div>
            <label className="mb-2 block text-xs uppercase tracking-[0.16em] text-zinc-400">昵称（首次使用时填写）</label>
            <input
              name="displayName"
              className="w-full rounded-2xl border border-zinc-200 bg-zinc-50 px-4 py-3 text-sm outline-none focus:border-amber-400"
              placeholder="例如：可可妈妈"
            />
          </div>

          {error ? (
            <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error === 'invite_code_invalid'
                ? '邀请码无效或已停用。'
                : error === 'display_name_required'
                  ? '这是第一次使用该邀请码，请先补一个昵称。'
                  : error === 'backend_unavailable'
                    ? '独立 backend 当前没有连上。先启动 backend，再重新登录。'
                  : '登录失败，请再试一次。'}
            </div>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-full bg-zinc-900 px-4 py-3 text-sm font-medium text-white transition hover:bg-zinc-800"
          >
            进入 coco
          </button>
        </form>
      </div>
    </main>
  );
}

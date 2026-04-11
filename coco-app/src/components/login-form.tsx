'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

function getErrorMessage(error: string | null) {
  if (error === 'account_required') return '请输入账号。';
  if (error === 'password_required') return '请输入密码。';
  if (error === 'invalid_credentials') return '账号或密码不正确。';
  if (error === 'session_expired') return '登录态已过期，请重新登录。';
  if (error === 'backend_unavailable') return '服务暂时不可用，请稍后再试。';
  return null;
}

export function LoginForm({
  initialAccount = '',
  successMessage,
  initialError,
}: {
  initialAccount?: string;
  successMessage?: string | null;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [account, setAccount] = useState(initialAccount);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(initialError ?? null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.set('account', account);
      formData.set('password', password);

      const response = await fetch('/auth/login', {
        method: 'POST',
        body: formData,
        headers: {
          'x-coco-response-type': 'json',
        },
      });

      const payload = (await response.json()) as { error?: string; redirectTo?: string };
      if (!response.ok) {
        setError(payload.error || 'backend_unavailable');
        return;
      }

      router.push(payload.redirectTo || '/');
      router.refresh();
    } catch {
      setError('backend_unavailable');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      {successMessage ? (
        <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/90 px-4 py-3 text-sm text-emerald-700">
          {successMessage}
        </div>
      ) : null}

      {getErrorMessage(error) ? (
        <div className="mt-6 rounded-2xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-700">
          {getErrorMessage(error)}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-10 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-700">账号</label>
          <input
            name="account"
            required
            autoCapitalize="none"
            value={account}
            onChange={(event) => setAccount(event.target.value)}
            className="w-full rounded-2xl border border-[#e5e2dc] bg-[#f5f2ec] px-4 py-3.5 text-sm text-zinc-700 outline-none transition focus:border-[#e08457] focus:bg-white"
            placeholder="请输入账号"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-zinc-700">密码</label>
          <input
            name="password"
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-2xl border border-[#e5e2dc] bg-[#f5f2ec] px-4 py-3.5 text-sm text-zinc-700 outline-none transition focus:border-[#e08457] focus:bg-white"
            placeholder="请输入密码"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-2xl bg-[#e08457] px-4 py-3.5 text-sm font-semibold text-white transition hover:bg-[#d77849] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? '进入中...' : '进入 coco'}
        </button>
      </form>

      <Link
        href="/register"
        className="mt-3 flex w-full items-center justify-center rounded-2xl border border-[#efd6c4] bg-[#fff4ec] px-4 py-3.5 text-sm font-semibold text-zinc-700 transition hover:bg-[#ffefe3]"
      >
        创建账户
      </Link>
    </>
  );
}

'use client';

import { FormEvent, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

function getErrorMessage(error: string | null) {
  if (error === 'invite_code_invalid') return '邀请码无效或已停用。';
  if (error === 'invite_code_already_used') return '这个邀请码已经使用过了。';
  if (error === 'account_required') return '请输入账号。';
  if (error === 'account_invalid') return '账号格式不正确。';
  if (error === 'account_taken') return '这个账号已经被占用。';
  if (error === 'password_required') return '请输入密码。';
  if (error === 'password_too_short') return '密码至少需要 8 位。';
  if (error === 'backend_unavailable') return '服务暂时不可用，请稍后再试。';
  return null;
}

export function RegisterForm({
  initialInviteCode = '',
  initialAccount = '',
  initialError,
}: {
  initialInviteCode?: string;
  initialAccount?: string;
  initialError?: string | null;
}) {
  const router = useRouter();
  const [inviteCode, setInviteCode] = useState(initialInviteCode);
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
      formData.set('inviteCode', inviteCode);
      formData.set('account', account);
      formData.set('password', password);

      const response = await fetch('/auth/register', {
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

      router.push(payload.redirectTo || '/login?registered=1');
      router.refresh();
    } catch {
      setError('backend_unavailable');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <>
      {getErrorMessage(error) ? (
        <div className="mt-6 rounded-[24px] border border-[#f4d7d7] bg-white px-4 py-3 text-sm text-[#9f3434]">
          {getErrorMessage(error)}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-10 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-[#555555]">邀请码</label>
          <input
            name="inviteCode"
            required
            autoCapitalize="characters"
            value={inviteCode}
            onChange={(event) => setInviteCode(event.target.value)}
            className="w-full rounded-full border border-[#ededed] bg-white px-5 py-3.5 text-sm text-[#202020] shadow-[0_4px_18px_rgba(0,0,0,0.03)] outline-none transition focus:border-[#dff2ff]"
            placeholder="请输入邀请码"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-[#555555]">账号</label>
          <input
            name="account"
            required
            autoCapitalize="none"
            value={account}
            onChange={(event) => setAccount(event.target.value)}
            className="w-full rounded-full border border-[#ededed] bg-white px-5 py-3.5 text-sm text-[#202020] shadow-[0_4px_18px_rgba(0,0,0,0.03)] outline-none transition focus:border-[#dff2ff]"
            placeholder="请输入账号"
          />
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-[#555555]">密码</label>
          <input
            name="password"
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full rounded-full border border-[#ededed] bg-white px-5 py-3.5 text-sm text-[#202020] shadow-[0_4px_18px_rgba(0,0,0,0.03)] outline-none transition focus:border-[#dff2ff]"
            placeholder="请输入密码"
          />
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-full bg-[#dff2ff] px-4 py-3.5 text-sm font-semibold text-[#111111] transition hover:bg-[#cfeaff] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? '创建中...' : '创建账户'}
        </button>
      </form>

      <Link
        href="/login"
        className="mt-3 flex w-full items-center justify-center rounded-full border border-[#ededed] bg-white px-4 py-3.5 text-sm font-semibold text-[#555555] transition hover:bg-[#f7f7f7]"
      >
        回到登录
      </Link>
    </>
  );
}

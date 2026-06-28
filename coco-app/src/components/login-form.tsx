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
  const [showPassword, setShowPassword] = useState(false);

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

  const errorMessage = getErrorMessage(error);
  const hasFieldError = Boolean(errorMessage && error !== 'session_expired' && error !== 'backend_unavailable');

  return (
    <>
      {successMessage ? (
        <div className="mt-6 rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-4 py-3 text-sm text-[#555555]">
          {successMessage}
        </div>
      ) : null}

      {errorMessage && !hasFieldError ? (
        <div className="mt-6 rounded-[24px] border border-[#f4d7d7] bg-white px-4 py-3 text-sm text-[#9f3434]">
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-10 space-y-4">
        <div>
          <label className="mb-2 block text-sm font-medium text-[#555555]" htmlFor="login-account">
            账号
          </label>
          <div className="relative">
            <UserIcon className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a6a6a6]" />
            <input
              id="login-account"
              name="account"
              required
              autoCapitalize="none"
              autoComplete="username"
              value={account}
              onChange={(event) => setAccount(event.target.value)}
              className={`w-full rounded-full border bg-white py-3.5 pl-11 pr-5 text-sm text-[#202020] shadow-[0_4px_18px_rgba(0,0,0,0.03)] outline-none transition focus:border-[#bfe7ff] focus:ring-1 focus:ring-[#bfe7ff] ${
                hasFieldError ? 'border-[#efb4b4]' : 'border-[#ededed]'
              }`}
              placeholder="请输入手机号/邮箱"
              aria-invalid={hasFieldError}
              aria-describedby={hasFieldError ? 'login-error' : undefined}
            />
          </div>
        </div>

        <div>
          <label className="mb-2 block text-sm font-medium text-[#555555]" htmlFor="login-password">
            密码
          </label>
          <div className="relative">
            <LockIcon className="pointer-events-none absolute left-5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#a6a6a6]" />
            <input
              id="login-password"
              name="password"
              required
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={`w-full rounded-full border bg-white py-3.5 pl-11 pr-12 text-sm text-[#202020] shadow-[0_4px_18px_rgba(0,0,0,0.03)] outline-none transition focus:border-[#bfe7ff] focus:ring-1 focus:ring-[#bfe7ff] ${
                hasFieldError ? 'border-[#efb4b4]' : 'border-[#ededed]'
              }`}
              placeholder="请输入密码"
              aria-invalid={hasFieldError}
              aria-describedby={hasFieldError ? 'login-error' : undefined}
            />
            <button
              type="button"
              onClick={() => setShowPassword((visible) => !visible)}
              className="absolute right-4 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-[#8f8f8f] transition hover:bg-[#f7f7f7] hover:text-[#555555] focus:outline-none focus:ring-2 focus:ring-[#dff2ff]"
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
            >
              {showPassword ? <EyeOpenIcon className="h-4 w-4" /> : <EyeClosedIcon className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div className="min-h-5 text-right">
          {hasFieldError ? (
            <p id="login-error" className="text-left text-xs leading-5 text-[#c65f5f]" aria-live="polite">
              {errorMessage}
            </p>
          ) : (
            <Link href="/forgot-password" className="text-xs font-medium text-[#8f8f8f] transition hover:text-[#555555]">
              忘记密码？
            </Link>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="w-full rounded-full bg-[#dff2ff] px-4 py-3.5 text-sm font-bold text-[#111111] transition hover:bg-[#c8e9ff] active:bg-[#bfe4fb] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? '进入中...' : '进入 coco'}
        </button>
      </form>

      <Link
        href="/register"
        className="mt-3 flex w-full items-center justify-center rounded-full border border-[#ededed] bg-white px-4 py-3.5 text-sm font-semibold text-[#555555] transition hover:bg-[#f7f7f7]"
      >
        创建账户
      </Link>
    </>
  );
}

function UserIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" stroke="currentColor" strokeWidth="1.8" />
      <path d="M4.5 20a7.5 7.5 0 0 1 15 0" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function LockIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 10V8a5 5 0 0 1 10 0v2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <rect x="5" y="10" width="14" height="10" rx="3" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function EyeOpenIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3.5 12s3-5 8.5-5 8.5 5 8.5 5-3 5-8.5 5-8.5-5-8.5-5Z" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="12" cy="12" r="2.4" stroke="currentColor" strokeWidth="1.8" />
    </svg>
  );
}

function EyeClosedIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 4l16 16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M8.4 8.2A9.2 9.2 0 0 1 12 7c5.5 0 8.5 5 8.5 5a15 15 0 0 1-2.1 2.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M14.1 16.7A8.8 8.8 0 0 1 12 17c-5.5 0-8.5-5-8.5-5a15.5 15.5 0 0 1 2.7-3.1" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

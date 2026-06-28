'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';

type DrawerContext = {
  id: string;
  title: string | null;
  childId: string;
};

type AppDrawerProps = {
  currentUserName: string;
  recentContexts: DrawerContext[];
};

function MenuIcon() {
  return (
    <span className="flex h-5 w-6 flex-col justify-between" aria-hidden="true">
      <span className="h-[2px] rounded-full bg-[#111111]" />
      <span className="h-[2px] rounded-full bg-[#111111]" />
      <span className="h-[2px] rounded-full bg-[#111111]" />
    </span>
  );
}

function DrawerLink({ href, icon, children, onClick }: { href: string; icon: string; children: ReactNode; onClick: () => void }) {
  return (
    <Link href={href} onClick={onClick} className="flex items-center gap-5 rounded-[24px] px-3 py-3 text-[#111111] transition hover:bg-[#f2f2f2]">
      <span className="w-9 text-center text-2xl leading-8">{icon}</span>
      <span className="text-[19px] font-medium leading-7">{children}</span>
    </Link>
  );
}

export function AppDrawer({ currentUserName, recentContexts }: AppDrawerProps) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <>
      <button
        type="button"
        aria-label="打开菜单"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#202020] shadow-[0_4px_18px_rgba(0,0,0,0.04)] transition hover:bg-[#f7f7f7]"
      >
        <MenuIcon />
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex" role="dialog" aria-modal="true" aria-label="主菜单">
          <aside className="flex h-full w-[82vw] max-w-[360px] flex-col bg-white px-6 pb-7 pt-14 shadow-[12px_0_40px_rgba(0,0,0,0.12)]">
            <div className="mb-8 text-[27px] font-bold leading-9 tracking-[-0.04em] text-[#111111]">coco</div>

            <nav className="space-y-1">
              <DrawerLink href="/" icon="＋" onClick={close}>新对话</DrawerLink>
              <DrawerLink href="/admin" icon="⌕" onClick={close}>搜索</DrawerLink>
              <DrawerLink href="/admin" icon="▦" onClick={close}>内容库</DrawerLink>
              <DrawerLink href="/likes" icon="♡" onClick={close}>我的点心</DrawerLink>
              <DrawerLink href="/parent" icon="◌" onClick={close}>家长端</DrawerLink>
            </nav>

            <div className="mt-9 text-[17px] font-medium leading-6 text-[#777777]">最近对话</div>
            <div className="mt-3 space-y-1">
              {recentContexts.length ? recentContexts.slice(0, 6).map((item) => (
                <Link
                  key={item.id}
                  href={`/result/${item.id}`}
                  onClick={close}
                  className="block rounded-[24px] px-4 py-3 text-[17px] font-medium leading-6 text-[#111111] transition hover:bg-[#f2f2f2]"
                >
                  <span className="block truncate">{item.title || '未命名创作'}</span>
                </Link>
              )) : (
                <div className="rounded-[24px] px-4 py-3 text-[15px] leading-6 text-[#8f8f8f]">还没有最近对话</div>
              )}
            </div>

            <div className="mt-auto flex items-center gap-4 pt-6">
              <div className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full bg-[#8aa0aa] text-2xl font-bold text-white">
                {(currentUserName || 'c').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1 truncate text-lg font-semibold text-[#111111]">{currentUserName || 'coco'}</div>
              <Link href="/settings" onClick={close} aria-label="设置" className="flex h-[54px] w-[54px] shrink-0 items-center justify-center rounded-full text-3xl text-[#555555] transition hover:bg-[#f2f2f2]">
                ⚙
              </Link>
            </div>

            <form method="POST" action="/logout" className="mt-4">
              <button type="submit" className="w-full rounded-full border border-[#ededed] bg-white px-5 py-3 text-sm font-semibold text-[#555555] transition hover:bg-[#f7f7f7]">
                退出登录
              </button>
            </form>
          </aside>
          <button type="button" aria-label="关闭菜单" onClick={close} className="flex-1 bg-black/55" />
        </div>
      ) : null}
    </>
  );
}

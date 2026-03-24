import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'coco｜儿童私人宇宙试用版',
  description: '输入孩子的灵感，生成今日作品，并把它收进正在长大的私人宇宙。',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}

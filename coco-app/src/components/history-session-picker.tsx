import Link from 'next/link';

type HistorySession = {
  id: string;
  title: string | null;
  childId: string;
  updatedAt?: string;
};

type HistorySessionPickerProps = {
  contexts?: HistorySession[];
};

export function HistorySessionPicker({}: HistorySessionPickerProps) {
  return (
    <Link
      href="/history"
      aria-label="历史会话"
      title="历史会话"
      className="flex h-11 w-11 items-center justify-center rounded-full text-[22px] text-[#202020] transition hover:bg-[#f1f1f1]"
    >
      ☰
    </Link>
  );
}

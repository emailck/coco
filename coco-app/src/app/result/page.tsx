import Link from 'next/link';

const messages = [
  { role: 'child', content: '我觉得操场下面住着一只龙。' },
  { role: 'system', content: '系统根据这句话生成了一个故事种子和微故事。' },
  { role: 'child', content: '它不是坏的，它在守着一个门。' },
];

const sampleQuestions = [
  '你觉得这只龙最怕什么？',
  '那扇门后面会是什么地方？',
  '如果只有你能听见它说话，你会告诉别人吗？',
];

export default function ResultPage() {
  return (
    <main className="min-h-screen bg-[linear-gradient(180deg,#fffdf8_0%,#f5f3ff_100%)] px-6 py-10 text-zinc-900">
      <div className="mx-auto max-w-5xl space-y-6">
        <Link href="/" className="text-sm text-violet-600 hover:text-violet-800">← 返回创作入口</Link>

        <section className="rounded-[28px] border border-white/70 bg-white/90 p-8 shadow-[0_10px_40px_rgba(120,96,255,0.08)]">
          <div className="text-xs tracking-[0.18em] text-zinc-400 uppercase">当前创作线</div>
          <h1 className="mt-3 text-3xl font-semibold">操场下面的呼吸声</h1>
          <p className="mt-4 text-sm leading-7 text-zinc-600">
            这是一个持续生长的创作上下文。后续关于这条线的每一句补充，都会继续挂在这里。
          </p>
        </section>

        <section className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
          <div className="rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_10px_40px_rgba(120,96,255,0.08)]">
            <h2 className="text-lg font-semibold">创作消息流</h2>
            <div className="mt-4 space-y-3">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`rounded-2xl px-4 py-3 text-sm leading-7 ${
                    message.role === 'child'
                      ? 'bg-violet-50 text-zinc-800'
                      : 'bg-zinc-100 text-zinc-600'
                  }`}
                >
                  <div className="mb-1 text-[11px] uppercase tracking-[0.14em] text-zinc-400">{message.role}</div>
                  <div>{message.content}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-6">
            <div className="rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_10px_40px_rgba(120,96,255,0.08)]">
              <h2 className="text-lg font-semibold">当前生成结果</h2>
              <p className="mt-3 text-sm leading-7 text-zinc-700">
                这条创作线把最普通的学校场景和巨大的秘密连接在了一起。现在它已经长出了：一只龙、一扇门，以及“它不是坏的”这个更复杂的情感线索。
              </p>
              <ul className="mt-4 space-y-2 text-sm leading-7 text-zinc-700">
                <li><strong>类型：</strong>奇幻 / 校园 / 冒险</li>
                <li><strong>当前角色：</strong>守门的龙、发现秘密的孩子</li>
                <li><strong>当前钩子：</strong>门后面到底是什么？</li>
              </ul>
            </div>

            <div className="rounded-[28px] border border-white/70 bg-white/90 p-6 shadow-[0_10px_40px_rgba(120,96,255,0.08)]">
              <h2 className="text-lg font-semibold">今晚可以继续这样聊</h2>
              <ul className="mt-4 space-y-2 text-sm leading-7 text-zinc-700">
                {sampleQuestions.map((question) => (
                  <li key={question}>• {question}</li>
                ))}
              </ul>

              <div className="mt-6 flex flex-wrap gap-3">
                <button className="rounded-full bg-zinc-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-zinc-800">
                  加入我的宇宙
                </button>
                <button className="rounded-full border border-zinc-200 bg-white px-5 py-2.5 text-sm text-zinc-700 hover:border-violet-300 hover:text-violet-700">
                  继续这个创作
                </button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}

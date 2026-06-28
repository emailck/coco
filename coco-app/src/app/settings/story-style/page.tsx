import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getStoryPreferenceSettings, type StoryPreference } from '@/lib/backend';

export const dynamic = 'force-dynamic';

const STYLE_OPTIONS = ['童话', '奇幻冒险', '科幻启蒙', '科普', '动物朋友', '生活成长', '温柔睡前'];

type SearchParams = { saved?: string; error?: string };

function lengthLabel(length?: StoryPreference['length']) {
  if (length === 'short') return '短一点';
  if (length === 'long') return '长一点';
  return '适中';
}

export default async function StoryStyleSettingsPage({ searchParams }: { searchParams?: Promise<SearchParams> }) {
  const params = await searchParams;
  let preference: StoryPreference = {};

  try {
    const data = await getStoryPreferenceSettings();
    preference = data.storyPreference;
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) redirect('/login');
    throw error;
  }

  const selectedStyle = preference.style || 'default';
  const isBuiltInStyle = STYLE_OPTIONS.includes(selectedStyle);
  const radioStyle = selectedStyle === 'default' || isBuiltInStyle ? selectedStyle : 'custom';

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111]">
      <div className="mx-auto max-w-2xl">
        <Link href="/settings" className="inline-flex rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">← 设置</Link>

        <section className="mt-5 rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-sm text-[#8f8f8f]">故事风格</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#111111]">{preference.style || '默认'}</h1>
          <p className="mt-3 text-sm leading-7 text-[#666666]">当前长度：{lengthLabel(preference.length)}。保存后，新建故事会自动使用这里的默认风格；已有会话仍保留自己的风格。</p>
        </section>

        {params?.saved === '1' ? <div className="mt-4 rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-3 text-sm text-[#555555]">已保存故事风格。</div> : null}
        {params?.error ? <div className="mt-4 rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-3 text-sm text-[#9f3434]">保存失败，请稍后再试。</div> : null}

        <form method="POST" action="/settings/story-style/save" className="mt-5 space-y-5 rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div>
            <div className="mb-2 text-sm text-[#555555]">默认风格</div>
            <div className="space-y-2">
              <label className="flex gap-3 rounded-[22px] border border-[#ededed] bg-[#fbfbfb] px-4 py-3 text-sm">
                <input type="radio" name="style" value="default" defaultChecked={radioStyle === 'default'} className="mt-1" />
                <span><span className="block text-[#202020]">默认</span><span className="mt-1 block leading-6 text-[#777777]">根据孩子输入自动判断，保留童真和温柔。</span></span>
              </label>
              {STYLE_OPTIONS.map((style) => (
                <label key={style} className="flex gap-3 rounded-[22px] border border-[#ededed] bg-[#fbfbfb] px-4 py-3 text-sm">
                  <input type="radio" name="style" value={style} defaultChecked={radioStyle === style} className="mt-1" />
                  <span className="text-[#202020]">{style}</span>
                </label>
              ))}
              <label className="flex gap-3 rounded-[22px] border border-[#ededed] bg-[#fbfbfb] px-4 py-3 text-sm">
                <input type="radio" name="style" value="custom" defaultChecked={radioStyle === 'custom'} className="mt-1" />
                <span className="flex-1">
                  <span className="block text-[#202020]">自定义</span>
                  <input name="customStyle" defaultValue={radioStyle === 'custom' ? selectedStyle : ''} placeholder="例如：幽默探险、温暖科普" className="mt-2 w-full rounded-[18px] border border-[#ededed] bg-white px-4 py-2 text-sm outline-none" />
                </span>
              </label>
            </div>
          </div>

          <div>
            <div className="mb-2 text-sm text-[#555555]">故事长度</div>
            <div className="grid grid-cols-3 gap-2">
              {([
                ['short', '短一点'],
                ['medium', '适中'],
                ['long', '长一点'],
              ] as const).map(([value, label]) => (
                <label key={value} className="rounded-full border border-[#ededed] bg-[#fbfbfb] px-3 py-3 text-center text-sm text-[#202020]">
                  <input type="radio" name="length" value={value} defaultChecked={(preference.length || 'medium') === value} className="mr-1" />
                  {label}
                </label>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="mb-2 block text-sm text-[#555555]">额外提示词，可选</span>
            <textarea name="systemPrompt" defaultValue={preference.systemPrompt || ''} rows={4} placeholder="例如：尽量多一些科学解释，但语气要像讲故事。" className="w-full rounded-[22px] border border-[#ededed] bg-white px-4 py-3 text-sm leading-7 text-[#202020] outline-none focus:border-[#dff2ff]" />
          </label>

          <button type="submit" className="w-full rounded-full bg-[#dff2ff] px-5 py-4 text-sm font-semibold text-[#111111] transition hover:bg-[#cfeaff]">保存故事风格</button>
        </form>
      </div>
    </main>
  );
}

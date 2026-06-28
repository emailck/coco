import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BackendError, getAiUpstreamSettings, type AiUpstreamPreference } from '@/lib/backend';

export const dynamic = 'force-dynamic';

type SearchParams = {
  saved?: string;
  error?: string;
};

function providerLabel(provider: AiUpstreamPreference['provider']) {
  if (provider === 'openai') return 'OpenAI 兼容接口';
  if (provider === 'anthropic') return 'Anthropic Messages 接口';
  return '使用系统默认';
}

function Field({ label, name, defaultValue, placeholder, type = 'text' }: { label: string; name: string; defaultValue?: string; placeholder?: string; type?: string }) {
  return (
    <label className="block">
      <span className="mb-2 block text-sm text-[#555555]">{label}</span>
      <input
        name={name}
        type={type}
        defaultValue={defaultValue || ''}
        placeholder={placeholder}
        className="w-full rounded-[22px] border border-[#ededed] bg-white px-4 py-3 text-sm text-[#202020] outline-none focus:border-[#dff2ff]"
      />
    </label>
  );
}

export default async function AiUpstreamSettingsPage({ searchParams }: { searchParams?: Promise<SearchParams> }) {
  const params = await searchParams;
  let aiUpstream: AiUpstreamPreference = { provider: 'default' };

  try {
    const data = await getAiUpstreamSettings();
    aiUpstream = data.aiUpstream;
  } catch (error) {
    if (error instanceof BackendError && error.status === 401) redirect('/login');
    throw error;
  }

  return (
    <main className="min-h-screen bg-[#fbfbfb] px-4 py-6 text-[#111111]">
      <div className="mx-auto max-w-2xl">
        <Link href="/settings" className="inline-flex rounded-full bg-white px-4 py-2 text-sm text-[#555555] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">← 设置</Link>

        <section className="mt-5 rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div className="text-sm text-[#8f8f8f]">AI 上游</div>
          <h1 className="mt-2 text-3xl font-semibold tracking-[-0.04em] text-[#111111]">{providerLabel(aiUpstream.provider)}</h1>
          <p className="mt-3 text-sm leading-7 text-[#666666]">这里配置当前账号使用的故事生成和家长 AI 分析上游。留空的 URL、Key、模型会回退到后端默认配置。</p>
        </section>

        {params?.saved === '1' ? (
          <div className="mt-4 rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-3 text-sm text-[#555555]">已保存 AI 上游设置。</div>
        ) : null}
        {params?.error ? (
          <div className="mt-4 rounded-[24px] border border-[#f4d7d7] bg-white px-5 py-3 text-sm text-[#9f3434]">保存失败，请检查 URL 是否为 HTTPS，或稍后再试。</div>
        ) : null}

        <form method="POST" action="/settings/ai-upstream/save" className="mt-5 space-y-5 rounded-[32px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)]">
          <div>
            <div className="mb-2 text-sm text-[#555555]">上游类型</div>
            <div className="space-y-2">
              {([
                ['default', '使用系统默认', '使用后端 .env 中的默认 OpenAI/Anthropic 配置。'],
                ['openai', 'OpenAI 兼容', '适用于 /chat/completions 兼容接口。'],
                ['anthropic', 'Anthropic', '适用于 /v1/messages 接口。'],
              ] as const).map(([value, title, desc]) => (
                <label key={value} className="flex gap-3 rounded-[22px] border border-[#ededed] bg-[#fbfbfb] px-4 py-3 text-sm">
                  <input type="radio" name="provider" value={value} defaultChecked={aiUpstream.provider === value} className="mt-1" />
                  <span>
                    <span className="block text-[#202020]">{title}</span>
                    <span className="mt-1 block leading-6 text-[#777777]">{desc}</span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          <Field label="Base URL" name="baseUrl" defaultValue={aiUpstream.baseUrl} placeholder="https://api.example.com/v1" />
          <Field label="API Key" name="apiKey" type="password" defaultValue={aiUpstream.apiKey} placeholder="留空则使用后端默认 Key" />
          <Field label="模型" name="model" defaultValue={aiUpstream.model} placeholder="例如 gpt-5.4 / claude-sonnet-4-6" />

          <button type="submit" className="w-full rounded-full bg-[#dff2ff] px-5 py-4 text-sm font-semibold text-[#111111] transition hover:bg-[#cfeaff]">
            保存 AI 上游
          </button>
        </form>
      </div>
    </main>
  );
}

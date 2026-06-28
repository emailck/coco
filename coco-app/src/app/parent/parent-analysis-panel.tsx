'use client';

import { useState } from 'react';
import type { ParentInsightData } from '@/lib/backend';

type Analysis = NonNullable<ParentInsightData['analysis']>;

function providerLabel(provider: Analysis['provider']) {
  if (provider === 'heuristic') return '本地分析';
  if (provider === 'anthropic') return 'Anthropic 分析';
  return 'OpenAI 分析';
}

function concernLabel(level: Analysis['insight']['concernLevel']) {
  if (level === 'attention') return '建议重点关注';
  if (level === 'watch') return '建议持续观察';
  return '暂无明显异常信号';
}

function formatAnalysisTime(value?: string) {
  if (!value) return '';
  try {
    return new Intl.DateTimeFormat('zh-CN', {
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(value));
  } catch {
    return '';
  }
}

function splitParagraphs(text: string) {
  return text
    .split(/\n+|(?<=[。！？?!])\s*/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function Section({ title, items, emptyText }: { title: string; items: string[]; emptyText: string }) {
  return (
    <section className="rounded-[24px] border border-[#ededed] bg-[#fbfbfb] px-5 py-4">
      <h3 className="text-base font-normal text-[#111111]">{title}</h3>
      {items.length ? (
        <div className="mt-3 space-y-2">
          {items.map((item) => (
            <p key={item} className="rounded-[18px] bg-white px-4 py-3 text-sm leading-7 text-[#555555]">
              {item}
            </p>
          ))}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-7 text-[#777777]">{emptyText}</p>
      )}
    </section>
  );
}

export function ParentAnalysisPanel({ initialAnalysis }: { initialAnalysis: ParentInsightData['analysis'] }) {
  const [analysis, setAnalysis] = useState<ParentInsightData['analysis']>(initialAnalysis);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');
  const analysisTime = formatAnalysisTime(analysis?.createdAt);

  async function runAnalysis() {
    setIsAnalyzing(true);
    setError('');
    try {
      const response = await fetch('/parent/analyze', { method: 'POST' });
      if (!response.ok) throw new Error(`request_failed_${response.status}`);
      const data = await response.json() as ParentInsightData;
      setAnalysis(data.analysis);
    } catch (nextError) {
      setError(`分析失败：${nextError instanceof Error ? nextError.message : 'unknown_error'}`);
    } finally {
      setIsAnalyzing(false);
    }
  }

  return (
    <section className="rounded-[28px] bg-white p-6 shadow-[0_8px_30px_rgba(0,0,0,0.04)] sm:p-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="text-sm font-normal text-[#8f8f8f]">AI 分析</div>
          <h2 className="mt-1 text-2xl font-normal tracking-[-0.03em] text-[#111111]">整理兴趣、问题和可继续聊的话题。</h2>
        </div>
        <button
          type="button"
          onClick={runAnalysis}
          disabled={isAnalyzing}
          className="inline-flex items-center justify-center gap-2 rounded-full bg-[#dff2ff] px-5 py-3 text-sm font-normal text-[#111111] transition hover:bg-[#cfeaff] disabled:cursor-wait disabled:opacity-70"
        >
          {isAnalyzing ? (
            <>
              <span className="h-2 w-2 animate-bounce rounded-full bg-[#111111] [animation-delay:-0.2s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-[#111111] [animation-delay:-0.1s]" />
              <span className="h-2 w-2 animate-bounce rounded-full bg-[#111111]" />
              <span className="ml-1">正在分析中</span>
            </>
          ) : analysis ? '重新分析' : '开始分析'}
        </button>
      </div>

      {isAnalyzing ? (
        <div className="mt-6 overflow-hidden rounded-[24px] border border-[#ededed] bg-[#fbfbfb] p-5">
          <div className="h-3 w-40 animate-pulse rounded-full bg-[#ededed]" />
          <div className="mt-5 space-y-3">
            <div className="h-4 w-full animate-pulse rounded-full bg-[#ededed]" />
            <div className="h-4 w-11/12 animate-pulse rounded-full bg-[#ededed]" />
            <div className="h-4 w-4/5 animate-pulse rounded-full bg-[#ededed]" />
          </div>
          <p className="mt-5 text-sm text-[#777777]">正在整理记录，请稍等。</p>
        </div>
      ) : null}

      {error ? <p className="mt-5 rounded-[20px] border border-[#f4d7d7] bg-white px-4 py-3 text-sm text-[#9f3434]">{error}</p> : null}

      {analysis ? (
        <div className="mt-6 space-y-5">
          <div className="rounded-[24px] border border-[#dff2ff] bg-[#eff9ff] px-5 py-4">
            <div className="flex flex-wrap items-center gap-2 text-sm text-[#777777]">
              <span>来源：{providerLabel(analysis.provider)}</span>
              {analysisTime ? <span>保存于：{analysisTime}</span> : null}
              <span className="rounded-full bg-white px-3 py-1 text-[#555555]">{concernLabel(analysis.insight.concernLevel)}</span>
            </div>
            <div className="mt-3 space-y-3">
              {splitParagraphs(analysis.insight.summary).map((paragraph) => (
                <p key={paragraph} className="text-base leading-8 text-[#333333]">{paragraph}</p>
              ))}
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Section title="兴趣线索" items={analysis.insight.interests} emptyText="还需要更多记录来判断兴趣。" />
            <Section title="孩子问过的问题" items={analysis.insight.questions} emptyText="最近暂时没有明显问题句。" />
            <Section title="表达优势" items={analysis.insight.strengths} emptyText="继续积累几条创作后会更清楚。" />
            <Section title="需要关注的信号" items={analysis.insight.attentionSignals} emptyText="暂未看到明显异常信号；可以继续温和观察。" />
            <Section title="可能需要留意" items={analysis.insight.possibleConcerns} emptyText="暂未看到需要特别留意的线索。" />
          </div>

          <Section title="可以这样聊" items={analysis.insight.conversationStarters} emptyText="继续记录后会生成更贴近孩子的问题。" />
        </div>
      ) : (
        <div className="mt-6 rounded-[24px] border border-[#ededed] bg-[#fbfbfb] px-5 py-5 text-sm leading-7 text-[#666666]">
          分析后会显示兴趣线索和聊天建议。
        </div>
      )}
    </section>
  );
}

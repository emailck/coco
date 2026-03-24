'use client';

import { useState } from 'react';
import { AudioCaptureInput } from './audio-capture-input';
import { FormStatusNote } from './form-status-note';
import { FormSubmitButton } from './form-submit-button';

const presets = [
  { label: '更温柔一点', instruction: '不要那么吓人，改得更温柔一点。' },
  { label: '更好笑一点', instruction: '让这版更好笑一点，更像在玩游戏。' },
  { label: '短一点', instruction: '把这版改短一点，更利落一点。' },
  { label: '像睡前故事', instruction: '改得更像睡前故事，安心一点。' },
  { label: '换个标题', instruction: '换一个更像孩子会说的话的标题。' },
];

type ResultAdjustModalProps = {
  contextId: string;
  childName: string;
};

export function ResultAdjustModal({ contextId, childName }: ResultAdjustModalProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="rounded-full border border-fuchsia-200 bg-fuchsia-50 px-5 py-2.5 text-sm text-fuchsia-800 transition hover:bg-fuchsia-100"
      >
        改一改这次结果
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 px-4 py-6">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-[30px] border border-white/80 bg-white p-6 shadow-[0_28px_80px_rgba(20,20,30,0.28)]">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-xs uppercase tracking-[0.18em] text-fuchsia-500">调整这次结果</div>
                <h3 className="mt-2 text-2xl font-semibold text-zinc-900">点一下，或者说一句你想怎么改</h3>
                <p className="mt-3 text-sm leading-7 text-zinc-600">
                  这里不是继续往前编，而是保留这条创作线的核心设定，把当前这一版改一改。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full border border-zinc-200 px-3 py-2 text-sm text-zinc-500 hover:border-zinc-300 hover:text-zinc-700"
              >
                关闭
              </button>
            </div>

            <div className="mt-6">
              <div className="text-xs uppercase tracking-[0.16em] text-zinc-400">推荐点法</div>
              <div className="mt-3 flex flex-wrap gap-3">
                {presets.map((preset) => (
                  <form method="POST" action="/adjust-result" key={preset.label}>
                    <input type="hidden" name="contextId" value={contextId} />
                    <input type="hidden" name="instruction" value={preset.instruction} />
                    <FormSubmitButton
                      type="submit"
                      pendingLabel="调整中..."
                      className="rounded-full border border-fuchsia-200 bg-white px-4 py-2 text-sm text-fuchsia-700 transition hover:bg-fuchsia-50 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {preset.label}
                    </FormSubmitButton>
                  </form>
                ))}
              </div>
            </div>

            <form method="POST" action="/upload-audio" encType="multipart/form-data" className="mt-8 space-y-3 rounded-3xl border border-fuchsia-200 bg-fuchsia-50/70 p-4">
              <input type="hidden" name="contextId" value={contextId} />
              <input type="hidden" name="childName" value={childName} />
              <input type="hidden" name="intent" value="adjust" />
              <label className="block text-xs uppercase tracking-[0.16em] text-fuchsia-500">
                或者直接说一句你想怎么改
              </label>
              <p className="text-sm leading-7 text-zinc-700">
                比如可以说：“不要那么吓人”“再好笑一点”“更像睡前故事”“短一点”。
              </p>
              <AudioCaptureInput name="audio" required />
              <FormStatusNote
                pendingText="这段语音会被当成“调整要求”发送给 backend，系统会基于当前最新结果重写一版。"
                idleText="这里的语音不会被当成新的故事输入，而是会被理解成“怎么改这次结果”。"
                className="rounded-2xl border border-fuchsia-200 bg-white/80 px-4 py-3 text-sm text-fuchsia-900"
              />
              <div className="flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="rounded-full border border-zinc-200 bg-white px-5 py-2.5 text-sm text-zinc-600 hover:border-zinc-300 hover:text-zinc-800"
                >
                  先不改
                </button>
                <FormSubmitButton
                  type="submit"
                  pendingLabel="调整中..."
                  className="rounded-full bg-fuchsia-600 px-5 py-2.5 text-sm font-medium text-white transition hover:bg-fuchsia-500 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  用语音调整这次结果
                </FormSubmitButton>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </>
  );
}

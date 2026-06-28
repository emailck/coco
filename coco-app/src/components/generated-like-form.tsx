import { FormSubmitButton } from './form-submit-button';
import type { GeneratedItem, LikedGeneratedItem } from '@/lib/backend';

type GeneratedLikeFormProps = {
  item: Pick<GeneratedItem, 'id' | 'likedByMe'> | Pick<LikedGeneratedItem, 'generatedItemId'>;
  returnTo: string;
  liked?: boolean;
  compact?: boolean;
};

export function GeneratedLikeForm({ item, returnTo, liked, compact = false }: GeneratedLikeFormProps) {
  const generatedItemId = 'generatedItemId' in item ? item.generatedItemId : item.id;
  const isLiked = liked ?? ('likedByMe' in item ? Boolean(item.likedByMe) : true);
  const nextLiked = !isLiked;

  return (
    <form method="POST" action="/toggle-like" className="inline-flex">
      <input type="hidden" name="generatedItemId" value={generatedItemId} />
      <input type="hidden" name="liked" value={String(nextLiked)} />
      <input type="hidden" name="returnTo" value={returnTo} />
      <FormSubmitButton
        type="submit"
        pendingLabel="…"
        aria-label={isLiked ? '取消点心' : '点心喜欢这段内容'}
        className={`rounded-full border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
          isLiked
            ? 'border-[#bde6ff] bg-[#dff2ff] text-[#111111] hover:bg-[#cfeaff]'
            : 'border-[#ededed] bg-white text-[#555555] hover:bg-[#f7f7f7]'
        } ${compact ? 'px-3 py-1.5 text-xs' : ''}`}
      >
        {isLiked ? '♥ 已点心' : '♡ 点心'}
      </FormSubmitButton>
    </form>
  );
}

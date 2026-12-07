import { createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { cacheDirectory, EncodingType, writeAsStringAsync } from 'expo-file-system/legacy';
import { useEffect, useRef, useState } from 'react';
import { errorMessage } from '../lib/errors';
import type { AuthorizedJson, GeneratedItem, SetBanner, TtsStatus } from '../types';

type TtsResponse = {
  ok: boolean;
  ttsStatus: 'success' | 'unavailable';
  audioBase64: string | null;
  format: string;
  voice: string;
  error?: string;
};

/** 某条生成结果已合成的音频；流式生成时是逐句片段 */
type CachedSpeech = {
  uri?: string;
  speechText: string;
  segmentUris?: string[];
  segmentUriPromises?: Array<Promise<string | null>>;
};

type StreamingSentenceAudio = { text: string; uris: string[]; promises: Array<Promise<string | null>> };

const emptyStreamingAudio = (): StreamingSentenceAudio => ({ text: '', uris: [], promises: [] });

function getGeneratedSpeechText(item: GeneratedItem) {
  const questions = (item.parentQuestionsJson || []).slice(0, 2).map((question, index) => `问题${index + 1}：${question}`);
  const storyText = item.microStory || item.sparkSummary;
  return [item.title ? `标题：${item.title}` : null, storyText, ...questions]
    .filter(Boolean)
    .join('。');
}

function hasGeneratedSpeechBody(item: GeneratedItem) {
  return Boolean((item.microStory || item.sparkSummary || '').trim());
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * 故事语音播放：整条结果的 TTS、流式生成时的逐句合成与排队播放、新结果的自动播放。
 *
 * playbackGeneration 是"播放代次"：每次 stopPlayback 自增，所有排队中的异步播放
 * 在继续前都会比对代次，不一致即放弃，以此实现可靠的"停止"。
 */
export function useStoryPlayback({
  authorizedJson,
  setBanner,
  latestGenerated,
}: {
  authorizedJson: AuthorizedJson;
  setBanner: SetBanner;
  /** 当前创作线最新一条结果；与 pendingAutoplay 匹配时自动播放 */
  latestGenerated: GeneratedItem | null;
}) {
  const [ttsStatusByGeneratedId, setTtsStatusByGeneratedId] = useState<Record<string, TtsStatus>>({});
  const audioPlayerRef = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const ttsAudioUriByGeneratedId = useRef<Record<string, CachedSpeech>>({});
  const sentenceTtsQueueRef = useRef<Promise<void>>(Promise.resolve());
  const streamingSentenceAudioRef = useRef<StreamingSentenceAudio>(emptyStreamingAudio());
  const playbackGenerationRef = useRef(0);
  const pendingAutoplayGeneratedIdRef = useRef<string | null>(null);

  async function playAudioUri(uri: string, waitUntilFinished = false) {
    const playbackGeneration = playbackGenerationRef.current;
    await setAudioModeAsync({
      allowsRecording: false,
      playsInSilentMode: true,
      interruptionMode: 'duckOthers',
      shouldPlayInBackground: false,
    });
    const player = audioPlayerRef.current ?? createAudioPlayer(null, { keepAudioSessionActive: true });
    if (playbackGeneration !== playbackGenerationRef.current) return;
    audioPlayerRef.current = player;
    player.replace({ uri });
    player.play();

    if (waitUntilFinished) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < 120000) {
        await sleep(300);
        if (playbackGeneration !== playbackGenerationRef.current) return;
        const status = player.currentStatus;
        if (status.didJustFinish) return;
        if (status.duration > 0 && status.currentTime >= status.duration - 0.15) return;
      }
    }
  }

  async function playPendingVoice(uri: string) {
    try {
      await playAudioUri(uri);
    } catch (error) {
      setBanner({ tone: 'warning', message: `语音播放失败：${errorMessage(error)}` });
    }
  }

  async function speakGeneratedItem(item: GeneratedItem, autoplay = false) {
    if (ttsStatusByGeneratedId[item.id] === 'loading') return;
    const playbackGeneration = playbackGenerationRef.current;

    const text = getGeneratedSpeechText(item);
    const cached = ttsAudioUriByGeneratedId.current[item.id];
    const cachedMatchesFullSpeech = cached?.speechText === text;
    const cachedMatchesStoryBody = Boolean(cached && cached.speechText === (item.microStory || item.sparkSummary || ''));
    if (cached && (cachedMatchesFullSpeech || cachedMatchesStoryBody)) {
      if (cached.segmentUriPromises?.length) {
        const uris: string[] = [];
        for (const uriPromise of cached.segmentUriPromises) {
          const uri = await uriPromise;
          if (playbackGeneration !== playbackGenerationRef.current) return;
          if (uri) {
            uris.push(uri);
            await playAudioUri(uri, true);
          }
        }
        cached.segmentUris = uris;
        cached.uri = uris[0];
      } else if (cached.segmentUris?.length) {
        for (const uri of cached.segmentUris) {
          if (playbackGeneration !== playbackGenerationRef.current) return;
          await playAudioUri(uri, true);
        }
      } else if (cached.uri) {
        await playAudioUri(cached.uri);
      }
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'ready' }));
      return;
    }

    if (!hasGeneratedSpeechBody(item)) {
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'error' }));
      setBanner({ tone: autoplay ? 'info' : 'warning', message: '语音还没生成：这条结果只有标题，缺少正文。' });
      return;
    }

    setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'loading' }));
    try {
      const tts = await authorizedJson<TtsResponse>('/media/tts', {
        method: 'POST',
        body: JSON.stringify({ generatedId: item.id, text }),
      });

      if (!tts.audioBase64 || tts.ttsStatus !== 'success') {
        throw new Error(tts.error || 'tts_unavailable');
      }

      const extension = tts.format || 'wav';
      const uri = `${cacheDirectory || ''}coco-tts-${item.id}.${extension}`;
      await writeAsStringAsync(uri, tts.audioBase64, { encoding: EncodingType.Base64 });
      if (playbackGeneration !== playbackGenerationRef.current) return;
      ttsAudioUriByGeneratedId.current[item.id] = { uri, speechText: text };
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'ready' }));
      await playAudioUri(uri);
    } catch (error) {
      setTtsStatusByGeneratedId((prev) => ({ ...prev, [item.id]: 'error' }));
      setBanner({ tone: autoplay ? 'info' : 'warning', message: `语音输出暂不可用：${errorMessage(error)}` });
    }
  }

  function stopPlayback() {
    playbackGenerationRef.current += 1;
    sentenceTtsQueueRef.current = Promise.resolve();
    try {
      audioPlayerRef.current?.pause();
      audioPlayerRef.current?.seekTo(0);
    } catch {
      // The generation token above still prevents queued playback from continuing.
    }
  }

  async function synthesizeSentenceAudio(sentence: string) {
    const text = sentence.trim();
    if (!text) return null;

    const tts = await authorizedJson<TtsResponse>('/media/tts', {
      method: 'POST',
      body: JSON.stringify({ text }),
    });

    if (!tts.audioBase64 || tts.ttsStatus !== 'success') {
      throw new Error(tts.error || 'tts_unavailable');
    }

    const extension = tts.format || 'wav';
    const uri = `${cacheDirectory || ''}coco-tts-sentence-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`;
    await writeAsStringAsync(uri, tts.audioBase64, { encoding: EncodingType.Base64 });
    return uri;
  }

  /** 流式生成收到一句就立即开始合成，并按到达顺序排队播放 */
  async function synthesizeAndPlaySentence(sentence: string) {
    const text = sentence.trim();
    if (!text) return;
    const playbackGeneration = playbackGenerationRef.current;

    const audioUriPromise = synthesizeSentenceAudio(text);
    void audioUriPromise.catch(() => undefined);
    streamingSentenceAudioRef.current = {
      text: `${streamingSentenceAudioRef.current.text}${text}`,
      uris: streamingSentenceAudioRef.current.uris,
      promises: [...streamingSentenceAudioRef.current.promises, audioUriPromise],
    };

    sentenceTtsQueueRef.current = sentenceTtsQueueRef.current
      .catch(() => undefined)
      .then(async () => {
        const uri = await audioUriPromise;
        if (playbackGeneration !== playbackGenerationRef.current) return;
        if (uri) {
          streamingSentenceAudioRef.current = {
            text: streamingSentenceAudioRef.current.text,
            uris: [...streamingSentenceAudioRef.current.uris, uri],
            promises: streamingSentenceAudioRef.current.promises,
          };
          await playAudioUri(uri, true);
        }
      })
      .catch((error) => {
        setBanner({ tone: 'info', message: `逐句语音暂不可用：${errorMessage(error)}` });
      });

    return sentenceTtsQueueRef.current;
  }

  /** 开始一次新的流式生成前清空逐句音频缓存 */
  function resetStreamingAudio() {
    streamingSentenceAudioRef.current = emptyStreamingAudio();
  }

  /** 流式生成完成后，把逐句音频挂到最终的 generatedId 上，重播时直接复用，不再重新合成 */
  function attachStreamingAudio(generatedId: string | null | undefined) {
    const streamed = streamingSentenceAudioRef.current;
    if (!generatedId || streamed.promises.length === 0) return;
    ttsAudioUriByGeneratedId.current[generatedId] = {
      uri: streamed.uris[0],
      speechText: streamed.text,
      segmentUris: streamed.uris,
      segmentUriPromises: streamed.promises,
    };
    setTtsStatusByGeneratedId((prev) => ({ ...prev, [generatedId]: 'ready' }));
  }

  /** 标记某条即将出现的结果在加载完成后自动播放；传 null 取消 */
  function setPendingAutoplay(generatedId: string | null) {
    pendingAutoplayGeneratedIdRef.current = generatedId;
  }

  useEffect(() => {
    if (!latestGenerated?.id) return;
    if (pendingAutoplayGeneratedIdRef.current !== latestGenerated.id) return;
    pendingAutoplayGeneratedIdRef.current = null;
    void speakGeneratedItem(latestGenerated, true);
  }, [latestGenerated]);

  return {
    ttsStatusByGeneratedId,
    speakGeneratedItem,
    playPendingVoice,
    stopPlayback,
    synthesizeAndPlaySentence,
    resetStreamingAudio,
    attachStreamingAudio,
    setPendingAutoplay,
  };
}

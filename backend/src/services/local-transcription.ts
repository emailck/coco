import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import readline from 'node:readline';
import { logError, logInfo } from '../lib/logger';

const traditionalToSimplifiedMap: Record<string, string> = {
  這: '这',
  次: '次',
  語: '语',
  音: '音',
  小: '小',
  隊: '队',
  出: '出',
  發: '发',
  寶: '宝',
  見: '见',
  會: '会',
  來: '来',
  嗎: '吗',
  裡: '里',
  傳: '传',
  邊: '边',
  於: '于',
  們: '们',
  聽: '听',
  說: '说',
  個: '个',
  為: '为',
  讓: '让',
  醒: '醒',
  雙: '双',
  著: '着',
  還: '还',
  點: '点',
  後: '后',
  開: '开',
  關: '关',
  麼: '么',
  什: '什',
  爲: '为',
  魚: '鱼',
  藍: '蓝',
  條: '条',
  圖: '图',
  幟: '帜',
  陽: '阳',
  閃: '闪',
  間: '间',
  賽: '赛',
};

function normalizeChineseText(text: string) {
  return text.replace(/[這語隊發寶見會來嗎裡傳邊於們聽說個為讓醒雙著還點後開關麼爲魚藍條圖幟陽閃間賽]/g, (char) => traditionalToSimplifiedMap[char] || char);
}

type PendingWorkerRequest = {
  id: string;
  savedPath: string;
  timeoutMs: number;
  resolve: (value: string | null) => void;
  timeout: NodeJS.Timeout;
};

type WorkerState = {
  child: ReturnType<typeof spawn>;
  ready: Promise<boolean>;
  pending: Map<string, PendingWorkerRequest>;
  queue: PendingWorkerRequest[];
  busy: boolean;
};

let workerState: WorkerState | null = null;

function getLocalTranscriptionTimeoutMs() {
  const parsedTimeout = Number(process.env.LOCAL_TRANSCRIPTION_TIMEOUT_MS || '60000');
  return Number.isFinite(parsedTimeout) && parsedTimeout > 0 ? parsedTimeout : 60000;
}

function createWorker(): WorkerState {
  const pythonCmd = process.env.LOCAL_WHISPER_PYTHON || 'python';
  const scriptPath = process.env.LOCAL_TRANSCRIBE_WORKER_SCRIPT || 'scripts/local_transcribe_worker.py';
  const child = spawn(pythonCmd, [scriptPath], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PYTHONIOENCODING: process.env.PYTHONIOENCODING || 'utf-8',
    },
    stdio: ['pipe', 'pipe', 'pipe'],
  });

  const state: WorkerState = {
    child,
    ready: Promise.resolve(false),
    pending: new Map(),
    queue: [],
    busy: false,
  };

  let resolveReady: (value: boolean) => void = () => undefined;
  const ready = new Promise<boolean>((resolve) => {
    resolveReady = resolve;
  });
  state.ready = ready;

  const rl = readline.createInterface({ input: child.stdout });

  rl.on('line', (line) => {
    let payload: { type?: string; id?: string; ok?: boolean; text?: string; error?: string };
    try {
      payload = JSON.parse(line);
    } catch (error) {
      logError('local-transcription', 'worker emitted invalid json', { line });
      return;
    }

    if (payload.type === 'ready') {
      logInfo('local-transcription', 'worker ready');
      resolveReady(true);
      return;
    }

    if (payload.type === 'fatal') {
      logError('local-transcription', 'worker fatal', payload.error || 'unknown worker fatal');
      resolveReady(false);
      return;
    }

    if (payload.type !== 'result' || !payload.id) {
      return;
    }

    const current = state.pending.get(payload.id);
    if (!current) {
      return;
    }

    clearTimeout(current.timeout);
    state.pending.delete(payload.id);
    state.busy = false;

    const text = normalizeChineseText((payload.text || '').trim());
    if (payload.ok && text) {
      logInfo('local-transcription', 'worker transcription ok');
      current.resolve(text);
    } else {
      if (payload.error) {
        logError('local-transcription', 'worker transcription failed', payload.error);
      }
      current.resolve(null);
    }

    processNextWorkerRequest(state);
  });

  child.stderr.on('data', (chunk) => {
    const message = chunk.toString().trim();
    if (message) {
      logError('local-transcription', 'worker stderr', message);
    }
  });

  child.on('error', (error) => {
    logError('local-transcription', 'worker spawn failed', error);
    resolveReady(false);
  });

  child.on('exit', (code) => {
    logError('local-transcription', 'worker exited', { code });
    workerState = null;
    for (const pending of [...state.pending.values(), ...state.queue]) {
      clearTimeout(pending.timeout);
      pending.resolve(null);
    }
    state.pending.clear();
    state.queue = [];
  });

  return state;
}

function getWorker() {
  if (!workerState) {
    workerState = createWorker();
  }
  return workerState;
}

function processNextWorkerRequest(state: WorkerState) {
  if (state.busy || state.queue.length === 0) {
    return;
  }

  const next = state.queue.shift();
  if (!next) {
    return;
  }

  state.busy = true;
  state.pending.set(next.id, next);
  if (!state.child.stdin) {
    state.busy = false;
    state.pending.delete(next.id);
    next.resolve(null);
    processNextWorkerRequest(state);
    return;
  }

  state.child.stdin.write(JSON.stringify({ id: next.id, path: next.savedPath }) + '\n');
}

async function transcribeAudioWithWorker(savedPath: string): Promise<string | null> {
  if (process.env.LOCAL_TRANSCRIPTION_WORKER === 'false') {
    return null;
  }

  const state = getWorker();
  const ready = await state.ready;
  if (!ready) {
    return null;
  }

  const timeoutMs = getLocalTranscriptionTimeoutMs();
  return new Promise((resolve) => {
    const request: PendingWorkerRequest = {
      id: randomUUID(),
      savedPath,
      timeoutMs,
      resolve,
      timeout: setTimeout(() => {
        state.pending.delete(request.id);
        state.queue = state.queue.filter((item) => item.id !== request.id);
        if (state.pending.size === 0) {
          state.busy = false;
          processNextWorkerRequest(state);
        }
        logError('local-transcription', 'worker transcription timed out', { timeoutMs });
        resolve(null);
      }, timeoutMs),
    };

    state.queue.push(request);
    processNextWorkerRequest(state);
  });
}

export function warmupLocalTranscriptionWorker() {
  if (process.env.LOCAL_TRANSCRIPTION_WORKER === 'false') {
    return;
  }

  void getWorker().ready.then((ready) => {
    if (!ready) {
      logError('local-transcription', 'worker warmup failed');
    }
  });
}

async function transcribeAudioWithOneShotScript(savedPath: string): Promise<string | null> {
  const pythonCmd = process.env.LOCAL_WHISPER_PYTHON || 'python';
  const scriptPath = process.env.LOCAL_TRANSCRIBE_SCRIPT || 'scripts/local_transcribe.py';
  const timeoutMs = getLocalTranscriptionTimeoutMs();

  return new Promise((resolve) => {
    const child = spawn(pythonCmd, [scriptPath, savedPath], {
      cwd: process.cwd(),
      env: {
        ...process.env,
        PYTHONIOENCODING: process.env.PYTHONIOENCODING || 'utf-8',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (value: string | null) => {
      if (settled) {
        return;
      }

      settled = true;
      clearTimeout(timeout);
      resolve(value);
    };

    const timeout = setTimeout(() => {
      logError('local-transcription', 'local transcription timed out', { timeoutMs, scriptPath });
      child.kill();
      finish(null);
    }, timeoutMs);

    child.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    child.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    child.on('close', (code) => {
      if (code === 0) {
        const text = normalizeChineseText(stdout.trim());
        if (text) {
          logInfo('local-transcription', 'local transcription ok');
          finish(text);
          return;
        }
      }

      if (stderr.trim()) {
        logError('local-transcription', 'local transcription failed', stderr.trim());
      }
      finish(null);
    });

    child.on('error', (error) => {
      logError('local-transcription', 'spawn failed', error);
      finish(null);
    });
  });
}

export async function transcribeAudioLocally(savedPath: string): Promise<string | null> {
  const workerResult = await transcribeAudioWithWorker(savedPath);
  if (workerResult) {
    return workerResult;
  }

  logInfo('local-transcription', 'falling back to one-shot local transcription');
  return transcribeAudioWithOneShotScript(savedPath);
}

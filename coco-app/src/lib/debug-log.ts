import fs from 'node:fs';
import path from 'node:path';

const debugDir = path.join(process.cwd(), '.debug');
const logPath = path.join(debugDir, 'server.log');

export function appendDebugLog(message: string) {
  fs.mkdirSync(debugDir, { recursive: true });
  fs.appendFileSync(logPath, `[${new Date().toISOString()}] ${message}\n`, 'utf8');
}

export function appendDebugError(prefix: string, error: unknown) {
  const text = error instanceof Error ? `${error.name}: ${error.message}\n${error.stack || ''}` : String(error);
  appendDebugLog(`${prefix} ${text}`);
}

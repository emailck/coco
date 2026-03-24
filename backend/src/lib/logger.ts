export function logInfo(scope: string, message: string, extra?: unknown) {
  console.log(JSON.stringify({ level: 'info', scope, message, extra, time: new Date().toISOString() }));
}

export function logError(scope: string, message: string, error?: unknown) {
  console.error(
    JSON.stringify({
      level: 'error',
      scope,
      message,
      error: error instanceof Error ? { name: error.name, message: error.message, stack: error.stack } : error,
      time: new Date().toISOString(),
    }),
  );
}

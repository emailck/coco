import type { ServerResponse } from 'node:http';

export type NdjsonStream = {
  /** 客户端提前断开时触发 abort，用于取消上游模型调用 */
  signal: AbortSignal;
  /** 写入一行事件；连接已关闭时静默丢弃 */
  write: (event: unknown) => void;
  end: () => void;
};

/**
 * 打开 NDJSON 流式响应，并跟踪客户端是否已断开。
 *
 * 注意：必须监听 response 的 close。自 Node 16 起，request 的 close
 * 在请求体读完时就会触发，无法用来判断连接断开。
 */
export function openNdjsonStream(res: ServerResponse): NdjsonStream {
  res.writeHead(200, {
    'content-type': 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });

  const controller = new AbortController();
  res.once('close', () => {
    // 正常 end() 后同样会触发 close，此时 writableFinished 为 true，不算断连
    if (!res.writableFinished) controller.abort();
  });

  return {
    signal: controller.signal,
    write(event) {
      if (res.destroyed || res.writableEnded) return;
      res.write(`${JSON.stringify(event)}\n`);
    },
    end() {
      if (!res.writableEnded) res.end();
    },
  };
}

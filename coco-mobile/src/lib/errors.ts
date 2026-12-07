/** 统一提取错误信息，用于拼接给用户看的提示 */
export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'unknown_error';
}

/** 鉴权失效由 useAuthSession 统一处理（跳回登录并提示），业务代码遇到时应静默返回 */
export function isUnauthorized(error: unknown) {
  return error instanceof Error && error.message === 'unauthorized';
}

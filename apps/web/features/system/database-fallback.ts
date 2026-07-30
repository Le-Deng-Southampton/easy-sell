export class DatabaseUnavailableError extends Error {
  readonly status = 503;
  readonly code = "DATABASE_UNAVAILABLE";

  constructor(cause?: unknown) {
    super("数据库服务暂时不可用，请稍后重试。", cause === undefined ? undefined : { cause });
    this.name = "DatabaseUnavailableError";
  }
}

export function assertMemoryFallbackAllowed(
  cause?: unknown,
  nodeEnv = process.env.NODE_ENV,
  demoMode = process.env.DESKTOP_LOCAL_MODE === "1"
): void {
  if (nodeEnv === "production" && !demoMode) {
    throw new DatabaseUnavailableError(cause);
  }
}

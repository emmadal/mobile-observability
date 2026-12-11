/**
 * Runs `task` and resolves no sooner than `ms` after the call, so responses
 * that do different work (existing vs new account) take the same time.
 */
export async function withMinimumDuration<T>(ms: number, task: () => Promise<T>): Promise<T> {
  const started = Date.now();
  try {
    return await task();
  } finally {
    const remaining = ms - (Date.now() - started);
    if (remaining > 0) await new Promise((resolve) => setTimeout(resolve, remaining));
  }
}

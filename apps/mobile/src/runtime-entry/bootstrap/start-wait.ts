/**
 * R3 WP3 (`QAN-BL-MOB-07`) — how long the start waits for one answer. A connection that is accepted and then never answered
 * would otherwise hold the person on the start screen for ever: Android sets no limit of its own. After it the start fails as
 * unreachable, and they are offered a retry and a way out; an answer that comes later belongs to an attempt that has ended.
 */
export const START_ANSWER_LIMIT_MS = 15_000;

/** The answer, or `late()` once the limit has passed. */
export async function answerInTime<T>(answer: Promise<T>, late: () => T, limitMs: number = START_ANSWER_LIMIT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<T>((resolve, reject) => {
    timer = setTimeout(() => {
      try {
        resolve(late());
      } catch (cause) {
        reject(cause);
      }
    }, limitMs);
  });
  try {
    return await Promise.race([answer, limit]);
  } finally {
    clearTimeout(timer);
  }
}

import { createHash } from "node:crypto";

const maxAttempts = 5;
const windowMs = 15 * 60 * 1000;

interface Counter {
  failures: number;
  inProgress: number;
  /** Set by the first failure. */
  windowEndsAt?: number;
}

/** Returns a key of fixed size, so long usernames do not take up memory. */
function counterKey(username: string, ip: string | undefined): string {
  return createHash("sha256").update(`${ip} ${username.toLowerCase()}`).digest("base64");
}

/**
 * Limits failed logins per username, ignoring letter case, and client IP: five in a window of 15
 * minutes that starts with the first failure. The counters live in the memory of this limiter.
 */
export function createLoginLimiter() {
  const counters = new Map<string, Counter>();

  function discardExpired() {
    const now = Date.now();
    for (const [key, counter] of counters) {
      if (counter.windowEndsAt === undefined || counter.windowEndsAt > now) continue;
      clearFailures(key, counter);
    }
  }

  /** Keeps the counter while it has attempts in progress, because they still count. */
  function clearFailures(key: string, counter: Counter) {
    counter.failures = 0;
    counter.windowEndsAt = undefined;
    if (counter.inProgress === 0) counters.delete(key);
  }

  return {
    /**
     * Runs `logIn` unless the limit is reached. An undefined result is a failed login and any
     * other result a successful one, which clears the counter. If `logIn` throws, the attempt
     * does not count.
     */
    async attempt<T>(
      username: string,
      ip: string | undefined,
      logIn: () => Promise<T | undefined>,
    ): Promise<{ refused: true } | { refused: false; result: T | undefined }> {
      discardExpired();

      const key = counterKey(username, ip);
      const counter = counters.get(key) ?? { failures: 0, inProgress: 0 };
      if (counter.failures + counter.inProgress >= maxAttempts) return { refused: true };
      counters.set(key, counter);

      // Count the attempt before waiting for it, so parallel ones cannot exceed the limit.
      counter.inProgress++;
      let result: T | undefined;
      try {
        result = await logIn();
      } catch (error) {
        counter.inProgress--;
        if (counter.failures === 0 && counter.inProgress === 0) counters.delete(key);
        throw error;
      }
      counter.inProgress--;

      if (result === undefined) {
        // The previous window may have ended while the password was being checked.
        discardExpired();
        counters.set(key, counter);
        counter.failures++;
        counter.windowEndsAt ??= Date.now() + windowMs;
      } else {
        clearFailures(key, counter);
      }
      return { refused: false, result };
    },
  };
}

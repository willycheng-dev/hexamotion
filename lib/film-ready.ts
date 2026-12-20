/**
 * Device and codec queries can stay pending after interruption. An aborted
 * take must release its UI immediately. The original media promise may still
 * finish later and must never be allowed to arm a newer take.
 */
export function waitForDevice<T>(
  request: Promise<T>,
  signal: AbortSignal,
  milliseconds: number,
): Promise<T | undefined> {
  return new Promise<T | undefined>((resolve, reject) => {
    const cancel = () => finish(undefined);
    const timer = setTimeout(cancel, milliseconds);
    const clear = () => {
      clearTimeout(timer);
      signal.removeEventListener("abort", cancel);
    };
    function finish(result: T | undefined) {
      clear();
      resolve(result);
    }
    request.then(finish, (error) => {
      clear();
      reject(error);
    });
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel, { once: true });
  });
}
export type RecorderSetup = "audio" | "video" | "stream";

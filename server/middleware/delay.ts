import type { Response } from 'express';

/**
 * Waits `ms` milliseconds, or less if the client disconnects first. Resolves to `false` when the
 * client went away, so the caller can skip sending a response.
 */
export function waitFor(res: Response, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const onClose = () => {
      clearTimeout(timer);
      resolve(false);
    };
    const timer = setTimeout(() => {
      res.off('close', onClose);
      resolve(true);
    }, ms);
    res.once('close', onClose);
  });
}

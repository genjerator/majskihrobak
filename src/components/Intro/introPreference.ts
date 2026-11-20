/** Per-browser "don't show the intro again" preference. */

const SKIP_KEY = 'mh.skipIntro';

/** Whether the viewer asked not to see the intro again (per browser). */
export function introDismissed(): boolean {
  try {
    return localStorage.getItem(SKIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberSkip(skip: boolean): void {
  try {
    if (skip) localStorage.setItem(SKIP_KEY, '1');
    else localStorage.removeItem(SKIP_KEY);
  } catch {
    // Storage unavailable (private mode etc.): the intro just shows again next time.
  }
}

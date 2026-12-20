/**
 * Reference-counted body/html scroll lock so overlapping modals, sheets,
 * and route transitions never leave `overflow: hidden` stuck permanently.
 */
let lockCount = 0;
let savedBodyOverflow: string | null = null;
let savedHtmlOverflow: string | null = null;

export function acquireScrollLock(): () => void {
  if (typeof document === 'undefined') {
    return () => {};
  }

  if (lockCount === 0) {
    savedBodyOverflow = document.body.style.overflow;
    savedHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
  }
  lockCount += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount = Math.max(0, lockCount - 1);
    if (lockCount === 0) {
      document.body.style.overflow =
        savedBodyOverflow && savedBodyOverflow !== 'hidden' ? savedBodyOverflow : '';
      document.documentElement.style.overflow =
        savedHtmlOverflow && savedHtmlOverflow !== 'hidden' ? savedHtmlOverflow : '';
      savedBodyOverflow = null;
      savedHtmlOverflow = null;
    }
  };
}

export function resetAllScrollLocks(): void {
  if (typeof document === 'undefined') return;
  lockCount = 0;
  savedBodyOverflow = null;
  savedHtmlOverflow = null;
  if (document.body.style.overflow === 'hidden') {
    document.body.style.overflow = '';
  }
  if (document.documentElement.style.overflow === 'hidden') {
    document.documentElement.style.overflow = '';
  }
}

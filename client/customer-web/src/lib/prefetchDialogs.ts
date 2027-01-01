interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
}

export function canPrefetchOnCurrentConnection(
  connection: NetworkInformationLike | undefined = (
    globalThis.navigator as { connection?: NetworkInformationLike } | undefined
  )?.connection,
): boolean {
  if (!connection) return true;
  if (connection.saveData === true) return false;
  if (connection.effectiveType === 'slow-2g' || connection.effectiveType === '2g') {
    return false;
  }
  return true;
}

let prefetched = false;

export function prefetchLikelyCustomerDialogs(): void {
  if (prefetched || typeof window === 'undefined' || !canPrefetchOnCurrentConnection()) {
    return;
  }
  prefetched = true;

  const warm = () => {
    void import('../components/OutletMenuDialog');
    void import('../components/CartCheckoutDialog');
  };

  if ('requestIdleCallback' in window && typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(warm, { timeout: 3000 });
  } else {
    window.setTimeout(warm, 1500);
  }
}

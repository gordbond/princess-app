// Records the outcome of the service worker registration so the capability
// check can report it (a failure is shown, not swallowed).
export interface SwState {
  state: 'not-attempted' | 'pending' | 'ok' | 'error';
  error?: string;
}

export const swState: SwState = { state: 'not-attempted' };

let registration: ServiceWorkerRegistration | null = null;

/** Asks the browser to look for a newer version now (it also looks on launch). Resolves when the check is done. */
export async function checkForUpdate(): Promise<void> {
  try {
    await registration?.update();
  } catch {
    // Offline, or the server was unreachable: there is nothing newer to find.
  }
}

export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  swState.state = 'pending';
  navigator.serviceWorker
    // updateViaCache 'none': the worker script is always asked for fresh, never taken from the browser's own cache.
    .register('/sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      registration = reg;
      swState.state = 'ok';
    })
    .catch((err: unknown) => {
      swState.state = 'error';
      swState.error = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    });
}

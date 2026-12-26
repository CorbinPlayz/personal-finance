/* Plain-language messages for people. The technical code stays available for the diagnostics
   panel in Settings > Advanced; this is what everyone else sees. */
const RETRY = 'Please try again in a moment.';
const TABLE = [
  [/^auth\/(popup-closed-by-user|cancelled-popup-request|user-cancelled)$/, { message: 'The sign-in window was closed, so nothing happened.', retry: true }],
  [/^auth\/popup-blocked$/, { message: 'Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.', retry: true }],
  [/^auth\/(network-request-failed)$|^northstar\/offline$|^unavailable$|^deadline-exceeded$/, { message: 'We could not reach the internet. Check your connection and try again.', retry: true }],
  [/^auth\/(unauthorized-domain|operation-not-allowed|api-key-not-valid.*|invalid-api-key|configuration-not-found)$/, { message: 'Sign-in is not set up correctly for this site yet. Nothing was lost. Please try again later.', retry: false }],
  [/^auth\/(too-many-requests)$|^resource-exhausted$/, { message: 'Too many tries in a short time. Wait a minute and try again.', retry: true }],
  [/^auth\/(requires-recent-login|user-token-expired|id-token-expired)$/, { message: 'For your safety, please sign in again.', retry: true }],
  [/^(firestore\/)?permission-denied$/, { message: 'Northstar could not save to your account right now. Your data on this device is safe.', retry: true }],
  [/^(northstar\/conflict)$/, { message: 'Your data changed somewhere else, so nothing was overwritten. Open Settings to choose which copy to keep.', retry: false }],
  [/^northstar\/ai-update$/, { message: 'Jarvis is being updated. Please try again shortly.', retry: true }],
];
export function friendlyError(error, fallback = 'Something went wrong on our side.') {
  const raw = String(error?.code ?? error?.name ?? error ?? '').trim();
  const code = raw && raw !== 'Error' ? raw : '';
  for (const [re, out] of TABLE) if (re.test(code)) return { code, ...out };
  return { code, message: fallback + ' ' + RETRY, retry: true };
}
export const friendlyMessage = (error, fallback) => friendlyError(error, fallback).message;

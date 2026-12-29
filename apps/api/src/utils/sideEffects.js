/** Run non-critical async work without failing the HTTP response. */
export function runSideEffect(label, fn) {
  Promise.resolve(fn()).catch((error) => {
    console.error(`[side-effect] ${label}:`, error);
  });
}

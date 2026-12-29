/**
 * Ensures async route errors reach Express errorHandler instead of crashing the process.
 */
export function asyncHandler(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

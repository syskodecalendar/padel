export function notFoundHandler(req, res) {
  res.status(404).json({
    code: "ROUTE_NOT_FOUND",
    error: "The requested endpoint does not exist",
    requestId: req.requestId
  });
}

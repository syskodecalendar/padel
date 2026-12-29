// This namespace uses explicit bearer/body tokens only; browser cookies are ignored.
export function mobileTransport(req, res, next) {
  req.isMobileApi = true;
  res.locals.mobileApi = true;
  res.set("Cache-Control", "no-store");
  next();
}

export function mobileAuthFields(res, tokens) {
  if (!res.locals.mobileApi) return null;
  return {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    tokenType: "Bearer"
  };
}

export function verifyLocalIsolation() {
  if (process.env.LOCAL_ISOLATED !== "true") return;
  const db = new URL(process.env.DATABASE_URL);
  if (!["localhost", "127.0.0.1"].includes(db.hostname) || db.port !== "54329" ||
      db.pathname !== "/padel_club_local_dev" || db.username !== "padel_local") {
    throw new Error("Isolated local mode requires padel_local@127.0.0.1:54329/padel_club_local_dev.");
  }
  if (process.env.NODE_ENV !== "development") throw new Error("Isolated mode requires NODE_ENV=development.");
  for (const flag of ["BENEFIT_GATEWAY_ENABLED", "BENEFIT_PAY_ENABLED", "BENEFIT_ENABLED", "EAZY_GATEWAY_ENABLED", "EAZY_APPLE_PAY_ENABLED"]) {
    if (process.env[flag] === "true") throw new Error(`${flag} must stay disabled in isolated local mode.`);
  }
  for (const secret of ["MAILGUN_API_KEY", "RECAPTCHA_SECRET_KEY", "SMTP_PASS"]) {
    if (process.env[secret]?.trim()) throw new Error(`${secret} must stay empty in isolated local mode.`);
  }
  if (process.env.UPLOAD_ROOT_DIR !== "./uploads-local") throw new Error("Isolated mode requires ./uploads-local storage.");
}

import app from "./app.js";

const port = Number(process.env.PORT ?? 4000);

process.on("unhandledRejection", (reason) => {
  console.error("[api] Unhandled promise rejection (process kept alive):", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[api] Uncaught exception (process kept alive):", error);
});

app.listen(port, () => {
  console.log(`Padel API listening on http://0.0.0.0:${port} (LAN: http://<this-host-ip>:${port})`);
});

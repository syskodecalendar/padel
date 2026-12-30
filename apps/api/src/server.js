import app from "./app.js";

const port = Number(process.env.PORT ?? 4000);

if (process.env.LOCAL_ISOLATED === "true") {
  const { startGrowthWorker } = await import("./services/growth/worker.js");
  const stop = startGrowthWorker();
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
}

process.on("unhandledRejection", (reason) => {
  console.error("[api] Unhandled promise rejection (process kept alive):", reason);
});

process.on("uncaughtException", (error) => {
  console.error("[api] Uncaught exception (process kept alive):", error);
});

app.listen(port, () => {
  console.log(`Padel API listening on http://0.0.0.0:${port} (LAN: http://<this-host-ip>:${port})`);
});

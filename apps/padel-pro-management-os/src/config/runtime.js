export const isMockMode = String(import.meta.env.VITE_USE_MOCK_DATA ?? "false").toLowerCase() === "true";

export const mockLatencyMs = Number(import.meta.env.VITE_MOCK_LATENCY_MS ?? 180);

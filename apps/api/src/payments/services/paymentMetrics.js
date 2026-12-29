const counters = {
  payment_success_total: 0,
  payment_failed_total: 0,
  verification_failures_total: 0,
  duplicate_callbacks_total: 0
};

const latencies = {
  gateway_latency_ms: [],
  callback_latency_ms: []
};

const MAX_LATENCY_SAMPLES = 200;

function pushLatency(bucket, value) {
  bucket.push(value);
  if (bucket.length > MAX_LATENCY_SAMPLES) bucket.shift();
}

export function recordPaymentSuccess() {
  counters.payment_success_total += 1;
  logMetric("payment_success_total", counters.payment_success_total);
}

export function recordPaymentFailed() {
  counters.payment_failed_total += 1;
  logMetric("payment_failed_total", counters.payment_failed_total);
}

export function recordVerificationFailure() {
  counters.verification_failures_total += 1;
  logMetric("verification_failures_total", counters.verification_failures_total);
}

export function recordDuplicateCallback() {
  counters.duplicate_callbacks_total += 1;
  logMetric("duplicate_callbacks_total", counters.duplicate_callbacks_total);
}

export function recordGatewayLatency(ms) {
  pushLatency(latencies.gateway_latency_ms, ms);
  logMetric("gateway_latency_ms", ms);
}

export function recordCallbackLatency(ms) {
  pushLatency(latencies.callback_latency_ms, ms);
  logMetric("callback_latency_ms", ms);
}

function logMetric(name, value) {
  console.log(JSON.stringify({ metric: name, value, ts: new Date().toISOString() }));
}

export function getPaymentMetricsSnapshot() {
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
  return {
    ...counters,
    gateway_latency_avg_ms: avg(latencies.gateway_latency_ms),
    callback_latency_avg_ms: avg(latencies.callback_latency_ms)
  };
}

export function resetPaymentMetricsForTests() {
  for (const key of Object.keys(counters)) counters[key] = 0;
  latencies.gateway_latency_ms.length = 0;
  latencies.callback_latency_ms.length = 0;
}

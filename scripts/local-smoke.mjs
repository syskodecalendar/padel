import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = "http://127.0.0.1:4000";
let checks = 0;
async function call(path, { method = "GET", body, token, headers = {}, status = 200 } = {}) {
  const response = await fetch(`${base}${path}`, {
    method, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const data = await response.json();
  assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
  checks++;
  return { data, response };
}
await call("/health");
const prefix = "/api/mobile/v1";
const { data: login } = await call(`${prefix}/auth/login`, { method: "POST", body: { email: "member@padelclub.local", password: "Member@12345" } });
const token = login.accessToken;
assert.ok(token);
await call(`${prefix}/auth/me`, { token });
await call(`${prefix}/settings/public`);
await call(`${prefix}/about-facilities`);
await call(`${prefix}/equipment/bookable`);
const { data: courts } = await call(`${prefix}/courts`);
assert.ok(courts.length > 0);
const future = new Date(Date.now() + 7 * 86400000);
const date = future.toISOString().slice(0, 10);
const { data: window } = await call(`${prefix}/bookings/window-options?date=${date}`);
assert.ok(window.startTimes.length > 0);
const slot = window.startTimes[0];
const { data: options } = await call(`${prefix}/bookings/window-options?date=${date}&startTime=${slot.localTime}&durationMinutes=60`);
assert.ok(options.courts.length > 0);
const input = { courtId: options.courts[0].id, startTime: slot.startTimeIso, durationMinutes: 60, paymentMethod: "CASH_ON_ARRIVAL" };
await call(`${prefix}/bookings/quote`, { method: "POST", body: input, token });
const key = randomUUID();
const { data: booking } = await call(`${prefix}/bookings`, { method: "POST", body: input, token, headers: { "X-Idempotency-Key": key }, status: 201 });
assert.ok(booking.id);
assert.equal(booking.user?.passwordHash, undefined);
const { data: retry } = await call(`${prefix}/bookings`, { method: "POST", body: input, token, headers: { "X-Idempotency-Key": key }, status: 201 });
assert.equal(retry.id, booking.id);
await call(`${prefix}/bookings/${booking.id}`, { token });
await call(`${prefix}/bookings`, { token });
// A different member must not read this booking.
const register = await call("/api/auth/login", { method: "POST", headers: { Origin: "http://localhost:5173", "X-Auth-Portal": "admin" }, body: { email: "admin@padelclub.local", password: "Admin@123" } });
const cookies = register.response.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
const { data: webBookings } = await call("/api/bookings", { headers: { Cookie: cookies, "X-Auth-Portal": "admin" } });
assert.ok(webBookings.some(b => b.id === booking.id), "Web admin and mobile must share the same DB");
await call(`${prefix}/bookings/${booking.id}/cancel`, { method: "POST", token, body: { reason: "Local smoke check" }, status: 403 });
await call(`/api/bookings/${booking.id}/cancel`, { method: "POST", headers: { Cookie: cookies, Origin: "http://localhost:5173", "X-Auth-Portal": "admin" }, body: { reason: "Local smoke cleanup" } });
const { data: rotated } = await call(`${prefix}/auth/refresh`, { method: "POST", body: { refreshToken: login.refreshToken } });
await call(`${prefix}/auth/refresh`, { method: "POST", body: { refreshToken: login.refreshToken }, status: 401 });
await call(`${prefix}/auth/logout`, { method: "POST", body: { refreshToken: rotated.refreshToken } });
await call(`${prefix}/auth/me`, { token: rotated.accessToken, status: 401 });
for (const port of [5173, 5174]) {
  const response = await fetch(`http://127.0.0.1:${port}`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /<html/i);
  checks++;
}
console.log(`PASS: ${checks} live HTTP checks, including shared web/mobile booking, idempotent retry, cancellation policy, token rotation and logout.`);

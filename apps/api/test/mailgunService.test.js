import test from "node:test";
import assert from "node:assert/strict";
import {
  sendTransactionalEmail,
  TRANSACTIONAL_FROM,
  __setMailgunClientForTests,
  __resetMailgunClientForTests
} from "../src/services/mailgunService.js";

const ENV_KEYS = ["MAILGUN_API_KEY", "MAILGUN_DOMAIN", "MAILGUN_API_URL"];

function saveEnv() {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnv(snapshot) {
  for (const key of ENV_KEYS) {
    if (snapshot[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = snapshot[key];
    }
  }
}

test.afterEach(() => {
  __resetMailgunClientForTests();
});

test("TRANSACTIONAL_FROM is support@padeltourclub.com with display name", () => {
  assert.equal(TRANSACTIONAL_FROM, "Padel Tour Club <support@padeltourclub.com>");
});

test("sendTransactionalEmail skips when Mailgun is not configured", async () => {
  const snapshot = saveEnv();
  delete process.env.MAILGUN_API_KEY;
  delete process.env.MAILGUN_DOMAIN;

  try {
    const result = await sendTransactionalEmail({
      to: "user@example.com",
      subject: "Test",
      text: "Body"
    });
    assert.equal(result.delivered, false);
    assert.equal(result.mocked, true);
  } finally {
    restoreEnv(snapshot);
  }
});

test("sendTransactionalEmail uses messages.create with enforced sender", async () => {
  const snapshot = saveEnv();
  process.env.MAILGUN_API_KEY = "key-test";
  process.env.MAILGUN_DOMAIN = "padeltourclub.com";

  const calls = [];
  __setMailgunClientForTests({
    messages: {
      create: async (domain, message) => {
        calls.push({ domain, message });
        return { id: "<msg-test@padeltourclub.com>", message: "Queued" };
      }
    }
  });

  try {
    const result = await sendTransactionalEmail({
      to: "sneha.tom@syskode.com",
      subject: "Hello",
      text: "Congratulations",
      html: "<p>Congratulations</p>"
    });

    assert.equal(result.delivered, true);
    assert.equal(result.mocked, false);
    assert.equal(result.id, "<msg-test@padeltourclub.com>");
    assert.equal(calls.length, 1);
    assert.equal(calls[0].domain, "padeltourclub.com");
    assert.deepEqual(calls[0].message, {
      from: TRANSACTIONAL_FROM,
      to: ["sneha.tom@syskode.com"],
      subject: "Hello",
      text: "Congratulations",
      html: "<p>Congratulations</p>"
    });
  } finally {
    restoreEnv(snapshot);
  }
});

test("sendTransactionalEmail normalizes array recipients", async () => {
  const snapshot = saveEnv();
  process.env.MAILGUN_API_KEY = "key-test";
  process.env.MAILGUN_DOMAIN = "padeltourclub.com";

  const calls = [];
  __setMailgunClientForTests({
    messages: {
      create: async (domain, message) => {
        calls.push({ domain, message });
        return { id: "<msg-array@padeltourclub.com>" };
      }
    }
  });

  try {
    await sendTransactionalEmail({
      to: ["Alice <a@example.com>", "Bob <b@example.com>"],
      subject: "Broadcast",
      text: "Hi all"
    });
    assert.deepEqual(calls[0].message.to, ["Alice <a@example.com>", "Bob <b@example.com>"]);
  } finally {
    restoreEnv(snapshot);
  }
});

test("sendTransactionalEmail returns mocked result on Mailgun failure", async () => {
  const snapshot = saveEnv();
  process.env.MAILGUN_API_KEY = "key-test";
  process.env.MAILGUN_DOMAIN = "padeltourclub.com";

  __setMailgunClientForTests({
    messages: {
      create: async () => {
        throw new Error("Forbidden");
      }
    }
  });

  try {
    const result = await sendTransactionalEmail({
      to: "user@example.com",
      subject: "Fail",
      text: "Body"
    });
    assert.equal(result.delivered, false);
    assert.equal(result.mocked, true);
    assert.equal(result.error, "Forbidden");
  } finally {
    restoreEnv(snapshot);
  }
});

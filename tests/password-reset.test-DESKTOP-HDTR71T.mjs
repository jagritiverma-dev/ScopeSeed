import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import { startPhoneNumberApiMock } from "./helpers/phone-number-api-mock.mjs";

const root = fileURLToPath(new URL("../", import.meta.url));

async function availablePort() {
  const server = createServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Could not allocate a test port.");
  await new Promise((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
  return address.port;
}

async function waitForApi(child, url) {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    if (child.exitCode !== null)
      throw new Error("Password reset API exited before becoming ready.");
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("Password reset API did not become ready.");
}

function startApi(port, env = {}) {
  return spawn(process.execPath, ["server/index.mjs"], {
    cwd: root,
    stdio: "ignore",
    env: {
      ...process.env,
      HOST: "127.0.0.1",
      PORT: String(port),
      DATABASE_URL: "",
      DATABASE_INTERNAL_URL: "",
      DATABASE_EXTERNAL_URL: "",
      SOURCE_API_AUTO_START: "false",
      ...env,
    },
  });
}

async function stopChild(child) {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill();
    await new Promise((resolve) => child.once("exit", resolve));
  }
}

test("password reset emails one-time links and invalidates existing sessions", async () => {
  let email;
  const mailer = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    email = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ id: "email-test-id" }));
  });
  mailer.listen(0, "127.0.0.1");
  await once(mailer, "listening");
  const mailerAddress = mailer.address();
  if (!mailerAddress || typeof mailerAddress === "string")
    throw new Error("Could not start the email provider mock.");

  const port = await availablePort();
  const phoneApi = await startPhoneNumberApiMock();
  const apiOrigin = "http://127.0.0.1:5174";
  const child = startApi(port, {
    NODE_ENV: "test",
    ALLOWED_ORIGIN: apiOrigin,
    APP_ORIGIN: apiOrigin,
    RESEND_API_KEY: "test-api-key",
    AUTH_EMAIL_FROM: "ScopeSeed <test@example.test>",
    RESEND_API_URL: `http://127.0.0.1:${mailerAddress.port}/emails`,
    PYTHON_SOURCE_API_URL: phoneApi.url,
  });

  try {
    const base = `http://127.0.0.1:${port}`;
    await waitForApi(child, `${base}/health`);

    const registration = await fetch(`${base}/api/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "recovery@example.com",
        password: "CorrectHorse1!",
        name: "Recovery User",
        role: "client",
        mobileNumber: "9876543214",
      }),
    });
    assert.equal(registration.status, 200);
    const sessionCookie = registration.headers.get("set-cookie")?.split(";")[0];

    const unknownEmail = await fetch(`${base}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: apiOrigin,
      },
      body: JSON.stringify({ email: "unknown@example.com" }),
    });
    assert.equal(unknownEmail.status, 202);
    const unknownBody = await unknownEmail.json();
    assert.equal(email, undefined);

    const knownEmail = await fetch(`${base}/api/auth/forgot-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: apiOrigin,
      },
      body: JSON.stringify({ email: "recovery@example.com" }),
    });
    assert.equal(knownEmail.status, 202);
    assert.deepEqual(await knownEmail.json(), unknownBody);
    assert.deepEqual(email.to, ["recovery@example.com"]);

    const resetUrlText = email.text.match(/https?:\/\/\S+/)?.[0];
    assert.ok(resetUrlText);
    const resetUrl = new URL(resetUrlText);
    assert.equal(resetUrl.origin, apiOrigin);
    assert.equal(resetUrl.pathname, "/reset-password");
    const token = resetUrl.searchParams.get("token");
    assert.match(token ?? "", /^[A-Za-z0-9_-]{40,64}$/);

    const malformedReset = await fetch(`${base}/api/auth/reset-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: apiOrigin,
      },
      body: "null",
    });
    assert.equal(malformedReset.status, 400);

    const reset = await fetch(`${base}/api/auth/reset-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: apiOrigin,
      },
      body: JSON.stringify({
        token,
        password: "AnotherPass2@",
      }),
    });
    assert.equal(reset.status, 200);

    const oldSession = await fetch(`${base}/api/auth/session`, {
      headers: { cookie: sessionCookie ?? "" },
    });
    assert.equal(oldSession.status, 401);

    const oldPassword = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "recovery@example.com",
        password: "CorrectHorse1!",
      }),
    });
    assert.equal(oldPassword.status, 401);

    const newPassword = await fetch(`${base}/api/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "recovery@example.com",
        password: "AnotherPass2@",
      }),
    });
    assert.equal(newPassword.status, 200);

    const reusedToken = await fetch(`${base}/api/auth/reset-password`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: apiOrigin,
      },
      body: JSON.stringify({
        token,
        password: "AnotherPass2@",
      }),
    });
    assert.equal(reusedToken.status, 400);
  } finally {
    await stopChild(child);
    await phoneApi.close();
    await new Promise((resolve, reject) =>
      mailer.close((error) => (error ? reject(error) : resolve())),
    );
  }
});

test("password reset fails explicitly when Resend is not configured", async () => {
  const port = await availablePort();
  const child = startApi(port, {
    RESEND_API_KEY: "",
    AUTH_EMAIL_FROM: "",
  });

  try {
    const base = `http://127.0.0.1:${port}`;
    await waitForApi(child, `${base}/health`);
    const response = await fetch(`${base}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "user@example.com" }),
    });
    assert.equal(response.status, 503);
    assert.match((await response.json()).error, /RESEND_API_KEY/u);
  } finally {
    await stopChild(child);
  }
});

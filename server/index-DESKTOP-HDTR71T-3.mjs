import { createServer } from "node:http";
import { spawn } from "node:child_process";
import {
  createHash,
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import {
  handleErrorMiddleware,
  RequestError,
} from "./error-handler.mjs";
import { serveStatic } from "./static.mjs";
import { analyzePromptWithProviders } from "./analysis.mjs";
import {
  persistentAuth,
  initializeAuthStore,
  findAuthUserByEmail,
  createAuthUser,
  createAuthSession,
  createPasswordResetToken,
  deletePasswordResetToken,
  resetPasswordWithToken,
  findAuthSession,
  getDeveloperConnection,
  connectClientToDeveloper,
  disconnectClientFromDeveloper,
  createClientPromptRequest,
  listClientPromptRequests,
  listDeveloperPromptRequests,
  respondToClientPromptRequest,
  deleteAuthSession,
  createPromptHistoryEntry,
  listPromptHistory,
  ensureDemoAccount,
  closeAuthStore,
} from "./auth-store.mjs";
import { fetchGoogleSource } from "./source-fetch.mjs";
import { normalizeIndianPhoneNumber } from "./phone-number-service.mjs";

const port = Number(process.env.PORT ?? 3001);
const maxBodyBytes = 200_000;
const maxVoiceBodyBytes = 26 * 1024 * 1024;
const maxPromptLength = 50_000;
const maxPromptOutputBytes = 100_000;
const maxSourceTextLength = 50_000;
const sessionLifetimeMs = 7 * 24 * 60 * 60 * 1000;
const passwordResetTokenLifetimeMs = 30 * 60 * 1000;
const passwordResetRateWindowMs = 15 * 60 * 1000;
const passwordResetRateLimit = 5;
const allowedOrigin =
  process.env.ALLOWED_ORIGIN ||
  process.env.RENDER_EXTERNAL_URL ||
  "http://127.0.0.1:5173";
const host = process.env.HOST ?? "127.0.0.1";
const authUsers = new Map();
const authSessions = new Map();
const inMemoryPasswordResetTokens = new Map();
const passwordResetRateLimits = new Map();
const clientPromptRequests = new Map();
const developerConnections = new Map();
const inMemoryPromptHistory = new Map();
const demoEmail = "demo@scopeseed.com";
const clientDemoEmail = "client@scopeseed.com";
const clientDemoUserId = "client-demo-scopeseed-user";
const demoPassword = "DemoPass123!";
const registrationPasswordPattern = /^[A-Za-z0-9@#!]{1,25}$/;
const emailPattern =
  /^[^\s@]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;
const registrationEmailPattern =
  /^[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)*@[A-Za-z0-9]+(?:\.[A-Za-z0-9]+)+$/;

function parseCookies(request) {
  const cookies = {};
  for (const pair of String(request.headers.cookie ?? "").split(";")) {
    const separator = pair.indexOf("=");
    if (separator < 0) continue;
    cookies[pair.slice(0, separator).trim()] = pair.slice(separator + 1).trim();
  }
  return cookies;
}

async function authenticatedUser(request) {
  const sessionId = parseCookies(request).scopeseed_session;
  if (!sessionId) return null;
  if (persistentAuth) return findAuthSession(sessionId);

  const session = authSessions.get(sessionId);
  if (!session || session.expiresAt <= Date.now()) {
    authSessions.delete(sessionId);
    return null;
  }
  return session.user;
}

function setSessionCookie(response, sessionId) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.setHeader(
    "set-cookie",
    `scopeseed_session=${sessionId}; HttpOnly; SameSite=Lax; Path=/; Max-Age=604800${secure}`,
  );
}

function normalizeEmail(value) {
  if (typeof value !== "string") return null;
  const email = value.trim().toLowerCase();
  return emailPattern.test(email) ? email : null;
}

function normalizeRegistrationEmail(value) {
  const email = normalizeEmail(value);
  return email &&
    email.length <= 25 &&
    registrationEmailPattern.test(email)
    ? email
    : null;
}

function memoryDeveloperConnection(user) {
  if (user.role === "client") {
    const developer = developerConnections.get(user.id);
    return {
      developer: developer
        ? { name: developer.name, phoneNumber: developer.phoneNumber }
        : null,
      client: null,
    };
  }
  for (const [clientId, developer] of developerConnections) {
    if (developer.id !== user.id) continue;
    const client = [...authUsers.values()].find((account) => account.id === clientId);
    return {
      developer: null,
      client: client ? { name: client.name } : null,
    };
  }
  return { developer: null, client: null };
}

function hashPassword(password, salt = randomBytes(16).toString("base64")) {
  const hash = scryptSync(password, salt, 64).toString("base64");
  return { salt, hash };
}

function verifyPassword(password, stored) {
  if (!stored?.salt || !stored?.hash) return false;
  const actual = scryptSync(password, stored.salt, 64);
  const expected = Buffer.from(stored.hash, "base64");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function hashResetToken(token) {
  return createHash("sha256").update(token).digest("hex");
}

function isPasswordResetRateLimited(request) {
  const key = request.socket.remoteAddress ?? "unknown";
  const now = Date.now();
  const current = passwordResetRateLimits.get(key);
  if (!current || current.resetAt <= now) {
    passwordResetRateLimits.set(key, {
      count: 1,
      resetAt: now + passwordResetRateWindowMs,
    });
    return false;
  }
  if (current.count >= passwordResetRateLimit) return true;
  current.count += 1;
  return false;
}

function passwordResetOrigin(request) {
  const configuredOrigin =
    process.env.APP_ORIGIN?.trim() ||
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    request.headers.origin ||
    allowedOrigin;
  let origin;
  try {
    origin = new URL(configuredOrigin).origin;
  } catch {
    throw new RequestError(
      "Password reset links are not configured with a valid website URL.",
      503,
    );
  }
  if (process.env.NODE_ENV === "production" && !origin.startsWith("https://")) {
    throw new RequestError(
      "Password reset links require an HTTPS website URL.",
      503,
    );
  }
  return origin;
}

function passwordResetEmailConfig() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.AUTH_EMAIL_FROM?.trim();
  if (!apiKey || !from) {
    throw new RequestError(
      "Password reset email is not configured. Set RESEND_API_KEY and AUTH_EMAIL_FROM.",
      503,
    );
  }

  let emailApiUrl;
  try {
    emailApiUrl = new URL(
      process.env.RESEND_API_URL || "https://api.resend.com/emails",
    );
  } catch {
    throw new RequestError(
      "The password reset email provider URL is invalid.",
      503,
    );
  }
  const localTestUrl =
    process.env.NODE_ENV === "test" &&
    emailApiUrl.protocol === "http:" &&
    ["127.0.0.1", "localhost"].includes(emailApiUrl.hostname);
  if (emailApiUrl.protocol !== "https:" && !localTestUrl) {
    throw new RequestError(
      "The password reset email provider URL must use HTTPS.",
      503,
    );
  }
  return { apiKey, from, emailApiUrl };
}

async function sendPasswordResetEmail(email, resetUrl, config) {
  const response = await fetch(config.emailApiUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.from,
      to: [email],
      subject: "Reset your ScopeSeed password",
      text: `Use this one-time link to reset your password. It expires in 30 minutes:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Use this one-time link to reset your password. It expires in 30 minutes:</p><p><a href="${resetUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`The email provider returned HTTP ${response.status}.`);
  }
}

function sendJson(response, statusCode, body) {
  response.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let totalBytes = 0;

  for await (const chunk of request) {
    totalBytes += chunk.length;
    if (totalBytes > maxBodyBytes) {
      throw new RequestError("Request body is too large.", 413);
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new RequestError("Request body must be valid JSON.", 400);
  }
}

async function readRequestBody(request, maxBytes) {
  const chunks = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    totalBytes += chunk.length;
    if (totalBytes > maxBytes)
      throw new RequestError("The voice recording is too large.", 413);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

const server = createServer((request, response) => {
  void handleRequest(request, response).catch((error) => {
    handleErrorMiddleware(error, request, response);
  });
});

async function handleRequest(request, response) {
  if (request.url === "/health" && request.method === "GET") {
    sendJson(response, 200, { status: "ok" });
    return;
  }

  if (request.url === "/api/source/voice/transcribe" && request.method === "POST") {
    try {
      const pythonApi = process.env.PYTHON_SOURCE_API_URL?.replace(/\/$/, "");
      if (!pythonApi)
        throw new RequestError("Voice transcription service is unavailable.", 503);
      const contentType = request.headers["content-type"];
      if (!contentType?.startsWith("multipart/form-data"))
        throw new RequestError("Content-Type must be multipart/form-data.", 415);
      const body = await readRequestBody(request, maxVoiceBodyBytes);
      const pythonResponse = await fetch(`${pythonApi}/voice/transcribe`, {
        method: "POST",
        headers: { "Content-Type": contentType },
        body,
        signal: AbortSignal.timeout(120000),
      });
      const result = await pythonResponse.json().catch(() => null);
      if (!pythonResponse.ok) {
        const detail =
          typeof result?.detail === "string"
            ? result.detail
            : "Voice transcription failed.";
        throw new RequestError(detail, pythonResponse.status);
      }
      sendJson(response, 200, {
        text: typeof result?.text === "string" ? result.text : "",
      });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        statusCode: 502,
        message: "Voice transcription failed.",
      });
    }
    return;
  }

  if (request.url === "/api/source/fetch" && request.method === "POST") {
    try {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      const url = typeof body?.url === "string" ? body.url.trim() : "";
      if (!url)
        throw new RequestError(
          "Enter a website or Google Drive link.",
          400,
        );
      let text = "";
      const pythonApi = process.env.PYTHON_SOURCE_API_URL?.replace(/\/$/, "");
      if (pythonApi) {
        const pythonResponse = await fetch(`${pythonApi}/source/fetch`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url }),
          signal: AbortSignal.timeout(25000),
        });
        const pythonResult = await pythonResponse.json().catch(() => null);
        if (!pythonResponse.ok) {
          const detail =
            typeof pythonResult?.detail === "string"
              ? pythonResult.detail
              : "The source URL could not be fetched.";
          throw new RequestError(detail, pythonResponse.status === 422 ? 422 : 502);
        }
        text = typeof pythonResult?.text === "string" ? pythonResult.text : "";
      } else {
        text = await fetchGoogleSource(url);
      }
      if (!text?.trim())
        throw new RequestError(
          "No readable text was found in this Google Drive file.",
          422,
        );
      const sourceText =
        text.length > maxSourceTextLength
          ? `${text.slice(0, maxSourceTextLength)}\n\n[Source text truncated to 50,000 characters.]`
          : text;
      sendJson(response, 200, { text: sourceText });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        statusCode: 502,
        message: "The source URL could not be fetched.",
      });
    }
    return;
  }

  if (
    request.url?.startsWith("/api/auth/") ||
    request.url === "/api/connections" ||
    request.url?.startsWith("/api/connections/") ||
    request.url?.startsWith("/api/client-requests")
  ) {
    const origin = request.headers.origin;
    if (origin && origin !== allowedOrigin) {
      sendJson(response, 403, { error: "Origin not allowed." });
      return;
    }
  }

  if (
    request.url === "/api/auth/forgot-password" &&
    request.method === "POST"
  ) {
    try {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const emailConfig = passwordResetEmailConfig();
      const resetOrigin = passwordResetOrigin(request);
      const body = await readJsonBody(request);
      const email = normalizeEmail(body?.email);
      if (!email) throw new RequestError("Enter a valid email address.", 400);
      if (isPasswordResetRateLimited(request)) {
        throw new RequestError(
          "Too many password reset requests. Please try again later.",
          429,
        );
      }

      const account = persistentAuth
        ? await findAuthUserByEmail(email)
        : authUsers.get(email);
      if (account) {
        const token = randomBytes(32).toString("base64url");
        const tokenHash = hashResetToken(token);
        const expiresAt = Date.now() + passwordResetTokenLifetimeMs;
        if (persistentAuth) {
          await createPasswordResetToken(tokenHash, account.id, expiresAt);
        } else {
          for (const [storedHash, storedToken] of inMemoryPasswordResetTokens) {
            if (
              storedToken.userId === account.id ||
              storedToken.expiresAt <= Date.now()
            ) {
              inMemoryPasswordResetTokens.delete(storedHash);
            }
          }
          inMemoryPasswordResetTokens.set(tokenHash, {
            userId: account.id,
            expiresAt,
          });
        }

        const resetUrl = new URL("/reset-password", resetOrigin);
        resetUrl.searchParams.set("token", token);
        try {
          await sendPasswordResetEmail(email, resetUrl.toString(), emailConfig);
        } catch (error) {
          console.error("Password reset email delivery failed.", error);
          try {
            if (persistentAuth) {
              await deletePasswordResetToken(tokenHash);
            } else {
              inMemoryPasswordResetTokens.delete(tokenHash);
            }
          } catch (cleanupError) {
            console.error(
              "Could not remove an undelivered password reset token.",
              cleanupError,
            );
          }
        }
      }

      sendJson(response, 202, {
        message:
          "If an account exists for that email, a password reset link will be sent.",
      });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "The password reset request could not be completed.",
      });
    }
    return;
  }

  if (
    request.url === "/api/auth/reset-password" &&
    request.method === "POST"
  ) {
    try {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      const token = typeof body?.token === "string" ? body.token.trim() : "";
      if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
        throw new RequestError(
          "This password reset link is invalid or has expired.",
          400,
        );
      }
      if (
        typeof body?.password !== "string" ||
        !registrationPasswordPattern.test(body.password)
      ) {
        throw new RequestError(
          "Use 1–25 characters with letters, numbers, and only @, #, or !.",
          400,
        );
      }

      const tokenHash = hashResetToken(token);
      let updated = false;
      if (persistentAuth) {
        const password = hashPassword(body.password);
        updated = await resetPasswordWithToken(
          tokenHash,
          password.salt,
          password.hash,
        );
      } else {
        const reset = inMemoryPasswordResetTokens.get(tokenHash);
        if (reset && reset.expiresAt > Date.now()) {
          const account = [...authUsers.values()].find(
            (user) => user.id === reset.userId,
          );
          if (account) {
            account.password = hashPassword(body.password);
            updated = true;
            for (const [storedHash, storedToken] of inMemoryPasswordResetTokens) {
              if (storedToken.userId === reset.userId) {
                inMemoryPasswordResetTokens.delete(storedHash);
              }
            }
            for (const [sessionId, session] of authSessions) {
              if (session.user.id === reset.userId) {
                authSessions.delete(sessionId);
              }
            }
          }
        }
        inMemoryPasswordResetTokens.delete(tokenHash);
      }
      if (!updated) {
        throw new RequestError(
          "This password reset link is invalid or has expired.",
          400,
        );
      }
      sendJson(response, 200, {
        message: "Password updated. Sign in with your new password.",
      });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "The password could not be reset.",
      });
    }
    return;
  }

  if (request.url === "/api/auth/session" && request.method === "GET") {
    const sessionId = parseCookies(request).scopeseed_session;
    let session = null;
    if (sessionId) {
      session = persistentAuth
        ? await findAuthSession(sessionId).catch(() => null)
        : authSessions.get(sessionId);
    }
    if (!session || (!persistentAuth && session.expiresAt <= Date.now())) {
      if (sessionId && !persistentAuth) authSessions.delete(sessionId);
      sendJson(response, 401, { error: "Not authenticated." });
      return;
    }
    sendJson(response, 200, { user: persistentAuth ? session : session.user });
    return;
  }

  if (request.url === "/api/auth/register" && request.method === "POST") {
    try {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      const email = normalizeRegistrationEmail(body?.email);
      if (!email) {
        throw new RequestError(
          "Use up to 25 characters with letters, numbers, @, and dots, and include a valid domain.",
          400,
        );
      }
      if (typeof body.password !== "string" || !body.password) {
        throw new RequestError("Enter your password.", 400);
      }
      if (!registrationPasswordPattern.test(body.password)) {
        throw new RequestError(
          "Use 1–25 characters with letters, numbers, and only @, #, or !.",
          400,
        );
      }
      if (persistentAuth) {
        if (await findAuthUserByEmail(email)) {
          throw new RequestError(
            "An account already exists for this email address.",
            409,
          );
        }
      } else if (authUsers.has(email)) {
        throw new RequestError(
          "An account already exists for this email address.",
          409,
        );
      }
      const name = typeof body.name === "string" ? body.name.trim() : "";
      if (!name) throw new RequestError("Enter your name.", 400);
      const role = ["freelancer", "client", "developer", "general"].includes(
        body.role,
      )
        ? body.role
        : "general";
      if (typeof body.mobileNumber !== "string") {
        throw new RequestError("Enter a valid 10-digit Indian mobile number.", 400);
      }
      const phoneNumber = await normalizeIndianPhoneNumber(body.mobileNumber);
      const interests = Array.isArray(body.interests)
        ? body.interests
            .filter((interest) => typeof interest === "string")
            .map((interest) => interest.trim())
            .filter(Boolean)
            .slice(0, 12)
        : [];
      const password = hashPassword(body.password);
      const user = {
        id: randomUUID(),
        name,
        email,
        role,
        phoneNumber,
        interests,
      };
      if (persistentAuth) {
        await createAuthUser({ ...user, password });
      } else {
        authUsers.set(email, { ...user, password });
      }

      const sessionId = randomBytes(32).toString("base64url");
      const session = {
        id: user.id,
        name: user.name,
        role: user.role,
        phoneNumber: user.phoneNumber,
      };
      if (persistentAuth) {
        await createAuthSession(
          sessionId,
          user.id,
          Date.now() + sessionLifetimeMs,
        );
      } else {
        authSessions.set(sessionId, {
          user: session,
          expiresAt: Date.now() + sessionLifetimeMs,
        });
      }
      setSessionCookie(response, sessionId);
      sendJson(response, 200, { user: session });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "The account could not be created.",
      });
    }
    return;
  }

  if (request.url === "/api/auth/login" && request.method === "POST") {
    try {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      const email = normalizeEmail(body?.email);
      if (!email) throw new RequestError("Enter a valid email address.", 400);
      if (typeof body.password !== "string" || body.password.length === 0) {
        throw new RequestError("Enter your password.", 400);
      }
      const account = persistentAuth
        ? await findAuthUserByEmail(email)
        : authUsers.get(email);
      const passwordRecord = persistentAuth
        ? { salt: account?.password_salt, hash: account?.password_hash }
        : account?.password;
      if (persistentAuth && account) {
        account.password = passwordRecord;
      }
      if (!account || !verifyPassword(body.password, account.password)) {
        throw new RequestError("Email or password is incorrect.", 401);
      }
      if (body.role !== undefined) {
        if (body.role !== "client" && body.role !== "freelancer") {
          throw new RequestError(
            "Select Client or Freelancer / Developer to sign in.",
            400,
          );
        }
        const accountRole = account.role === "client" ? "client" : "freelancer";
        if (body.role !== accountRole) {
          const accountRoleLabel =
            accountRole === "client" ? "Client" : "Freelancer / Developer";
          throw new RequestError(
            `This account was registered as ${accountRoleLabel}. Select ${accountRoleLabel} to sign in.`,
            403,
          );
        }
      }
      const sessionId = randomBytes(32).toString("base64url");
      const session = {
        id: account.id,
        name: account.name,
        role: account.role,
        phoneNumber: account.phone_number ?? account.phoneNumber ?? null,
      };
      if (persistentAuth) {
        await createAuthSession(
          sessionId,
          account.id,
          Date.now() + sessionLifetimeMs,
        );
      } else {
        authSessions.set(sessionId, {
          user: session,
          expiresAt: Date.now() + sessionLifetimeMs,
        });
      }
      setSessionCookie(response, sessionId);
      sendJson(response, 200, { user: session });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "Sign-in could not be completed.",
      });
    }
    return;
  }

  if (request.url === "/api/auth/logout" && request.method === "POST") {
    const sessionId = parseCookies(request).scopeseed_session;
    if (persistentAuth) {
      await deleteAuthSession(sessionId).catch(() => {});
    } else if (sessionId) {
      authSessions.delete(sessionId);
    }
    response.setHeader(
      "set-cookie",
      `scopeseed_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0${process.env.NODE_ENV === "production" ? "; Secure" : ""}`,
    );
    sendJson(response, 200, { loggedOut: true });
    return;
  }

  if (
    request.url === "/api/connections/current" &&
    request.method === "GET"
  ) {
    const user = await authenticatedUser(request);
    if (!user) {
      sendJson(response, 401, { error: "Sign in to view developer connections." });
      return;
    }
    if (user.role !== "client" && !["developer", "freelancer"].includes(user.role)) {
      sendJson(response, 403, { error: "This account cannot view developer connections." });
      return;
    }
    const connection = persistentAuth
      ? await getDeveloperConnection(user.id, user.role)
      : memoryDeveloperConnection(user);
    sendJson(response, 200, {
      connection,
      demoAccount: user.id === clientDemoUserId && user.role === "client",
    });
    return;
  }

  if (
    request.url === "/api/connections/demo-request-complete" &&
    request.method === "POST"
  ) {
    const user = await authenticatedUser(request);
    if (!user) {
      sendJson(response, 401, { error: "Sign in to complete a demo request." });
      return;
    }
    if (user.id !== clientDemoUserId || user.role !== "client") {
      sendJson(response, 403, {
        error: "Only the signed-in demo client can end a demo request connection.",
      });
      return;
    }
    const disconnected = persistentAuth
      ? await disconnectClientFromDeveloper(user.id)
      : developerConnections.delete(user.id);
    if (!disconnected) {
      sendJson(response, 409, {
        error: "There is no developer connection to end.",
      });
      return;
    }
    sendJson(response, 200, { disconnected: true });
    return;
  }

  if (
    request.url === "/api/connections" &&
    request.method === "POST"
  ) {
    try {
      const user = await authenticatedUser(request);
      if (!user) {
        sendJson(response, 401, { error: "Sign in as a client to connect with a developer." });
        return;
      }
      if (user.role !== "client") {
        sendJson(response, 403, { error: "Only client accounts can connect with a developer." });
        return;
      }
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      if (typeof body?.mobileNumber !== "string") {
        throw new RequestError("Enter a valid 10-digit Indian developer mobile number.", 400);
      }
      const phoneNumber = await normalizeIndianPhoneNumber(body.mobileNumber);

      let result;
      if (persistentAuth) {
        result = await connectClientToDeveloper(user.id, phoneNumber);
      } else {
        const developers = [...authUsers.values()].filter(
          (account) =>
            ["developer", "freelancer"].includes(account.role) &&
            account.phoneNumber === phoneNumber,
        );
        if (!developers.length) result = { status: "not-found" };
        else if (developers.length > 1) result = { status: "ambiguous" };
        else {
          const developer = developers[0];
          const assignedElsewhere = [...developerConnections.entries()].some(
            ([clientId, assignedDeveloper]) =>
              assignedDeveloper.id === developer.id && clientId !== user.id,
          );
          if (assignedElsewhere) result = { status: "busy" };
          else {
            developerConnections.set(user.id, developer);
            result = {
              status: "connected",
              developer: {
                name: developer.name,
                phoneNumber: developer.phoneNumber,
              },
            };
          }
        }
      }

      if (result.status === "not-found") {
        sendJson(response, 404, {
          error: "No developer account was found with that mobile number. Check the number and try again.",
        });
        return;
      }
      if (result.status === "ambiguous") {
        sendJson(response, 409, {
          error: "More than one developer account uses that mobile number. Ask the developer for a unique number.",
        });
        return;
      }
      if (result.status === "busy") {
        sendJson(response, 409, {
          error: "This developer is busy with another client. Please try a different developer.",
        });
        return;
      }
      if (result.status !== "connected") {
        sendJson(response, 404, { error: "The client account could not be found." });
        return;
      }
      sendJson(response, 200, {
        connection: { developer: result.developer, client: null },
        demoAccount: user.id === clientDemoUserId,
      });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "The developer connection could not be completed.",
      });
    }
    return;
  }

  const requestPath = new URL(request.url ?? "/", "http://localhost").pathname;
  if (requestPath === "/api/client-requests") {
    const user = await authenticatedUser(request);
    if (!user) {
      sendJson(response, 401, { error: "Sign in to view client requests." });
      return;
    }

    if (request.method === "GET") {
      if (user.role === "client") {
        const requests = persistentAuth
          ? await listClientPromptRequests(user.id)
          : [...clientPromptRequests.values()]
              .filter((item) => item.clientId === user.id)
              .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
        sendJson(response, 200, { requests });
        return;
      }
      if (!["developer", "freelancer"].includes(user.role)) {
        sendJson(response, 403, {
          error: "Only client and developer accounts can view client requests.",
        });
        return;
      }
      const requests = persistentAuth
        ? await listDeveloperPromptRequests(user.id)
        : [...clientPromptRequests.values()]
            .filter((item) => item.developerId === user.id)
            .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
      sendJson(response, 200, { requests });
      return;
    }

    if (request.method === "POST") {
      try {
        if (user.role !== "client") {
          throw new RequestError(
            "Only client accounts can submit a request to a developer.",
            403,
          );
        }
        if (!request.headers["content-type"]?.startsWith("application/json")) {
          throw new RequestError("Content-Type must be application/json.", 415);
        }
        const body = await readJsonBody(request);
        if (!body || typeof body !== "object" || Array.isArray(body)) {
          throw new RequestError("Request body must be a JSON object.", 400);
        }
        const prompt =
          typeof body.prompt === "string" ? body.prompt.trim() : "";
        if (!prompt) {
          throw new RequestError("Describe your project request.", 400);
        }
        if (prompt.length > maxPromptLength) {
          throw new RequestError(
            `Prompt text must be ${maxPromptLength.toLocaleString()} characters or fewer.`,
            413,
          );
        }
        const title =
          body.title === undefined
            ? ""
            : typeof body.title === "string"
              ? body.title.trim()
              : null;
        if (title === null) {
          throw new RequestError("Project name must be text.", 400);
        }
        if (title.length > 160) {
          throw new RequestError("Project name must be 160 characters or fewer.", 400);
        }
        const deadline =
          body.deadline === undefined
            ? ""
            : typeof body.deadline === "string"
              ? body.deadline.trim()
              : null;
        const budget =
          body.budget === undefined
            ? ""
            : typeof body.budget === "string"
              ? body.budget.trim()
              : null;
        if (deadline === null || budget === null) {
          throw new RequestError(
            "Deadline and budget details must be text.",
            400,
          );
        }
        if (deadline.length > 160 || budget.length > 160) {
          throw new RequestError(
            "Deadline and budget details must be 160 characters or fewer.",
            400,
          );
        }
        const referenceValues = body.references ?? [];
        if (
          !Array.isArray(referenceValues) ||
          referenceValues.length > 20 ||
          referenceValues.some((value) => typeof value !== "string")
        ) {
          throw new RequestError("References must be a list of up to 20 URLs.", 400);
        }
        const references = referenceValues
          .map((value) => value.trim())
          .filter(Boolean);
        for (const reference of references) {
          let url;
          try {
            url = new URL(reference);
          } catch {
            throw new RequestError("Enter complete http or https reference URLs.", 400);
          }
          if (
            !["http:", "https:"].includes(url.protocol) ||
            reference.length > 2048
          ) {
            throw new RequestError("Enter complete http or https reference URLs.", 400);
          }
        }

        const newRequest = {
          id: randomUUID(),
          clientId: user.id,
          title: title || "Client project request",
          prompt,
          deadline,
          budget,
          references,
        };
        let savedRequest;
        if (persistentAuth) {
          savedRequest = await createClientPromptRequest(newRequest);
        } else {
          const developer = developerConnections.get(user.id);
          if (developer) {
            savedRequest = {
              ...newRequest,
              developerId: developer.id,
              clientName: user.name,
              status: "pending",
              developerReply: null,
              createdAt: new Date().toISOString(),
              respondedAt: null,
            };
            clientPromptRequests.set(savedRequest.id, savedRequest);
          }
        }
        if (!savedRequest) {
          throw new RequestError(
            "Connect with a developer before submitting your prompt.",
            409,
          );
        }
        sendJson(response, 201, {
          request: { ...savedRequest, clientName: user.name },
        });
      } catch (error) {
        handleErrorMiddleware(error, request, response, {
          message: "The prompt could not be submitted.",
        });
      }
      return;
    }

    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }

  const promptReplyMatch = requestPath.match(
    /^\/api\/client-requests\/([0-9a-f-]{36})\/reply$/i,
  );
  if (promptReplyMatch && request.method === "PATCH") {
    try {
      const user = await authenticatedUser(request);
      if (!user) {
        throw new RequestError("Sign in as a developer to respond.", 401);
      }
      if (!["developer", "freelancer"].includes(user.role)) {
        throw new RequestError(
          "Only developer accounts can respond to client requests.",
          403,
        );
      }
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      const reply = typeof body?.reply === "string" ? body.reply.trim() : "";
      if (!reply) throw new RequestError("Enter a response for the client.", 400);
      if (reply.length > 5000) {
        throw new RequestError("Your response must be 5,000 characters or fewer.", 400);
      }

      const requestId = promptReplyMatch[1];
      let updatedRequest;
      if (persistentAuth) {
        updatedRequest = await respondToClientPromptRequest(
          user.id,
          requestId,
          reply,
        );
      } else {
        const current = clientPromptRequests.get(requestId);
        if (current?.developerId === user.id) {
          updatedRequest = {
            ...current,
            developerReply: reply,
            status: "responded",
            respondedAt: new Date().toISOString(),
          };
          clientPromptRequests.set(requestId, updatedRequest);
        }
      }
      if (!updatedRequest) {
        throw new RequestError("This client request was not found.", 404);
      }
      sendJson(response, 200, { request: updatedRequest });
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "The response could not be sent.",
      });
    }
    return;
  }

  if (
    requestPath === "/api/prompt-history" ||
    requestPath === "/api/prompt-history/pdf"
  ) {
    const origin = request.headers.origin;
    if (origin && origin !== allowedOrigin) {
      sendJson(response, 403, { error: "Origin not allowed." });
      return;
    }

    const user = await authenticatedUser(request);
    if (!user) {
      sendJson(response, 401, { error: "Not authenticated." });
      return;
    }

    if (requestPath === "/api/prompt-history" && request.method === "POST") {
      if (!request.headers["content-type"]?.startsWith("application/json")) {
        throw new RequestError("Content-Type must be application/json.", 415);
      }
      const body = await readJsonBody(request);
      const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) throw new RequestError("Enter prompt text to save.", 400);
      if (prompt.length > maxPromptLength) {
        throw new RequestError(
          `Prompt text must be ${maxPromptLength.toLocaleString()} characters or fewer.`,
          413,
        );
      }
      let output = null;
      if (body.output !== undefined) {
        if (
          !body.output ||
          typeof body.output !== "object" ||
          Array.isArray(body.output) ||
          typeof body.output.original_request !== "string" ||
          body.output.original_request.trim() !== prompt
        ) {
          throw new RequestError(
            "Analysis output must correspond to the saved prompt.",
            400,
          );
        }
        const outputJson = JSON.stringify(body.output);
        if (Buffer.byteLength(outputJson, "utf8") > maxPromptOutputBytes) {
          throw new RequestError("Analysis output is too large to save.", 413);
        }
        output = body.output;
      }

      const id = randomUUID();
      const entry = persistentAuth
        ? await createPromptHistoryEntry(id, user.id, prompt, output)
        : {
            id,
            prompt,
            output,
            createdAt: new Date().toISOString(),
          };
      if (!persistentAuth) {
        const history = inMemoryPromptHistory.get(user.id) ?? [];
        history.unshift(entry);
        inMemoryPromptHistory.set(user.id, history);
      }
      sendJson(response, 201, { prompt: entry });
      return;
    }

    if (requestPath === "/api/prompt-history" && request.method === "GET") {
      const prompts = persistentAuth
        ? await listPromptHistory(user.id)
        : (inMemoryPromptHistory.get(user.id) ?? []);
      sendJson(response, 200, { prompts });
      return;
    }

    if (requestPath === "/api/prompt-history/pdf" && request.method === "GET") {
      const prompts = persistentAuth
        ? await listPromptHistory(user.id)
        : (inMemoryPromptHistory.get(user.id) ?? []);
      const pythonApi = process.env.PYTHON_SOURCE_API_URL?.replace(/\/$/, "");
      if (!pythonApi)
        throw new RequestError("PDF export service is unavailable.", 503);
      const pythonResponse = await fetch(`${pythonApi}/prompt-history/pdf`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompts: prompts.map(({ prompt, output, createdAt }) => ({
            prompt,
            output: output ?? null,
            created_at: createdAt,
          })),
        }),
        signal: AbortSignal.timeout(30000),
      });
      if (!pythonResponse.ok) {
        const result = await pythonResponse.json().catch(() => null);
        const detail =
          typeof result?.detail === "string"
            ? result.detail
            : "Prompt history PDF could not be generated.";
        throw new RequestError(detail, 502);
      }
      response.writeHead(200, {
        "content-type": "application/pdf",
        "content-disposition": 'attachment; filename="prompt-history.pdf"',
        "cache-control": "no-store",
      });
      response.end(Buffer.from(await pythonResponse.arrayBuffer()));
      return;
    }

    sendJson(response, 405, { error: "Method not allowed." });
    return;
  }

  const isUpdatedAnalysis = requestPath === "/api/analyze/updated";
  if (requestPath === "/api/analyze" || isUpdatedAnalysis) {
    if (request.method !== "POST") {
      sendJson(response, 405, { error: "Method not allowed." });
      return;
    }

    const origin = request.headers.origin;
    if (origin && origin !== allowedOrigin) {
      sendJson(response, 403, { error: "Origin not allowed." });
      return;
    }

    if (!request.headers["content-type"]?.startsWith("application/json")) {
      sendJson(response, 415, {
        error: "Content-Type must be application/json.",
      });
      return;
    }

    try {
      const body = await readJsonBody(request);
      const text = isUpdatedAnalysis ? body?.originalInput : body?.text;
      if (typeof text !== "string") {
        throw new RequestError(
          isUpdatedAnalysis
            ? "Updated analysis must include originalInput."
            : "Request must include prompt text.",
          400,
        );
      }
      if (text.length > maxPromptLength) {
        throw new RequestError(
          `Prompt text must be ${maxPromptLength.toLocaleString()} characters or fewer.`,
          413,
        );
      }
      if (!text.trim()) {
        throw new RequestError("Enter prompt text to analyze.", 400);
      }
      if (
        isUpdatedAnalysis &&
        (!Array.isArray(body.clarificationAnswers) ||
          body.clarificationAnswers.length === 0)
      ) {
        throw new RequestError(
          "Updated analysis requires at least one answered clarification question.",
          400,
        );
      }

      const result = await analyzePromptWithProviders(text, {
        analysisProvider: "experientiallabs",
        clarificationAnswers: body.clarificationAnswers ?? [],
      });
      sendJson(response, 200, result);
    } catch (error) {
      handleErrorMiddleware(error, request, response, {
        message: "An unexpected analysis server error occurred.",
      });
    }
    return;
  }

  if (
    process.env.SERVE_STATIC === "true" &&
    (await serveStatic(request, response))
  ) {
    return;
  }
  sendJson(response, 404, { error: "Not found." });
}

server.on("error", (error) => {
  console.error("Could not start the local server.", error);
  process.exitCode = 1;
});

let sourceApiChild = null;
if (process.env.SOURCE_API_AUTO_START === "true") {
  const pythonExecutable =
    process.env.PYTHON_EXECUTABLE ||
    (process.platform === "win32" ? "python" : "python3");
  sourceApiChild = spawn(
    pythonExecutable,
    [
      "-m",
      "uvicorn",
      "server.source_api:app",
      "--host",
      "127.0.0.1",
      "--port",
      "8000",
    ],
    {
      cwd: process.cwd(),
      stdio: "inherit",
      env: process.env,
    },
  );
  sourceApiChild.on("error", (error) => {
    console.error("Could not start the Python source extraction API.", error);
  });
}

initializeAuthStore()
  .then(async () => {
    const demoPasswordRecord = hashPassword(demoPassword);
    const demoUser = {
      id: "demo-scopeseed-user",
      name: "ScopeSeed Demo",
      email: demoEmail,
      role: "freelancer",
      password: demoPasswordRecord,
    };
    const clientDemoUser = {
      id: clientDemoUserId,
      name: "ScopeSeed Client Demo",
      email: clientDemoEmail,
      role: "client",
      password: hashPassword(demoPassword),
    };
    if (persistentAuth) {
      await ensureDemoAccount(demoUser);
      await ensureDemoAccount(clientDemoUser);
    } else {
      authUsers.set(demoEmail, demoUser);
      authUsers.set(clientDemoEmail, clientDemoUser);
    }
    server.listen(port, host, () => {
      console.info(
        `ScopeSeed server listening on ${host}:${server.address().port}`,
      );
    });
  })
  .catch((error) => {
    console.error("Could not initialize the authentication database.", error);
    process.exitCode = 1;
  });

process.on("SIGINT", async () => {
  server.close();
  await closeAuthStore();
  sourceApiChild?.kill();
});

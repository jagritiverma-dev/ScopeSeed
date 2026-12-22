import type { WorkingIdentity } from "../types/preferences";

// Backend contract: cookie sessions; never persist credentials or trust browser auth flags.
const configuredBase = import.meta.env?.VITE_AUTH_API_BASE as
  string | undefined;
const base =
  configuredBase?.startsWith("/") && !configuredBase.startsWith("//")
    ? configuredBase.replace(/\/$/, "")
    : import.meta.env?.DEV || import.meta.env?.PROD
      ? "/api/auth"
      : "";
export const authAvailable = Boolean(base);
export const passwordResetAvailable = authAvailable;
export const onboardingRoles = [
  "freelancer",
  "client",
  "developer",
  "general",
] as const;
export function onboardingRole(value: unknown): WorkingIdentity {
  return onboardingRoles.includes(value as (typeof onboardingRoles)[number])
    ? (value as WorkingIdentity)
    : "general";
}
export type AuthUser = {
  id: string;
  name: string;
  role: WorkingIdentity;
  phoneNumber?: string | null;
};
let sessionRequest: Promise<AuthUser | null> | null = null;
let sessionRequestAt = 0;
const sessionCacheLifetimeMs = 15_000;

export function invalidateAuthSessionCache() {
  sessionRequest = null;
  sessionRequestAt = 0;
}

async function request(path: string, body?: object): Promise<unknown> {
  if (!authAvailable)
    throw new Error(
      "Account services are not connected yet. Your request remains available in this tab.",
    );
  const response = await fetch(`${base}/${path}`, {
    method: body ? "POST" : "GET",
    credentials: "same-origin",
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (response.status === 401 && path === "session") return null;
  if (!response.ok) {
    let message = "";
    try {
      const body = (await response.json()) as { error?: unknown };
      if (typeof body.error === "string") message = body.error;
    } catch {
      // Use the generic request message when the response body is not JSON.
    }
    throw new Error(
      response.status === 429
        ? "Too many attempts. Please try again later."
        : message ||
            "The account service could not complete this request. Check your details and try again.",
    );
  }
  if (response.status === 204) return null;
  return response.json();
}
export async function getAuthSession(): Promise<AuthUser | null> {
  if (!authAvailable) return null;
  const now = Date.now();
  if (!sessionRequest || now - sessionRequestAt >= sessionCacheLifetimeMs) {
    sessionRequestAt = now;
    sessionRequest = request("session")
      .then((result) => {
        if (result === null) return null;
        const user = (result as { user?: Partial<AuthUser> })?.user;
        if (
          !user ||
          typeof user.id !== "string" ||
          !user.id ||
          typeof user.name !== "string" ||
          !user.name ||
          (user.phoneNumber !== undefined &&
            user.phoneNumber !== null &&
            typeof user.phoneNumber !== "string")
        )
          throw new Error("The account service returned an invalid session.");
        return {
          id: user.id,
          name: user.name,
          role: onboardingRole(user.role),
          phoneNumber: user.phoneNumber ?? null,
        };
      })
      .catch((error) => {
        sessionRequest = null;
        sessionRequestAt = 0;
        throw error;
      });
  }
  return sessionRequest;
}
export async function authenticate(
  mode: "login" | "register",
  input: {
    email: string;
    password: string;
    name?: string;
    role?: WorkingIdentity;
    mobileNumber?: string;
    interests?: string[];
  },
) {
  invalidateAuthSessionCache();
  await request(mode, input);
  const user = await getAuthSession();
  if (!user)
    throw new Error(
      "No authenticated session was established. Complete any required email verification, then sign in.",
    );
  return user;
}
export async function logout() {
  await request("logout", {});
  invalidateAuthSessionCache();
}
export async function requestPasswordReset(email: string) {
  if (!passwordResetAvailable)
    throw new Error("Password recovery is not connected yet.");
  await request("forgot-password", { email });
}
export async function resetPassword(token: string, password: string) {
  if (!passwordResetAvailable)
    throw new Error("Password recovery is not connected yet.");
  invalidateAuthSessionCache();
  await request("reset-password", { token, password });
}

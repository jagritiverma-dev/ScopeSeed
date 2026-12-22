# Frontend authentication boundary

`src/shared/utils/auth.ts` is the only account API adapter. No credentials or account records are persisted by the frontend. Password login and registration use server-verified credentials and secure HttpOnly cookie sessions. Existing legacy browser keys are ignored.

Configure `VITE_AUTH_API_BASE=/api/auth` for password authentication.

Set `DATABASE_URL` in the backend environment to your PostgreSQL connection URL.
For a Render service in the same account and region as its database, prefer the
database's internal URL. Use the external URL for local development or other
hosting locations. Render-hosted Postgres uses SSL automatically. Persistent
tables are created on server startup for accounts, sessions, password reset
tokens, prompt history, developer connections, and client requests.

### Connect an existing Render deployment

1. Open the backend web service in Render, then **Environment**.
2. Set `DATABASE_URL` to the plain connection URL from the database's **Connect**
   menu. Do not include Markdown brackets, `mailto:`, or escaped underscores.
3. Check any existing `DATABASE_INTERNAL_URL` and `DATABASE_EXTERNAL_URL`
   settings: they take priority and must point to the same database. Remove
   stale overrides when using only `DATABASE_URL`.
4. Select **Save, rebuild, and deploy**. Local `.env` changes do not update a
   deployed Render service; database passwords must stay in backend secrets,
   never in a `VITE_*` variable or committed source.
5. After startup succeeds, verify registration, logout/sign-in, and saving and
   reopening a prompt result. Verify the saved result remains after a restart.

See [Render's database connection guide](https://render.com/docs/postgresql-creating-connecting)
and [environment variable guide](https://render.com/docs/configure-environment-variables).

The login page exposes password recovery whenever `VITE_AUTH_API_BASE` is
configured. Password recovery sends one-time links through Resend. Configure
`RESEND_API_KEY`, `AUTH_EMAIL_FROM`, and `APP_ORIGIN` in the server environment.
Without the email settings, the API reports that recovery is unavailable.
The reset token is stored as a SHA-256 hash, expires after 30 minutes, can be
used once, and invalidates existing sessions when redeemed. Reset requests
return a generic response to avoid revealing whether an email has an account.
Resend's `onboarding@resend.dev` sender is restricted to testing with the
Resend account's own email; use a verified domain for other recipients.

For internal/external failover configuration, set both:

- `DATABASE_INTERNAL_URL`: Render private PostgreSQL hostname. Preferred by Render services.
- `DATABASE_EXTERNAL_URL`: external PostgreSQL hostname. Used when the internal URL is unreachable.
- `DATABASE_URL`: legacy fallback URL; it is used outside Render when neither of the specific variables is set.

- `POST /register`: `{ email, password, name, role?, mobileNumber }`; requires a valid 10-digit Indian mobile number for every account type, stored with the `+91` country code. Creates the account and establishes a secure HttpOnly cookie session.
- `POST /login`: `{ email, password }`; verifies credentials and establishes a secure HttpOnly cookie session.
- `GET /session`: `{ user: { id, role } }`; return 401 for guests. The frontend verifies this after login/registration and before bypassing the guest allowance. Browser flags are never authentication.
- `POST /forgot-password`: `{ email }`; sends a one-time reset link when an account exists and the email provider is configured.
- `POST /reset-password`: `{ token, password }`; updates the password and invalidates the reset token and existing sessions.
- `GET /api/client-requests`: returns a client's submissions or the prompts assigned to a developer.
- `POST /api/client-requests`: submits a prompt to the client's connected developer.
- `PATCH /api/client-requests/:id/reply`: lets the assigned developer reply; clients see the reply in their dashboard.
- Internal `POST /phone/normalize`: `{ mobileNumber }`; the FastAPI source service validates Indian numbers with Python `phonenumbers` and returns E.164 format for registration and developer lookup.

When all three database URL variables are unset, the server uses process-memory
storage. This fallback is lost on restart and is not shared across replicas;
configure PostgreSQL before accepting real accounts on the deployed website.

Signed-in users can save homepage prompts and their generated analysis through
`POST /api/prompt-history`, read only their own entries through
`GET /api/prompt-history`, and download their entries through
`GET /api/prompt-history/pdf`. Prompt rows are scoped by the authenticated
session's user ID. The dashboard and PDF include the analysis explanations;
the PDF also shows an example explanation for each saved analysis. It is
rendered by the internal FastAPI source service using `fpdf2`; timestamps are
shown in `Asia/Kolkata`.

Use server-side authorization, credential validation, CSRF protection, rate limiting, session expiry, and guest quota enforcement. Frontend role selection only personalizes the UI. API failures must use appropriate non-2xx status codes. Configure a request size limit and never log passwords.

Without configuration, production hides credential and recovery forms. Development renders validation UI but cannot log in or create accounts. Requests time out after 20 seconds. Passwords only exist in form/request memory and are never written to browser storage.

## Routes

- `/welcome`: optional role selection; passes role through registration URL and Sign In links.
- `/register`: direct registration defaults to `general`; `/login`: existing users.
- `/demo?role=freelancer` (also client, developer, general): choose a public sample workspace. Open Demo enters `/workspace` using isolated providers. Reset Demo discards only sample edits; Exit Demo restores real providers. Refresh seeds fresh sample data and retains the selected entry role for the tab.
- `/preview?role=developer` (same role options): development-only workspace preview. Route, link and persisted preview mode are all guarded with `import.meta.env.DEV`. Never grants authentication or changes guest quota.

Homepage drafts remain in their separate sessionStorage key through account navigation. Report access and copying do not require authentication. Demo/preview workspaces use existing samples; submitted requests use the server-side TokenRouter analysis service.

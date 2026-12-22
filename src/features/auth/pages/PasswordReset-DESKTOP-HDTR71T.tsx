import { useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, LockKeyhole } from "lucide-react";
import { Logo } from "../../../shared/components/shared";
import { routes } from "../../../app/routes";
import { resetPassword } from "../../../shared/utils/auth";
import "../styles/auth.css";

const RESET_PASSWORD_PATTERN = /^[A-Za-z0-9@#!]{1,25}$/;

export function PasswordReset() {
  const location = useLocation();
  const navigate = useNavigate();
  const [token] = useState(
    () => new URLSearchParams(location.search).get("token") ?? "",
  );
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (location.search && token) {
      navigate(location.pathname, { replace: true });
    }
  }, [location.pathname, location.search, navigate, token]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    setError("");
    if (!token) {
      setError("This reset link is invalid or has expired. Request a new one.");
      return;
    }
    if (!RESET_PASSWORD_PATTERN.test(password)) {
      setError(
        "Use 1–25 characters with letters, numbers, and only @, #, or !.",
      );
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      await resetPassword(token, password);
      setPassword("");
      setConfirmPassword("");
      setSuccess(true);
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "The password could not be reset.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page">
      <header className="auth-header">
        <div className="auth-header-inner">
          <Logo />
          <Link className="auth-back" to={routes.home.href}>
            <ArrowLeft size={18} aria-hidden="true" />
            Back to website
          </Link>
        </div>
      </header>
      <main className="auth-main">
        <section
          className="auth-card auth-reset-card"
          aria-labelledby="reset-title"
        >
          <div className="auth-card-heading">
            <span className="auth-mode-label">Account recovery</span>
            <h1 id="reset-title">Choose a new password</h1>
            <p>Reset links are one-time use and expire after 30 minutes.</p>
          </div>
          {success ? (
            <div className="auth-reset-complete">
              <p className="auth-message success" role="status">
                Password updated. Sign in with your new password.
              </p>
              <Link
                className="auth-submit auth-reset-signin"
                to={routes.login.href}
              >
                Go to sign in
              </Link>
            </div>
          ) : !token ? (
            <div className="auth-reset-complete">
              <p className="auth-message error" role="alert">
                This reset link is invalid or has expired. Request a new one.
              </p>
              <Link className="auth-reset-back" to={routes.login.href}>
                Return to sign in
              </Link>
            </div>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              <label>
                <span>New password</span>
                <div className="auth-input">
                  <LockKeyhole size={18} aria-hidden="true" />
                  <input
                    name="password"
                    type="password"
                    autoComplete="new-password"
                    minLength={1}
                    maxLength={25}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                    autoFocus
                  />
                </div>
              </label>
              <label>
                <span>Confirm new password</span>
                <div className="auth-input">
                  <LockKeyhole size={18} aria-hidden="true" />
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    minLength={1}
                    maxLength={25}
                    value={confirmPassword}
                    onChange={(event) => setConfirmPassword(event.target.value)}
                    required
                  />
                </div>
              </label>
              {error && (
                <p className="auth-message error" role="alert">
                  {error}
                </p>
              )}
              <button
                className="auth-submit"
                type="submit"
                disabled={submitting}
              >
                {submitting ? "Please wait..." : "Update password"}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}

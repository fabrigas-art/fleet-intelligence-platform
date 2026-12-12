import { useState, type FormEvent } from "react";
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { apiRequest } from "../lib/api";
import { useAuth } from "../store/auth";

type LoginResponse = { user: { id: string; name: string; email: string; role: string; companyId?: string }; accessToken: string };
const loginSchema = z.object({ email: z.string().email("Enter a valid work email"), password: z.string().min(1, "Enter your password"), rememberMe: z.boolean() });
type LoginValues = z.infer<typeof loginSchema>;
export default function Login() {
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [resetPassword, setResetPassword] = useState("");
  const [forgotError, setForgotError] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const setSession = useAuth((state) => state.setSession);
  const navigate = useNavigate();
  const { register, handleSubmit, getValues, formState: { errors, isSubmitting } } = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: import.meta.env.DEV ? "admin@northstar.example" : "", password: "", rememberMe: false },
  });
  async function submit(values: LoginValues) {
    setError("");
    setSuccess("");
    try {
      const session = await apiRequest<LoginResponse>("/auth/login", { method: "POST", body: JSON.stringify(values) });
      setSession(session.user, session.accessToken);
      navigate("/");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to sign in.");
    }
  }
  async function requestPasswordReset(event: FormEvent) {
    event.preventDefault();
    setForgotBusy(true);
    setForgotError("");
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL ?? "http://localhost:4000/api"}/auth/forgot-password`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ email: forgotEmail }),
      });
      const body = await response.json().catch(() => ({})) as { message?: string; error?: { message?: string } };
      if (!response.ok) throw new Error(body.error?.message ?? body.message ?? "Password reset is unavailable.");
      const developmentToken = response.headers.get("x-development-reset-token");
      if (developmentToken) {
        setResetToken(developmentToken);
        setForgotError("Development reset token received. Set a new password below.");
      } else {
        setSuccess(body.message ?? "If the account exists, reset instructions will be sent.");
        setForgotOpen(false);
      }
    } catch (reason) {
      setForgotError(reason instanceof Error ? reason.message : "Password reset could not be requested.");
    } finally {
      setForgotBusy(false);
    }
  }
  async function resetPasswordNow(event: FormEvent) {
    event.preventDefault();
    setForgotBusy(true);
    setForgotError("");
    try {
      await apiRequest<{ message: string }>("/auth/reset-password", { method: "POST", body: JSON.stringify({ token: resetToken, password: resetPassword }) });
      setForgotOpen(false);
      setResetToken("");
      setResetPassword("");
      setSuccess("Password updated. Sign in with your new password.");
    } catch (reason) {
      setForgotError(reason instanceof Error ? reason.message : "Password reset could not be completed.");
    } finally {
      setForgotBusy(false);
    }
  }
  return <div className="login-page"><div className="login-card"><div className="login-brand"><span className="brand-mark"><Activity size={18} /></span><span>Fleet Intelligence</span></div><div className="login-title"><h1>Welcome back</h1><p>Sign in to your fleet workspace.</p></div><form onSubmit={handleSubmit(submit)}>
    <label className="form-label">Work email<div className="input-wrap"><Mail size={16} /><input type="email" autoComplete="email" {...register("email")} /></div>{errors.email && <small className="field-error">{errors.email.message}</small>}</label>
    <label className="form-label">Password<div className="input-wrap"><LockKeyhole size={16} /><input type={showPassword ? "text" : "password"} autoComplete="current-password" {...register("password")} /><button type="button" className="password-toggle" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword(!showPassword)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button></div>{errors.password && <small className="field-error">{errors.password.message}</small>}</label>
    <div className="login-options"><label><input type="checkbox" {...register("rememberMe")} /> Remember me</label><button type="button" className="text-button" onClick={() => { setForgotEmail(getValues("email")); setForgotError(""); setResetToken(""); setForgotOpen(true); }}>Forgot password?</button></div>
    {error && <div className="form-error" role="alert">{error}</div>}
    {success && <div className="form-success" role="status">{success}</div>}
    <button className="button button-primary login-submit" disabled={isSubmitting}>{isSubmitting ? "Signing in..." : "Sign in"} {!isSubmitting && <ArrowRight size={16} />}</button>
  </form>{import.meta.env.DEV && <><div className="login-divider"><span>DEVELOPMENT ACCESS</span></div><p className="login-hint">Use the seeded account described in the project README. This demo sign-in requires the API and database to be running.</p></>}<div className="login-foot">Protected by enterprise-grade security <span>·</span> v1.0</div></div>
    {forgotOpen && <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !forgotBusy) setForgotOpen(false); }}><section className="record-dialog" role="dialog" aria-modal="true" aria-labelledby="forgot-title"><div className="task-dialog-heading"><div><h2 id="forgot-title">Reset your password</h2><p>We’ll send reset instructions if this email belongs to an account.</p></div><button className="icon-button" aria-label="Close password reset" disabled={forgotBusy} onClick={() => setForgotOpen(false)}><X size={15} /></button></div>{!resetToken ? <form onSubmit={(event) => void requestPasswordReset(event)}><label>Email address<input type="email" autoComplete="email" required value={forgotEmail} onChange={(event) => setForgotEmail(event.target.value)} /></label>{forgotError && <p className="form-error" role="alert">{forgotError}</p>}<div className="record-dialog-actions"><button className="button button-quiet" type="button" onClick={() => setForgotOpen(false)}>Cancel</button><button className="button button-primary" type="submit" disabled={forgotBusy}>{forgotBusy ? "Sending…" : "Request reset"}</button></div></form> : <form onSubmit={(event) => void resetPasswordNow(event)}><label>Development reset token<input value={resetToken} onChange={(event) => setResetToken(event.target.value)} required minLength={32} /></label><label>New password<input type="password" autoComplete="new-password" value={resetPassword} onChange={(event) => setResetPassword(event.target.value)} required minLength={12} /></label>{forgotError && <p className="form-success" role="status">{forgotError}</p>}<div className="record-dialog-actions"><button className="button button-quiet" type="button" onClick={() => setForgotOpen(false)}>Cancel</button><button className="button button-primary" type="submit" disabled={forgotBusy}>{forgotBusy ? "Updating…" : "Update password"}</button></div></form>}</section></div>}
  </div>;
}

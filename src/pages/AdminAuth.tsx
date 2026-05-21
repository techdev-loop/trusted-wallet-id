import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { toast } from "sonner";
import { apiRequest, ApiError } from "@/lib/api";
import { effectiveAdminCaps, getPostAuthPath } from "@/lib/admin-capabilities";
import { getSession, setSession } from "@/lib/session";
import FIUlinkAuthLayout from "@/components/landing/FIUlinkAuthLayout";

type AuthUser = {
  id: string;
  email: string;
  role: "user" | "admin" | "compliance";
  adminCaps?: string[];
};

const AdminAuth = () => {
  const navigate = useNavigate();
  const [authTab, setAuthTab] = useState<"password" | "otp">("otp");

  useEffect(() => {
    const s = getSession();
    if (!s?.token) {
      return;
    }
    if (s.user.role !== "admin" && s.user.role !== "compliance") {
      return;
    }
    const caps = effectiveAdminCaps(s.user.role, s.user.adminCaps);
    if (caps.length > 0) {
      navigate("/admin", { replace: true });
    }
  }, [navigate]);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submittingPassword, setSubmittingPassword] = useState(false);

  const [otpStep, setOtpStep] = useState<"email" | "code">("email");
  const [otp, setOtp] = useState("");
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [submittingOtp, setSubmittingOtp] = useState(false);

  const finishAdminSession = (user: AuthUser) => {
    if (user.role !== "admin" && user.role !== "compliance") {
      toast.error("This account does not have admin access.");
      navigate("/dashboard");
      return;
    }
    navigate(getPostAuthPath(user));
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      return;
    }
    try {
      setSubmittingPassword(true);
      const result = await apiRequest<{ token: string; refreshToken: string; user: AuthUser }>(
        "/auth/admin/login-password",
        {
          method: "POST",
          body: { email: email.trim().toLowerCase(), password },
        }
      );
      setSession({
        token: result.token,
        refreshToken: result.refreshToken,
        user: result.user,
      });
      toast.success("Signed in.");
      finishAdminSession(result.user);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Sign-in failed";
      toast.error(message);
    } finally {
      setSubmittingPassword(false);
    }
  };

  const handleOtpEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      return;
    }
    try {
      setSubmittingEmail(true);
      const result = await apiRequest<{
        message: string;
        email: string;
        otpRequired?: boolean;
        token?: string;
        refreshToken?: string;
        user?: AuthUser;
      }>("/auth/signup", {
        method: "POST",
        body: { email: email.trim().toLowerCase() },
      });

      if (result.otpRequired === false && result.token && result.user) {
        setSession({ token: result.token, refreshToken: result.refreshToken, user: result.user });
        toast.success("Signed in (OTP disabled in this environment).");
        finishAdminSession(result.user);
        return;
      }

      setOtpStep("code");
      toast.success(`Verification code sent to ${email.trim()}`);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to send code";
      toast.error(message);
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleOtpVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) {
      return;
    }
    try {
      setSubmittingOtp(true);
      const result = await apiRequest<{ token: string; refreshToken: string; user: AuthUser }>("/auth/verify-otp", {
        method: "POST",
        body: {
          email: email.trim().toLowerCase(),
          otpCode: otp,
        },
      });
      setSession({
        token: result.token,
        refreshToken: result.refreshToken,
        user: result.user,
      });
      toast.success("Verified.");
      finishAdminSession(result.user);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Verification failed";
      toast.error(message);
    } finally {
      setSubmittingOtp(false);
    }
  };

  return (
    <FIUlinkAuthLayout
      title="Admin access"
      subtitle={
        authTab === "otp" && otpStep === "code"
          ? "Enter the verification code sent to your email."
          : "Institutional operators: email code or password (if enabled for your account)."
      }
      sideTitle="Resolve. Attest. Disclose."
      sideBody="Three distinct data planes — registry, institutional, and disclosure — with bilateral resolution events fully audited and MLAT-ready exports for authority workflows."
      footerLink={{ label: "Regular user sign-in →", to: "/auth" }}
    >
      <div className="fl-auth-tabs">
        <button
          type="button"
          className={`fl-auth-tab ${authTab === "otp" ? "active" : ""}`}
          onClick={() => setAuthTab("otp")}
        >
          Email code
        </button>
        <button
          type="button"
          className={`fl-auth-tab ${authTab === "password" ? "active" : ""}`}
          onClick={() => setAuthTab("password")}
        >
          Password
        </button>
      </div>

      {authTab === "password" ? (
        <form onSubmit={handlePasswordSubmit} className="fl-form">
          <div className="fl-field">
            <label htmlFor="admin-email-pw">Email</label>
            <input
              id="admin-email-pw"
              type="email"
              autoComplete="email"
              placeholder="admin@yourcompany.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="fl-field">
            <label htmlFor="admin-password">Password</label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="fl-btn fl-btn-primary" disabled={submittingPassword}>
            Sign in <span className="fl-arrow">→</span>
          </button>
        </form>
      ) : otpStep === "email" ? (
        <form onSubmit={handleOtpEmailSubmit} className="fl-form">
          <div className="fl-field">
            <label htmlFor="admin-email-otp">Email</label>
            <input
              id="admin-email-otp"
              type="email"
              placeholder="admin@yourcompany.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="fl-btn fl-btn-primary" disabled={submittingEmail}>
            Send code <span className="fl-arrow">→</span>
          </button>
        </form>
      ) : (
        <form onSubmit={handleOtpVerify} className="fl-form">
          <div className="fl-field">
            <label>Verification code</label>
            <InputOTP maxLength={6} value={otp} onChange={setOtp}>
              <InputOTPGroup className="w-full justify-between gap-1.5">
                <InputOTPSlot index={0} />
                <InputOTPSlot index={1} />
                <InputOTPSlot index={2} />
                <InputOTPSlot index={3} />
                <InputOTPSlot index={4} />
                <InputOTPSlot index={5} />
              </InputOTPGroup>
            </InputOTP>
          </div>
          <button type="submit" className="fl-btn fl-btn-primary" disabled={otp.length < 6 || submittingOtp}>
            Verify &amp; continue <span className="fl-arrow">→</span>
          </button>
          <button
            type="button"
            className="fl-auth-switch"
            style={{ marginTop: 0 }}
            onClick={() => {
              setOtpStep("email");
              setOtp("");
            }}
          >
            Use a different email
          </button>
        </form>
      )}
    </FIUlinkAuthLayout>
  );
};

export default AdminAuth;

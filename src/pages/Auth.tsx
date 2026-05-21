import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { toast } from "sonner";
import { apiRequest, ApiError } from "@/lib/api";
import { getPostAuthPath } from "@/lib/admin-capabilities";
import { setSession } from "@/lib/session";
import FIUlinkAuthLayout from "@/components/landing/FIUlinkAuthLayout";

type AuthUser = {
  id: string;
  email: string;
  role: "user" | "admin" | "compliance";
  adminCaps?: string[];
};

const Auth = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">(
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );
  const [loginPanel, setLoginPanel] = useState<"otp" | "password">(
    searchParams.get("admin") === "password" ? "password" : "otp"
  );
  const [step, setStep] = useState<"email" | "otp">("email");
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [submittingEmail, setSubmittingEmail] = useState(false);
  const [submittingOtp, setSubmittingOtp] = useState(false);
  const [submittingAdminPassword, setSubmittingAdminPassword] = useState(false);

  const navigateAfterAuth = (user: AuthUser) => {
    navigate(getPostAuthPath(user));
  };

  const switchPanel = (panel: "otp" | "password") => {
    setLoginPanel(panel);
    setStep("email");
    setOtp("");
    setAdminPassword("");
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) {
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
        body: { email },
      });

      if (result.otpRequired === false && result.token && result.user) {
        setSession({
          token: result.token,
          refreshToken: result.refreshToken,
          user: result.user,
        });
        toast.success("OTP is disabled in this environment. Signed in directly.");
        navigateAfterAuth(result.user);
        return;
      }

      setStep("otp");
      toast.success(`Verification code sent to ${email}`);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to send verification code";
      toast.error(message);
    } finally {
      setSubmittingEmail(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otp.length < 6) {
      return;
    }

    try {
      setSubmittingOtp(true);
      const result = await apiRequest<{ token: string; refreshToken: string; user: AuthUser }>("/auth/verify-otp", {
        method: "POST",
        body: { email, otpCode: otp },
      });

      setSession({
        token: result.token,
        refreshToken: result.refreshToken,
        user: result.user,
      });

      toast.success("Verification complete. Redirecting...");
      navigateAfterAuth(result.user);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Failed to verify OTP";
      toast.error(message);
    } finally {
      setSubmittingOtp(false);
    }
  };

  const handleAdminPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !adminPassword) {
      return;
    }
    try {
      setSubmittingAdminPassword(true);
      const result = await apiRequest<{ token: string; refreshToken: string; user: AuthUser }>(
        "/auth/admin/login-password",
        {
          method: "POST",
          body: { email: email.trim().toLowerCase(), password: adminPassword },
        }
      );
      setSession({
        token: result.token,
        refreshToken: result.refreshToken,
        user: result.user,
      });
      toast.success("Signed in.");
      navigateAfterAuth(result.user);
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Sign-in failed";
      toast.error(message);
    } finally {
      setSubmittingAdminPassword(false);
    }
  };

  const cardTitle =
    loginPanel === "password" ? "Admin sign-in" : mode === "signin" ? "Welcome back" : "Request access";

  const cardSubtitle =
    loginPanel === "password"
      ? "Password sign-in for admin and compliance accounts."
      : step === "email"
        ? "Enter your email to receive a verification code."
        : "Enter the 6-digit code sent to your email.";

  return (
    <FIUlinkAuthLayout
      title={cardTitle}
      subtitle={cardSubtitle}
      sideTitle="The registry that links verified identity to on-chain activity."
      sideBody="FIUlink connects regulated institutions to the people and entities behind a wallet address. Built in Singapore for VASPs, banks, FIUs, and fintechs under FATF, MAS, MiCA, and FinCEN regimes."
      footerLink={{ label: "Dedicated admin sign-in →", to: "/auth/admin" }}
    >
      <div className="fl-auth-tabs">
        <button
          type="button"
          className={`fl-auth-tab ${loginPanel === "otp" ? "active" : ""}`}
          onClick={() => switchPanel("otp")}
        >
          Email code
        </button>
        <button
          type="button"
          className={`fl-auth-tab ${loginPanel === "password" ? "active" : ""}`}
          onClick={() => switchPanel("password")}
        >
          Admin password
        </button>
      </div>

      {loginPanel === "otp" ? (
        <>
          {step === "email" ? (
            <form onSubmit={handleEmailSubmit} className="fl-form">
              <div className="fl-field">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  placeholder="you@institution.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  autoComplete="email"
                />
              </div>
              {mode === "signup" ? (
                <p className="fl-form-note">
                  By creating an account, you agree to our <Link to="/terms">Terms</Link> and{" "}
                  <Link to="/privacy">Privacy Policy</Link>.
                </p>
              ) : null}
              <button type="submit" className="fl-btn fl-btn-primary" disabled={submittingEmail}>
                Continue <span className="fl-arrow">→</span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleOtpSubmit} className="fl-form">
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
                  setStep("email");
                  setOtp("");
                }}
              >
                Use a different email
              </button>
            </form>
          )}
          <div className="fl-auth-switch">
            {mode === "signin" ? (
              <>
                Don&apos;t have access?{" "}
                <button type="button" onClick={() => setMode("signup")}>
                  Request access
                </button>
              </>
            ) : (
              <>
                Already registered?{" "}
                <button type="button" onClick={() => setMode("signin")}>
                  Sign in
                </button>
              </>
            )}
          </div>
        </>
      ) : (
        <form onSubmit={handleAdminPasswordSubmit} className="fl-form">
          <div className="fl-field">
            <label htmlFor="auth-admin-email">Email</label>
            <input
              id="auth-admin-email"
              type="email"
              autoComplete="email"
              placeholder="admin@yourcompany.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="fl-field">
            <label htmlFor="auth-admin-password">Password</label>
            <input
              id="auth-admin-password"
              type="password"
              autoComplete="current-password"
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              required
            />
          </div>
          <p className="fl-form-note">
            For <strong>admin</strong> and <strong>compliance</strong> accounts with password sign-in enabled.
          </p>
          <button type="submit" className="fl-btn fl-btn-primary" disabled={submittingAdminPassword}>
            Sign in to admin <span className="fl-arrow">→</span>
          </button>
        </form>
      )}
    </FIUlinkAuthLayout>
  );
};

export default Auth;

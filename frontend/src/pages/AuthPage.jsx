import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, ShieldCheck, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";

export default function AuthPage() {
  const { login, signup, demoLogin, seedDemo } = useAuth();
  const navigate = useNavigate();
  const [isSignup, setIsSignup] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      if (isSignup) {
        await signup(fullName, email, password);
      } else {
        await login(email, password);
      }
      navigate("/dashboard");
    } catch (err) {
      setError(err?.response?.data?.detail || "Authentication failed. Please verify your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (role) => {
    setError(null);
    setSubmitting(true);
    try {
      await demoLogin(role);
      navigate("/dashboard");
    } catch {
      try {
        await seedDemo();
        await demoLogin(role);
        navigate("/dashboard");
      } catch (err2) {
        setError(err2?.response?.data?.detail || "Could not sign into demo account.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-12">
      {/* Left Branding Panel */}
      <div className="hidden flex-col justify-between bg-[#0F172A] p-10 text-white lg:col-span-5 lg:flex">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#635BFF]">
            <Sparkles className="h-4 w-4 text-white" />
          </div>
          <span className="text-base font-semibold tracking-tight">RecoverAI</span>
        </Link>

        <div className="space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-[#635BFF]" />
            <span>Zero-Leakage Ownership Verification</span>
          </div>
          <h2 className="text-2xl font-bold leading-snug">
            Reuniting lost items with autonomous AI matching and verified handovers.
          </h2>
          <p className="text-sm leading-relaxed text-slate-400">
            Every report runs through four specialized agents—analyzing images, fusing multimodal signals, challenging false claims, and issuing OTP pickup receipts.
          </p>
        </div>

        <p className="text-xs text-slate-500">RecoverAI Platform · Secure JWT Authentication</p>
      </div>

      {/* Right Form Panel */}
      <div className="flex items-center justify-center bg-[#F8FAFC] p-6 lg:col-span-7">
        <div className="w-full max-w-md rounded-2xl border border-[#E5E7EB] bg-white p-7 shadow-sm">
          <div className="mb-6">
            <h1 className="text-xl font-bold text-[#111827]">
              {isSignup ? "Create your account" : "Sign in to RecoverAI"}
            </h1>
            <p className="mt-1 text-xs text-[#64748B]">
              {isSignup
                ? "Start reporting lost or found belongings with AI matching."
                : "Access your reports, matches, verification challenges, and messages."}
            </p>
          </div>

          {error && (
            <div className="mb-4 rounded-xl border border-[#DC2626]/20 bg-[#DC2626]/5 p-3 text-xs font-medium text-[#DC2626]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isSignup && (
              <div>
                <label htmlFor="auth-full-name" className="mb-1 block text-xs font-semibold text-[#111827]">Full Name</label>
                <input
                  id="auth-full-name"
                  required
                  minLength={2}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Vijay Kumar"
                  className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm focus:border-[#635BFF] focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="mb-1 block text-xs font-semibold text-[#111827]">Email Address</label>
              <input
                id="auth-email"
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 text-sm focus:border-[#635BFF] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1 block text-xs font-semibold text-[#111827]">Password</label>
              <div className="relative">
                <input
                  id="auth-password"
                  required
                  minLength={4}
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-[#E5E7EB] px-3.5 py-2.5 pr-10 text-sm focus:border-[#635BFF] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-3 top-2.5 text-[#64748B] hover:text-[#111827]"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#635BFF] py-2.5 text-sm font-semibold text-white hover:bg-[#5249F5] disabled:opacity-50"
            >
              {submitting ? "Authenticating..." : isSignup ? "Create Account" : "Sign In"}
            </button>
          </form>

          <div className="mt-5 border-t border-[#E5E7EB] pt-5">
            <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
              Quick Demo Access
            </div>
            <div className="grid grid-cols-3 gap-2">
              {["owner", "finder", "admin"].map((role) => (
                <button
                  key={role}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleQuickDemo(role)}
                  className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] py-2 text-xs font-semibold capitalize text-[#111827] hover:bg-slate-100"
                >
                  {role}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsSignup(!isSignup)}
            className="mt-5 w-full text-center text-xs font-semibold text-[#635BFF] hover:underline"
          >
            {isSignup ? "Already have an account? Sign In" : "Need an account? Create one"}
          </button>
        </div>
      </div>
    </div>
  );
}

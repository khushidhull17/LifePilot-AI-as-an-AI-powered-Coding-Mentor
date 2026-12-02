import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, Mail, ShieldCheck, Sparkles } from 'lucide-react';
import AuthShell from '../components/AuthShell.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api, errorMessage } from '../lib/api.js';

export default function Login() {
  const { login, loginDemo, loginSuperadminDemo } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [superadminDemoLoading, setSuperadminDemoLoading] = useState(false);
  const [superadminDemoEnabled, setSuperadminDemoEnabled] = useState(false);

  useEffect(() => {
    let alive = true;

    api
      .get('/health')
      .then(({ data }) => {
        if (alive) setSuperadminDemoEnabled(Boolean(data.superadminDemoEnabled));
      })
      .catch(() => {
        // The learner demo remains available even if health cannot be read.
      });

    return () => {
      alive = false;
    };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await login(email, password);
      const target = user.onboardingCompleted ? location.state?.from || '/dashboard' : '/onboarding';
      navigate(target, { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError('');
    setDemoLoading(true);
    try {
      await loginDemo();
      // Demo onboarding is already complete, so go straight to the dashboard.
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setDemoLoading(false);
    }
  };

  const handleSuperadminDemo = async () => {
    setError('');
    setSuperadminDemoLoading(true);
    try {
      await loginSuperadminDemo();
      navigate('/admin', { replace: true });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSuperadminDemoLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Pick up where you left off. Your roadmap, chats and progress are waiting."
      footer={
        <>
          New to LifePilot?{' '}
          <Link to="/register" className="font-semibold text-brand-700 hover:text-brand-800">
            Create a free account
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {error ? (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700" role="alert">
            {error}
          </div>
        ) : null}

        <div>
          <label htmlFor="email" className="label">Email address</label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className="input pl-10"
              placeholder="you@example.com"
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label htmlFor="password" className="label !mb-0">Password</label>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="input px-10"
              placeholder="Your password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((current) => !current)}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <button
          type="submit"
          disabled={loading || demoLoading || superadminDemoLoading}
          className="btn-primary w-full py-3"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Logging in...
            </>
          ) : (
            'Log in'
          )}
        </button>

        <div className="relative py-1 text-center">
          <span
            className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-slate-200"
            aria-hidden="true"
          />
          <span className="relative bg-white px-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
            or
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3">
          <p className="px-1 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
            Or explore a demo
          </p>

          <div className="space-y-2">
            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={loading || demoLoading || superadminDemoLoading}
              className="btn-secondary w-full bg-white py-3"
            >
              {demoLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Preparing demo...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  Explore the demo account
                </>
              )}
            </button>

            {superadminDemoEnabled ? (
              <button
                type="button"
                onClick={handleSuperadminDemo}
                disabled={loading || demoLoading || superadminDemoLoading}
                className="btn-secondary w-full bg-white py-3"
              >
                {superadminDemoLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing admin demo...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 text-slate-600" />
                    Open the superadmin demo
                  </>
                )}
              </button>
            ) : null}
          </div>

          <p className="px-1 pt-2 text-center text-[11px] leading-relaxed text-slate-500">
            Shared sample accounts backed by real MongoDB data. No signup needed.
          </p>
        </div>
      </form>
    </AuthShell>
  );
}

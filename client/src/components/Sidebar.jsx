import { NavLink, useNavigate } from 'react-router-dom';
import { Coins, LogOut, Sparkles } from 'lucide-react';
import Logo from './Logo.jsx';
import { adminNavigation, navigation, levelLabels, roleLabels } from '../lib/navigation.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useBilling } from '../context/BillingContext.jsx';
import { cn, initials } from '../lib/utils.js';
import { formatTokens } from '../lib/billing.js';

export default function Sidebar({ onNavigate }) {
  const { user, logout } = useAuth();
  const { summary, loading: billingLoading } = useBilling();
  const navigate = useNavigate();

  const adminItems = adminNavigation.filter((item) =>
    user?.permissions?.includes(item.permission)
  );
  const accountLabel =
    user?.role && user.role !== 'user'
      ? roleLabels[user.role]
      : levelLabels[user?.skillLevel] || 'Learner';
  const subscription = summary?.subscription;
  const balance = subscription?.tokenBalance;
  const allowance = Math.max(subscription?.plan?.tokens || 1, 1);
  const percentLeft = Math.min(100, Math.round(((balance || 0) / allowance) * 100));

  const handleLogout = () => {
    logout();
    onNavigate?.();
    navigate('/login');
  };

  return (
    <div className="flex h-full flex-col bg-white">
      <div className="flex h-20 items-center border-b border-slate-100 px-5">
        <Logo to="/dashboard" />
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5">
        <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
          Workspace
        </p>
        <nav className="space-y-1">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onNavigate}
              className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
            >
              <item.icon className="h-[18px] w-[18px]" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {adminItems.length ? (
          <div className="mt-7">
            <p className="px-3 pb-2 text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
              Administration
            </p>
            <nav className="space-y-1">
              {adminItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={onNavigate}
                  className={({ isActive }) => cn('nav-link', isActive && 'nav-link-active')}
                >
                  <item.icon className="h-[18px] w-[18px]" />
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
        ) : null}

        <div className="mt-7 overflow-hidden rounded-2xl border border-brand-100 bg-brand-50/60 p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700">
              <Coins className="h-3.5 w-3.5" />
              AI tokens
            </span>
            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-bold text-brand-700 shadow-sm">
              {billingLoading && !summary ? '…' : formatTokens(balance || 0)}
            </span>
          </div>
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white">
            <div
              className="h-full rounded-full bg-gradient-to-r from-brand-500 to-ocean-500 transition-all"
              style={{ width: `${percentLeft}%` }}
            />
          </div>
          <p className="mt-2 truncate text-[11px] font-medium text-ink-muted">
            {subscription?.plan?.name || 'Free plan'} · {subscription?.status === 'expired' ? 'inactive' : 'active'}
          </p>
          <NavLink
            to="/billing"
            onClick={onNavigate}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-brand-700 shadow-sm transition hover:bg-brand-100"
          >
            View billing
          </NavLink>
        </div>

        <div className="mt-4 overflow-hidden rounded-2xl bg-gradient-to-br from-brand-600 via-violet-600 to-ocean-600 p-4 text-white shadow-lg shadow-brand-600/20">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-white/70">
            <Sparkles className="h-3.5 w-3.5" />
            AI mentor
          </div>
          <p className="mt-2 text-sm font-semibold leading-snug">
            Stuck on a concept? Ask anything, anytime.
          </p>
          <NavLink
            to="/mentor"
            onClick={onNavigate}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-3 py-2 text-xs font-semibold text-white backdrop-blur transition hover:bg-white/25"
          >
            Start a conversation
          </NavLink>
        </div>
      </div>

      <div className="border-t border-slate-100 p-3">
        <div className="flex items-center gap-3 rounded-xl p-2.5">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-blue-100 text-sm font-bold text-brand-700">
            {initials(user?.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-ink">{user?.name}</p>
            <p className="truncate text-[11px] text-ink-muted">{accountLabel}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
            aria-label="Log out"
            title="Log out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

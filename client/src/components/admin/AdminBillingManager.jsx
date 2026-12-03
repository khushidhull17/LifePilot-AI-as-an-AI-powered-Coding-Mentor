import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  CreditCard,
  Crown,
  Loader2,
  Pencil,
  Plus,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import ConfirmDialog from '../ConfirmDialog.jsx';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import Spinner from '../Spinner.jsx';
import StatCard from '../StatCard.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api, errorMessage } from '../../lib/api.js';
import {
  formatMoney,
  formatTokens,
  intervalLabels,
  isFreePlan,
  planPeriodLabel,
  statusTone,
} from '../../lib/billing.js';
import { cn, formatDate, formatDateTime } from '../../lib/utils.js';

const emptyPlanForm = {
  name: '',
  description: '',
  kind: 'subscription',
  interval: 'monthly',
  price: '',
  currency: 'INR',
  tokens: '',
  featuresText: '',
  isActive: true,
  isDefaultFree: false,
  highlight: false,
  sortOrder: 0,
};

const statusLabels = {
  active: 'Active',
  past_due: 'Payment due',
  cancelled: 'Cancelled',
  expired: 'Expired',
  paid: 'Paid',
  created: 'Pending',
  failed: 'Failed',
  refunded: 'Refunded',
};

const planFormFromPlan = (plan) => ({
  name: plan.name,
  description: plan.description || '',
  kind: plan.kind,
  interval: plan.interval === 'one_time' ? 'monthly' : plan.interval,
  price: String(plan.price / 100),
  currency: plan.currency,
  tokens: String(plan.tokens),
  featuresText: (plan.features || []).join('\n'),
  isActive: plan.isActive,
  isDefaultFree: plan.isDefaultFree,
  highlight: plan.highlight,
  sortOrder: plan.sortOrder || 0,
});

function Badge({ tone = 'slate', children }) {
  const tones = {
    slate: 'bg-slate-100 text-slate-600 ring-slate-200',
    brand: 'bg-brand-50 text-brand-700 ring-brand-200',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    amber: 'bg-amber-50 text-amber-700 ring-amber-200',
    rose: 'bg-rose-50 text-rose-700 ring-rose-200',
    blue: 'bg-blue-50 text-blue-700 ring-blue-200',
    violet: 'bg-violet-50 text-violet-700 ring-violet-200',
  };
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset',
        tones[tone] || tones.slate
      )}
    >
      {children}
    </span>
  );
}

function StatusBadge({ status }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        statusTone[status] || 'bg-slate-100 text-slate-600 ring-slate-200'
      )}
    >
      {status === 'active' || status === 'paid' ? (
        <CheckCircle2 className="h-3 w-3" />
      ) : status === 'failed' || status === 'expired' ? (
        <AlertTriangle className="h-3 w-3" />
      ) : null}
      {statusLabels[status] || status}
    </span>
  );
}

function Field({ label, hint, children, className }) {
  return (
    <div className={className}>
      <label className="label">{label}</label>
      {children}
      {hint ? <p className="field-hint">{hint}</p> : null}
    </div>
  );
}

function Pagination({ pagination, onPage, busy }) {
  if (!pagination || pagination.pages <= 1) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-xs text-ink-muted">
        Page {pagination.page} of {pagination.pages} · {pagination.total} records
      </p>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPage(Math.max(1, pagination.page - 1))}
          disabled={pagination.page <= 1 || busy}
          className="btn-secondary btn-sm"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          Previous
        </button>
        <button
          type="button"
          onClick={() => onPage(pagination.page + 1)}
          disabled={pagination.page >= pagination.pages || busy}
          className="btn-secondary btn-sm"
        >
          Next
          <ChevronRight className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function AdminBillingManager({ canManage, refreshSignal = 0 }) {
  const { addToast } = useToast();
  const [section, setSection] = useState('plans');
  const [stats, setStats] = useState(null);
  const [plans, setPlans] = useState([]);
  const [subscriptions, setSubscriptions] = useState(null);
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState('');

  const [loadingStats, setLoadingStats] = useState(true);
  const [loadingPlans, setLoadingPlans] = useState(true);
  const [loadingSubscriptions, setLoadingSubscriptions] = useState(false);
  const [loadingPayments, setLoadingPayments] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [searchInput, setSearchInput] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [subPage, setSubPage] = useState(1);
  const [paymentPage, setPaymentPage] = useState(1);

  const [planModal, setPlanModal] = useState(null);
  const [planForm, setPlanForm] = useState(emptyPlanForm);
  const [savingPlan, setSavingPlan] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);
  const [archiving, setArchiving] = useState(false);

  const [assignTarget, setAssignTarget] = useState(null);
  const [assignPlanId, setAssignPlanId] = useState('');
  const [assigning, setAssigning] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState(null);
  const [adjustForm, setAdjustForm] = useState({ amount: '', reason: '' });
  const [adjusting, setAdjusting] = useState(false);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [cancellingSubscription, setCancellingSubscription] = useState(false);

  const lastRefreshSignal = useRef(refreshSignal);

  const loadStats = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingStats(true);
    try {
      const { data } = await api.get('/admin/billing/stats');
      setStats(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      if (!quiet) setLoadingStats(false);
    }
  }, []);

  const loadPlans = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingPlans(true);
    try {
      const { data } = await api.get('/admin/billing/plans');
      setPlans(data.plans);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      if (!quiet) setLoadingPlans(false);
    }
  }, []);

  const loadSubscriptions = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoadingSubscriptions(true);
      try {
        const { data } = await api.get('/admin/billing/subscriptions', {
          params: {
            search: searchInput,
            status: statusFilter,
            page: subPage,
            limit: 12,
          },
        });
        setSubscriptions(data);
        if (data.pagination.page !== subPage) setSubPage(data.pagination.page);
        setError('');
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        if (!quiet) setLoadingSubscriptions(false);
      }
    },
    [searchInput, statusFilter, subPage]
  );

  const loadPayments = useCallback(async (quiet = false) => {
    if (!quiet) setLoadingPayments(true);
    try {
      const { data } = await api.get('/admin/billing/payments', {
        params: { page: paymentPage, limit: 15 },
      });
      setPayments(data);
      if (data.pagination.page !== paymentPage) setPaymentPage(data.pagination.page);
      setError('');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      if (!quiet) setLoadingPayments(false);
    }
  }, [paymentPage]);

  useEffect(() => {
    loadStats();
    loadPlans();
  }, [loadPlans, loadStats]);

  useEffect(() => {
    if (section === 'subscriptions') loadSubscriptions();
  }, [section, loadSubscriptions]);

  useEffect(() => {
    if (section === 'payments') loadPayments();
  }, [section, loadPayments]);

  useEffect(() => {
    if (refreshSignal === lastRefreshSignal.current) return;
    lastRefreshSignal.current = refreshSignal;
    const run = async () => {
      setRefreshing(true);
      setError('');
      await Promise.all([
        loadStats(true),
        loadPlans(true),
        section === 'subscriptions' ? loadSubscriptions(true) : Promise.resolve(),
        section === 'payments' ? loadPayments(true) : Promise.resolve(),
      ]);
      setRefreshing(false);
    };
    run();
  }, [loadPayments, loadPlans, loadStats, loadSubscriptions, refreshSignal, section]);

  const refreshCurrent = async () => {
    setRefreshing(true);
    setError('');
    try {
      await Promise.all([
        loadStats(true),
        loadPlans(true),
        section === 'subscriptions' ? loadSubscriptions(true) : Promise.resolve(),
        section === 'payments' ? loadPayments(true) : Promise.resolve(),
      ]);
    } finally {
      setRefreshing(false);
    }
  };

  const openCreatePlan = () => {
    setPlanForm({
      ...emptyPlanForm,
      currency: plans[0]?.currency || 'INR',
      sortOrder: plans.length ? Math.max(...plans.map((plan) => plan.sortOrder || 0)) + 1 : 0,
    });
    setPlanModal({ mode: 'create' });
  };

  const openEditPlan = (plan) => {
    setPlanForm(planFormFromPlan(plan));
    setPlanModal({ mode: 'edit', plan });
  };

  const updatePlanField = (field, value) => {
    setPlanForm((current) => {
      const next = { ...current, [field]: value };
      if (field === 'kind') {
        next.interval = value === 'token_pack' ? 'one_time' : 'monthly';
        if (value === 'token_pack') next.isDefaultFree = false;
      }
      if (field === 'isDefaultFree' && value) {
        next.kind = 'subscription';
        next.interval = 'monthly';
        next.price = '0';
      }
      return next;
    });
  };

  const submitPlan = async () => {
    const price = Number(planForm.price);
    const tokens = Number(planForm.tokens);
    if (!planForm.name.trim() || planForm.name.trim().length < 2) {
      addToast({ type: 'error', title: 'Plan name is too short' });
      return;
    }
    if (!Number.isFinite(price) || price < 0) {
      addToast({ type: 'error', title: 'Enter a valid price' });
      return;
    }
    if (!Number.isInteger(tokens) || tokens < 0) {
      addToast({ type: 'error', title: 'Tokens must be a whole number' });
      return;
    }

    const payload = {
      name: planForm.name.trim(),
      description: planForm.description.trim(),
      kind: planForm.kind,
      interval: planForm.kind === 'token_pack' ? 'one_time' : planForm.interval,
      price: Math.round(price * 100),
      currency: planForm.currency,
      tokens,
      features: planForm.featuresText
        .split('\n')
        .map((item) => item.trim())
        .filter(Boolean),
      isActive: planForm.isActive,
      isDefaultFree: planForm.isDefaultFree,
      highlight: planForm.highlight,
      sortOrder: Number(planForm.sortOrder) || 0,
    };

    setSavingPlan(true);
    try {
      if (planModal.mode === 'create') {
        await api.post('/admin/billing/plans', payload);
        addToast({ type: 'success', title: 'Plan created' });
      } else {
        await api.patch(`/admin/billing/plans/${planModal.plan._id}`, payload);
        addToast({ type: 'success', title: 'Plan updated' });
      }
      setPlanModal(null);
      await Promise.all([loadPlans(true), loadStats(true)]);
    } catch (err) {
      addToast({ type: 'error', title: 'Could not save the plan', message: errorMessage(err) });
    } finally {
      setSavingPlan(false);
    }
  };

  const archivePlan = async () => {
    if (!archiveTarget) return;
    setArchiving(true);
    try {
      await api.delete(`/admin/billing/plans/${archiveTarget._id}`);
      addToast({
        type: 'success',
        title: 'Plan archived',
        message: 'Existing subscribers keep their current period.',
      });
      setArchiveTarget(null);
      await Promise.all([loadPlans(true), loadStats(true)]);
    } catch (err) {
      addToast({ type: 'error', title: 'Could not archive the plan', message: errorMessage(err) });
    } finally {
      setArchiving(false);
    }
  };

  const openAssign = (subscription) => {
    const activePlans = plans.filter(
      (plan) => plan.isActive && plan.kind === 'subscription'
    );
    setAssignTarget(subscription);
    setAssignPlanId(
      subscription.planRecord?._id ||
        activePlans.find((plan) => plan.slug === subscription.plan?.slug)?._id ||
        activePlans[0]?._id ||
        ''
    );
  };

  const submitAssign = async () => {
    if (!assignTarget?.user?._id || !assignPlanId) return;
    setAssigning(true);
    try {
      await api.post(
        `/admin/billing/subscriptions/${assignTarget.user._id}/plan`,
        { planId: assignPlanId }
      );
      addToast({
        type: 'success',
        title: 'Plan assigned',
        message: 'The new allowance was credited to the learner.',
      });
      setAssignTarget(null);
      await Promise.all([loadSubscriptions(true), loadStats(true)]);
    } catch (err) {
      addToast({ type: 'error', title: 'Could not assign the plan', message: errorMessage(err) });
    } finally {
      setAssigning(false);
    }
  };

  const openAdjust = (subscription) => {
    setAdjustTarget(subscription);
    setAdjustForm({ amount: '', reason: '' });
  };

  const submitAdjust = async () => {
    if (!adjustTarget?.user?._id) return;
    const amount = Number(adjustForm.amount);
    if (!Number.isInteger(amount) || amount === 0) {
      addToast({ type: 'error', title: 'Enter a non-zero whole number of tokens' });
      return;
    }
    if (adjustForm.reason.trim().length < 3) {
      addToast({ type: 'error', title: 'Add a short reason for the audit log' });
      return;
    }
    setAdjusting(true);
    try {
      const { data } = await api.post(
        `/admin/billing/subscriptions/${adjustTarget.user._id}/tokens`,
        { amount, reason: adjustForm.reason.trim() }
      );
      addToast({
        type: 'success',
        title: 'Token balance updated',
        message: `New balance: ${formatTokens(data.tokenBalance)} tokens.`,
      });
      setAdjustTarget(null);
      await Promise.all([loadSubscriptions(true), loadStats(true)]);
    } catch (err) {
      addToast({ type: 'error', title: 'Could not adjust tokens', message: errorMessage(err) });
    } finally {
      setAdjusting(false);
    }
  };

  const submitCancelSubscription = async () => {
    if (!cancelTarget?.user?._id) return;
    setCancellingSubscription(true);
    try {
      await api.post(`/admin/billing/subscriptions/${cancelTarget.user._id}/cancel`);
      addToast({
        type: 'success',
        title: 'Subscription cancelled',
        message: 'The cancellation was recorded and audited.',
      });
      setCancelTarget(null);
      await Promise.all([loadSubscriptions(true), loadStats(true)]);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Could not cancel the subscription',
        message: errorMessage(err),
      });
    } finally {
      setCancellingSubscription(false);
    }
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setSubPage(1);
    loadSubscriptions();
  };

  const changeStatusFilter = (value) => {
    setStatusFilter(value);
    setSubPage(1);
  };

  const sections = [
    { id: 'plans', label: 'Plans', icon: CreditCard, count: plans.length },
    {
      id: 'subscriptions',
      label: 'Subscriptions',
      icon: Users,
      count: subscriptions?.pagination?.total,
    },
    {
      id: 'payments',
      label: 'Payments',
      icon: ReceiptText,
      count: payments?.pagination?.total,
    },
  ];

  const activePlans = plans.filter((plan) => plan.isActive && plan.kind === 'subscription');
  const revenueLabel =
    stats?.revenue?.length
      ? stats.revenue.map((row) => formatMoney(row.amount, row.currency)).join(' · ')
      : formatMoney(0, 'INR');

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">Billing control</h2>
          <p className="mt-1 text-sm text-ink-muted">
            Plans, subscriptions, token balances and payment reconciliation.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshCurrent}
          disabled={refreshing}
          className="btn-secondary btn-sm"
        >
          <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
          Refresh billing
        </button>
      </div>

      {!canManage ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs leading-relaxed text-blue-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          You have read-only billing access. Plan changes, assignments, token adjustments and
          cancellations are reserved for superadmins.
        </div>
      ) : null}

      {error ? (
        <div className="flex items-start justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm text-rose-700">
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {error}
          </p>
          <button type="button" onClick={refreshCurrent} className="shrink-0 font-semibold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={Users}
          label="Active subscriptions"
          value={stats ? formatTokens(stats.activeSubscriptions) : '—'}
          hint="Learners with a live plan record"
          tone="brand"
        />
        <StatCard
          icon={Crown}
          label="Paid subscriptions"
          value={stats ? formatTokens(stats.paidSubscriptions) : '—'}
          hint="Active plans above the free tier"
          tone="emerald"
        />
        <StatCard
          icon={CreditCard}
          label="Active plans"
          value={stats ? formatTokens(stats.planCount) : '—'}
          hint="Visible on the public pricing page"
          tone="ocean"
        />
        <StatCard
          icon={Wallet}
          label="Recorded revenue"
          value={<span className="text-lg">{revenueLabel}</span>}
          hint="Sum of paid payment records"
          tone="amber"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-[11px] font-semibold text-ink-muted shadow-sm">
        <span className="text-slate-400">Gateways:</span>
        <Badge tone={stats?.gateways?.razorpay ? 'emerald' : 'rose'}>
          Razorpay {stats?.gateways?.razorpay ? 'ready' : 'missing keys'}
        </Badge>
        <Badge tone={stats?.gateways?.stripe ? 'emerald' : 'rose'}>
          Stripe {stats?.gateways?.stripe ? 'ready' : 'missing keys'}
        </Badge>
        <span className="mx-1 h-4 w-px bg-slate-200" />
        <span className="text-slate-400">Webhooks:</span>
        <Badge tone={stats?.webhooks?.razorpay ? 'emerald' : 'amber'}>
          Razorpay {stats?.webhooks?.razorpay ? 'verified' : 'not set'}
        </Badge>
        <Badge tone={stats?.webhooks?.stripe ? 'emerald' : 'amber'}>
          Stripe {stats?.webhooks?.stripe ? 'verified' : 'not set'}
        </Badge>
      </div>

      <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {sections.map((item) => {
          const Icon = item.icon;
          const selected = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
                selected
                  ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                  : 'text-ink-muted hover:bg-slate-100 hover:text-ink-soft'
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
              {item.count ? (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                    selected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                  )}
                >
                  {item.count}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {section === 'plans' ? (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-ink">Plan catalog</h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                Active plans appear on the landing page immediately.
              </p>
            </div>
            {canManage ? (
              <button type="button" onClick={openCreatePlan} className="btn-primary btn-sm">
                <Plus className="h-4 w-4" />
                Create plan
              </button>
            ) : null}
          </div>

          {loadingPlans && !plans.length ? (
            <div className="card p-6">
              <Spinner label="Loading plans..." />
            </div>
          ) : plans.length ? (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {plans.map((plan) => (
                <div
                  key={plan._id}
                  className={cn(
                    'card flex flex-col p-5',
                    !plan.isActive && 'bg-slate-50/70 opacity-80',
                    plan.highlight && plan.isActive && 'border-brand-200'
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h4 className="truncate font-display text-base font-bold text-ink">
                        {plan.name}
                      </h4>
                      <p className="truncate text-[10px] font-medium text-slate-400">
                        {plan.slug}
                      </p>
                    </div>
                    <Badge tone={plan.isActive ? 'emerald' : 'slate'}>
                      {plan.isActive ? 'Active' : 'Archived'}
                    </Badge>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    <Badge tone="blue">{intervalLabels[plan.interval] || plan.interval}</Badge>
                    {isFreePlan(plan) ? <Badge tone="violet">Free default</Badge> : null}
                    {plan.highlight ? <Badge tone="amber">Highlighted</Badge> : null}
                    {plan.providerConfigured?.razorpay || plan.providerConfigured?.stripe ? (
                      <Badge tone="slate">
                        {plan.providerConfigured.razorpay ? 'Razorpay' : ''}
                        {plan.providerConfigured.razorpay && plan.providerConfigured.stripe
                          ? ' + '
                          : ''}
                        {plan.providerConfigured.stripe ? 'Stripe' : ''}{' '}
                        ready
                      </Badge>
                    ) : null}
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-3">
                    <div>
                      <p className="font-display text-xl font-extrabold text-ink">
                        {plan.price === 0 ? 'Free' : formatMoney(plan.price, plan.currency)}
                      </p>
                      <p className="text-[10px] font-medium text-ink-muted">
                        {planPeriodLabel(plan)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-ink">{formatTokens(plan.tokens)}</p>
                      <p className="text-[10px] font-medium text-ink-muted">tokens</p>
                    </div>
                  </div>

                  <p className="mt-3 line-clamp-2 min-h-[2.4rem] text-xs leading-relaxed text-ink-muted">
                    {plan.description || 'No description yet.'}
                  </p>

                  <div className="mt-3 flex items-center gap-4 text-[11px] font-medium text-ink-muted">
                    <span>
                      <strong className="text-ink">{plan.subscribers}</strong> active
                    </span>
                    <span>
                      <strong className="text-ink">{plan.totalSubscribers}</strong> total
                    </span>
                  </div>

                  {canManage ? (
                    <div className="mt-4 flex gap-2">
                      <button
                        type="button"
                        onClick={() => openEditPlan(plan)}
                        className="btn-secondary btn-sm flex-1"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setArchiveTarget(plan)}
                        disabled={!plan.isActive || plan.isDefaultFree}
                        className="btn-danger btn-sm"
                        title={
                          plan.isDefaultFree
                            ? 'The default free plan cannot be archived'
                            : 'Archive plan'
                        }
                      >
                        <Archive className="h-3.5 w-3.5" />
                        Archive
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              icon={CreditCard}
              title="No plans yet"
              description="Create the first plan to show pricing on the landing page and enable checkout."
              action={
                canManage ? (
                  <button type="button" onClick={openCreatePlan} className="btn-primary btn-sm">
                    <Plus className="h-4 w-4" />
                    Create plan
                  </button>
                ) : null
              }
            />
          )}
        </div>
      ) : null}

      {section === 'subscriptions' ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <form onSubmit={submitSearch} className="flex flex-1 flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={searchInput}
                  onChange={(event) => setSearchInput(event.target.value)}
                  className="input pl-10"
                  placeholder="Search by learner name or email"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(event) => changeStatusFilter(event.target.value)}
                className="input w-full cursor-pointer sm:w-44"
              >
                <option value="all">All statuses</option>
                <option value="active">Active</option>
                <option value="past_due">Payment due</option>
                <option value="cancelled">Cancelled</option>
                <option value="expired">Expired</option>
              </select>
              <button type="submit" className="btn-secondary shrink-0">
                Search
              </button>
            </form>
            <p className="text-xs text-ink-muted">
              {subscriptions?.pagination?.total ?? '—'} subscription records
            </p>
          </div>

          <div className="card overflow-hidden">
            {loadingSubscriptions && !subscriptions ? (
              <div className="p-6">
                <Spinner label="Loading subscriptions..." />
              </div>
            ) : subscriptions?.subscriptions?.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1080px] text-left text-sm">
                    <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      <tr>
                        <th className="px-5 py-3">Learner</th>
                        <th className="px-5 py-3">Plan</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3">Tokens</th>
                        <th className="px-5 py-3">Period ends</th>
                        <th className="px-5 py-3">Provider</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {subscriptions.subscriptions.map((subscription) => {
                        const learner = subscription.user;
                        const protectedDemo = Boolean(learner?.isDemo);
                        return (
                          <tr key={subscription._id} className="align-top hover:bg-slate-50/60">
                            <td className="px-5 py-3.5">
                              <p className="text-xs font-semibold text-ink-soft">
                                {learner?.name || 'Deleted account'}
                              </p>
                              <p className="text-[10px] text-slate-400">{learner?.email || '—'}</p>
                              <div className="mt-1 flex flex-wrap gap-1">
                                {protectedDemo ? <Badge tone="violet">Demo</Badge> : null}
                                {learner?.role && learner.role !== 'user' ? (
                                  <Badge tone="blue">{learner.role}</Badge>
                                ) : null}
                              </div>
                            </td>
                            <td className="px-5 py-3.5">
                              <p className="text-xs font-semibold text-ink-soft">
                                {subscription.plan?.name}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {intervalLabels[subscription.plan?.interval] ||
                                  subscription.plan?.interval}{' '}
                                · {formatTokens(subscription.plan?.tokens || 0)} tokens
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5">
                              <StatusBadge status={subscription.status} />
                              {subscription.cancelAtPeriodEnd ? (
                                <p className="mt-1 text-[10px] font-medium text-amber-600">
                                  Cancels at period end
                                </p>
                              ) : null}
                            </td>
                            <td className="px-5 py-3.5">
                              <p className="text-xs font-bold text-ink">
                                {formatTokens(subscription.tokenBalance)}
                              </p>
                              <p className="text-[10px] text-slate-400">
                                {formatTokens(subscription.tokensUsedTotal)} used ·{' '}
                                {formatTokens(subscription.tokensGrantedTotal)} granted
                              </p>
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-muted">
                              {formatDate(subscription.currentPeriodEnd, { year: 'numeric' }) || '—'}
                            </td>
                            <td className="whitespace-nowrap px-5 py-3.5">
                              <span className="text-xs font-semibold capitalize text-ink-soft">
                                {subscription.provider === 'none' ? 'Manual' : subscription.provider}
                              </span>
                            </td>
                            <td className="px-5 py-3.5">
                              {protectedDemo ? (
                                <span className="block text-right text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                  Protected
                                </span>
                              ) : canManage ? (
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openAssign(subscription)}
                                    className="btn-secondary btn-sm"
                                  >
                                    Assign
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openAdjust(subscription)}
                                    className="btn-secondary btn-sm"
                                  >
                                    Tokens
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setCancelTarget(subscription)}
                                    disabled={isFreePlan(subscription.plan)}
                                    className="btn-danger btn-sm"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <span className="block text-right text-[10px] text-slate-400">
                                  Read only
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  pagination={subscriptions.pagination}
                  onPage={setSubPage}
                  busy={loadingSubscriptions}
                />
              </>
            ) : (
              <div className="p-6">
                <EmptyState
                  icon={Users}
                  title="No matching subscriptions"
                  description="Try a different search term or status filter. Learners get a subscription when they open Billing or use an AI feature."
                />
              </div>
            )}
          </div>
        </div>
      ) : null}

      {section === 'payments' ? (
        <div className="space-y-4">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-ink">Payment records</h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                Every checkout attempt and confirmed renewal, newest first.
              </p>
            </div>
            <p className="text-xs text-ink-muted">
              {payments?.pagination?.total ?? '—'} records
            </p>
          </div>

          <div className="card overflow-hidden">
            {loadingPayments && !payments ? (
              <div className="p-6">
                <Spinner label="Loading payments..." />
              </div>
            ) : payments?.payments?.length ? (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[980px] text-left text-sm">
                    <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                      <tr>
                        <th className="px-5 py-3">When</th>
                        <th className="px-5 py-3">Learner</th>
                        <th className="px-5 py-3">Plan</th>
                        <th className="px-5 py-3">Provider</th>
                        <th className="px-5 py-3">Amount</th>
                        <th className="px-5 py-3">Tokens</th>
                        <th className="px-5 py-3">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {payments.payments.map((payment) => (
                        <tr key={payment._id} className="hover:bg-slate-50/60">
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-muted">
                            {formatDateTime(payment.paidAt || payment.createdAt)}
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="text-xs font-semibold text-ink-soft">
                              {payment.user?.name || 'Unknown learner'}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {payment.user?.email || '—'}
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            <p className="text-xs font-semibold text-ink-soft">
                              {payment.plan?.name}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {intervalLabels[payment.plan?.interval] || payment.plan?.interval}
                            </p>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-semibold capitalize text-ink-soft">
                            {payment.provider}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs font-bold text-ink">
                            {formatMoney(payment.amount, payment.currency)}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-muted">
                            {payment.tokensGranted
                              ? `+${formatTokens(payment.tokensGranted)}`
                              : '—'}
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5">
                            <StatusBadge status={payment.status} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  pagination={payments.pagination}
                  onPage={setPaymentPage}
                  busy={loadingPayments}
                />
              </>
            ) : (
              <div className="p-6">
                <EmptyState
                  icon={ReceiptText}
                  title="No payment records yet"
                  description="Paid checkouts and recurring renewal charges will appear here for reconciliation."
                />
              </div>
            )}
          </div>
        </div>
      ) : null}

      <Modal
        open={Boolean(planModal)}
        onClose={() => setPlanModal(null)}
        title={planModal?.mode === 'edit' ? 'Edit plan' : 'Create a plan'}
        description="Prices are entered in the currency's main unit. The API stores the exact smallest-unit amount."
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] leading-relaxed text-ink-muted">
              Slug, gateway ids and audit details are handled automatically.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPlanModal(null)}
                disabled={savingPlan}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button type="button" onClick={submitPlan} disabled={savingPlan} className="btn-primary">
                {savingPlan ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save plan'
                )}
              </button>
            </div>
          </div>
        }
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Plan name">
            <input
              value={planForm.name}
              onChange={(event) => updatePlanField('name', event.target.value)}
              className="input"
              maxLength={80}
              placeholder="Pro Learner"
            />
          </Field>
          <Field label="Plan type">
            <select
              value={planForm.kind}
              onChange={(event) => updatePlanField('kind', event.target.value)}
              className="input cursor-pointer"
              disabled={planForm.isDefaultFree}
            >
              <option value="subscription">Recurring subscription</option>
              <option value="token_pack">One-time token pack</option>
            </select>
          </Field>

          <Field label="Description" className="sm:col-span-2">
            <textarea
              value={planForm.description}
              onChange={(event) => updatePlanField('description', event.target.value)}
              rows={2}
              maxLength={500}
              className="input resize-none"
              placeholder="Who is this plan for?"
            />
          </Field>

          <Field
            label="Billing interval"
            hint={planForm.kind === 'token_pack' ? 'Token packs are always one-time.' : ''}
          >
            <select
              value={planForm.kind === 'token_pack' ? 'one_time' : planForm.interval}
              onChange={(event) => updatePlanField('interval', event.target.value)}
              className="input cursor-pointer disabled:bg-slate-100"
              disabled={planForm.kind === 'token_pack' || planForm.isDefaultFree}
            >
              <option value="monthly">Monthly</option>
              <option value="annual">Annual</option>
              {planForm.kind === 'token_pack' ? <option value="one_time">One-time</option> : null}
            </select>
          </Field>

          <Field
            label={`Price (${planForm.currency === 'INR' ? '₹' : '$'})`}
            hint={
              planForm.isDefaultFree
                ? 'The default free plan must stay at zero.'
                : 'Example: 499 or 499.50'
            }
          >
            <input
              type="number"
              min="0"
              step="0.01"
              value={planForm.price}
              onChange={(event) => updatePlanField('price', event.target.value)}
              className="input"
              disabled={planForm.isDefaultFree}
            />
          </Field>

          <Field label="Currency">
            <select
              value={planForm.currency}
              onChange={(event) => updatePlanField('currency', event.target.value)}
              className="input cursor-pointer"
            >
              <option value="INR">INR — Indian rupee</option>
              <option value="USD">USD — US dollar</option>
            </select>
          </Field>

          <Field label="Tokens included" hint="Whole tokens granted at activation or renewal.">
            <input
              type="number"
              min="0"
              step="1"
              value={planForm.tokens}
              onChange={(event) => updatePlanField('tokens', event.target.value)}
              className="input"
              placeholder="200"
            />
          </Field>

          <Field label="Sort order" hint="Lower numbers appear first.">
            <input
              type="number"
              step="1"
              value={planForm.sortOrder}
              onChange={(event) => updatePlanField('sortOrder', event.target.value)}
              className="input"
            />
          </Field>

          <Field label="Features (one per line)" className="sm:col-span-2">
            <textarea
              value={planForm.featuresText}
              onChange={(event) => updatePlanField('featuresText', event.target.value)}
              rows={4}
              className="input resize-none"
              placeholder={'200 AI tokens every month\nEverything in Starter\nPriority AI allowance'}
            />
          </Field>
        </div>

        <div className="mt-5 grid gap-2.5 sm:grid-cols-3">
          {[
            {
              key: 'isActive',
              label: 'Active',
              hint: 'Show this plan publicly',
              checked: planForm.isActive,
              disabled: planForm.isDefaultFree,
            },
            {
              key: 'isDefaultFree',
              label: 'Default free plan',
              hint: 'New learners start here',
              checked: planForm.isDefaultFree,
            },
            {
              key: 'highlight',
              label: 'Highlight plan',
              hint: 'Show the popular badge',
              checked: planForm.highlight,
            },
          ].map((toggle) => (
            <label
              key={toggle.key}
              className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/60 px-3.5 py-3"
            >
              <input
                type="checkbox"
                checked={toggle.checked}
                onChange={(event) => updatePlanField(toggle.key, event.target.checked)}
                disabled={toggle.disabled}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600 accent-brand-600"
              />
              <span>
                <span className="block text-xs font-semibold text-ink-soft">{toggle.label}</span>
                <span className="block text-[10px] leading-relaxed text-ink-muted">
                  {toggle.hint}
                </span>
              </span>
            </label>
          ))}
        </div>

        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[11px] text-ink-muted">
          Preview:{' '}
          <strong className="text-ink">
            {planForm.price === '' ? '—' : formatMoney(Math.round(Number(planForm.price) * 100), planForm.currency)}
          </strong>{' '}
          · {planForm.tokens || 0} tokens ·{' '}
          {planForm.kind === 'token_pack' ? 'one-time' : planForm.interval}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        onConfirm={archivePlan}
        title="Archive this plan?"
        description={archiveTarget?.name}
        confirmLabel="Archive plan"
        loading={archiving}
        tone="danger"
      >
        <p className="text-sm leading-relaxed text-ink-muted">
          The plan disappears from the public pricing page and cannot be bought. Existing
          subscribers keep their current period and token balance.
        </p>
      </ConfirmDialog>

      <Modal
        open={Boolean(assignTarget)}
        onClose={() => setAssignTarget(null)}
        title="Assign a plan"
        description={assignTarget?.user ? `${assignTarget.user.name} · ${assignTarget.user.email}` : ''}
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setAssignTarget(null)}
              disabled={assigning}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitAssign}
              disabled={assigning || !assignPlanId}
              className="btn-primary"
            >
              {assigning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Assigning...
                </>
              ) : (
                'Assign plan'
              )}
            </button>
          </div>
        }
      >
        <Field label="Active subscription plan">
          <select
            value={assignPlanId}
            onChange={(event) => setAssignPlanId(event.target.value)}
            className="input cursor-pointer"
          >
            {activePlans.map((plan) => (
              <option key={plan._id} value={plan._id}>
                {plan.name} · {formatTokens(plan.tokens)} tokens ·{' '}
                {plan.price === 0 ? 'Free' : formatMoney(plan.price, plan.currency)}
              </option>
            ))}
          </select>
        </Field>
        <div className="mt-3 space-y-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-[11px] leading-relaxed text-amber-800">
          <p>
            The plan allowance is credited on top of the learner&apos;s existing token balance.
            The previous plan&apos;s entitlement is replaced.
          </p>
          <p>
            If the learner has a live gateway subscription, it is cancelled immediately first so
            they are not charged twice.
          </p>
        </div>
        {assignTarget?.plan ? (
          <p className="mt-3 text-[11px] text-ink-muted">
            Currently on <strong className="text-ink">{assignTarget.plan.name}</strong> ·{' '}
            {formatTokens(assignTarget.tokenBalance)} tokens available.
          </p>
        ) : null}
      </Modal>

      <Modal
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title="Adjust token balance"
        description={
          adjustTarget?.user
            ? `${adjustTarget.user.name} · ${formatTokens(adjustTarget.tokenBalance)} tokens available`
            : ''
        }
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setAdjustTarget(null)}
              disabled={adjusting}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={submitAdjust}
              disabled={adjusting}
              className="btn-primary"
            >
              {adjusting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Updating...
                </>
              ) : (
                'Update balance'
              )}
            </button>
          </div>
        }
      >
        <div className="grid gap-4">
          <Field
            label="Token change"
            hint="Use a positive number to credit and a negative number to deduct."
          >
            <input
              type="number"
              step="1"
              value={adjustForm.amount}
              onChange={(event) =>
                setAdjustForm((current) => ({ ...current, amount: event.target.value }))
              }
              className="input"
              placeholder="50 or -25"
            />
          </Field>
          <Field label="Reason (recorded in the audit log)">
            <textarea
              value={adjustForm.reason}
              onChange={(event) =>
                setAdjustForm((current) => ({ ...current, reason: event.target.value }))
              }
              rows={3}
              maxLength={200}
              className="input resize-none"
              placeholder="Support credit for a failed lesson"
            />
          </Field>
        </div>
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-[11px] leading-relaxed text-ink-muted">
          <Coins className="mt-0.5 h-3.5 w-3.5 shrink-0 text-brand-600" />
          Every adjustment creates an append-only ledger entry and a permanent audit event.
        </p>
      </Modal>

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        onConfirm={submitCancelSubscription}
        title="Cancel this subscription?"
        description={
          cancelTarget?.user ? `${cancelTarget.user.name} · ${cancelTarget.user.email}` : ''
        }
        confirmLabel="Cancel subscription"
        loading={cancellingSubscription}
        tone="danger"
      >
        <div className="space-y-2 text-sm leading-relaxed text-ink-muted">
          <p>
            {cancelTarget?.provider === 'none'
              ? 'This is a manually assigned plan. Cancelling ends it immediately.'
              : 'The gateway subscription is cancelled at the end of the current period, so the learner keeps access until then.'}
          </p>
          {cancelTarget?.currentPeriodEnd ? (
            <p className="flex items-center gap-1.5 text-xs font-medium text-ink-soft">
              <CalendarDays className="h-3.5 w-3.5" />
              Current period ends {formatDate(cancelTarget.currentPeriodEnd, { year: 'numeric' })}
            </p>
          ) : null}
          <p className="text-xs">The action is recorded in the audit log.</p>
        </div>
      </ConfirmDialog>
    </div>
  );
}

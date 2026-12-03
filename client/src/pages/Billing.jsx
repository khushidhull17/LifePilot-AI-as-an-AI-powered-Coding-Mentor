import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Coins,
  CreditCard,
  Loader2,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import EmptyState from '../components/EmptyState.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useBilling } from '../context/BillingContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api, errorMessage } from '../lib/api.js';
import {
  formatMoney,
  formatTokens,
  intervalSuffix,
  isFreePlan,
  loadRazorpayScript,
  planPeriodLabel,
  statusTone,
} from '../lib/billing.js';
import { cn, formatDate, formatDateTime } from '../lib/utils.js';

const subscriptionStatusLabels = {
  active: 'Active',
  past_due: 'Payment due',
  cancelled: 'Cancelled',
  expired: 'Expired',
};

const transactionTone = {
  grant: 'text-emerald-700 bg-emerald-50',
  purchase: 'text-brand-700 bg-brand-50',
  refund: 'text-blue-700 bg-blue-50',
  adjustment: 'text-amber-700 bg-amber-50',
  usage: 'text-slate-600 bg-slate-100',
  expiry: 'text-rose-700 bg-rose-50',
};

function StatusPill({ status, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        statusTone[status] || 'bg-slate-100 text-slate-600 ring-slate-200'
      )}
    >
      {children}
    </span>
  );
}

function GatewayPicker({ gateways, value, onChange, disabled }) {
  const available = ['razorpay', 'stripe'].filter((gateway) => gateways?.[gateway]);
  const labels = { razorpay: 'Razorpay', stripe: 'Stripe' };

  if (!available.length) {
    return (
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-800">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
        Payments are not configured on this server yet. Add Razorpay or Stripe keys to enable
        checkout. Free plans still work.
      </div>
    );
  }

  if (available.length === 1) {
    return (
      <p className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-ink-soft">
        <CreditCard className="h-4 w-4 text-brand-600" />
        Secure checkout with {labels[available[0]]}
      </p>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-xs font-semibold text-ink-muted">Pay with</span>
      <div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
        {available.map((gateway) => (
          <button
            key={gateway}
            type="button"
            disabled={disabled}
            onClick={() => onChange(gateway)}
            className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-60',
              value === gateway
                ? 'bg-brand-600 text-white shadow-sm'
                : 'text-ink-muted hover:bg-slate-100'
            )}
          >
            {labels[gateway]}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Billing() {
  const { user } = useAuth();
  const { addToast } = useToast();
  const { summary, loading, error, refresh } = useBilling();
  const [searchParams, setSearchParams] = useSearchParams();

  const [gateway, setGateway] = useState('');
  const [busyPlan, setBusyPlan] = useState('');
  const [autoConfirming, setAutoConfirming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [showCancel, setShowCancel] = useState(false);
  const [showFreeSwitch, setShowFreeSwitch] = useState(false);
  const [freeSwitching, setFreeSwitching] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const handledPayment = useRef('');

  const loadBilling = useCallback(({ quiet = false } = {}) => refresh({ quiet }), [refresh]);

  useEffect(() => {
    loadBilling({ quiet: Boolean(summary) }).catch(() => {
      // The shared context exposes the error message to the page.
    });
    // Refresh once when the billing page opens so a webhook that landed while
    // the learner was away is reflected immediately.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (gateway && summary?.gateways?.[gateway]) return;
    const next = ['razorpay', 'stripe'].find((item) => summary?.gateways?.[item]) || '';
    setGateway(next);
  }, [gateway, summary]);

  useEffect(() => {
    const paymentId = searchParams.get('payment');
    const cancelled = searchParams.get('cancelled');

    if (cancelled) {
      addToast({
        type: 'info',
        title: 'Checkout cancelled',
        message: 'No payment was taken. You can try again whenever you are ready.',
      });
      setSearchParams({}, { replace: true });
      return;
    }

    if (!paymentId || handledPayment.current === paymentId) return;
    handledPayment.current = paymentId;
    setAutoConfirming(true);

    api
      .post('/billing/confirm', { paymentId })
      .then(async ({ data }) => {
        addToast({
          type: 'success',
          title: data.alreadyProcessed ? 'Payment already applied' : 'Payment confirmed',
          message: data.message || 'Your plan and tokens are ready.',
        });
        await loadBilling({ quiet: true });
      })
      .catch((err) => {
        addToast({
          type: 'error',
          title: 'Could not confirm the payment',
          message: errorMessage(err),
        });
      })
      .finally(() => {
        setAutoConfirming(false);
        setSearchParams({}, { replace: true });
      });
  }, [addToast, loadBilling, searchParams, setSearchParams]);

  const subscription = summary?.subscription;
  const currentPlan = subscription?.plan;
  const plans = summary?.plans || [];
  const subscriptionPlans = useMemo(
    () => plans.filter((plan) => plan.kind === 'subscription'),
    [plans]
  );
  const tokenPacks = useMemo(() => plans.filter((plan) => plan.kind === 'token_pack'), [plans]);
  const gatewayAvailable = Boolean(summary?.gateways?.[gateway]);
  const isDemo = Boolean(summary?.demoAccount);
  const isInternal = Boolean(summary?.internalAccount);

  const subscriptionLocked =
    subscription?.status === 'active' &&
    !currentPlan?.isFree &&
    Boolean(subscription?.providerManaged);

  const last30Usage = (summary?.usageByAction || []).reduce(
    (total, item) => total + item.tokens,
    0
  );
  const planAllowance = Math.max(currentPlan?.tokens || 0, 1);
  const balancePercent = Math.min(
    100,
    Math.round(((subscription?.tokenBalance || 0) / planAllowance) * 100)
  );

  const openRazorpayCheckout = async (checkout) => {
    const Razorpay = await loadRazorpayScript();

    await new Promise((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        resolve();
      };

      const options = {
        key: checkout.keyId,
        name: 'LifePilot AI',
        description: checkout.planName,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
        },
        theme: { color: '#7c3aed' },
        handler: async (response) => {
          setConfirming(true);
          try {
            const { data } = await api.post('/billing/confirm', {
              paymentId: checkout.paymentId,
              razorpayPaymentId: response.razorpay_payment_id,
              razorpayOrderId: response.razorpay_order_id,
              razorpaySubscriptionId: response.razorpay_subscription_id,
              razorpaySignature: response.razorpay_signature,
            });
            addToast({
              type: 'success',
              title: data.alreadyProcessed ? 'Payment already applied' : 'Payment successful',
              message: data.message || 'Your plan and tokens are ready.',
            });
            await loadBilling({ quiet: true });
          } catch (err) {
            addToast({
              type: 'error',
              title: 'Payment received, confirmation pending',
              message: errorMessage(err),
            });
          } finally {
            setConfirming(false);
            finish();
          }
        },
        modal: {
          ondismiss: () => {
            if (settled) return;
            addToast({
              type: 'info',
              title: 'Checkout closed',
              message: 'No payment was taken. You can try again whenever you are ready.',
            });
            finish();
          },
        },
      };

      if (checkout.orderId) {
        options.order_id = checkout.orderId;
        options.amount = checkout.amount;
        options.currency = checkout.currency;
      }
      if (checkout.subscriptionId) {
        options.subscription_id = checkout.subscriptionId;
      }

      const razorpay = new Razorpay(options);
      razorpay.on('payment.failed', (response) => {
        addToast({
          type: 'error',
          title: 'Payment failed',
          message:
            response?.error?.description ||
            'The payment was not completed. Please try a different method.',
        });
      });
      razorpay.open();
    });
  };

  const startCheckout = async (plan) => {
    if (isDemo) {
      addToast({
        type: 'info',
        title: 'Demo account',
        message: 'Create a free account to subscribe or buy tokens.',
      });
      return;
    }
    if (!gateway || !gatewayAvailable) {
      addToast({
        type: 'error',
        title: 'Payments unavailable',
        message: 'Add a payment gateway key on the server before trying checkout.',
      });
      return;
    }

    setBusyPlan(plan._id);
    try {
      const { data } = await api.post('/billing/checkout', {
        planId: plan._id,
        gateway,
      });
      const checkout = data.checkout;

      if (checkout.gateway === 'stripe') {
        window.location.assign(checkout.checkoutUrl);
        return;
      }

      await openRazorpayCheckout(checkout);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Could not start checkout',
        message: errorMessage(err),
      });
    } finally {
      setBusyPlan('');
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await loadBilling({ quiet: true });
      addToast({ type: 'success', title: 'Billing refreshed' });
    } catch (err) {
      addToast({ type: 'error', title: 'Could not refresh billing', message: errorMessage(err) });
    } finally {
      setRefreshing(false);
    }
  };

  const cancelPlan = async () => {
    setCancelling(true);
    try {
      const { data } = await api.post('/billing/cancel');
      addToast({ type: 'success', title: 'Cancellation scheduled', message: data.message });
      setShowCancel(false);
      await loadBilling({ quiet: true });
    } catch (err) {
      addToast({ type: 'error', title: 'Could not cancel', message: errorMessage(err) });
    } finally {
      setCancelling(false);
    }
  };

  const switchToFree = async () => {
    setFreeSwitching(true);
    try {
      const { data } = await api.post('/billing/free-plan');
      addToast({ type: 'success', title: 'Starter plan active', message: data.message });
      setShowFreeSwitch(false);
      await loadBilling({ quiet: true });
    } catch (err) {
      addToast({ type: 'error', title: 'Could not switch plans', message: errorMessage(err) });
    } finally {
      setFreeSwitching(false);
    }
  };

  if (loading && !summary) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Billing & tokens"
          title="Your plans and receipts"
          subtitle="Manage your plan, token balance and payment history."
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <div key={item} className="skeleton h-28 rounded-2xl" />
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
          <div className="skeleton h-80 rounded-2xl" />
          <div className="skeleton h-80 rounded-2xl" />
        </div>
        <div className="skeleton h-72 rounded-2xl" />
      </div>
    );
  }

  if (error && !summary) {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Billing & tokens"
          title="Your plans and receipts"
          subtitle="Manage your plan, token balance and payment history."
        />
        <div className="card border-rose-200 p-6">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Could not load billing</p>
              <p className="mt-1 text-sm">{error}</p>
              <button type="button" onClick={() => loadBilling()} className="btn-secondary btn-sm mt-4">
                Try again
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!summary || !subscription) return null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Billing & tokens"
        title="Your plan, tokens and receipts"
        subtitle="One clear place for your AI allowance, subscription and payment history."
        actions={
          <>
            <Link to="/settings" className="btn-secondary">
              <Wallet className="h-4 w-4" />
              Account settings
            </Link>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="btn-primary"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
              Refresh
            </button>
          </>
        }
      />

      {isDemo ? (
        <div className="flex items-start gap-3 rounded-2xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">
            This is a built-in demo account. AI actions are free here and payments are disabled.
            Create your own free account to keep your own roadmap and token history.
          </p>
        </div>
      ) : null}

      {isInternal ? (
        <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">
            This is an internal administrator account. AI actions are not charged to your token
            balance, but plans and payment records can still be inspected here.
          </p>
        </div>
      ) : null}

      {autoConfirming ? (
        <div className="flex items-center gap-3 rounded-2xl border border-brand-200 bg-brand-50 px-4 py-3 text-sm font-medium text-brand-800">
          <Loader2 className="h-4 w-4 animate-spin" />
          Confirming your payment with the gateway...
        </div>
      ) : null}

      {subscription.status !== 'active' ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2.5 leading-relaxed">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            {subscription.status === 'past_due'
              ? 'Your last payment did not complete. Update billing or choose a plan to keep AI features available.'
              : 'Your paid plan has ended. Choose a plan below to keep using roadmaps, mentor chats and debugging.'}
          </p>
          <a href="#plans" className="btn-secondary btn-sm shrink-0">
            See plans
          </a>
        </div>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
        <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#101a35] via-[#151f42] to-[#1f2b57] p-6 text-white shadow-lift sm:p-7">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand-500/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -bottom-20 -left-10 h-52 w-52 rounded-full bg-ocean-500/20 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/50">
                Current plan
              </p>
              <h2 className="mt-1 font-display text-2xl font-bold">{currentPlan?.name}</h2>
              <p className="mt-1 max-w-md text-sm leading-relaxed text-white/60">
                {currentPlan?.isFree
                  ? 'Your free monthly allowance. Upgrade any time.'
                  : planPeriodLabel(currentPlan)}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <StatusPill status={subscription.status}>
                  {subscription.status === 'active' ? (
                    <CheckCircle2 className="h-3 w-3" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" />
                  )}
                  {subscriptionStatusLabels[subscription.status] || subscription.status}
                </StatusPill>
                {subscription.cancelAtPeriodEnd ? (
                  <span className="rounded-full bg-amber-400/15 px-2.5 py-1 text-[11px] font-semibold text-amber-200 ring-1 ring-inset ring-amber-300/30">
                    Cancels at period end
                  </span>
                ) : null}
                {subscription.providerManaged ? (
                  <span className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold capitalize text-white/70">
                    {subscription.provider}
                  </span>
                ) : null}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.07] px-5 py-4 text-left backdrop-blur sm:min-w-[11rem] sm:text-right">
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-white/45">
                Token balance
              </p>
              <p className="mt-1 font-display text-4xl font-extrabold tracking-tight">
                {formatTokens(subscription.tokenBalance)}
              </p>
              <p className="mt-1 text-[11px] font-medium text-white/50">
                {formatTokens(last30Usage)} used in the last 30 days
              </p>
            </div>
          </div>

          <div className="relative mt-6">
            <div className="flex items-center justify-between text-[11px] font-medium text-white/55">
              <span>
                {isDemo || isInternal
                  ? 'AI actions are not charged on this account'
                  : `${formatTokens(subscription.tokenBalance)} of ${formatTokens(
                      currentPlan?.tokens || 0
                    )} plan tokens remain`}
              </span>
              <span>{balancePercent}%</span>
            </div>
            <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-white/10">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-400 via-violet-400 to-ocean-400 transition-all"
                style={{ width: `${isDemo || isInternal ? 100 : balancePercent}%` }}
              />
            </div>
          </div>

          <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-xl bg-white/[0.06] px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/40">
                <CalendarDays className="h-3 w-3" />
                {subscription.cancelAtPeriodEnd ? 'Access ends' : 'Renews'}
              </p>
              <p className="mt-1 text-sm font-semibold text-white/85">
                {formatDate(subscription.currentPeriodEnd, { year: 'numeric' }) || '—'}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.06] px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/40">
                <Coins className="h-3 w-3" />
                Tokens granted
              </p>
              <p className="mt-1 text-sm font-semibold text-white/85">
                {formatTokens(subscription.tokensGrantedTotal)}
              </p>
            </div>
            <div className="rounded-xl bg-white/[0.06] px-3.5 py-3">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-white/40">
                <ReceiptText className="h-3 w-3" />
                Tokens used
              </p>
              <p className="mt-1 text-sm font-semibold text-white/85">
                {formatTokens(subscription.tokensUsedTotal)}
              </p>
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap gap-2">
            <a href="#plans" className="btn bg-white px-4 py-2.5 text-sm text-brand-700 hover:bg-brand-50">
              {currentPlan?.isFree ? 'Upgrade plan' : 'Manage plan'}
              <ArrowRight className="h-4 w-4" />
            </a>
            {!currentPlan?.isFree &&
            subscription.status === 'active' &&
            subscription.providerManaged &&
            !subscription.cancelAtPeriodEnd ? (
              <button
                type="button"
                onClick={() => setShowCancel(true)}
                className="btn border border-white/20 bg-white/10 px-4 py-2.5 text-sm text-white hover:bg-white/15"
              >
                Cancel subscription
              </button>
            ) : null}
            {!currentPlan?.isFree && !subscription.providerManaged ? (
              <span className="inline-flex items-center rounded-xl border border-white/15 px-3 py-2 text-[11px] font-medium text-white/55">
                Managed by support
              </span>
            ) : null}
          </div>
        </section>

        <section className="card p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-amber-50 text-amber-600">
              <Zap className="h-5 w-5" />
            </span>
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Token usage</h2>
              <p className="text-xs text-ink-muted">Fixed costs, checked before every AI call.</p>
            </div>
          </div>

          <div className="mt-5 space-y-2.5">
            {(summary.tokenActions || []).map((action) => {
              const used = summary.usageByAction.find((item) => item.actionKey === action.key);
              return (
                <div
                  key={action.key}
                  className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-ink-soft">{action.label}</p>
                    <p className="text-[10px] text-slate-400">
                      {used ? `${used.count} ${used.count === 1 ? 'use' : 'uses'}` : 'Not used yet'}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-xs font-bold text-ink">
                      {used ? formatTokens(used.tokens) : '0'} tokens
                    </p>
                    <p className="text-[10px] font-medium text-slate-400">
                      {action.cost} token{action.cost === 1 ? '' : 's'} each
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/70 px-3.5 py-3 text-[11px] leading-relaxed text-emerald-800">
            <p className="flex items-start gap-2">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              If an AI provider fails after a token is charged, the token is refunded automatically.
            </p>
          </div>
        </section>
      </div>

      <section id="plans" className="space-y-5 scroll-mt-24">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">
              <CreditCard className="h-3.5 w-3.5" />
              Plans
            </p>
            <h2 className="mt-3 font-display text-2xl font-bold text-ink">
              {subscription.status === 'active' && !currentPlan?.isFree
                ? 'Your plan and available top-ups'
                : 'Choose the plan that fits your study rhythm'}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink-muted">
              Prices come from the server, never from the browser. Checkout is verified again when
              the gateway responds.
            </p>
          </div>
          <GatewayPicker
            gateways={summary.gateways}
            value={gateway}
            onChange={setGateway}
            disabled={Boolean(busyPlan) || confirming}
          />
        </div>

        {subscriptionLocked ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs leading-relaxed text-blue-800">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            You have an active {subscription.provider} subscription. To avoid a double charge,
            cancel it before switching to another paid plan. Your current plan stays active until{' '}
            {formatDate(subscription.currentPeriodEnd, { year: 'numeric' })}.
          </div>
        ) : null}

        <div className="grid gap-5 lg:grid-cols-3">
          {subscriptionPlans.map((plan) => {
            const free = isFreePlan(plan);
            const current =
              subscription.planId === plan._id && subscription.status === 'active';
            const isExpiredCurrent =
              subscription.planId === plan._id && subscription.status !== 'active';
            const blockedByLock = subscriptionLocked && subscription.planId !== plan._id;
            const disabled =
              busyPlan.length > 0 ||
              confirming ||
              autoConfirming ||
              isDemo ||
              blockedByLock ||
              (!free && !gatewayAvailable && !current);

            return (
              <div
                key={plan._id}
                className={cn(
                  'relative flex flex-col rounded-2xl border bg-white p-5 shadow-soft',
                  current
                    ? 'border-brand-300 ring-2 ring-brand-500/15'
                    : 'border-slate-200/80',
                  plan.highlight && !current && 'border-brand-200'
                )}
              >
                {current ? (
                  <span className="absolute -top-3 left-5 rounded-full bg-brand-600 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-sm">
                    Current plan
                  </span>
                ) : plan.highlight ? (
                  <span className="absolute -top-3 left-5 rounded-full bg-gradient-to-r from-brand-600 to-ocean-600 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-white shadow-sm">
                    Popular
                  </span>
                ) : null}

                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-ink">{plan.name}</h3>
                    <p className="mt-1 text-[11px] font-medium text-ink-muted">
                      {planPeriodLabel(plan)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'grid h-9 w-9 place-items-center rounded-xl',
                      free ? 'bg-slate-100 text-slate-500' : 'bg-brand-50 text-brand-600'
                    )}
                  >
                    {free ? <Sparkles className="h-4 w-4" /> : <Coins className="h-4 w-4" />}
                  </span>
                </div>

                <div className="mt-4 flex items-end gap-1.5">
                  <span className="font-display text-3xl font-extrabold tracking-tight text-ink">
                    {free ? 'Free' : formatMoney(plan.price, plan.currency)}
                  </span>
                  {!free ? (
                    <span className="pb-1 text-[11px] font-medium text-ink-muted">
                      {intervalSuffix[plan.interval]}
                    </span>
                  ) : null}
                </div>
                <p className="mt-1 text-[11px] font-semibold text-brand-600">
                  {formatTokens(plan.tokens)} tokens
                  {plan.interval === 'monthly' && !free ? ' / month' : ''}
                  {plan.interval === 'annual' ? ' / year' : ''}
                </p>

                <ul className="mt-4 flex-1 space-y-2">
                  {plan.features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2 text-xs leading-relaxed text-ink-muted"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      {feature}
                    </li>
                  ))}
                </ul>

                {current ? (
                  <button type="button" disabled className="btn-secondary mt-5 w-full">
                    <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    Current plan
                  </button>
                ) : free ? (
                  <button
                    type="button"
                    onClick={() => setShowFreeSwitch(true)}
                    disabled={
                      disabled ||
                      isDemo ||
                      (subscription.status === 'active' &&
                        Boolean(subscription.providerManaged))
                    }
                    className="btn-secondary mt-5 w-full"
                  >
                    {isExpiredCurrent ? 'Reactivate Starter' : 'Switch to Starter'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => startCheckout(plan)}
                    disabled={disabled}
                    className={cn('mt-5 w-full', plan.highlight ? 'btn-primary' : 'btn-secondary')}
                  >
                    {busyPlan === plan._id || (confirming && busyPlan === plan._id) ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Starting checkout...
                      </>
                    ) : blockedByLock ? (
                      'Cancel current plan first'
                    ) : isDemo ? (
                      'Demo account'
                    ) : isExpiredCurrent ? (
                      'Reactivate plan'
                    ) : (
                      <>
                        Choose plan
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {tokenPacks.length ? (
          <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-soft sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <Zap className="h-4 w-4 text-amber-500" />
                  One-time token packs
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">
                  Tokens are added to your current balance and stay available after your plan ends.
                </p>
              </div>
              <span className="text-[11px] font-medium text-slate-400">No subscription change</span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {tokenPacks.map((pack) => (
                <div
                  key={pack._id}
                  className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-ink">{pack.name}</p>
                      <p className="text-[11px] text-ink-muted">
                        {formatTokens(pack.tokens)} tokens · one-time
                      </p>
                    </div>
                    <p className="text-sm font-bold text-ink">
                      {formatMoney(pack.price, pack.currency)}
                    </p>
                  </div>
                  <p className="mt-2 flex-1 text-[11px] leading-relaxed text-ink-muted">
                    {pack.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => startCheckout(pack)}
                    disabled={
                      busyPlan.length > 0 ||
                      confirming ||
                      autoConfirming ||
                      isDemo ||
                      !gatewayAvailable
                    }
                    className="btn-secondary btn-sm mt-3 w-full"
                  >
                    {busyPlan === pack._id ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Starting...
                      </>
                    ) : (
                      'Buy token pack'
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>

      <div className="grid gap-6 xl:grid-cols-2">
        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-ink">Token activity</h2>
              <p className="text-[11px] text-ink-muted">Every grant, purchase and AI charge.</p>
            </div>
            <Coins className="h-4 w-4 text-slate-400" />
          </div>

          {summary.transactions.length ? (
            <div className="max-h-[26rem] overflow-auto">
              <table className="w-full min-w-[34rem] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50/90 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 backdrop-blur">
                  <tr>
                    <th className="px-5 py-2.5">Activity</th>
                    <th className="px-5 py-2.5">Amount</th>
                    <th className="px-5 py-2.5">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.transactions.map((transaction) => (
                    <tr key={transaction._id} className="hover:bg-slate-50/60">
                      <td className="px-5 py-3">
                        <div className="flex items-start gap-2">
                          <span
                            className={cn(
                              'mt-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                              transactionTone[transaction.type] || transactionTone.usage
                            )}
                          >
                            {transaction.type}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-ink-soft">
                              {transaction.description || 'Token update'}
                            </p>
                            <p className="text-[10px] text-slate-400">
                              {formatDateTime(transaction.createdAt)}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td
                        className={cn(
                          'whitespace-nowrap px-5 py-3 text-xs font-bold',
                          transaction.amount > 0 ? 'text-emerald-600' : 'text-slate-600'
                        )}
                      >
                        {transaction.amount > 0 ? '+' : ''}
                        {formatTokens(transaction.amount)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs font-semibold text-ink">
                        {formatTokens(transaction.balanceAfter)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5">
              <EmptyState
                icon={Coins}
                title="No token activity yet"
                description="Your monthly grant will appear here as soon as it is added."
              />
            </div>
          )}
        </section>

        <section className="card overflow-hidden">
          <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h2 className="font-display text-base font-bold text-ink">Payment history</h2>
              <p className="text-[11px] text-ink-muted">Successful and pending gateway attempts.</p>
            </div>
            <ReceiptText className="h-4 w-4 text-slate-400" />
          </div>

          {summary.payments.length ? (
            <div className="max-h-[26rem] overflow-auto">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="sticky top-0 bg-slate-50/90 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400 backdrop-blur">
                  <tr>
                    <th className="px-5 py-2.5">Date</th>
                    <th className="px-5 py-2.5">Plan</th>
                    <th className="px-5 py-2.5">Amount</th>
                    <th className="px-5 py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {summary.payments.map((payment) => (
                    <tr key={payment._id} className="hover:bg-slate-50/60">
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-ink-muted">
                        {formatDate(payment.paidAt || payment.createdAt, { year: 'numeric' })}
                        <p className="text-[10px] capitalize text-slate-400">{payment.provider}</p>
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-xs font-semibold text-ink-soft">{payment.plan?.name}</p>
                        <p className="text-[10px] text-slate-400">
                          {payment.tokensGranted
                            ? `+${formatTokens(payment.tokensGranted)} tokens`
                            : planPeriodLabel(payment.plan)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs font-bold text-ink">
                        {formatMoney(payment.amount, payment.currency)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <StatusPill status={payment.status}>
                          {payment.status === 'paid' ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : null}
                          <span className="capitalize">{payment.status}</span>
                        </StatusPill>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5">
              <EmptyState
                icon={ReceiptText}
                title="No payments yet"
                description="Choose a paid plan or token pack to see receipts here."
              />
            </div>
          )}
        </section>
      </div>

      <div className="flex items-start gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3.5 text-xs leading-relaxed text-ink-muted shadow-sm">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
        <p>
          LifePilot never sees or stores your card details. Amounts are read from the server-side
          plan, checkout signatures are verified, and every payment webhook is processed once.
          Need help? Contact support with your account email and payment date.
        </p>
      </div>

      <ConfirmDialog
        open={showCancel}
        onClose={() => setShowCancel(false)}
        onConfirm={cancelPlan}
        title="Cancel this subscription?"
        description={`${currentPlan?.name || 'Your plan'} · ${
          subscription.provider || 'gateway'
        }`}
        confirmLabel="Cancel subscription"
        loading={cancelling}
        tone="danger"
      >
        <p className="text-sm leading-relaxed text-ink-muted">
          Future payments stop, but you keep access until{' '}
          <strong className="text-ink">
            {formatDate(subscription.currentPeriodEnd, { year: 'numeric' })}
          </strong>
          . Unused tokens stay in your balance.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={showFreeSwitch}
        onClose={() => setShowFreeSwitch(false)}
        onConfirm={switchToFree}
        title="Switch to the free Starter plan?"
        confirmLabel="Switch to Starter"
        loading={freeSwitching}
      >
        <p className="text-sm leading-relaxed text-ink-muted">
          Your current paid entitlement will end now and the Starter plan will start a fresh
          monthly cycle. Any unused tokens stay in your balance.
        </p>
      </ConfirmDialog>
    </div>
  );
}

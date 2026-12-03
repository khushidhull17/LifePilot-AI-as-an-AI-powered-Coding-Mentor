const currencyLocales = {
  INR: 'en-IN',
  USD: 'en-US',
};

export const formatMoney = (minorUnits, currency = 'INR') => {
  const amount = Number(minorUnits || 0) / 100;
  const hasFraction = Math.round(amount * 100) % 100 !== 0;
  return new Intl.NumberFormat(currencyLocales[currency] || 'en-US', {
    style: 'currency',
    currency: currency || 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(amount);
};

export const formatTokens = (value) =>
  new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 }).format(Number(value || 0));

export const intervalLabels = {
  monthly: 'monthly',
  annual: 'yearly',
  one_time: 'one-time',
};

export const intervalSuffix = {
  monthly: '/month',
  annual: '/year',
  one_time: 'one-time',
};

export const planPeriodLabel = (plan) => {
  if (!plan) return '';
  if (plan.kind === 'token_pack') return 'One-time purchase';
  if (plan.price === 0) return 'Free forever';
  return plan.interval === 'annual' ? 'Billed once a year' : 'Billed every month';
};

export const isFreePlan = (plan) =>
  Boolean(plan && plan.kind === 'subscription' && plan.price === 0);

export const planTone = (index) => {
  const tones = [
    'bg-brand-50 text-brand-600',
    'bg-blue-50 text-blue-600',
    'bg-emerald-50 text-emerald-600',
    'bg-amber-50 text-amber-600',
  ];
  return tones[index % tones.length];
};

export const statusTone = {
  active: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  past_due: 'bg-amber-50 text-amber-700 ring-amber-200',
  cancelled: 'bg-slate-100 text-slate-600 ring-slate-200',
  expired: 'bg-rose-50 text-rose-700 ring-rose-200',
  paid: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  created: 'bg-blue-50 text-blue-700 ring-blue-200',
  failed: 'bg-rose-50 text-rose-700 ring-rose-200',
  refunded: 'bg-slate-100 text-slate-600 ring-slate-200',
};

/**
 * Loads the Razorpay hosted checkout script once. The key id is public by
 * design; the key secret never leaves the server.
 */
export const loadRazorpayScript = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve(window.Razorpay);
      return;
    }

    const existing = document.getElementById('razorpay-checkout-script');
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.Razorpay) resolve(window.Razorpay);
        else reject(new Error('Razorpay checkout could not be loaded.'));
      });
      existing.addEventListener('error', () =>
        reject(new Error('Razorpay checkout could not be loaded.'))
      );
      return;
    }

    const script = document.createElement('script');
    script.id = 'razorpay-checkout-script';
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) resolve(window.Razorpay);
      else reject(new Error('Razorpay checkout could not be loaded.'));
    };
    script.onerror = () =>
      reject(new Error('Razorpay checkout could not be loaded. Check your connection.'));
    document.body.appendChild(script);
  });

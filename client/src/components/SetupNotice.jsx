import { KeyRound, ArrowUpRight } from 'lucide-react';

const providerLinks = [
  ['TokenRouter', 'https://tokenrouter.com'],
  ['Gemini', 'https://aistudio.google.com/apikey'],
  ['Grok', 'https://x.ai/api'],
  ['LinkAI', 'https://docs.link-ai.cc'],
  ['DeepSeek', 'https://platform.deepseek.com/api_keys'],
];

export default function SetupNotice({ compact = false, title = 'AI is not configured yet' }) {
  if (compact) {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 text-sm text-amber-900">
        <KeyRound className="mt-0.5 h-4 w-4 shrink-0" />
        <p className="leading-relaxed">
          {title}. Add{' '}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs font-semibold">
            TOKEN_ROUTER_API_KEY
          </code>{' '}
          (or another provider key) to{' '}
          <code className="rounded bg-white px-1.5 py-0.5 text-xs font-semibold">server/.env</code> and
          restart the server.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50 to-white p-5 sm:p-6">
      <div className="flex items-start gap-4">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-100 text-amber-700">
          <KeyRound className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold text-ink">{title}</h3>
          <p className="mt-1.5 text-sm leading-relaxed text-ink-muted">
            LifePilot routes AI calls through a provider gateway. TokenRouter is the default, and
            Gemini, Grok, LinkAI and DeepSeek can be added as direct providers or fallbacks. Add at
            least one key to{' '}
            <code className="rounded-md bg-white px-1.5 py-0.5 text-xs font-semibold text-ink-soft">
              server/.env
            </code>{' '}
            and restart the API server.
          </p>
          <div className="code-block mt-4 max-w-lg">
            <pre className="!p-3 !text-xs">{`AI_PROVIDER=tokenrouter
TOKEN_ROUTER_API_KEY=tr_your_key
TOKEN_ROUTER_MODEL=deepseek/deepseek-v4.1-flash-1017-free`}</pre>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink-muted">
            Set <code className="font-semibold">AI_FALLBACKS=none</code> to disable fallbacks, or
            list providers such as <code className="font-semibold">gemini,grok,deepseek</code>.
          </p>
          <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2">
            {providerLinks.map(([label, href]) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:text-brand-800"
              >
                {label} keys
                <ArrowUpRight className="h-4 w-4" />
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

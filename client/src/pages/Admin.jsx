import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpenCheck,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Crown,
  Database,
  FileClock,
  FolderKanban,
  GraduationCap,
  MessageSquare,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  Trophy,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import PageHeader from '../components/PageHeader.jsx';
import StatCard from '../components/StatCard.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import Spinner from '../components/Spinner.jsx';
import AdminBillingManager from '../components/admin/AdminBillingManager.jsx';
import AdminDataManager from '../components/admin/AdminDataManager.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { api, errorMessage } from '../lib/api.js';
import { cn, formatDate, formatDateTime, initials, timeAgo } from '../lib/utils.js';

const roleMeta = {
  user: {
    label: 'Learner',
    icon: GraduationCap,
    badge: 'bg-slate-100 text-slate-600 ring-slate-200',
    bar: 'bg-slate-400',
  },
  admin: {
    label: 'Administrator',
    icon: Shield,
    badge: 'bg-blue-50 text-blue-700 ring-blue-200',
    bar: 'bg-blue-500',
  },
  superadmin: {
    label: 'Superadmin',
    icon: Crown,
    badge: 'bg-brand-50 text-brand-700 ring-brand-200',
    bar: 'bg-brand-600',
  },
};

const auditActionLabels = {
  'user.role_changed': 'Role changed',
  'user.suspended': 'Account suspended',
  'user.activated': 'Account reactivated',
  'user.deleted': 'Account deleted',
  'roadmap.created': 'Roadmap created',
  'roadmap.updated': 'Roadmap updated',
  'roadmap.published': 'Roadmap published',
  'roadmap.drafted': 'Roadmap moved to draft',
  'roadmap.archived': 'Roadmap archived',
  'roadmap.activated': 'Roadmap activated',
  'roadmap.deleted': 'Roadmap deleted',
  'progress.reset': 'Progress reset',
  'chat.deleted': 'Chat deleted',
  'project.deleted': 'Projects deleted',
  'agent_run.deleted': 'Agent run deleted',
  'billing.plan_created': 'Billing plan created',
  'billing.plan_updated': 'Billing plan updated',
  'billing.plan_archived': 'Billing plan archived',
  'billing.subscription_assigned': 'Subscription assigned',
  'billing.subscription_cancelled': 'Subscription cancelled',
  'billing.tokens_adjusted': 'Tokens adjusted',
};

function auditDetailText(log) {
  switch (log.action) {
    case 'user.role_changed':
      return `${log.details?.from || '—'} → ${log.details?.to || '—'}`;
    case 'user.deleted':
      return 'All learning data removed';
    case 'user.suspended':
      return 'Access revoked';
    case 'user.activated':
      return 'Access restored';
    case 'roadmap.created':
      return `${log.details?.title || 'Roadmap'} · ${
        log.details?.status === 'published' ? 'published' : 'draft'
      }`;
    case 'roadmap.updated':
      return `${log.details?.title || 'Roadmap'} · ${
        log.details?.topics || 0
      } topics`;
    case 'roadmap.published':
      return log.details?.title || 'Roadmap published';
    case 'roadmap.drafted':
      return log.details?.title || 'Roadmap moved to draft';
    case 'roadmap.archived':
      return log.details?.title || 'Roadmap archived';
    case 'roadmap.activated':
      return log.details?.title || 'Roadmap activated';
    case 'roadmap.deleted':
      return log.details?.title || 'Roadmap deleted';
    case 'progress.reset':
      return `${log.details?.completedTopics || 0} topics · ${
        log.details?.completedChallenges || 0
      } challenges removed`;
    case 'chat.deleted':
      return log.details?.title || 'Conversation deleted';
    case 'project.deleted':
      return log.details?.projects?.join(', ') || 'Project ideas deleted';
    case 'agent_run.deleted':
      return (log.details?.input || 'Agent run deleted').slice(0, 90);
    case 'billing.plan_created':
    case 'billing.plan_updated':
    case 'billing.plan_archived':
      return `${log.details?.plan || 'Plan'}${log.details?.slug ? ` · ${log.details.slug}` : ''}`;
    case 'billing.subscription_assigned':
      return `${log.details?.plan || 'Plan assigned'}${
        log.details?.tokensGranted ? ` · +${log.details.tokensGranted} tokens` : ''
      }`;
    case 'billing.subscription_cancelled':
      return `${log.details?.plan || 'Subscription'}${
        log.details?.provider ? ` · ${log.details.provider}` : ''
      }`;
    case 'billing.tokens_adjusted':
      return `${log.details?.amount > 0 ? '+' : ''}${log.details?.amount ?? 0} tokens${
        log.details?.reason ? ` · ${log.details.reason}` : ''
      }`;
    default:
      return '—';
  }
}

function RoleBadge({ role }) {
  const meta = roleMeta[role] || roleMeta.user;
  const Icon = meta.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        meta.badge
      )}
    >
      <Icon className="h-3 w-3" />
      {meta.label}
    </span>
  );
}

function StatusBadge({ status }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        status === 'suspended'
          ? 'bg-rose-50 text-rose-700 ring-rose-200'
          : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
      )}
    >
      {status === 'suspended' ? (
        <UserX className="h-3 w-3" />
      ) : (
        <UserCheck className="h-3 w-3" />
      )}
      {status === 'suspended' ? 'Suspended' : 'Active'}
    </span>
  );
}

function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
      Demo
    </span>
  );
}

function PermissionPill({ children }) {
  return (
    <span className="inline-flex items-start gap-1.5 rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium leading-relaxed text-slate-600 ring-1 ring-inset ring-slate-200">
      <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
      {children}
    </span>
  );
}

function getActionCopy(action) {
  const { type, target, value } = action;

  if (type === 'role') {
    const nextRole = roleMeta[value] || roleMeta.user;

    return {
      title: 'Change this role?',
      description: `Update the access level for ${target.name}.`,
      confirmLabel: 'Change role',
      tone: 'brand',
      body: (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
            <RoleBadge role={target.role} />
            <span>→</span>
            <RoleBadge role={value} />
          </div>
          <p className="text-sm leading-relaxed text-ink-muted">
            {nextRole.label}s&nbsp;
            {value === 'user'
              ? 'lose access to the administration workspace.'
              : 'can open the administration workspace with the permissions listed under Access rules.'}
          </p>
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
            Role changes take effect on the user&apos;s next request, including existing sessions.
          </p>
        </div>
      ),
    };
  }

  if (type === 'status') {
    const suspending = value === 'suspended';

    return {
      title: suspending ? 'Suspend this account?' : 'Reactivate this account?',
      description: `${target.name} · ${target.email}`,
      confirmLabel: suspending ? 'Suspend account' : 'Reactivate account',
      tone: suspending ? 'danger' : 'brand',
      body: (
        <p className="text-sm leading-relaxed text-ink-muted">
          {suspending
            ? 'The account is signed out immediately. Existing JWTs stop working, and the user cannot log in again until a superadmin reactivates the account.'
            : 'The account can log in again and existing sessions start working immediately.'}
        </p>
      ),
    };
  }

  return {
    title: 'Delete this account permanently?',
    description: `${target.name} · ${target.email}`,
    confirmLabel: 'Delete permanently',
    tone: 'danger',
    body: (
      <div className="space-y-3">
        <p className="text-sm leading-relaxed text-ink-muted">
          This cannot be undone. The account and all of its data will be removed:
        </p>
        <ul className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs leading-relaxed text-rose-700">
          <li>• Roadmaps and completed topic progress</li>
          <li>• Practice scores, streaks and activity history</li>
          <li>• Mentor chats, project recommendations and agent runs</li>
        </ul>
        <p className="text-xs font-semibold text-ink-soft">
          A permanent audit entry will be recorded with your account as the actor.
        </p>
      </div>
    ),
  };
}

export default function Admin() {
  const { user } = useAuth();
  const { addToast } = useToast();

  const permissions = user?.permissions || [];
  const canManageRoles = permissions.includes('users:role');
  const canManageStatus = permissions.includes('users:status');
  const canDelete = permissions.includes('users:delete');
  const canReadData = permissions.includes('data:read');
  const canManageData = permissions.includes('data:manage');
  const canReadAudit = permissions.includes('audit:read');
  const canReadBilling = permissions.includes('billing:read');
  const canManageBilling = permissions.includes('billing:manage');
  const canManageAnything =
    canManageRoles || canManageStatus || canDelete || canManageData || canManageBilling;

  const [activeTab, setActiveTab] = useState('overview');
  const [refreshing, setRefreshing] = useState(false);
  const [billingRefreshSignal, setBillingRefreshSignal] = useState(0);

  const [overview, setOverview] = useState(null);
  const [overviewLoading, setOverviewLoading] = useState(true);
  const [overviewError, setOverviewError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({ search: '', role: 'all', status: 'all' });
  const [page, setPage] = useState(1);
  const [usersData, setUsersData] = useState(null);
  const [usersLoading, setUsersLoading] = useState(true);
  const [usersError, setUsersError] = useState('');

  const [auditPage, setAuditPage] = useState(1);
  const [auditData, setAuditData] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState('');

  const [pendingAction, setPendingAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);

  const loadOverview = useCallback(async (quiet = false) => {
    if (!quiet) setOverviewLoading(true);
    try {
      const { data } = await api.get('/admin/overview');
      setOverview(data);
      setOverviewError('');
    } catch (err) {
      setOverviewError(errorMessage(err));
    } finally {
      if (!quiet) setOverviewLoading(false);
    }
  }, []);

  const loadUsers = useCallback(
    async (quiet = false) => {
      if (!quiet) setUsersLoading(true);
      try {
        const { data } = await api.get('/admin/users', {
          params: { ...filters, page, limit: 12 },
        });
        setUsersData(data);
        setUsersError('');
        if (data.pagination.page !== page) setPage(data.pagination.page);
      } catch (err) {
        setUsersError(errorMessage(err));
      } finally {
        if (!quiet) setUsersLoading(false);
      }
    },
    [filters, page]
  );

  const loadAudit = useCallback(
    async (targetPage = 1, quiet = false) => {
      if (!canReadAudit) return;
      if (!quiet) setAuditLoading(true);
      try {
        const { data } = await api.get('/admin/audit-logs', {
          params: { page: targetPage, limit: 15 },
        });
        setAuditData(data);
        setAuditPage(data.pagination.page);
        setAuditError('');
      } catch (err) {
        setAuditError(errorMessage(err));
      } finally {
        if (!quiet) setAuditLoading(false);
      }
    },
    [canReadAudit]
  );

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const switchTab = (nextTab) => {
    setActiveTab(nextTab);
    if (nextTab === 'audit') loadAudit(auditPage);
  };

  const refreshAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        loadOverview(true),
        loadUsers(true),
        activeTab === 'audit' && canReadAudit ? loadAudit(auditPage, true) : Promise.resolve(),
      ]);
      if (activeTab === 'billing' && canReadBilling) {
        setBillingRefreshSignal((value) => value + 1);
      }
    } finally {
      setRefreshing(false);
    }
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setFilters((current) => ({ ...current, search: searchInput.trim() }));
  };

  const updateFilter = (field, value) => {
    setPage(1);
    setFilters((current) => ({ ...current, [field]: value }));
  };

  const resetFilters = () => {
    setSearchInput('');
    setPage(1);
    setFilters({ search: '', role: 'all', status: 'all' });
  };

  const confirmAction = async () => {
    if (!pendingAction) return;

    const { type, target, value } = pendingAction;
    setActionLoading(true);

    try {
      if (type === 'role') {
        await api.patch(`/admin/users/${target._id}/role`, { role: value });
        addToast({
          type: 'success',
          title: 'Role updated',
          message: `${target.name} is now ${roleMeta[value]?.label || value}.`,
        });
      } else if (type === 'status') {
        await api.patch(`/admin/users/${target._id}/status`, { status: value });
        addToast({
          type: 'success',
          title: value === 'suspended' ? 'Account suspended' : 'Account reactivated',
          message:
            value === 'suspended'
              ? `${target.name} has been signed out and blocked.`
              : `${target.name} can log in again.`,
        });
      } else {
        await api.delete(`/admin/users/${target._id}`);
        addToast({
          type: 'success',
          title: 'Account deleted',
          message: `${target.name} and their learning data were removed.`,
        });
      }

      setPendingAction(null);
      await Promise.all([
        loadOverview(true),
        loadUsers(true),
        canReadAudit ? loadAudit(1, true) : Promise.resolve(),
      ]);
    } catch (err) {
      addToast({
        type: 'error',
        title: 'Action blocked',
        message: errorMessage(err),
      });
    } finally {
      setActionLoading(false);
    }
  };

  const tabs = [
    { id: 'overview', label: 'Overview', icon: Activity },
    { id: 'users', label: 'Users', icon: Users },
    ...(canReadBilling ? [{ id: 'billing', label: 'Billing', icon: CreditCard }] : []),
    ...(canReadData ? [{ id: 'data', label: 'Data manager', icon: Database }] : []),
    ...(canReadAudit ? [{ id: 'audit', label: 'Audit log', icon: FileClock }] : []),
    { id: 'access', label: 'Access rules', icon: ShieldCheck },
  ];

  const tabsBar = (
    <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const selected = activeTab === tab.id;

        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => switchTab(tab.id)}
            className={cn(
              'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
              selected
                ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                : 'text-ink-muted hover:bg-slate-100 hover:text-ink-soft'
            )}
          >
            <Icon className="h-4 w-4" />
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const roleCount = overview?.users.roles || { user: 0, admin: 0, superadmin: 0 };
  const totalUsers = overview?.users.total || 0;
  const permissionLabel = (key) =>
    overview?.access.permissions.find((permission) => permission.key === key)?.label || key;

  const pendingCopy = pendingAction ? getActionCopy(pendingAction) : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Control room"
        subtitle="User access, account safety and the audit trail for the LifePilot workspace."
        actions={
          <>
            <RoleBadge role={user?.role} />
            <button
              type="button"
              onClick={refreshAll}
              disabled={refreshing}
              className="btn-secondary btn-sm"
            >
              <RefreshCw className={cn('h-4 w-4', refreshing && 'animate-spin')} />
              Refresh
            </button>
          </>
        }
      />

      {tabsBar}

      {!canManageAnything ? (
        <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <Shield className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">
            You have read-only administrator access. Role changes, suspensions, content changes
            and deletions are reserved for superadmins.
          </p>
        </div>
      ) : null}

      {activeTab === 'overview' ? (
        <>
          {overviewLoading && !overview ? (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className="skeleton h-32 rounded-2xl" />
                ))}
              </div>
              <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
                <div className="skeleton h-72 rounded-2xl" />
                <div className="skeleton h-72 rounded-2xl" />
              </div>
            </div>
          ) : overviewError ? (
            <div className="card border-rose-200 p-6">
              <div className="flex items-start gap-3 text-rose-700">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Could not load administration data</p>
                  <p className="mt-1 text-sm">{overviewError}</p>
                  <button type="button" onClick={() => loadOverview()} className="btn-secondary btn-sm mt-4">
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : overview ? (
            <>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                  icon={Users}
                  label="Total users"
                  value={overview.users.total}
                  hint={`${overview.users.newThisWeek} joined in the last 7 days`}
                />
                <StatCard
                  icon={Activity}
                  label="Active today"
                  value={overview.users.activeToday}
                  hint="Learners with real activity today"
                  tone="emerald"
                />
                <StatCard
                  icon={BookOpenCheck}
                  label="Active roadmaps"
                  value={overview.content.activeRoadmaps}
                  hint={`${overview.content.completedTopics} topics completed`}
                  tone="ocean"
                />
                <StatCard
                  icon={Trophy}
                  label="Practice points"
                  value={overview.content.points}
                  hint={`${overview.content.completedChallenges} challenges solved`}
                  tone="amber"
                />
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
                <div className="card p-6">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-ink">Role distribution</h2>
                      <p className="mt-1 text-sm text-ink-muted">
                        Who can access the learning workspace and who can administer it.
                      </p>
                    </div>
                    <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                      {totalUsers} total
                    </span>
                  </div>

                  <div className="mt-6 space-y-5">
                    {['superadmin', 'admin', 'user'].map((role) => {
                      const meta = roleMeta[role];
                      const count = roleCount[role] || 0;
                      const percent = totalUsers ? Math.round((count / totalUsers) * 100) : 0;

                      return (
                        <div key={role}>
                          <div className="mb-2 flex items-center justify-between gap-3">
                            <RoleBadge role={role} />
                            <p className="text-sm font-semibold text-ink">
                              {count}
                              <span className="ml-1 text-xs font-normal text-ink-muted">
                                {count === 1 ? 'account' : 'accounts'}
                              </span>
                            </p>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className={cn('h-full rounded-full transition-all', meta.bar)}
                              style={{ width: `${percent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 text-xs text-ink-muted">
                    <span>{overview.users.onboarded} onboarded</span>
                    <span className="text-slate-300">·</span>
                    <span>{overview.users.suspended} suspended</span>
                    <span className="text-slate-300">·</span>
                    <span>{overview.users.demo} protected demo accounts</span>
                  </div>
                </div>

                <div className="card p-6">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-bold text-ink">Platform content</h2>
                      <p className="mt-1 text-sm text-ink-muted">
                        Stored in MongoDB across every learner account.
                      </p>
                    </div>
                    {canReadData ? (
                      <button
                        type="button"
                        onClick={() => switchTab('data')}
                        className="btn-secondary btn-sm shrink-0"
                      >
                        <Database className="h-3.5 w-3.5" />
                        Manage data
                      </button>
                    ) : null}
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    {[
                      { label: 'Roadmaps', value: overview.content.roadmaps, icon: BookOpenCheck },
                      { label: 'Active roadmaps', value: overview.content.activeRoadmaps, icon: Sparkles },
                      { label: 'Progress records', value: overview.content.progressRecords, icon: Activity },
                      { label: 'Mentor chats', value: overview.content.chats, icon: MessageSquare },
                      { label: 'Projects', value: overview.content.projects, icon: FolderKanban },
                      { label: 'Agent runs', value: overview.content.agentRuns, icon: Bot },
                      { label: 'Topics done', value: overview.content.completedTopics, icon: CheckCircle2 },
                      { label: 'Challenges', value: overview.content.completedChallenges, icon: Trophy },
                    ].map((item) => (
                      <div key={item.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                        <item.icon className="h-4 w-4 text-brand-600" />
                        <p className="mt-2 font-display text-xl font-bold text-ink">{item.value}</p>
                        <p className="text-[11px] font-medium text-ink-muted">{item.label}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
                <div className="card overflow-hidden">
                  <div className="border-b border-slate-100 px-6 py-4">
                    <h2 className="font-display text-lg font-bold text-ink">Recent signups</h2>
                    <p className="mt-1 text-sm text-ink-muted">The five newest accounts in the workspace.</p>
                  </div>

                  {overview.recentUsers.length ? (
                    <ul className="divide-y divide-slate-100">
                      {overview.recentUsers.map((item) => (
                        <li key={item._id} className="flex items-center gap-3 px-6 py-3.5">
                          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-blue-100 text-xs font-bold text-brand-700">
                            {initials(item.name)}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 truncate text-sm font-semibold text-ink">
                              {item.name}
                              {item.isDemo ? <DemoBadge /> : null}
                            </p>
                            <p className="truncate text-xs text-ink-muted">{item.email}</p>
                          </div>
                          <div className="hidden items-center gap-2 sm:flex">
                            <RoleBadge role={item.role} />
                            <StatusBadge status={item.status} />
                          </div>
                          <p className="w-16 shrink-0 text-right text-xs text-ink-muted">
                            {formatDate(item.createdAt)}
                          </p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <div className="px-6 py-10 text-center text-sm text-ink-muted">No accounts yet.</div>
                  )}
                </div>

                <div className="card p-6">
                  <h2 className="font-display text-lg font-bold text-ink">System status</h2>
                  <p className="mt-1 text-sm text-ink-muted">Runtime configuration for this API instance.</p>

                  <div className="mt-5 space-y-3 text-sm">
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <span className="flex items-center gap-2 text-ink-muted">
                        <Sparkles className="h-4 w-4 text-brand-600" />
                        AI provider
                      </span>
                      <span className={cn('font-semibold', overview.system.aiConfigured ? 'text-emerald-700' : 'text-amber-700')}>
                        {overview.system.aiConfigured ? 'Configured' : 'Not configured'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <span className="flex items-center gap-2 text-ink-muted">
                        <Database className="h-4 w-4 text-blue-600" />
                        Environment
                      </span>
                      <span className="font-semibold capitalize text-ink-soft">{overview.system.environment}</span>
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-3">
                      <span className="flex items-center gap-2 text-ink-muted">
                        <ShieldCheck className="h-4 w-4 text-slate-600" />
                        Superadmin demo
                      </span>
                      <span className="font-semibold text-ink-soft">
                        {overview.system.superadminDemoEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                  </div>

                  <p className="mt-4 rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-3 text-xs leading-relaxed text-brand-800">
                    Every role change, suspension, reactivation and deletion is written to the audit
                    log. Read the <button type="button" onClick={() => switchTab('access')} className="font-semibold underline underline-offset-2">access rules</button> for the full matrix.
                  </p>
                </div>
              </div>
            </>
          ) : null}
        </>
      ) : null}

      {activeTab === 'users' ? (
        <div className="space-y-4">
          <form onSubmit={submitSearch} className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className="input pl-10"
                placeholder="Search by name or email"
                aria-label="Search users"
              />
            </div>
            <select
              value={filters.role}
              onChange={(event) => updateFilter('role', event.target.value)}
              className="input lg:!w-40"
              aria-label="Filter by role"
            >
              <option value="all">All roles</option>
              <option value="user">Learner</option>
              <option value="admin">Administrator</option>
              <option value="superadmin">Superadmin</option>
            </select>
            <select
              value={filters.status}
              onChange={(event) => updateFilter('status', event.target.value)}
              className="input lg:!w-40"
              aria-label="Filter by status"
            >
              <option value="all">All statuses</option>
              <option value="active">Active</option>
              <option value="suspended">Suspended</option>
            </select>
            <div className="flex gap-2">
              <button type="submit" className="btn-primary btn-sm">
                Search
              </button>
              <button type="button" onClick={resetFilters} className="btn-ghost btn-sm">
                Reset
              </button>
            </div>
          </form>

          {usersError ? (
            <div className="card border-rose-200 p-6">
              <div className="flex items-start gap-3 text-rose-700">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Could not load the user directory</p>
                  <p className="mt-1 text-sm">{usersError}</p>
                  <button type="button" onClick={() => loadUsers()} className="btn-secondary btn-sm mt-4">
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : usersLoading && !usersData ? (
            <div className="card p-6">
              <Spinner label="Loading users..." />
            </div>
          ) : (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h2 className="font-display text-lg font-bold text-ink">User directory</h2>
                  <p className="mt-1 text-sm text-ink-muted">
                    {usersData?.pagination.total || 0} matching accounts. Roles and statuses are enforced by the API.
                  </p>
                </div>
                {usersLoading ? <Spinner label="Refreshing..." /> : null}
              </div>

              {usersData?.users.length ? (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[1040px] text-left text-sm">
                      <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                        <tr>
                          <th className="px-5 py-3">User</th>
                          <th className="px-5 py-3">Role</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">Progress</th>
                          <th className="px-5 py-3">Joined</th>
                          <th className="px-5 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {usersData.users.map((row) => {
                          const isSelf = row._id === user?._id;
                          const locked = isSelf || row.isDemo;
                          const lockReason = row.isDemo
                            ? 'Built-in demo accounts are protected.'
                            : isSelf
                              ? 'You cannot modify your own account here.'
                              : '';

                          return (
                            <tr key={row._id} className="align-middle transition hover:bg-slate-50/60">
                              <td className="px-5 py-3.5">
                                <div className="flex items-center gap-3">
                                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-blue-100 text-xs font-bold text-brand-700">
                                    {initials(row.name)}
                                  </div>
                                  <div className="min-w-0">
                                    <p className="flex items-center gap-2 font-semibold text-ink">
                                      <span className="truncate">{row.name}</span>
                                      {row.isDemo ? <DemoBadge /> : null}
                                    </p>
                                    <p className="truncate text-xs text-ink-muted">{row.email}</p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-5 py-3.5">
                                {canManageRoles ? (
                                  <select
                                    value={row.role}
                                    onChange={(event) =>
                                      setPendingAction({
                                        type: 'role',
                                        target: row,
                                        value: event.target.value,
                                      })
                                    }
                                    disabled={locked}
                                    title={lockReason || undefined}
                                    className="input !w-auto !px-3 !py-1.5 !text-xs"
                                    aria-label={`Role for ${row.name}`}
                                  >
                                    <option value="user">Learner</option>
                                    <option value="admin">Administrator</option>
                                    <option value="superadmin">Superadmin</option>
                                  </select>
                                ) : (
                                  <RoleBadge role={row.role} />
                                )}
                              </td>
                              <td className="px-5 py-3.5">
                                <StatusBadge status={row.status} />
                              </td>
                              <td className="px-5 py-3.5">
                                <p className="text-xs font-semibold text-ink-soft">
                                  {row.stats.completedTopics} topics · {row.stats.completedChallenges} challenges
                                </p>
                                <p className="mt-0.5 text-[11px] text-ink-muted">
                                  {row.stats.points} points
                                  {row.stats.lastActiveDate
                                    ? ` · active ${timeAgo(row.stats.lastActiveDate)}`
                                    : ' · no activity yet'}
                                </p>
                              </td>
                              <td className="px-5 py-3.5 text-xs text-ink-muted">
                                {formatDate(row.createdAt)}
                              </td>
                              <td className="px-5 py-3.5">
                                <div className="flex items-center justify-end gap-2">
                                  {canManageStatus ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingAction({
                                          type: 'status',
                                          target: row,
                                          value: row.status === 'active' ? 'suspended' : 'active',
                                        })
                                      }
                                      disabled={locked}
                                      title={lockReason || undefined}
                                      className={cn(
                                        'btn-sm',
                                        row.status === 'active' ? 'btn-secondary' : 'btn-primary'
                                      )}
                                    >
                                      {row.status === 'active' ? 'Suspend' : 'Activate'}
                                    </button>
                                  ) : null}

                                  {canDelete ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPendingAction({ type: 'delete', target: row, value: null })
                                      }
                                      disabled={locked}
                                      title={lockReason || 'Delete account'}
                                      aria-label={`Delete ${row.name}`}
                                      className="btn-danger btn-sm !px-2.5"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  ) : null}

                                  {!canManageStatus && !canDelete ? (
                                    <span className="text-[11px] text-slate-400">Read only</span>
                                  ) : null}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-xs text-ink-muted">
                      Showing {usersData.users.length} of {usersData.pagination.total} accounts
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPage((current) => Math.max(1, current - 1))}
                        disabled={usersData.pagination.page <= 1 || usersLoading}
                        className="btn-secondary btn-sm"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                        Previous
                      </button>
                      <span className="text-xs font-semibold text-ink-muted">
                        Page {usersData.pagination.page} of {usersData.pagination.pages}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPage((current) => current + 1)}
                        disabled={
                          usersData.pagination.page >= usersData.pagination.pages || usersLoading
                        }
                        className="btn-secondary btn-sm"
                      >
                        Next
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div className="p-6">
                  <EmptyState
                    icon={Users}
                    title="No matching users"
                    description="Try a different search term or clear the role and status filters."
                    action={
                      <button type="button" onClick={resetFilters} className="btn-secondary btn-sm">
                        Clear filters
                      </button>
                    }
                  />
                </div>
              )}
            </div>
          )}
        </div>
      ) : null}

      {activeTab === 'billing' && canReadBilling ? (
        <AdminBillingManager
          canManage={canManageBilling}
          refreshSignal={billingRefreshSignal}
        />
      ) : null}

      {activeTab === 'data' ? (
        <AdminDataManager
          canManage={canManageData}
          onDataChanged={() => loadOverview(true)}
        />
      ) : null}

      {activeTab === 'audit' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-ink">Administrator audit log</h2>
              <p className="mt-1 text-sm text-ink-muted">
                A permanent, append-only record of privileged account and content actions.
              </p>
            </div>
            <button
              type="button"
              onClick={() => loadAudit(auditPage)}
              disabled={auditLoading}
              className="btn-secondary btn-sm"
            >
              <RefreshCw className={cn('h-4 w-4', auditLoading && 'animate-spin')} />
              Refresh log
            </button>
          </div>

          {auditError ? (
            <div className="card border-rose-200 p-6">
              <div className="flex items-start gap-3 text-rose-700">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
                <div>
                  <p className="font-semibold">Could not load the audit log</p>
                  <p className="mt-1 text-sm">{auditError}</p>
                  <button
                    type="button"
                    onClick={() => loadAudit(auditPage)}
                    className="btn-secondary btn-sm mt-4"
                  >
                    Try again
                  </button>
                </div>
              </div>
            </div>
          ) : auditLoading && !auditData ? (
            <div className="card p-6">
              <Spinner label="Loading audit history..." />
            </div>
          ) : auditData?.logs.length ? (
            <div className="card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    <tr>
                      <th className="px-5 py-3">When</th>
                      <th className="px-5 py-3">Actor</th>
                      <th className="px-5 py-3">Action</th>
                      <th className="px-5 py-3">Target</th>
                      <th className="px-5 py-3">Details</th>
                      <th className="px-5 py-3">IP</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {auditData.logs.map((log) => (
                      <tr key={log._id} className="align-top hover:bg-slate-50/60">
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-ink-muted">
                          {formatDateTime(log.createdAt)}
                        </td>
                        <td className="px-5 py-3.5">
                          <p className="text-xs font-semibold text-ink-soft">{log.actorEmail}</p>
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700 ring-1 ring-inset ring-brand-100">
                            {auditActionLabels[log.action] || log.action}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs text-ink-muted">
                          {log.targetEmail || '—'}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-ink-muted">
                          {auditDetailText(log)}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-[10px] text-slate-400">
                          {log.ip || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-3 border-t border-slate-100 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-ink-muted">
                  Showing {auditData.logs.length} of {auditData.pagination.total} events
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => loadAudit(Math.max(1, auditData.pagination.page - 1))}
                    disabled={auditData.pagination.page <= 1 || auditLoading}
                    className="btn-secondary btn-sm"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <span className="text-xs font-semibold text-ink-muted">
                    Page {auditData.pagination.page} of {auditData.pagination.pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => loadAudit(auditData.pagination.page + 1)}
                    disabled={auditData.pagination.page >= auditData.pagination.pages || auditLoading}
                    className="btn-secondary btn-sm"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <EmptyState
              icon={FileClock}
              title="No privileged actions yet"
              description="Role changes, account suspensions, content changes and deletions will appear here with the acting superadmin."
            />
          )}
        </div>
      ) : null}

      {activeTab === 'access' ? (
        <div className="space-y-6">
          <div className="grid gap-4 lg:grid-cols-3">
            {overview?.access.roles.map((role) => {
              const meta = roleMeta[role.role];
              const Icon = meta.icon;

              return (
                <div key={role.role} className="card p-5">
                  <div className="flex items-center gap-3">
                    <span className={cn('grid h-10 w-10 place-items-center rounded-xl ring-1 ring-inset', meta.badge)}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="font-display text-base font-bold text-ink">{role.label}</h3>
                      <p className="text-[11px] font-semibold text-ink-muted">
                        {role.permissions.length} permissions
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">{role.description}</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {role.permissions.length ? (
                      role.permissions.map((permission) => (
                        <PermissionPill key={permission}>{permissionLabel(permission)}</PermissionPill>
                      ))
                    ) : (
                      <span className="rounded-lg bg-slate-50 px-2.5 py-1.5 text-[11px] font-medium text-slate-500 ring-1 ring-inset ring-slate-200">
                        No administration permissions
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
            <div className="card p-6">
              <h2 className="font-display text-lg font-bold text-ink">Enforced guardrails</h2>
              <p className="mt-1 text-sm text-ink-muted">
                These rules are checked in the API, not only hidden in the interface.
              </p>

              <ul className="mt-5 space-y-3">
                {[
                  'Every administration route verifies a permission against the freshly loaded user document.',
                  'You cannot change your own role, suspend yourself or delete your own account.',
                  'Built-in learner and superadmin demo accounts are read-only in the admin panel.',
                  'Suspending an account blocks login and invalidates existing JWTs immediately.',
                  'Only superadmins can change roles, suspend accounts, manage content or delete users.',
                  'At least one active superadmin must remain at all times.',
                  'Every roadmap, progress record, mentor chat, project set and agent run can be inspected in the data manager.',
                  'Superadmins can create, edit, publish/draft and delete roadmaps for any learner.',
                  'Draft roadmaps are hidden from learners and cannot be activated until published.',
                  'Publishing a roadmap makes it active and archives the learner’s other active roadmap.',
                  'Deleting a roadmap removes its completed-topic entries; resetting progress clears roadmap checkmarks.',
                  'Content owned by built-in demo accounts is inspectable but protected from changes.',
                  'Every role, status, content and deletion action is written to the append-only audit log.',
                ].map((rule) => (
                  <li key={rule} className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-muted">
                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {rule}
                  </li>
                ))}
              </ul>
            </div>

            <div className="card p-6">
              <h2 className="font-display text-lg font-bold text-ink">How access is enforced</h2>
              <p className="mt-1 text-sm text-ink-muted">
                The client receives a permission list for navigation and controls. It is never trusted.
              </p>

              <ol className="mt-5 space-y-4 text-sm text-ink-muted">
                {[
                  'The JWT identifies the account.',
                  'protect loads the user and rejects suspended accounts.',
                  'requirePermission checks the route against the role matrix.',
                  'The service layer repeats ownership, demo-content and self-management checks.',
                  'The audit log records privileged mutations with actor, target and IP.',
                ].map((step, index) => (
                  <li key={step} className="flex items-start gap-3">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-50 text-[11px] font-bold text-brand-700">
                      {index + 1}
                    </span>
                    <span className="pt-0.5 leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>

              <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs leading-relaxed text-amber-800">
                <span className="font-semibold">Production note:</span> the superadmin demo login is
                disabled in production by default. Enable it only on a private or throwaway demo
                deployment.
              </div>
            </div>
          </div>
        </div>
      ) : null}

      <ConfirmDialog
        open={Boolean(pendingAction)}
        onClose={() => {
          if (!actionLoading) setPendingAction(null);
        }}
        onConfirm={confirmAction}
        title={pendingCopy?.title}
        description={pendingCopy?.description}
        confirmLabel={pendingCopy?.confirmLabel}
        loading={actionLoading}
        tone={pendingCopy?.tone}
      >
        {pendingCopy?.body}
      </ConfirmDialog>
    </div>
  );
}

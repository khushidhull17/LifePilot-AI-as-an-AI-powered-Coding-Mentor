import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  BookOpenCheck,
  Bot,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  FolderKanban,
  Globe2,
  MessageSquare,
  Pencil,
  PlayCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import EmptyState from '../EmptyState.jsx';
import Modal from '../Modal.jsx';
import ConfirmDialog from '../ConfirmDialog.jsx';
import Spinner from '../Spinner.jsx';
import AdminRecordDetail from './AdminRecordDetail.jsx';
import AdminRoadmapEditor from './AdminRoadmapEditor.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { api, errorMessage } from '../../lib/api.js';
import { cn, formatDate, initials, timeAgo } from '../../lib/utils.js';

const MODELS = [
  {
    id: 'roadmaps',
    endpoint: 'roadmaps',
    label: 'Roadmaps',
    icon: BookOpenCheck,
    description: 'Draft and published learning paths, phases and topic completion.',
    searchPlaceholder: 'Search title, language or learner',
    filterParam: 'status',
    filterOptions: [
      { value: 'all', label: 'All roadmaps' },
      { value: 'published', label: 'Published' },
      { value: 'draft', label: 'Drafts' },
    ],
    emptyTitle: 'No roadmaps found',
    emptyDescription: 'Learners have not generated a matching roadmap yet.',
    title: (item) => item.title,
    subtitle: (item) =>
      `${item.phaseCount} phases · ${item.topicCount} topics · ${item.completedTopics} completed`,
    meta: (item) => [
      item.status === 'draft' ? 'Draft' : item.isActive ? 'Published · Active' : 'Published · Archived',
      item.language || 'No language',
      item.skillLevel || 'Any level',
    ],
    time: (item) => item.updatedAt,
    deleteLabel: 'roadmap',
  },
  {
    id: 'progress',
    endpoint: 'progress',
    label: 'Progress',
    icon: Activity,
    description: 'Completed topics, challenge scores, streaks and activity history.',
    searchPlaceholder: 'Search by learner name or email',
    emptyTitle: 'No progress records found',
    emptyDescription: 'Progress is created when a learner starts a roadmap or practice challenge.',
    title: () => 'Learning progress',
    subtitle: (item) =>
      `${item.completedTopicCount} topics · ${item.completedChallengeCount} challenges · ${item.totalScore} points`,
    meta: (item) => [
      `${item.learningStreak} day streak`,
      `${item.activityCount} activities`,
      item.lastActiveDate ? `Active ${timeAgo(item.lastActiveDate)}` : 'No activity yet',
    ],
    time: (item) => item.lastActiveDate || item.updatedAt,
    deleteLabel: 'progress record',
  },
  {
    id: 'chats',
    endpoint: 'chats',
    label: 'Mentor chats',
    icon: MessageSquare,
    description: 'Saved AI mentor conversations and their full message history.',
    searchPlaceholder: 'Search title, message or learner',
    emptyTitle: 'No mentor chats found',
    emptyDescription: 'Chats appear here after a learner talks to the AI mentor.',
    title: (item) => item.title,
    subtitle: (item) => item.preview || 'No messages yet',
    meta: (item) => [
      `${item.messageCount} messages`,
      item.lastRole ? `${item.lastRole === 'user' ? 'Learner' : 'Mentor'} last` : 'Empty',
    ],
    time: (item) => item.lastMessageAt,
    deleteLabel: 'conversation',
  },
  {
    id: 'projects',
    endpoint: 'projects',
    label: 'Project ideas',
    icon: FolderKanban,
    description: 'AI project recommendations, features and build plans.',
    searchPlaceholder: 'Search project, language or learner',
    emptyTitle: 'No project recommendations found',
    emptyDescription: 'Project ideas appear here after a learner requests recommendations.',
    title: (item) => item.projectTitles[0] || 'Project recommendations',
    subtitle: (item) =>
      item.projectCount > 1
        ? `${item.projectTitles.slice(1).join(' · ')}${
            item.projectCount > 3 ? ` · +${item.projectCount - 3} more` : ''
          }`
        : item.context?.language || 'No language context',
    meta: (item) => [
      `${item.projectCount} ideas`,
      item.difficulty || 'Any level',
      item.context?.language || 'No language',
    ],
    time: (item) => item.createdAt,
    deleteLabel: 'project recommendation',
  },
  {
    id: 'agentRuns',
    endpoint: 'agent-runs',
    label: 'Agent runs',
    icon: Bot,
    description: 'Planner prompts, tool calls, responses and pending approvals.',
    searchPlaceholder: 'Search prompt, response or learner',
    filterParam: 'status',
    filterOptions: [
      { value: 'all', label: 'All runs' },
      { value: 'awaiting_confirmation', label: 'Awaiting approval' },
      { value: 'completed', label: 'Completed' },
    ],
    emptyTitle: 'No agent runs found',
    emptyDescription: 'Agent runs appear here after a learner uses the planning agent.',
    title: (item) => item.input,
    subtitle: (item) => item.outputPreview || 'No response stored',
    meta: (item) => [
      item.status === 'completed' ? 'Completed' : 'Awaiting approval',
      `${item.steps} steps`,
      `${item.toolCount} tools`,
      `${item.pendingCount} pending`,
    ],
    time: (item) => item.createdAt,
    deleteLabel: 'agent run',
  },
];

function DemoBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-violet-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-violet-700 ring-1 ring-inset ring-violet-200">
      Demo
    </span>
  );
}

function getDetailTitle(modelId, record) {
  if (!record) return 'Record details';
  if (modelId === 'progress') return 'Learning progress';
  if (modelId === 'agentRuns') return 'Agent run';
  if (modelId === 'projects') return 'Project recommendations';
  if (modelId === 'chats') return record.title || 'Conversation';
  return record.title || 'Roadmap';
}

function getActionCopy(action) {
  const { type, item, value, model } = action;

  if (type === 'active') {
    const activating = value;

    return {
      title: activating ? 'Activate this roadmap?' : 'Archive this roadmap?',
      description: `${item.title} · ${item.user?.name || 'Unknown learner'}`,
      confirmLabel: activating ? 'Activate roadmap' : 'Archive roadmap',
      tone: 'brand',
      body: activating ? (
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            This becomes the learner&apos;s active roadmap. Any other active roadmap owned by
            this learner is archived automatically.
          </p>
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Saved topic progress is kept. The change is written to the audit log.
          </p>
        </div>
      ) : (
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            The roadmap stays in the database with all of its phases and topics, but it no
            longer appears as the learner&apos;s active path.
          </p>
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            If this is the only active roadmap, the learner&apos;s dashboard will show the
            &quot;generate a roadmap&quot; state until another one is activated.
          </p>
        </div>
      ),
    };
  }

  if (type === 'status') {
    const publishing = value === 'published';

    return {
      title: publishing ? 'Publish this roadmap?' : 'Move this roadmap to draft?',
      description: `${item.title} · ${item.user?.name || 'Unknown learner'}`,
      confirmLabel: publishing ? 'Publish roadmap' : 'Move to draft',
      tone: publishing ? 'brand' : 'danger',
      body: publishing ? (
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            The roadmap becomes visible in the learner&apos;s workspace and is made their active path.
            Any other active roadmap owned by this learner is archived automatically.
          </p>
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Check the phases and topics in the editor before publishing. Published content is
            learner-facing immediately.
          </p>
        </div>
      ) : (
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            The roadmap is hidden from the learner immediately and is no longer their active path.
            Phases, topics and saved completion history stay in MongoDB.
          </p>
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            If this was the learner&apos;s active roadmap, their workspace will show the
            &quot;generate a roadmap&quot; state until another published roadmap is activated.
          </p>
        </div>
      ),
    };
  }

  if (model.id === 'progress') {
    return {
      title: 'Reset this learner’s progress?',
      description: `${item.user?.name || 'Unknown learner'} · ${item.user?.email || ''}`,
      confirmLabel: 'Reset progress',
      tone: 'danger',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>This removes the saved progress record and clears every roadmap topic checkmark:</p>
          <ul className="space-y-1.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
            <li>• {item.completedTopicCount} completed topics</li>
            <li>• {item.completedChallengeCount} solved challenges</li>
            <li>• {item.totalScore} practice points and streak history</li>
            <li>• {item.activityCount} activity entries</li>
          </ul>
          <p className="text-xs font-semibold text-ink-soft">
            Roadmaps and mentor chats are kept. This action is logged and cannot be undone.
          </p>
        </div>
      ),
    };
  }

  if (model.id === 'chats') {
    return {
      title: 'Delete this conversation?',
      description: `${item.title} · ${item.user?.name || 'Unknown learner'}`,
      confirmLabel: 'Delete conversation',
      tone: 'danger',
      body: (
        <p className="text-sm leading-relaxed text-ink-muted">
          The full mentor conversation ({item.messageCount} messages) will be permanently
          removed from MongoDB. The learner&apos;s progress and roadmaps are not affected.
        </p>
      ),
    };
  }

  if (model.id === 'projects') {
    return {
      title: 'Delete these project recommendations?',
      description: `${item.user?.name || 'Unknown learner'} · ${item.projectCount} ideas`,
      confirmLabel: 'Delete recommendations',
      tone: 'danger',
      body: (
        <p className="text-sm leading-relaxed text-ink-muted">
          All saved project ideas in this recommendation set will be permanently removed. The
          learner can generate a fresh set later.
        </p>
      ),
    };
  }

  if (model.id === 'agentRuns') {
    return {
      title: 'Delete this agent run?',
      description: `${item.user?.name || 'Unknown learner'} · ${formatDate(item.createdAt)}`,
      confirmLabel: 'Delete agent run',
      tone: 'danger',
      body: (
        <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
          <p>
            The prompt, response, tool trace and {item.pendingCount} pending action(s) stored
            with this run will be removed.
          </p>
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Deleting an awaiting run does not amend roadmaps or topics that were already
            approved. It only removes the stored planning history.
          </p>
        </div>
      ),
    };
  }

  return {
    title: 'Delete this roadmap?',
    description: `${item.title} · ${item.user?.name || 'Unknown learner'}`,
    confirmLabel: 'Delete roadmap',
    tone: 'danger',
    body: (
      <div className="space-y-3 text-sm leading-relaxed text-ink-muted">
        <p>
          The roadmap ({item.phaseCount} phases, {item.topicCount} topics) will be permanently
          deleted. Completed-topic entries for this roadmap are removed from the learner&apos;s
          progress record.
        </p>
        <p className="text-xs font-semibold text-ink-soft">
          Other roadmaps, chats, project ideas and practice scores are kept. This cannot be
          undone.
        </p>
      </div>
    ),
  };
}

export default function AdminDataManager({ canManage = false, onDataChanged }) {
  const { addToast } = useToast();

  const [modelId, setModelId] = useState('roadmaps');
  const model = useMemo(() => MODELS.find((item) => item.id === modelId), [modelId]);

  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [refreshKey, setRefreshKey] = useState(0);

  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 10 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [detail, setDetail] = useState(null);
  const [action, setAction] = useState(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [editor, setEditor] = useState(null);
  const detailRequest = useRef(0);

  useEffect(() => {
    let alive = true;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const params = { search: query, page, limit: 10 };
        if (model.filterParam) params[model.filterParam] = filter;

        const { data } = await api.get(`/admin/data/${model.endpoint}`, { params });
        if (!alive) return;
        setItems(data.items);
        setPagination(data.pagination);
        if (data.pagination.page !== page) setPage(data.pagination.page);
      } catch (err) {
        if (alive) setError(errorMessage(err));
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    return () => {
      alive = false;
    };
  }, [model, query, filter, page, refreshKey]);

  const selectModel = (nextId) => {
    if (nextId === modelId) return;
    setModelId(nextId);
    setSearchInput('');
    setQuery('');
    setFilter('all');
    setPage(1);
    setItems([]);
    closeDetail();
    setAction(null);
    setEditor(null);
  };

  const submitSearch = (event) => {
    event.preventDefault();
    setPage(1);
    setQuery(searchInput.trim());
  };

  const changeFilter = (value) => {
    setPage(1);
    setFilter(value);
  };

  const resetFilters = () => {
    setSearchInput('');
    setQuery('');
    setFilter('all');
    setPage(1);
  };

  const openDetail = async (item) => {
    const requestId = detailRequest.current + 1;
    detailRequest.current = requestId;
    setDetail({ modelId, loading: true });

    try {
      const { data } = await api.get(`/admin/data/${model.endpoint}/${item._id}`);
      if (detailRequest.current === requestId) setDetail({ modelId, ...data });
    } catch (err) {
      if (detailRequest.current === requestId) {
        setDetail({ modelId, error: errorMessage(err) });
      }
    }
  };

  const closeDetail = () => {
    detailRequest.current += 1;
    setDetail(null);
  };

  const requestAction = (type, item, value = null) => {
    setAction({ modelId, model, type, item, value });
  };

  const openCreateEditor = () => {
    setEditor({ mode: 'create', record: null });
  };

  const openEditEditor = (item) => {
    setEditor({ mode: 'edit', record: item });
  };

  const handleRoadmapSaved = (data) => {
    const wasEdit = editor?.mode === 'edit';
    const createdCount = data?.createdCount || 1;
    const bulkCreate =
      !wasEdit && data?.audience && data.audience !== 'single';
    setEditor(null);
    setRefreshKey((current) => current + 1);
    if (data?.record?._id && detail?.record?._id === data.record._id) {
      closeDetail();
    }
    addToast({
      type: 'success',
      title: wasEdit
        ? 'Roadmap updated'
        : bulkCreate && createdCount > 1
          ? `${createdCount} roadmaps created`
          : 'Roadmap created',
      message: data?.message || 'The roadmap was saved.',
    });
    onDataChanged?.();
  };

  const confirmAction = async () => {
    if (!action) return;

    const { model: actionModel, type, item, value } = action;
    setActionLoading(true);

    try {
      if (type === 'active') {
        await api.patch(`/admin/data/roadmaps/${item._id}/active`, { isActive: value });
        addToast({
          type: 'success',
          title: value ? 'Roadmap activated' : 'Roadmap archived',
          message: value
            ? `${item.title} is now the learner's active roadmap.`
            : `${item.title} was archived.`,
        });
      } else if (type === 'status') {
        await api.patch(`/admin/data/roadmaps/${item._id}/status`, { status: value });
        addToast({
          type: 'success',
          title: value === 'published' ? 'Roadmap published' : 'Roadmap moved to draft',
          message:
            value === 'published'
              ? `${item.title} is now visible and active for the learner.`
              : `${item.title} is now hidden from the learner.`,
        });
      } else if (actionModel.id === 'progress') {
        await api.delete(`/admin/data/progress/${item._id}`);
        addToast({
          type: 'success',
          title: 'Progress reset',
          message: 'The progress record was removed and all roadmap topic checkmarks were cleared.',
        });
      } else {
        await api.delete(`/admin/data/${actionModel.endpoint}/${item._id}`);
        addToast({
          type: 'success',
          title: 'Record deleted',
          message: `${actionModel.deleteLabel} was permanently removed and the action was audited.`,
        });
      }

      setAction(null);
      setRefreshKey((current) => current + 1);
      if (detail?.record?._id === item._id) closeDetail();
      onDataChanged?.();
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

  const actionCopy = action ? getActionCopy(action) : null;
  const detailTitle = detail?.record
    ? getDetailTitle(detail.modelId, detail.record)
    : detail?.error
      ? 'Record unavailable'
      : 'Loading record...';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        {MODELS.map((item) => {
          const Icon = item.icon;
          const selected = item.id === modelId;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectModel(item.id)}
              className={cn(
                'inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition sm:text-sm',
                selected
                  ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/20'
                  : 'text-ink-muted hover:bg-slate-100 hover:text-ink-soft'
              )}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold text-ink">{model.label}</h2>
          <p className="mt-1 text-sm text-ink-muted">{model.description}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
            {pagination.total} records
          </span>
          {model.id === 'roadmaps' && canManage ? (
            <button type="button" onClick={openCreateEditor} className="btn-primary btn-sm">
              <Plus className="h-4 w-4" />
              New roadmap
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setRefreshKey((current) => current + 1)}
            disabled={loading}
            className="btn-secondary btn-sm"
          >
            <RefreshCw className={cn('h-4 w-4', loading && 'animate-spin')} />
            Refresh
          </button>
        </div>
      </div>

      {!canManage ? (
        <div className="flex items-start gap-3 rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
          <p className="leading-relaxed">
            You have read-only access to platform data. Archiving roadmaps, resetting progress
            and deleting records is reserved for superadmins.
          </p>
        </div>
      ) : null}

      <form onSubmit={submitSearch} className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="input pl-10"
            placeholder={model.searchPlaceholder}
            aria-label={`Search ${model.label.toLowerCase()}`}
          />
        </div>

        {model.filterOptions ? (
          <select
            value={filter}
            onChange={(event) => changeFilter(event.target.value)}
            className="input lg:!w-48"
            aria-label={`Filter ${model.label.toLowerCase()}`}
          >
            {model.filterOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        ) : null}

        <div className="flex gap-2">
          <button type="submit" className="btn-primary btn-sm">
            Search
          </button>
          <button type="button" onClick={resetFilters} className="btn-ghost btn-sm">
            Reset
          </button>
        </div>
      </form>

      {error ? (
        <div className="card border-rose-200 p-6">
          <div className="flex items-start gap-3 text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="font-semibold">Could not load {model.label.toLowerCase()}</p>
              <p className="mt-1 text-sm">{error}</p>
              <button
                type="button"
                onClick={() => setRefreshKey((current) => current + 1)}
                className="btn-secondary btn-sm mt-4"
              >
                Try again
              </button>
            </div>
          </div>
        </div>
      ) : loading && !items.length ? (
        <div className="card p-6">
          <Spinner label={`Loading ${model.label.toLowerCase()}...`} />
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="font-display text-base font-bold text-ink">{model.label} directory</h3>
              <p className="mt-0.5 text-xs text-ink-muted">
                {pagination.total} matching records. Every mutation is permission-checked and audited.
              </p>
            </div>
            {loading ? <Spinner label="Refreshing..." /> : null}
          </div>

          {items.length ? (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead className="bg-slate-50/80 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-400">
                    <tr>
                      <th className="px-5 py-3">Learner</th>
                      <th className="px-5 py-3">Record</th>
                      <th className="px-5 py-3">Details</th>
                      <th className="px-5 py-3">Updated</th>
                      <th className="px-5 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((item) => {
                      const locked = Boolean(item.user?.isDemo);
                      const lockReason = locked
                        ? 'Content owned by a built-in demo account is protected.'
                        : '';

                      return (
                        <tr key={item._id} className="align-middle transition hover:bg-slate-50/60">
                          <td className="px-5 py-3.5">
                            {item.user ? (
                              <div className="flex items-center gap-2.5">
                                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-blue-100 text-xs font-bold text-brand-700">
                                  {initials(item.user.name)}
                                </div>
                                <div className="min-w-0">
                                  <p className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                                    <span className="max-w-[150px] truncate">{item.user.name}</span>
                                    {item.user.isDemo ? <DemoBadge /> : null}
                                  </p>
                                  <p className="max-w-[190px] truncate text-[11px] text-ink-muted">
                                    {item.user.email}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Deleted account</span>
                            )}
                          </td>
                          <td className="max-w-[320px] px-5 py-3.5">
                            <p className="truncate text-xs font-semibold text-ink">{model.title(item)}</p>
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-ink-muted">
                              {model.subtitle(item)}
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex flex-wrap gap-1.5">
                              {model.meta(item).map((entry, index) => (
                                <span
                                  key={`${entry}-${index}`}
                                  className="inline-flex rounded-lg bg-slate-50 px-2 py-1 text-[10px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200"
                                >
                                  {entry}
                                </span>
                              ))}
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-5 py-3.5 text-[11px] text-ink-muted">
                            {model.time(item) ? formatDate(model.time(item)) : '—'}
                          </td>
                          <td className="px-5 py-3.5">
                            <div className="flex items-center justify-end gap-1.5">
                              {locked ? (
                                <span
                                  title={lockReason}
                                  className="grid h-8 w-8 place-items-center rounded-lg bg-violet-50 text-violet-600 ring-1 ring-inset ring-violet-200"
                                  aria-label={lockReason}
                                >
                                  <ShieldCheck className="h-3.5 w-3.5" />
                                </span>
                              ) : null}

                              <button
                                type="button"
                                onClick={() => openDetail(item)}
                                className="btn-secondary btn-sm !px-2.5"
                                title="Inspect record"
                                aria-label={`Inspect ${model.title(item)}`}
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>

                              {model.id === 'roadmaps' && canManage ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditEditor(item)}
                                    disabled={locked}
                                    title={lockReason || 'Edit roadmap content'}
                                    aria-label={`Edit ${model.title(item)}`}
                                    className="btn-secondary btn-sm !px-2.5"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>

                                  {item.status === 'draft' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        requestAction('status', item, 'published')
                                      }
                                      disabled={locked}
                                      title={lockReason || 'Publish roadmap'}
                                      className="btn-primary btn-sm"
                                    >
                                      <Globe2 className="h-3.5 w-3.5" />
                                      Publish
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        requestAction('status', item, 'draft')
                                      }
                                      disabled={locked}
                                      title={lockReason || 'Move roadmap to draft'}
                                      aria-label={`Move ${model.title(item)} to draft`}
                                      className="btn-secondary btn-sm !px-2.5"
                                    >
                                      <FileText className="h-3.5 w-3.5" />
                                    </button>
                                  )}

                                  {item.status !== 'draft' ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        requestAction('active', item, !item.isActive)
                                      }
                                      disabled={locked}
                                      title={
                                        lockReason ||
                                        (item.isActive
                                          ? 'Archive roadmap'
                                          : 'Activate roadmap')
                                      }
                                      aria-label={
                                        item.isActive
                                          ? `Archive ${model.title(item)}`
                                          : `Activate ${model.title(item)}`
                                      }
                                      className="btn-secondary btn-sm !px-2.5"
                                    >
                                      {item.isActive ? (
                                        <Archive className="h-3.5 w-3.5" />
                                      ) : (
                                        <PlayCircle className="h-3.5 w-3.5" />
                                      )}
                                    </button>
                                  ) : null}
                                </>
                              ) : null}

                              {canManage ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    requestAction(
                                      model.id === 'progress' ? 'reset' : 'delete',
                                      item
                                    )
                                  }
                                  disabled={locked}
                                  title={
                                    lockReason ||
                                    (model.id === 'progress'
                                      ? 'Reset progress'
                                      : `Delete ${model.deleteLabel}`)
                                  }
                                  aria-label={
                                    model.id === 'progress'
                                      ? `Reset progress for ${item.user?.name || 'learner'}`
                                      : `Delete ${model.deleteLabel}`
                                  }
                                  className="btn-danger btn-sm !px-2.5"
                                >
                                  {model.id === 'progress' ? (
                                    <RotateCcw className="h-3.5 w-3.5" />
                                  ) : (
                                    <Trash2 className="h-3.5 w-3.5" />
                                  )}
                                </button>
                              ) : null}

                              {!canManage && model.id !== 'roadmaps' ? (
                                <span className="text-[10px] text-slate-400">Read only</span>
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
                  Showing {items.length} of {pagination.total} records
                </p>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    disabled={pagination.page <= 1 || loading}
                    className="btn-secondary btn-sm"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Previous
                  </button>
                  <span className="text-xs font-semibold text-ink-muted">
                    Page {pagination.page} of {pagination.pages}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPage((current) => current + 1)}
                    disabled={pagination.page >= pagination.pages || loading}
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
                icon={model.icon}
                title={model.emptyTitle}
                description={model.emptyDescription}
                action={
                  query || filter !== 'all' ? (
                    <button type="button" onClick={resetFilters} className="btn-secondary btn-sm">
                      Clear filters
                    </button>
                  ) : null
                }
              />
            </div>
          )}
        </div>
      )}

      <AdminRoadmapEditor
        open={Boolean(editor)}
        mode={editor?.mode || 'create'}
        record={editor?.record || null}
        onClose={() => setEditor(null)}
        onSaved={handleRoadmapSaved}
      />

      <Modal
        open={Boolean(detail)}
        onClose={closeDetail}
        title={detailTitle}
        size="lg"
        description={
          detail?.user
            ? `${detail.user.name} · ${detail.user.email}`
            : 'Stored MongoDB record'
        }
      >
        {detail?.error ? (
          <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
            <p>{detail.error}</p>
          </div>
        ) : detail?.loading ? (
          <div className="py-10">
            <Spinner label="Loading record..." />
          </div>
        ) : detail?.record ? (
          <AdminRecordDetail modelId={detail.modelId} detail={detail} />
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(action)}
        onClose={() => {
          if (!actionLoading) setAction(null);
        }}
        onConfirm={confirmAction}
        title={actionCopy?.title}
        description={actionCopy?.description}
        confirmLabel={actionCopy?.confirmLabel}
        loading={actionLoading}
        tone={actionCopy?.tone}
      >
        {actionCopy?.body}
      </ConfirmDialog>
    </div>
  );
}

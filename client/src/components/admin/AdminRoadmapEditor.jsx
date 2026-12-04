import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Check,
  ChevronDown,
  FileText,
  Globe2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import Modal from '../Modal.jsx';
import Spinner from '../Spinner.jsx';
import { api, errorMessage } from '../../lib/api.js';
import { cn } from '../../lib/utils.js';

const skillLevels = [
  { value: '', label: 'Any level' },
  { value: 'absolute-beginner', label: 'Absolute beginner' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
];

let localKeySeed = 0;
const localKey = (prefix) => {
  localKeySeed += 1;
  return `${prefix}-${Date.now()}-${localKeySeed}`;
};

const emptyTopic = () => ({
  clientId: localKey('topic'),
  title: '',
  explanation: '',
  estimatedMinutes: 45,
  exercises: '',
  miniProject: '',
});

const emptyPhase = () => ({
  clientId: localKey('phase'),
  title: '',
  description: '',
  estimatedHours: 8,
  topics: [emptyTopic()],
});

const emptyForm = () => ({
  title: '',
  description: '',
  learningGoal: '',
  language: '',
  skillLevel: 'beginner',
  phases: [emptyPhase()],
});

function formFromRecord(record) {
  return {
    title: record.title || '',
    description: record.description || '',
    learningGoal: record.learningGoal || '',
    language: record.language || '',
    skillLevel: record.skillLevel || '',
    phases: record.phases.map((phase) => ({
      clientId: localKey('phase'),
      _id: phase._id,
      title: phase.title || '',
      description: phase.description || '',
      estimatedHours: phase.estimatedHours || 8,
      topics: phase.topics.map((topic) => ({
        clientId: localKey('topic'),
        _id: topic._id,
        title: topic.title || '',
        explanation: topic.explanation || '',
        estimatedMinutes: topic.estimatedMinutes || 45,
        exercises: (topic.exercises || []).join('\n'),
        miniProject: topic.miniProject || '',
      })),
    })),
  };
}

function Field({ label, hint, children, className }) {
  return (
    <label className={cn('block', className)}>
      <span className="label">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] leading-relaxed text-slate-400">{hint}</span> : null}
    </label>
  );
}

const audiences = [
  {
    value: 'single',
    icon: UserRound,
    title: 'One learner',
    text: 'Choose a single account.',
  },
  {
    value: 'selected',
    icon: Users,
    title: 'Selected learners',
    text: 'Pick multiple accounts.',
  },
  {
    value: 'all',
    icon: Globe2,
    title: 'All learners',
    text: 'Every active learner.',
  },
];

function TargetPicker({
  audience,
  onAudienceChange,
  owners,
  loading,
  error,
  search,
  onSearchChange,
  onSearch,
  ownerId,
  onOwnerChange,
  selectedOwner,
  selectedOwners,
  onToggleOwner,
  ownerTotal,
}) {
  const isAll = audience === 'all';
  const isSelected = audience === 'selected';

  return (
    <div className="rounded-2xl border border-brand-100 bg-brand-50/40 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-ink">
        <Users className="h-4 w-4 text-brand-600" />
        Assign to
      </div>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        Build the roadmap once and send a separate copy to each learner. Demo accounts and
        staff accounts are never included.
      </p>

      <div className="mt-3 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Roadmap audience">
        {audiences.map((option) => {
          const Icon = option.icon;
          const selected = audience === option.value;

          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onAudienceChange(option.value)}
              className={cn(
                'rounded-xl border p-3 text-left transition',
                selected
                  ? 'border-brand-300 bg-white ring-2 ring-brand-200'
                  : 'border-slate-200 bg-white/70 hover:border-slate-300'
              )}
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Icon className={cn('h-4 w-4', selected ? 'text-brand-600' : 'text-slate-400')} />
                {option.title}
              </span>
              <span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">
                {option.text}
              </span>
            </button>
          );
        })}
      </div>

      {isAll ? (
        <div className="mt-3 rounded-xl border border-brand-200 bg-white p-3.5">
          <p className="text-sm font-semibold text-ink">
            {loading
              ? 'Counting active learners...'
              : `${ownerTotal} active learner${ownerTotal === 1 ? '' : 's'} will receive a copy.`}
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
            Demo accounts, administrators and suspended learners are excluded. Each learner gets
            an independent roadmap with their own topic IDs, so progress stays separate.
          </p>
          {!loading && !ownerTotal ? (
            <p className="mt-2 text-xs font-medium text-rose-600">
              No active learner accounts are available right now.
            </p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="mt-3 flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(event) => onSearchChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    onSearch();
                  }
                }}
                className="input pl-9"
                placeholder="Search learners by name or email"
                aria-label="Search learners"
              />
            </div>
            <button type="button" onClick={onSearch} className="btn-secondary btn-sm" disabled={loading}>
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Search
            </button>
          </div>

          {isSelected && selectedOwners.length ? (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {selectedOwners.map((owner) => (
                <span
                  key={owner._id}
                  className="inline-flex items-center gap-1 rounded-full bg-brand-600 py-1 pl-2.5 pr-1 text-[11px] font-semibold text-white"
                >
                  {owner.name}
                  <button
                    type="button"
                    onClick={() => onToggleOwner(owner)}
                    className="rounded-full p-0.5 text-white/80 transition hover:bg-white/20 hover:text-white"
                    aria-label={`Remove ${owner.name}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          <div className="mt-3">
            {loading && !owners.length ? (
              <Spinner label="Loading learners..." />
            ) : isSelected ? (
              owners.length ? (
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {owners.map((owner) => {
                    const checked = selectedOwners.some((selected) => selected._id === owner._id);

                    return (
                      <label
                        key={owner._id}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 transition',
                          checked
                            ? 'border-brand-300 bg-brand-50/80'
                            : 'border-slate-200 bg-white hover:border-slate-300'
                        )}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => onToggleOwner(owner)}
                          className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-semibold text-ink">
                            {owner.name}
                            {owner.status === 'suspended' ? ' (suspended)' : ''}
                          </span>
                          <span className="block truncate text-[11px] text-ink-muted">{owner.email}</span>
                        </span>
                        {checked ? <Check className="h-4 w-4 shrink-0 text-brand-600" /> : null}
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  No learner accounts matched that search. Try another name or email.
                </p>
              )
            ) : (
              <select
                value={ownerId}
                onChange={(event) => onOwnerChange(event.target.value)}
                className="input"
                aria-label="Roadmap owner"
                required
              >
                <option value="">Select a learner</option>
                {owners.map((owner) => (
                  <option key={owner._id} value={owner._id}>
                    {owner.name} · {owner.email}
                    {owner.status === 'suspended' ? ' (suspended)' : ''}
                  </option>
                ))}
              </select>
            )}
          </div>

          {selectedOwner ? (
            <p className="mt-2 text-[11px] font-medium text-brand-700">
              Selected: {selectedOwner.name} · {selectedOwner.email}
            </p>
          ) : null}
          {error ? <p className="mt-2 text-xs text-rose-600">{error}</p> : null}
          {!loading && !owners.length && !isSelected ? (
            <p className="mt-2 text-xs text-ink-muted">
              No learner accounts matched that search. Try another name or email.
            </p>
          ) : null}
          {isSelected ? (
            <p className="mt-2 text-[11px] text-ink-muted">
              {selectedOwners.length} learner{selectedOwners.length === 1 ? '' : 's'} selected.
              Suspended learners are allowed when chosen explicitly.
            </p>
          ) : null}
        </>
      )}
    </div>
  );
}

function StatusChoice({ value, onChange, audience = 'single' }) {
  const isSingle = audience === 'single';

  return (
    <div>
      <span className="label">Publication</span>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          {
            value: 'draft',
            icon: FileText,
            title: 'Save as draft',
            text: isSingle
              ? 'Hidden from the learner until you publish it.'
              : 'Hidden from learners until you publish it.',
          },
          {
            value: 'published',
            icon: Globe2,
            title: 'Publish now',
            text: isSingle
              ? 'Becomes the learner’s active roadmap immediately.'
              : 'Becomes each learner’s active roadmap immediately.',
          },
        ].map((option) => {
          const Icon = option.icon;
          const selected = value === option.value;

          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              role="radio"
              aria-checked={selected}
              className={cn(
                'rounded-xl border p-3 text-left transition',
                selected
                  ? 'border-brand-300 bg-brand-50/70 ring-2 ring-brand-200'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              )}
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-ink">
                <Icon className={cn('h-4 w-4', selected ? 'text-brand-600' : 'text-slate-400')} />
                {option.title}
              </span>
              <span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">
                {option.text}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function AdminRoadmapEditor({
  open,
  mode = 'create',
  record = null,
  onClose,
  onSaved,
}) {
  const [form, setForm] = useState(emptyForm);
  const [status, setStatus] = useState('draft');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [builderMode, setBuilderMode] = useState('manual');
  const [generating, setGenerating] = useState(false);
  const [aiForm, setAiForm] = useState({
    learningGoal: '',
    language: '',
    skillLevel: 'beginner',
    dailyStudyTime: 60,
    focus: '',
  });

  const [owners, setOwners] = useState([]);
  const [ownersLoading, setOwnersLoading] = useState(false);
  const [ownersError, setOwnersError] = useState('');
  const [ownerSearch, setOwnerSearch] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [audience, setAudience] = useState('single');
  const [selectedOwners, setSelectedOwners] = useState([]);
  const [ownerTotal, setOwnerTotal] = useState(0);
  const [collapsedPhases, setCollapsedPhases] = useState([]);

  const isEdit = mode === 'edit';

  const loadOwners = async (search = '', nextAudience = audience) => {
    setOwnersLoading(true);
    setOwnersError('');
    try {
      const { data } = await api.get('/admin/users', {
        params: {
          search: nextAudience === 'all' ? '' : search,
          role: 'user',
          status: nextAudience === 'all' ? 'active' : 'all',
          isDemo: 'false',
          limit: 50,
        },
      });
      setOwners(data.users);
      setOwnerTotal(data.pagination.total);
    } catch (err) {
      setOwnersError(errorMessage(err));
    } finally {
      setOwnersLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;

    setError('');
    setSaving(false);
    setGenerating(false);
    setBuilderMode('manual');
    setAiForm({
      learningGoal: '',
      language: '',
      skillLevel: 'beginner',
      dailyStudyTime: 60,
      focus: '',
    });
    setOwnerSearch('');
    setCollapsedPhases([]);
    setAudience('single');
    setSelectedOwners([]);
    setOwnerTotal(0);

    if (isEdit && record) {
      setForm(formFromRecord(record));
      setOwnerId(record.userId || '');
      setSelectedOwner(record.user || null);
      setOwners([]);
      setOwnersError('');
      return;
    }

    setForm(emptyForm());
    setStatus('draft');
    setOwnerId('');
    setSelectedOwner(null);
    loadOwners('', 'single');
  }, [open, isEdit, record]);

  const chooseAudience = (nextAudience) => {
    if (nextAudience === audience) return;
    setAudience(nextAudience);
    setError('');
    setOwnerSearch('');
    loadOwners('', nextAudience);
  };

  const chooseOwner = (nextOwnerId) => {
    setOwnerId(nextOwnerId);
    setSelectedOwner(owners.find((owner) => owner._id === nextOwnerId) || null);
  };

  const toggleOwner = (owner) => {
    setSelectedOwners((current) =>
      current.some((selected) => selected._id === owner._id)
        ? current.filter((selected) => selected._id !== owner._id)
        : [...current, owner]
    );
  };

  const ownerOptions =
    selectedOwner && !owners.some((owner) => owner._id === selectedOwner._id)
      ? [selectedOwner, ...owners]
      : owners;

  const updateForm = (patch) => setForm((current) => ({ ...current, ...patch }));

  const updatePhase = (phaseIndex, patch) => {
    setForm((current) => ({
      ...current,
      phases: current.phases.map((phase, index) =>
        index === phaseIndex ? { ...phase, ...patch } : phase
      ),
    }));
  };

  const updateTopic = (phaseIndex, topicIndex, patch) => {
    setForm((current) => ({
      ...current,
      phases: current.phases.map((phase, index) =>
        index === phaseIndex
          ? {
              ...phase,
              topics: phase.topics.map((topic, currentTopicIndex) =>
                currentTopicIndex === topicIndex ? { ...topic, ...patch } : topic
              ),
            }
          : phase
      ),
    }));
  };

  const addPhase = () => {
    setForm((current) => ({ ...current, phases: [...current.phases, emptyPhase()] }));
  };

  const removePhase = (phaseIndex) => {
    if (form.phases.length <= 1) return;
    setForm((current) => ({
      ...current,
      phases: current.phases.filter((_, index) => index !== phaseIndex),
    }));
  };

  const addTopic = (phaseIndex) => {
    setForm((current) => ({
      ...current,
      phases: current.phases.map((phase, index) =>
        index === phaseIndex
          ? { ...phase, topics: [...phase.topics, emptyTopic()] }
          : phase
      ),
    }));
  };

  const removeTopic = (phaseIndex, topicIndex) => {
    if (form.phases[phaseIndex].topics.length <= 1) return;
    setForm((current) => ({
      ...current,
      phases: current.phases.map((phase, index) =>
        index === phaseIndex
          ? {
              ...phase,
              topics: phase.topics.filter((_, currentTopicIndex) => currentTopicIndex !== topicIndex),
            }
          : phase
      ),
    }));
  };

  const togglePhase = (phaseIndex) => {
    setCollapsedPhases((current) =>
      current.includes(phaseIndex)
        ? current.filter((index) => index !== phaseIndex)
        : [...current, phaseIndex]
    );
  };

  const applyGeneratedPlan = (plan) => {
    setForm((current) => ({
      ...current,
      title: plan.title || current.title,
      description: plan.description || current.description,
      learningGoal: aiForm.learningGoal.trim() || current.learningGoal,
      language: aiForm.language.trim() || current.language,
      skillLevel: aiForm.skillLevel || current.skillLevel,
      phases: (plan.phases || []).map((phase) => ({
        clientId: localKey('phase'),
        title: phase.title || '',
        description: phase.description || '',
        estimatedHours: Number(phase.estimatedHours) || 8,
        topics: (phase.topics || []).map((topic) => ({
          clientId: localKey('topic'),
          title: topic.title || '',
          explanation: topic.explanation || '',
          estimatedMinutes: Number(topic.estimatedMinutes) || 45,
          exercises: Array.isArray(topic.exercises) ? topic.exercises.join('\n') : '',
          miniProject: topic.miniProject || '',
        })),
      })),
    }));
    setCollapsedPhases([]);
    setBuilderMode('manual');
  };

  const generateWithAi = async () => {
    setError('');
    if (aiForm.learningGoal.trim().length < 5) {
      setError('Add a learning goal (at least 5 characters) so the AI knows what to build.');
      return;
    }

    setGenerating(true);
    try {
      const { data } = await api.post('/admin/data/roadmaps/generate', {
        learningGoal: aiForm.learningGoal.trim(),
        language: aiForm.language.trim(),
        skillLevel: aiForm.skillLevel,
        dailyStudyTime: Number(aiForm.dailyStudyTime) || 60,
        focus: aiForm.focus.trim(),
      });
      if (!data?.plan?.phases?.length) {
        throw new Error('The AI did not return a usable roadmap plan.');
      }
      applyGeneratedPlan(data.plan);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setGenerating(false);
    }
  };

  const close = () => {
    if (!saving && !generating) onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');

    if (!isEdit) {
      if (audience === 'single' && !ownerId) {
        setError('Select the learner who should own this roadmap.');
        return;
      }

      if (audience === 'selected' && !selectedOwners.length) {
        setError('Select at least one learner to receive this roadmap.');
        return;
      }

      if (audience === 'all' && !ownerTotal) {
        setError('There are no active learner accounts to assign this roadmap to.');
        return;
      }
    }

    const payload = {
      title: form.title,
      description: form.description,
      learningGoal: form.learningGoal,
      language: form.language,
      skillLevel: form.skillLevel,
      phases: form.phases.map((phase) => ({
        ...(phase._id ? { _id: phase._id } : {}),
        title: phase.title,
        description: phase.description,
        estimatedHours: Number(phase.estimatedHours),
        topics: phase.topics.map((topic) => ({
          ...(topic._id ? { _id: topic._id } : {}),
          title: topic.title,
          explanation: topic.explanation,
          estimatedMinutes: Number(topic.estimatedMinutes),
          exercises: topic.exercises
            .split('\n')
            .map((exercise) => exercise.trim())
            .filter(Boolean),
          miniProject: topic.miniProject,
        })),
      })),
    };

    if (!isEdit) {
      payload.audience = audience;
      payload.status = status;

      if (audience === 'single') {
        payload.ownerId = ownerId;
      } else if (audience === 'selected') {
        payload.ownerIds = selectedOwners.map((owner) => owner._id);
      }
    }

    setSaving(true);
    try {
      const { data } = isEdit
        ? await api.patch(`/admin/data/roadmaps/${record._id}`, payload)
        : await api.post('/admin/data/roadmaps', payload);
      await onSaved?.(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const submitLabel = isEdit
    ? 'Save changes'
    : audience === 'all'
      ? status === 'published'
        ? 'Publish for all learners'
        : 'Draft for all learners'
      : audience === 'selected'
        ? `${status === 'published' ? 'Publish' : 'Draft'} ${
            selectedOwners.length === 1 ? '1 copy' : `${selectedOwners.length} copies`
          }`
        : status === 'published'
          ? 'Create & publish'
          : 'Save draft';

  const footerHint = isEdit
    ? 'Publication and active status are managed separately from the list.'
    : audience === 'all'
      ? 'A separate copy is created for every active learner. Publishing activates each copy and archives their current active roadmap.'
      : audience === 'selected'
        ? `${selectedOwners.length} learner${selectedOwners.length === 1 ? '' : 's'} will receive their own copy. Publishing activates each copy and archives their current active roadmap.`
        : 'Publishing activates the roadmap and archives the learner’s other active path.';

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title={isEdit ? 'Edit roadmap' : 'Create a roadmap'}
      description={
        isEdit
          ? 'Update the phases, topics and learner-facing copy. Existing topic completion is preserved.'
          : 'Build the roadmap once, then assign it to one learner, selected learners or every active learner. Drafts stay hidden until you publish them.'
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-ink-muted">
            {footerHint}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={close} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="admin-roadmap-form"
              className="btn-primary"
              disabled={saving || (!isEdit && audience === 'all' && !ownersLoading && !ownerTotal)}
            >
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  {status === 'published' && !isEdit ? (
                    <Globe2 className="h-4 w-4" />
                  ) : (
                    <BookOpenCheck className="h-4 w-4" />
                  )}
                  {submitLabel}
                </>
              )}
            </button>
          </div>
        </div>
      }
    >
      <form id="admin-roadmap-form" onSubmit={submit} className="space-y-5">
        {error ? (
          <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <p className="leading-relaxed">{error}</p>
          </div>
        ) : null}

        {isEdit ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-blue-100 text-sm font-bold text-brand-700">
                {selectedOwner?.name?.slice(0, 1).toUpperCase() || '?'}
              </div>
              <div>
                <p className="text-sm font-semibold text-ink">{selectedOwner?.name || 'Unknown learner'}</p>
                <p className="text-xs text-ink-muted">{selectedOwner?.email || 'Owner unavailable'}</p>
              </div>
            </div>
            <span
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold ring-1 ring-inset',
                record?.status === 'draft'
                  ? 'bg-amber-50 text-amber-700 ring-amber-200'
                  : 'bg-emerald-50 text-emerald-700 ring-emerald-200'
              )}
            >
              {record?.status === 'draft' ? <FileText className="h-3 w-3" /> : <Globe2 className="h-3 w-3" />}
              {record?.status === 'draft' ? 'Draft' : 'Published'}
              {record?.isActive ? ' · Active' : ''}
            </span>
          </div>
        ) : (
          <TargetPicker
            audience={audience}
            onAudienceChange={chooseAudience}
            owners={ownerOptions}
            loading={ownersLoading}
            error={ownersError}
            search={ownerSearch}
            onSearchChange={setOwnerSearch}
            onSearch={() => loadOwners(ownerSearch.trim(), audience)}
            ownerId={ownerId}
            onOwnerChange={chooseOwner}
            selectedOwner={selectedOwner}
            selectedOwners={selectedOwners}
            onToggleOwner={toggleOwner}
            ownerTotal={ownerTotal}
          />
        )}

        {!isEdit ? (
          <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                  <Sparkles className="h-4 w-4 text-brand-600" />
                  Build the roadmap
                </h3>
                <p className="mt-1 text-xs text-ink-muted">
                  Generate a draft with AI, then review and edit it before saving. Or build it manually from scratch.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1">
                {[
                  { value: 'manual', label: 'Manual' },
                  { value: 'ai', label: 'Generate with AI' },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => setBuilderMode(option.value)}
                    className={cn(
                      'rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                      builderMode === option.value
                        ? 'bg-white text-brand-700 shadow-sm ring-1 ring-slate-200'
                        : 'text-slate-500 hover:text-slate-700'
                    )}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>

            {builderMode === 'ai' ? (
              <div className="space-y-4 rounded-xl border border-brand-100 bg-brand-50/40 p-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Learning goal" className="sm:col-span-2" hint="What should the learner be able to do after this roadmap?">
                    <input
                      value={aiForm.learningGoal}
                      onChange={(event) => setAiForm((current) => ({ ...current, learningGoal: event.target.value }))}
                      className="input"
                      placeholder="e.g. Build and deploy full-stack MERN apps"
                      maxLength={300}
                    />
                  </Field>
                  <Field label="Language / track">
                    <input
                      value={aiForm.language}
                      onChange={(event) => setAiForm((current) => ({ ...current, language: event.target.value }))}
                      className="input"
                      placeholder="e.g. JavaScript"
                      maxLength={80}
                    />
                  </Field>
                  <Field label="Skill level">
                    <select
                      value={aiForm.skillLevel}
                      onChange={(event) => setAiForm((current) => ({ ...current, skillLevel: event.target.value }))}
                      className="input"
                    >
                      {skillLevels.filter((level) => level.value).map((level) => (
                        <option key={level.value} value={level.value}>
                          {level.label}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Daily study time (minutes)">
                    <input
                      type="number"
                      min={15}
                      max={480}
                      value={aiForm.dailyStudyTime}
                      onChange={(event) => setAiForm((current) => ({ ...current, dailyStudyTime: event.target.value }))}
                      className="input"
                    />
                  </Field>
                  <Field label="Extra focus (optional)">
                    <input
                      value={aiForm.focus}
                      onChange={(event) => setAiForm((current) => ({ ...current, focus: event.target.value }))}
                      className="input"
                      placeholder="e.g. projects, interviews, fundamentals"
                      maxLength={300}
                    />
                  </Field>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={generateWithAi}
                    className="btn-primary"
                    disabled={generating}
                  >
                    {generating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Generating draft...
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-4 w-4" />
                        Generate draft with AI
                      </>
                    )}
                  </button>
                  <p className="text-[11px] text-ink-muted">
                    {generating
                      ? 'Generating can take 30–90 seconds on the free AI model. Keep this window open.'
                      : 'This fills the form below. You can edit every phase and topic before saving.'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-ink-muted">
                Fill in the overview and phases below by hand. You can switch to AI generation at any time.
              </p>
            )}
          </section>
        ) : null}

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <BookOpenCheck className="h-4 w-4 text-brand-600" />
              Roadmap overview
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              {audience === 'single' || isEdit
                ? 'This is what the learner sees at the top of their roadmap.'
                : 'This is what each learner sees at the top of their roadmap.'}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" className="sm:col-span-2">
              <input
                value={form.title}
                onChange={(event) => updateForm({ title: event.target.value })}
                className="input"
                placeholder="e.g. React Launchpad: zero to deployed portfolio"
                maxLength={160}
                required
              />
            </Field>

            <Field label="Description" className="sm:col-span-2">
              <textarea
                value={form.description}
                onChange={(event) => updateForm({ description: event.target.value })}
                className="input min-h-24 resize-y"
                placeholder="A clear summary of the path, who it is for and what the learner will build."
                maxLength={1200}
                required
              />
            </Field>

            <Field label="Learning goal">
              <input
                value={form.learningGoal}
                onChange={(event) => updateForm({ learningGoal: event.target.value })}
                className="input"
                placeholder="e.g. Build and deploy three portfolio projects"
                maxLength={300}
              />
            </Field>

            <Field label="Language / track">
              <input
                value={form.language}
                onChange={(event) => updateForm({ language: event.target.value })}
                className="input"
                placeholder="e.g. React.js"
                maxLength={80}
              />
            </Field>

            <Field label="Skill level">
              <select
                value={form.skillLevel}
                onChange={(event) => updateForm({ skillLevel: event.target.value })}
                className="input"
              >
                {skillLevels.map((level) => (
                  <option key={level.value || 'any'} value={level.value}>
                    {level.label}
                  </option>
                ))}
              </select>
            </Field>

            {!isEdit ? (
              <div className="sm:col-span-2">
                <StatusChoice value={status} onChange={setStatus} audience={audience} />
              </div>
            ) : null}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
                <BookOpenCheck className="h-4 w-4 text-brand-600" />
                Phases and topics
              </h3>
              <p className="mt-1 text-xs text-ink-muted">
                Add between 1 and 12 phases. Each phase needs 1–12 topics.
              </p>
            </div>
            <button type="button" onClick={addPhase} className="btn-secondary btn-sm">
              <Plus className="h-3.5 w-3.5" />
              Add phase
            </button>
          </div>

          <div className="space-y-4">
            {form.phases.map((phase, phaseIndex) => {
              const collapsed = collapsedPhases.includes(phaseIndex);

              return (
                <div key={phase.clientId} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => togglePhase(phaseIndex)}
                      className="flex min-w-0 items-center gap-2 text-left"
                    >
                      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand-600 text-xs font-bold text-white">
                        {phaseIndex + 1}
                      </span>
                      <span className="truncate text-sm font-semibold text-ink">
                        {phase.title || 'Untitled phase'}
                      </span>
                      <ChevronDown
                        className={cn(
                          'h-4 w-4 shrink-0 text-slate-400 transition-transform',
                          collapsed && '-rotate-90'
                        )}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePhase(phaseIndex)}
                      disabled={form.phases.length <= 1}
                      className="btn-ghost btn-sm text-rose-600 hover:bg-rose-50 disabled:text-slate-300"
                      title={form.phases.length <= 1 ? 'A roadmap needs at least one phase.' : 'Remove phase'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>

                  {!collapsed ? (
                    <div className="space-y-4 p-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Phase title" className="sm:col-span-2">
                          <input
                            value={phase.title}
                            onChange={(event) =>
                              updatePhase(phaseIndex, { title: event.target.value })
                            }
                            className="input"
                            placeholder="e.g. Phase 1: React foundations"
                            maxLength={160}
                            required
                          />
                        </Field>

                        <Field label="Phase description" className="sm:col-span-2">
                          <textarea
                            value={phase.description}
                            onChange={(event) =>
                              updatePhase(phaseIndex, { description: event.target.value })
                            }
                            className="input min-h-20 resize-y"
                            placeholder="What this phase covers and why it matters."
                            maxLength={800}
                            required
                          />
                        </Field>

                        <Field label="Estimated hours">
                          <input
                            type="number"
                            value={phase.estimatedHours}
                            onChange={(event) =>
                              updatePhase(phaseIndex, { estimatedHours: event.target.value })
                            }
                            className="input"
                            min={1}
                            max={200}
                            required
                          />
                        </Field>
                      </div>

                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                            Topics ({phase.topics.length})
                          </p>
                          <button
                            type="button"
                            onClick={() => addTopic(phaseIndex)}
                            className="btn-secondary btn-sm"
                          >
                            <Plus className="h-3.5 w-3.5" />
                            Add topic
                          </button>
                        </div>

                        {phase.topics.map((topic, topicIndex) => (
                          <div
                            key={topic.clientId}
                            className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold text-ink">
                                Topic {topicIndex + 1}
                              </p>
                              <button
                                type="button"
                                onClick={() => removeTopic(phaseIndex, topicIndex)}
                                disabled={phase.topics.length <= 1}
                                className="rounded-lg p-1.5 text-rose-500 transition hover:bg-rose-50 disabled:text-slate-300"
                                title={
                                  phase.topics.length <= 1
                                    ? 'A phase needs at least one topic.'
                                    : 'Remove topic'
                                }
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            <div className="mt-3 grid gap-3 sm:grid-cols-2">
                              <Field label="Topic title">
                                <input
                                  value={topic.title}
                                  onChange={(event) =>
                                    updateTopic(phaseIndex, topicIndex, { title: event.target.value })
                                  }
                                  className="input"
                                  placeholder="e.g. Components and props"
                                  maxLength={160}
                                  required
                                />
                              </Field>

                              <Field label="Estimated minutes">
                                <input
                                  type="number"
                                  value={topic.estimatedMinutes}
                                  onChange={(event) =>
                                    updateTopic(phaseIndex, topicIndex, {
                                      estimatedMinutes: event.target.value,
                                    })
                                  }
                                  className="input"
                                  min={5}
                                  max={600}
                                  required
                                />
                              </Field>

                              <Field label="Explanation" className="sm:col-span-2">
                                <textarea
                                  value={topic.explanation}
                                  onChange={(event) =>
                                    updateTopic(phaseIndex, topicIndex, {
                                      explanation: event.target.value,
                                    })
                                  }
                                  className="input min-h-24 resize-y"
                                  placeholder="Explain the concept in beginner-friendly language."
                                  maxLength={1500}
                                  required
                                />
                              </Field>

                              <Field
                                label="Exercises"
                                hint="One exercise per line."
                                className="sm:col-span-2"
                              >
                                <textarea
                                  value={topic.exercises}
                                  onChange={(event) =>
                                    updateTopic(phaseIndex, topicIndex, {
                                      exercises: event.target.value,
                                    })
                                  }
                                  className="input min-h-20 resize-y"
                                  placeholder={'Build a card component\nRefactor it with props'}
                                />
                              </Field>

                              <Field label="Mini-project" className="sm:col-span-2">
                                <input
                                  value={topic.miniProject}
                                  onChange={(event) =>
                                    updateTopic(phaseIndex, topicIndex, {
                                      miniProject: event.target.value,
                                    })
                                  }
                                  className="input"
                                  placeholder="e.g. Build a profile card with reusable sections"
                                  maxLength={600}
                                />
                              </Field>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>
      </form>
    </Modal>
  );
}

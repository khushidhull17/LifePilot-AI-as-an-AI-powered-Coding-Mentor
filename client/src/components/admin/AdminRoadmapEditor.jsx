import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  ChevronDown,
  FileText,
  Globe2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserRound,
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

function OwnerPicker({
  owners,
  loading,
  error,
  search,
  onSearchChange,
  onSearch,
  ownerId,
  onOwnerChange,
  selectedOwner,
}) {
  return (
    <div className="rounded-2xl border border-brand-100 bg-brand-50/40 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-ink">
        <UserRound className="h-4 w-4 text-brand-600" />
        Learner account
      </div>
      <p className="mt-1 text-xs leading-relaxed text-ink-muted">
        The roadmap belongs to this learner. Content on built-in demo accounts is protected.
      </p>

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

      <div className="mt-3">
        {loading && !owners.length ? (
          <Spinner label="Loading learners..." />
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
      {!loading && !owners.length ? (
        <p className="mt-2 text-xs text-ink-muted">
          No learner accounts matched that search. Try another name or email.
        </p>
      ) : null}
    </div>
  );
}

function StatusChoice({ value, onChange }) {
  return (
    <div>
      <span className="label">Publication</span>
      <div className="grid gap-2 sm:grid-cols-2">
        {[
          {
            value: 'draft',
            icon: FileText,
            title: 'Save as draft',
            text: 'Hidden from the learner until you publish it.',
          },
          {
            value: 'published',
            icon: Globe2,
            title: 'Publish now',
            text: 'Becomes the learner’s active roadmap immediately.',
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

  const [owners, setOwners] = useState([]);
  const [ownersLoading, setOwnersLoading] = useState(false);
  const [ownersError, setOwnersError] = useState('');
  const [ownerSearch, setOwnerSearch] = useState('');
  const [ownerId, setOwnerId] = useState('');
  const [selectedOwner, setSelectedOwner] = useState(null);
  const [collapsedPhases, setCollapsedPhases] = useState([]);

  const isEdit = mode === 'edit';

  const loadOwners = async (search = '') => {
    setOwnersLoading(true);
    setOwnersError('');
    try {
      const { data } = await api.get('/admin/users', {
        params: { search, role: 'user', status: 'all', limit: 50 },
      });
      setOwners(data.users.filter((user) => !user.isDemo));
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
    setOwnerSearch('');
    setCollapsedPhases([]);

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
    loadOwners('');
  }, [open, isEdit, record]);

  const chooseOwner = (nextOwnerId) => {
    setOwnerId(nextOwnerId);
    setSelectedOwner(owners.find((owner) => owner._id === nextOwnerId) || null);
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

  const close = () => {
    if (!saving) onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');

    if (!isEdit && !ownerId) {
      setError('Select the learner who should own this roadmap.');
      return;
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
      payload.ownerId = ownerId;
      payload.status = status;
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
    : status === 'published'
      ? 'Create & publish'
      : 'Save draft';

  return (
    <Modal
      open={open}
      onClose={close}
      size="xl"
      title={isEdit ? 'Edit roadmap' : 'Create a roadmap'}
      description={
        isEdit
          ? 'Update the phases, topics and learner-facing copy. Existing topic completion is preserved.'
          : 'Build a roadmap from scratch for a learner. Drafts stay hidden until you publish them.'
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-[11px] text-ink-muted">
            {isEdit
              ? 'Publication and active status are managed separately from the list.'
              : 'Publishing activates the roadmap and archives the learner’s other active path.'}
          </p>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={close} disabled={saving}>
              Cancel
            </button>
            <button
              type="submit"
              form="admin-roadmap-form"
              className="btn-primary"
              disabled={saving}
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
          <OwnerPicker
            owners={ownerOptions}
            loading={ownersLoading}
            error={ownersError}
            search={ownerSearch}
            onSearchChange={setOwnerSearch}
            onSearch={() => loadOwners(ownerSearch.trim())}
            ownerId={ownerId}
            onOwnerChange={chooseOwner}
            selectedOwner={selectedOwner}
          />
        )}

        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div>
            <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
              <Sparkles className="h-4 w-4 text-brand-600" />
              Roadmap overview
            </h3>
            <p className="mt-1 text-xs text-ink-muted">
              This is what the learner sees at the top of their roadmap.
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
                <StatusChoice value={status} onChange={setStatus} />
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

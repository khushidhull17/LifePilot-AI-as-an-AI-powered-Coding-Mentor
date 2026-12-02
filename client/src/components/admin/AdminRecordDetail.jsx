import {
  Activity,
  Bot,
  CheckCircle2,
  Circle,
  Clock3,
  FolderKanban,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { cn, formatDate, formatDateTime, initials } from '../../lib/utils.js';

function Badge({ children, tone = 'slate' }) {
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
        'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset',
        tones[tone] || tones.slate
      )}
    >
      {children}
    </span>
  );
}

function Section({ icon: Icon, title, hint, children }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-display text-base font-bold text-ink">
            {Icon ? <Icon className="h-4 w-4 text-brand-600" /> : null}
            {title}
          </h3>
          {hint ? <p className="mt-1 text-xs text-ink-muted">{hint}</p> : null}
        </div>
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function EmptyLine({ children }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-4 text-center text-xs text-ink-muted">
      {children}
    </p>
  );
}

function OwnerCard({ user }) {
  if (!user) return null;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 px-4 py-3">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-brand-100 to-blue-100 text-sm font-bold text-brand-700">
        {initials(user.name)}
      </div>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 text-sm font-semibold text-ink">
          {user.name}
          {user.isDemo ? <Badge tone="violet">Demo</Badge> : null}
        </p>
        <p className="truncate text-xs text-ink-muted">{user.email}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Badge tone={user.role === 'user' ? 'slate' : 'brand'}>{user.role}</Badge>
        <Badge tone={user.status === 'suspended' ? 'rose' : 'emerald'}>{user.status}</Badge>
      </div>
    </div>
  );
}

function MetaChip({ children }) {
  return (
    <span className="inline-flex items-center rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200">
      {children}
    </span>
  );
}

function RoadmapDetail({ record, related }) {
  const topicCount = record.phases.reduce((sum, phase) => sum + phase.topics.length, 0);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-display text-xl font-bold text-ink">{record.title}</h3>
            <p className="mt-1 text-xs text-ink-muted">
              Created {formatDate(record.createdAt)} · Updated {formatDate(record.updatedAt)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Badge tone={record.status === 'draft' ? 'amber' : 'emerald'}>
              {record.status === 'draft' ? 'Draft' : 'Published'}
            </Badge>
            <Badge tone={record.isActive ? 'blue' : 'slate'}>
              {record.isActive ? 'Active' : 'Archived'}
            </Badge>
          </div>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-muted">{record.description}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {record.language ? <MetaChip>{record.language}</MetaChip> : null}
          {record.skillLevel ? <MetaChip>{record.skillLevel}</MetaChip> : null}
          <MetaChip>{record.phases.length} phases</MetaChip>
          <MetaChip>{topicCount} topics</MetaChip>
          {record.publishedAt ? (
            <MetaChip>Published {formatDate(record.publishedAt)}</MetaChip>
          ) : null}
        </div>
        {record.status === 'draft' ? (
          <p className="mt-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs leading-relaxed text-amber-800">
            This roadmap is a draft. It is hidden from the learner and cannot be activated until it
            is published.
          </p>
        ) : null}
        {record.learningGoal ? (
          <p className="mt-3 rounded-xl border border-brand-100 bg-brand-50/60 px-3.5 py-2.5 text-xs leading-relaxed text-brand-800">
            <span className="font-semibold">Goal:</span> {record.learningGoal}
          </p>
        ) : null}
      </div>

      <Section icon={RoadmapIcon} title="Phases and topics" hint={`${record.phases.length} phases · ${topicCount} topics`}>
        <div className="space-y-3">
          {record.phases.map((phase, phaseIndex) => (
            <div key={phase._id} className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold text-ink">
                  {phaseIndex + 1}. {phase.title}
                </p>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted">
                  <Clock3 className="h-3 w-3" />
                  {phase.estimatedHours}h
                </span>
              </div>
              <p className="mt-1 text-xs leading-relaxed text-ink-muted">{phase.description}</p>
              <ul className="mt-2.5 space-y-1.5">
                {phase.topics.map((topic) => (
                  <li key={topic._id} className="flex items-start gap-2 text-xs">
                    {topic.completed ? (
                      <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                    ) : (
                      <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-300" />
                    )}
                    <span className={cn('flex-1', topic.completed ? 'text-ink-soft' : 'text-ink-muted')}>
                      {topic.title}
                    </span>
                    <span className="shrink-0 text-[10px] text-slate-400">
                      {topic.estimatedMinutes} min
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </Section>

      <Section icon={Trophy} title="Learner progress" hint="Saved progress for the account that owns this roadmap.">
        {related?.progress ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {[
              ['Topics done', related.progress.completedTopics],
              ['Challenges', related.progress.completedChallenges],
              ['Points', related.progress.totalScore],
              ['Streak', `${related.progress.learningStreak}d`],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                <p className="font-display text-lg font-bold text-ink">{value}</p>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyLine>This learner has no progress record yet.</EmptyLine>
        )}
      </Section>
    </div>
  );
}

function RoadmapIcon(props) {
  return <Sparkles {...props} />;
}

function ProgressDetail({ record, related }) {
  const recentActivities = [...record.activities].slice(-15).reverse();

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          ['Topics done', record.completedTopics.length],
          ['Challenges', record.completedChallenges.length],
          ['Points', record.totalScore],
          ['Current streak', `${record.learningStreak}d`],
        ].map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-slate-200 bg-white p-4">
            <p className="font-display text-2xl font-bold text-ink">{value}</p>
            <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <MetaChip>Longest streak: {record.longestStreak} days</MetaChip>
        <MetaChip>
          Last active: {record.lastActiveDate ? formatDateTime(record.lastActiveDate) : 'Never'}
        </MetaChip>
        <MetaChip>{record.activities.length} activity entries</MetaChip>
      </div>

      <Section icon={FolderKanban} title="Roadmaps" hint="All roadmaps owned by this learner.">
        {related?.roadmaps?.length ? (
          <ul className="space-y-2">
            {related.roadmaps.map((roadmap) => (
              <li
                key={roadmap._id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2.5"
              >
                <div>
                  <p className="text-xs font-semibold text-ink">{roadmap.title}</p>
                  <p className="text-[11px] text-ink-muted">
                    {roadmap.completedTopics}/{roadmap.topicCount} topics completed
                  </p>
                </div>
                <Badge tone={roadmap.isActive ? 'emerald' : 'slate'}>
                  {roadmap.isActive ? 'Active' : 'Archived'}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine>No roadmaps owned by this learner.</EmptyLine>
        )}
      </Section>

      <Section icon={CheckCircle2} title="Completed topics" hint="Saved roadmap topics.">
        {record.completedTopics.length ? (
          <ul className="space-y-2">
            {record.completedTopics.map((topic) => (
              <li
                key={topic.topicId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2"
              >
                <div>
                  <p className="text-xs font-semibold text-ink">{topic.title}</p>
                  <p className="text-[11px] text-ink-muted">{topic.phaseTitle}</p>
                </div>
                <span className="text-[10px] text-slate-400">{formatDate(topic.completedAt)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine>No completed topics.</EmptyLine>
        )}
      </Section>

      <Section icon={Trophy} title="Completed challenges" hint="Practice scores awarded to this learner.">
        {record.completedChallenges.length ? (
          <ul className="space-y-2">
            {record.completedChallenges.map((challenge) => (
              <li
                key={challenge.challengeId}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2"
              >
                <div>
                  <p className="text-xs font-semibold text-ink">{challenge.title}</p>
                  <p className="text-[11px] capitalize text-ink-muted">{challenge.difficulty}</p>
                </div>
                <Badge tone="amber">+{challenge.score} pts</Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine>No solved challenges.</EmptyLine>
        )}
      </Section>

      <Section icon={Activity} title="Recent activity" hint="The last 15 activity entries saved in MongoDB.">
        {recentActivities.length ? (
          <ul className="space-y-2">
            {recentActivities.map((activity, index) => (
              <li key={`${activity.date}-${index}`} className="flex items-start justify-between gap-3 rounded-xl border border-slate-100 px-3 py-2">
                <div>
                  <p className="text-xs font-semibold text-ink">{activity.title}</p>
                  <p className="text-[11px] text-ink-muted">{activity.description || activity.type}</p>
                </div>
                <span className="shrink-0 text-[10px] text-slate-400">{formatDate(activity.date)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine>No recorded activity.</EmptyLine>
        )}
      </Section>
    </div>
  );
}

function ChatDetail({ record }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <MetaChip>{record.messages.length} messages</MetaChip>
        <MetaChip>Last message {formatDateTime(record.lastMessageAt)}</MetaChip>
        <MetaChip>Started {formatDate(record.createdAt)}</MetaChip>
      </div>

      <Section icon={MessageSquare} title="Conversation" hint="Full mentor chat saved for this learner.">
        {record.messages.length ? (
          <div className="max-h-[52vh] space-y-3 overflow-y-auto pr-1">
            {record.messages.map((message, index) => (
              <div
                key={`${message.createdAt}-${index}`}
                className={cn(
                  'rounded-2xl px-4 py-3',
                  message.role === 'user'
                    ? 'ml-6 bg-brand-50/70 ring-1 ring-inset ring-brand-100'
                    : 'mr-6 bg-slate-50 ring-1 ring-inset ring-slate-200'
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                    {message.role === 'user' ? 'Learner' : 'AI mentor'}
                  </p>
                  <p className="text-[10px] text-slate-400">{formatDateTime(message.createdAt)}</p>
                </div>
                <p className="mt-1.5 whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">
                  {message.content}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <EmptyLine>This conversation has no messages.</EmptyLine>
        )}
      </Section>
    </div>
  );
}

function ProjectDetail({ record }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {record.context?.language ? <MetaChip>{record.context.language}</MetaChip> : null}
        {record.context?.skillLevel ? <MetaChip>{record.context.skillLevel}</MetaChip> : null}
        <MetaChip>{record.projects.length} project ideas</MetaChip>
        {record.context?.completedTopics?.length ? (
          <MetaChip>{record.context.completedTopics.length} completed topics in context</MetaChip>
        ) : null}
      </div>

      {record.projects.length ? (
        <div className="space-y-3">
          {record.projects.map((project, index) => (
            <Section
              key={`${project.title}-${index}`}
              icon={FolderKanban}
              title={project.title}
              hint={project.estimatedTime ? `Estimated time: ${project.estimatedTime}` : undefined}
            >
              <div className="flex flex-wrap gap-2">
                <Badge tone="brand">{project.difficulty}</Badge>
                {project.skills.map((skill) => (
                  <MetaChip key={skill}>{skill}</MetaChip>
                ))}
              </div>
              <p className="mt-3 text-sm leading-relaxed text-ink-muted">{project.description}</p>

              {project.features.length ? (
                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Features</p>
                  <ul className="mt-1.5 space-y-1">
                    {project.features.map((feature) => (
                      <li key={feature} className="flex items-start gap-2 text-xs text-ink-muted">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" />
                        {feature}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {project.steps.length ? (
                <div className="mt-3">
                  <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Build steps</p>
                  <ol className="mt-1.5 space-y-1">
                    {project.steps.map((step, stepIndex) => (
                      <li key={step} className="flex items-start gap-2 text-xs text-ink-muted">
                        <span className="grid h-4 w-4 shrink-0 place-items-center rounded-full bg-brand-50 text-[9px] font-bold text-brand-700">
                          {stepIndex + 1}
                        </span>
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              ) : null}
            </Section>
          ))}
        </div>
      ) : (
        <EmptyLine>This recommendation has no project ideas.</EmptyLine>
      )}
    </div>
  );
}

function AgentRunDetail({ record }) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Badge tone={record.status === 'completed' ? 'emerald' : 'amber'}>
          {record.status === 'completed' ? 'Completed' : 'Awaiting confirmation'}
        </Badge>
        <MetaChip>{record.steps} planning steps</MetaChip>
        <MetaChip>{record.toolTrace.length} tool calls</MetaChip>
        <MetaChip>{record.pendingActions.length} proposed actions</MetaChip>
      </div>

      <Section icon={Bot} title="Learner request" hint="The original prompt for this agent run.">
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{record.input}</p>
      </Section>

      <Section icon={Sparkles} title="Agent response" hint="The planning result stored with this run.">
        {record.output ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-soft">{record.output}</p>
        ) : (
          <EmptyLine>No final response stored.</EmptyLine>
        )}
      </Section>

      <Section icon={Activity} title="Tool trace" hint="Read-only tools the agent called.">
        {record.toolTrace.length ? (
          <div className="flex flex-wrap gap-2">
            {record.toolTrace.map((tool, index) => (
              <span
                key={`${tool}-${index}`}
                className="rounded-lg bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600 ring-1 ring-inset ring-slate-200"
              >
                {tool}
              </span>
            ))}
          </div>
        ) : (
          <EmptyLine>No tool calls.</EmptyLine>
        )}
      </Section>

      <Section icon={CheckCircle2} title="Proposed actions" hint="Write actions require learner approval in the app.">
        {record.pendingActions.length ? (
          <ul className="space-y-2">
            {record.pendingActions.map((action) => (
              <li
                key={action._id}
                className="flex flex-wrap items-start justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2.5"
              >
                <div>
                  <p className="text-xs font-semibold text-ink">{action.name}</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">
                    {action.summary || JSON.stringify(action.args)}
                  </p>
                </div>
                <Badge
                  tone={
                    action.status === 'applied'
                      ? 'emerald'
                      : action.status === 'failed'
                        ? 'rose'
                        : action.status === 'dismissed'
                          ? 'slate'
                          : 'amber'
                  }
                >
                  {action.status}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyLine>No proposed actions.</EmptyLine>
        )}
      </Section>
    </div>
  );
}

export default function AdminRecordDetail({ modelId, detail }) {
  const { record, user, related } = detail;

  const content = {
    roadmaps: <RoadmapDetail record={record} related={related} />,
    progress: <ProgressDetail record={record} related={related} />,
    chats: <ChatDetail record={record} />,
    projects: <ProjectDetail record={record} />,
    agentRuns: <AgentRunDetail record={record} />,
  }[modelId];

  return (
    <div className="space-y-4">
      <OwnerCard user={user} />
      {content || <EmptyLine>Unknown record type.</EmptyLine>}
      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] text-ink-muted">
        <ShieldCheck className="h-3.5 w-3.5 text-slate-400" />
        Record ID: <span className="font-mono text-[10px] text-slate-500">{record._id}</span>
        <span className="text-slate-300">·</span>
        Created {formatDateTime(record.createdAt)}
        <span className="text-slate-300">·</span>
        Updated {formatDateTime(record.updatedAt)}
      </div>
    </div>
  );
}

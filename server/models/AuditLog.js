import mongoose from 'mongoose';

const auditLogSchema = new mongoose.Schema(
  {
    actorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actorEmail: { type: String, required: true, maxlength: 160 },
    action: {
      type: String,
      required: true,
      enum: [
        'user.role_changed',
        'user.suspended',
        'user.activated',
        'user.deleted',
        'roadmap.created',
        'roadmap.updated',
        'roadmap.published',
        'roadmap.drafted',
        'roadmap.archived',
        'roadmap.activated',
        'roadmap.deleted',
        'progress.reset',
        'chat.deleted',
        'project.deleted',
        'agent_run.deleted',
        'billing.plan_created',
        'billing.plan_updated',
        'billing.plan_archived',
        'billing.subscription_assigned',
        'billing.subscription_cancelled',
        'billing.tokens_adjusted',
      ],
    },
    targetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    targetEmail: { type: String, default: '', maxlength: 160 },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    ip: { type: String, default: '', maxlength: 100 },
    userAgent: { type: String, default: '', maxlength: 300 },
  },
  { timestamps: true }
);

auditLogSchema.index({ createdAt: -1 });

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

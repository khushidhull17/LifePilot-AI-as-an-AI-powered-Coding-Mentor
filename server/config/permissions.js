/**
 * Central role and permission definitions.
 *
 * The server is always the source of truth: routes require a permission, and
 * the matching user document is loaded on every request. The client only uses
 * the permission list to hide controls the user cannot use.
 */
export const ROLES = ['user', 'admin', 'superadmin'];

export const PERMISSIONS = Object.freeze({
  ADMIN_ACCESS: 'admin:access',
  USERS_READ: 'users:read',
  USERS_ROLE: 'users:role',
  USERS_STATUS: 'users:status',
  USERS_DELETE: 'users:delete',
  DATA_READ: 'data:read',
  DATA_MANAGE: 'data:manage',
  BILLING_READ: 'billing:read',
  BILLING_MANAGE: 'billing:manage',
  AUDIT_READ: 'audit:read',
});

export const ROLE_LABELS = {
  user: 'Learner',
  admin: 'Administrator',
  superadmin: 'Superadmin',
};

export const ROLE_DESCRIPTIONS = {
  user: 'Full access to their own learning workspace. No administration access.',
  admin:
    'Read-only oversight of users, learner content, summaries and the audit log.',
  superadmin:
    'Full control over users, learner content authoring, account status, platform records and audit history.',
};

export const PERMISSION_LABELS = {
  [PERMISSIONS.ADMIN_ACCESS]: 'Open the administration workspace',
  [PERMISSIONS.USERS_READ]: 'View the user directory and learner progress',
  [PERMISSIONS.USERS_ROLE]: 'Promote or demote user roles',
  [PERMISSIONS.USERS_STATUS]: 'Suspend or reactivate accounts',
  [PERMISSIONS.USERS_DELETE]: 'Permanently delete accounts and their data',
  [PERMISSIONS.DATA_READ]:
    'Inspect roadmaps, progress, mentor chats, project recommendations and agent runs',
  [PERMISSIONS.DATA_MANAGE]:
    'Create, edit and publish roadmaps, reset progress and delete platform records',
  [PERMISSIONS.BILLING_READ]:
    'Inspect plans, subscriptions, token balances, payments and billing events',
  [PERMISSIONS.BILLING_MANAGE]:
    'Create and edit plans, assign subscriptions, adjust tokens and cancel billing',
  [PERMISSIONS.AUDIT_READ]: 'Read the administrator audit log',
};

export const ROLE_PERMISSIONS = {
  user: [],
  admin: [
    PERMISSIONS.ADMIN_ACCESS,
    PERMISSIONS.USERS_READ,
    PERMISSIONS.DATA_READ,
    PERMISSIONS.BILLING_READ,
    PERMISSIONS.AUDIT_READ,
  ],
  superadmin: Object.values(PERMISSIONS),
};

export const permissionsForRole = (role) => ROLE_PERMISSIONS[role] || [];

export function hasPermission(user, permission) {
  if (!user || (user.status || 'active') !== 'active') return false;
  return permissionsForRole(user.role).includes(permission);
}

export function getAccessModel() {
  return {
    roles: ROLES.map((role) => ({
      role,
      label: ROLE_LABELS[role],
      description: ROLE_DESCRIPTIONS[role],
      permissions: ROLE_PERMISSIONS[role],
    })),
    permissions: Object.entries(PERMISSION_LABELS).map(([key, label]) => ({ key, label })),
  };
}

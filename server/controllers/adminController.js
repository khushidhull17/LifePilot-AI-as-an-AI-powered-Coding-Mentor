import { asyncHandler } from '../utils/asyncHandler.js';
import {
  changeUserRole,
  changeUserStatus,
  deleteUser,
  getAdminOverview,
  listAuditLogs,
  listUsers,
} from '../services/adminService.js';

export const getOverview = asyncHandler(async (req, res) => {
  res.json(await getAdminOverview());
});

export const getUsers = asyncHandler(async (req, res) => {
  res.json(await listUsers(req.query));
});

export const updateRole = asyncHandler(async (req, res) => {
  const result = await changeUserRole(req.user, req.params.userId, req.body.role, req);
  res.json({
    ...result,
    message: result.changed
      ? `Role changed to ${req.body.role}.`
      : 'This user already has that role.',
  });
});

export const updateStatus = asyncHandler(async (req, res) => {
  const result = await changeUserStatus(req.user, req.params.userId, req.body.status, req);
  res.json({
    ...result,
    message: result.changed
      ? req.body.status === 'suspended'
        ? 'Account suspended.'
        : 'Account reactivated.'
      : 'This account already has that status.',
  });
});

export const removeUser = asyncHandler(async (req, res) => {
  const deleted = await deleteUser(req.user, req.params.userId, req);
  res.json({ ...deleted, message: 'User and related data deleted.' });
});

export const getAuditLogs = asyncHandler(async (req, res) => {
  res.json(await listAuditLogs(req.query));
});

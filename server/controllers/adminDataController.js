import { asyncHandler } from '../utils/asyncHandler.js';
import {
  deleteAgentRun,
  deleteChat,
  deleteProjectRecord,
  deleteRoadmap,
  getAgentRunRecord,
  getChatRecord,
  getProgressRecord,
  getProjectRecord,
  getRoadmapRecord,
  listAgentRuns,
  listChats,
  listProgressRecords,
  listProjectRecords,
  listRoadmaps,
  resetProgressRecord,
  setRoadmapActive,
} from '../services/adminDataService.js';

export const getRoadmaps = asyncHandler(async (req, res) => {
  res.json(await listRoadmaps(req.query));
});

export const getRoadmap = asyncHandler(async (req, res) => {
  res.json(await getRoadmapRecord(req.params.id));
});

export const updateRoadmapActive = asyncHandler(async (req, res) => {
  const result = await setRoadmapActive(req.user, req.params.id, req.body.isActive, req);
  res.json({
    ...result,
    message: result.changed
      ? req.body.isActive
        ? 'Roadmap activated. Other active roadmaps for this learner were archived.'
        : 'Roadmap archived.'
      : 'This roadmap already has that status.',
  });
});

export const removeRoadmap = asyncHandler(async (req, res) => {
  res.json({
    ...(await deleteRoadmap(req.user, req.params.id, req)),
    message: 'Roadmap and its completed-topic entries were deleted.',
  });
});

export const getProgressRecords = asyncHandler(async (req, res) => {
  res.json(await listProgressRecords(req.query));
});

export const getProgress = asyncHandler(async (req, res) => {
  res.json(await getProgressRecord(req.params.id));
});

export const resetProgress = asyncHandler(async (req, res) => {
  res.json({
    ...(await resetProgressRecord(req.user, req.params.id, req)),
    message: 'Learner progress was reset and roadmap topic checkmarks were cleared.',
  });
});

export const getChats = asyncHandler(async (req, res) => {
  res.json(await listChats(req.query));
});

export const getChat = asyncHandler(async (req, res) => {
  res.json(await getChatRecord(req.params.id));
});

export const removeChat = asyncHandler(async (req, res) => {
  res.json({
    ...(await deleteChat(req.user, req.params.id, req)),
    message: 'Mentor conversation deleted.',
  });
});

export const getProjects = asyncHandler(async (req, res) => {
  res.json(await listProjectRecords(req.query));
});

export const getProject = asyncHandler(async (req, res) => {
  res.json(await getProjectRecord(req.params.id));
});

export const removeProject = asyncHandler(async (req, res) => {
  res.json({
    ...(await deleteProjectRecord(req.user, req.params.id, req)),
    message: 'Project recommendations deleted.',
  });
});

export const getAgentRuns = asyncHandler(async (req, res) => {
  res.json(await listAgentRuns(req.query));
});

export const getAgentRun = asyncHandler(async (req, res) => {
  res.json(await getAgentRunRecord(req.params.id));
});

export const removeAgentRun = asyncHandler(async (req, res) => {
  res.json({
    ...(await deleteAgentRun(req.user, req.params.id, req)),
    message: 'Agent run deleted.',
  });
});

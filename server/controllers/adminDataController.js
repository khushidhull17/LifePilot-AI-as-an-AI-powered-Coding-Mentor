import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createRoadmapRecord,
  deleteAgentRun,
  deleteChat,
  deleteProjectRecord,
  deleteRoadmap,
  generateRoadmapPreview,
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
  setRoadmapStatus,
  updateRoadmapRecord,
} from '../services/adminDataService.js';

export const getRoadmaps = asyncHandler(async (req, res) => {
  res.json(await listRoadmaps(req.query));
});

export const getRoadmap = asyncHandler(async (req, res) => {
  res.json(await getRoadmapRecord(req.params.id));
});

export const createRoadmap = asyncHandler(async (req, res) => {
  const result = await createRoadmapRecord(req.user, req.body, req);
  const count = result.createdCount || 1;
  const noun = count === 1 ? 'roadmap' : 'roadmaps';
  const isBulk = result.audience !== 'single';

  const message =
    result.status === 'published'
      ? isBulk
        ? `${count} ${noun} published and activated. Previous active roadmaps were archived.`
        : 'Roadmap published and activated for the learner.'
      : isBulk
        ? `${count} ${noun} saved as ${count === 1 ? 'a draft' : 'drafts'}. ${count === 1 ? 'It stays' : 'They stay'} hidden until published.`
        : 'Roadmap saved as a draft. It is hidden from the learner until published.';

  res.status(201).json({ ...result, message });
});

export const generateRoadmap = asyncHandler(async (req, res) => {
  const result = await generateRoadmapPreview(req.user, req.body);
  res.json({
    ...result,
    message: 'AI roadmap draft generated. Review and edit it before saving.',
  });
});

export const updateRoadmap = asyncHandler(async (req, res) => {
  res.json({
    ...(await updateRoadmapRecord(req.user, req.params.id, req.body, req)),
    message: 'Roadmap content updated. Learner progress was kept in sync.',
  });
});

export const updateRoadmapStatus = asyncHandler(async (req, res) => {
  const result = await setRoadmapStatus(
    req.user,
    req.params.id,
    req.body.status,
    req
  );
  res.json({
    ...result,
    message: result.changed
      ? req.body.status === 'published'
        ? 'Roadmap published and activated. The learner’s other active roadmap was archived.'
        : 'Roadmap moved to draft and hidden from the learner.'
      : `This roadmap is already ${req.body.status}.`,
  });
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

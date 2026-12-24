import { Router } from 'express';
import {
  approveApplication,
  getActivityLogs,
  getAdminStats,
  listAllMembers,
  listApplications,
  rejectApplication,
  updateMember,
} from '../controllers/adminController.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';

const router = Router();

// Every admin route requires verified JWT AND Founder / Co-Founder / CEO role (equal permissions)
router.use(requireAuth, requireAdmin);

router.get('/stats', getAdminStats);
router.get('/applications', listApplications);
router.post('/applications/:id/approve', approveApplication);
router.post('/applications/:id/reject', rejectApplication);
router.get('/members', listAllMembers);
router.patch('/members/:id', updateMember);
router.get('/activity-logs', getActivityLogs);

export default router;

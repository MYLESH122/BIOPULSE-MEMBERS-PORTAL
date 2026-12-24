import { Router } from 'express';
import { getMemberDashboard, getPublicTeam } from '../controllers/memberController.js';
import { requireApprovedMember, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/public', getPublicTeam);
router.get('/dashboard', requireAuth, requireApprovedMember, getMemberDashboard);

export default router;

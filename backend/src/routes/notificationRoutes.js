import { Router } from 'express';
import {
  listNotifications,
  markNotificationRead,
  sendNotification,
} from '../controllers/notificationController.js';
import { requireAdmin, requireApprovedMember, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, requireApprovedMember, listNotifications);
router.post('/', requireAuth, requireAdmin, sendNotification);
router.patch('/:id/read', requireAuth, requireApprovedMember, markNotificationRead);

export default router;

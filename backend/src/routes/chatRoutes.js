import { Router } from 'express';
import {
  clearChatChannel,
  listChatMessages,
  postChatMessage,
} from '../controllers/chatController.js';
import { requireAdmin, requireApprovedMember, requireAuth } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, requireApprovedMember, listChatMessages);
router.post('/', requireAuth, requireApprovedMember, postChatMessage);
router.delete('/', requireAuth, requireAdmin, clearChatChannel);

export default router;

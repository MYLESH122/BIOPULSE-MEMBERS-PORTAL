import { Router } from 'express';
import multer from 'multer';
import { getMe, registerApplicant } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';
import { registrationLimiter } from '../middleware/rateLimiter.js';

const router = Router();

const photoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG, and WebP images are allowed.'));
    }
  },
});

router.get('/me', requireAuth, getMe);
router.post('/register', registrationLimiter, photoUpload.single('photo'), registerApplicant);

export default router;

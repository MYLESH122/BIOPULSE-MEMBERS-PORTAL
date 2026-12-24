import { Router } from 'express';
import multer from 'multer';
import {
  createProject,
  deleteProject,
  deleteProjectDocument,
  getDocumentDownloadUrl,
  listProjectDocuments,
  listProjects,
  updateProject,
  uploadProjectDocument,
} from '../controllers/projectController.js';
import { requireAdmin, requireApprovedMember, requireAuth } from '../middleware/auth.js';

const router = Router();

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      'application/pdf',
      'application/vnd.ms-powerpoint',
      'application/vnd.openxmlformats-officedocument.presentationml.presentation',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'image/jpeg',
      'image/png',
      'image/webp',
    ];
    if (allowed.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file type. Allowed: PDF, PPT, PPTX, DOC, DOCX, JPG, PNG, WebP.'));
    }
  },
});

router.get('/', listProjects);
router.post('/', requireAuth, requireAdmin, createProject);
router.patch('/:id', requireAuth, requireAdmin, updateProject);
router.delete('/:id', requireAuth, requireAdmin, deleteProject);

router.get('/documents', requireAuth, requireApprovedMember, listProjectDocuments);
router.post(
  '/documents',
  requireAuth,
  requireAdmin,
  docUpload.single('file'),
  uploadProjectDocument
);
router.get('/documents/:id/download', requireAuth, requireApprovedMember, getDocumentDownloadUrl);
router.delete('/documents/:id', requireAuth, requireAdmin, deleteProjectDocument);

export default router;

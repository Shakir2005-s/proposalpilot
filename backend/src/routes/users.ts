import { Router } from 'express';
import { getUserMemory, upsertUserMemory, deleteUserMemory } from '../controllers/memory.controller';
import { authenticate } from '../auth/auth.middleware';

const router = Router();

// Authenticated /me endpoints
router.get('/me/memory', authenticate, getUserMemory);
router.put('/me/memory/:key', authenticate, upsertUserMemory);
router.delete('/me/memory/:key', authenticate, deleteUserMemory);

// Legacy endpoints (kept for backward compatibility)
router.get('/:id/memory', authenticate, getUserMemory);
router.put('/:id/memory/:key', authenticate, upsertUserMemory);
router.delete('/:id/memory/:key', authenticate, deleteUserMemory);

export default router;

import { Router } from 'express';
import { getUserMemory, upsertUserMemory, deleteUserMemory } from '../controllers/memory.controller';

const router = Router();

router.get('/:id/memory', getUserMemory);
router.put('/:id/memory/:key', upsertUserMemory);
router.delete('/:id/memory/:key', deleteUserMemory);

export default router;

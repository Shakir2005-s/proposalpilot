import { NextFunction, Request, Response } from 'express';

export default function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Log the real error server-side for debugging/observability
  // (do not expose error details to clients)
  console.error(err);

  res.status(500).json({ error: 'Internal Server Error' });
}

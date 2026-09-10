import { describe, it, expect, vi } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import notFound from '../src/middleware/notFound';
import errorHandler from '../src/middleware/errorHandler';

function mockRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res as Response;
}

describe('notFound middleware', () => {
  it('responds with 404 and a generic error', () => {
    const res = mockRes();
    notFound({} as Request, res);
    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ error: 'Not Found' });
  });
});

describe('errorHandler middleware', () => {
  it('responds with 500 and a generic error, never leaking the underlying error', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = mockRes();
    const err = new Error('secret internal detail');

    errorHandler(err, {} as Request, res, (() => {}) as NextFunction);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Internal Server Error' });
    expect(JSON.stringify(res.json.mock.calls[0])).not.toContain('secret internal detail');
    expect(consoleError).toHaveBeenCalledWith(err);
    consoleError.mockRestore();
  });

  it('handles non-Error thrown values gracefully', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = mockRes();

    errorHandler('some string', {} as Request, res, (() => {}) as NextFunction);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({ error: 'Internal Server Error' });
    consoleError.mockRestore();
  });
});

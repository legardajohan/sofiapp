import { describe, it, expect } from 'vitest';
import express from 'express';
import request from 'supertest';
import { errorHandler } from './error-handler.middleware.js';
import { createMultiFileUpload } from './upload.middleware.js';

function buildApp(): express.Express {
  const app = express();
  app.post(
    '/up',
    createMultiFileUpload({
      fields: [{ name: 'a' }, { name: 'b' }],
      maxBytesPerFile: 10,
      maxTextFields: 1,
      tooManyFilesMessage: 'Demasiados archivos.',
    }),
    (req, res) => {
      res.json({ fields: Object.keys((req.files ?? {}) as object) });
    },
  );
  app.use(errorHandler);
  return app;
}

describe('HU-BILL-07 — createMultiFileUpload', () => {
  it('accepts one file per named field', async () => {
    const r = await request(buildApp())
      .post('/up')
      .attach('a', Buffer.from('1'), 'a.txt')
      .attach('b', Buffer.from('2'), 'b.txt');
    expect(r.status).toBe(200);
    expect(r.body.fields.sort()).toEqual(['a', 'b']);
  });

  it('translates LIMIT_FILE_SIZE to 413', async () => {
    const r = await request(buildApp()).post('/up').attach('a', Buffer.alloc(11), 'a.txt');
    expect(r.status).toBe(413);
  });

  it('answers 400 for a second file in a field or an unknown field', async () => {
    const two = await request(buildApp())
      .post('/up')
      .attach('a', Buffer.from('1'), 'a1.txt')
      .attach('a', Buffer.from('2'), 'a2.txt');
    expect(two.status).toBe(400);
    expect(two.body.message).toBe('Demasiados archivos.');
    const unknown = await request(buildApp()).post('/up').attach('zzz', Buffer.from('1'), 'z.txt');
    expect(unknown.status).toBe(400);
  });
});

import { vi, describe, it, expect } from 'vitest';
import request from 'supertest';

// MOB-05 (criterion 10): public app config.
vi.mock('../../realtime/realtime.publisher.js', () => ({ publishRealtime: vi.fn(), subscribeRealtime: vi.fn() }));

const { default: app } = await import('../../app.js');

describe('GET /api/app/config', () => {
  it('answers without a session with the minimum versions and the legal links', async () => {
    const res = await request(app).get('/api/app/config');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      minAppVersion: { ios: '0.0.0', android: '0.0.0' },
      supportEmail: null,
      privacyPolicyUrl: expect.stringMatching(/^https:\/\//),
      accountDeletionUrl: null,
    });
  });
});

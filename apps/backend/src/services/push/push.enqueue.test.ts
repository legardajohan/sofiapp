import { describe, it, expect, vi, beforeEach } from 'vitest';

// MOB-02 (CA-6, CA-8): enqueueing never throws nor waits, and bursts are deduplicated.
const { mockAdd } = vi.hoisted(() => ({ mockAdd: vi.fn() }));
vi.mock('../../config/queues.js', () => ({
  PUSH_SEND_JOB: 'send',
  PUSH_JOB_OPTS: { attempts: 3 },
  pushQueue: { add: mockAdd },
}));

const { enqueuePush, dueReminderJobId, MESSAGE_PUSH_DEDUP_MS } = await import('./push.enqueue.js');

beforeEach(() => {
  mockAdd.mockReset();
});

describe('enqueuePush', () => {
  it('message.new carries a dedup id per tenant, user and conversation', () => {
    mockAdd.mockResolvedValue(undefined);
    enqueuePush('t1', 'u1', { type: 'message.new', conversationId: 'c1' });

    expect(mockAdd).toHaveBeenCalledWith(
      'send',
      { tenantId: 't1', userId: 'u1', payload: { type: 'message.new', conversationId: 'c1' } },
      expect.objectContaining({ attempts: 3, deduplication: { id: 'msg-t1-u1-c1', ttl: MESSAGE_PUSH_DEDUP_MS } }),
    );
  });

  it('assignment and handoff are never deduplicated', () => {
    mockAdd.mockResolvedValue(undefined);
    enqueuePush('t1', 'u1', { type: 'conversation.assigned', conversationId: 'c1' });
    const opts = mockAdd.mock.calls[0]?.[2] as Record<string, unknown>;
    expect(opts).not.toHaveProperty('deduplication');
  });

  it('MOB-13 — a due reminder gets a deterministic job id per tenant, pending task and instant', () => {
    mockAdd.mockResolvedValue(undefined);
    const dueAt = new Date('2026-12-14T15:00:00.000Z');
    enqueuePush('t1', 'u1', { type: 'pendiente.due', pendienteId: 'n1' }, { dueAt });

    expect(mockAdd).toHaveBeenCalledWith(
      'send',
      { tenantId: 't1', userId: 'u1', payload: { type: 'pendiente.due', pendienteId: 'n1' } },
      expect.objectContaining({ attempts: 3, jobId: `due-t1-n1-${dueAt.getTime()}` }),
    );
    const opts = mockAdd.mock.calls[0]?.[2] as { jobId: string };
    expect(opts.jobId).not.toContain(':');
    expect(dueReminderJobId('t1', 'n1', dueAt)).toBe(opts.jobId);
  });

  it('does not throw when the queue rejects or throws', () => {
    mockAdd.mockRejectedValue(new Error('redis down'));
    expect(() => enqueuePush('t1', 'u1', { type: 'message.new', conversationId: 'c1' })).not.toThrow();

    mockAdd.mockImplementation(() => {
      throw new Error('boom');
    });
    expect(() => enqueuePush('t1', 'u1', { type: 'message.new', conversationId: 'c1' })).not.toThrow();
  });

  it('returns immediately even if Redis never answers', () => {
    mockAdd.mockReturnValue(new Promise(() => undefined));
    const result = enqueuePush('t1', 'u1', { type: 'message.new', conversationId: 'c1' });
    expect(result).toBeUndefined();
  });
});

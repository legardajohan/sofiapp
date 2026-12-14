import { hrefForTarget, targetForPush } from './push-routing';

// MOB-08 criteria 3 and 8: a push opens only a conversation, a pending task (MOB-13) or the inbox.
const ID = '64b7f0c2a1b2c3d4e5f60718';

describe('targetForPush', () => {
  it.each(['message.new', 'conversation.assigned', 'conversation.handoff'])('opens the conversation of a %s push', (type) => {
    expect(targetForPush({ type, conversationId: ID })).toEqual({ kind: 'conversation', conversationId: ID });
  });

  it.each([
    ['no data', undefined],
    ['null', null],
    ['an unknown type', { type: 'billing.renew', conversationId: ID }],
    ['a malformed id', { type: 'message.new', conversationId: '../billing' }],
    ['an id with a route', { type: 'message.new', conversationId: `${ID}/x` }],
    ['a free url', { type: 'message.new', url: 'sofiapp://billing' }],
  ])('falls back to the inbox with %s', (_title, data) => {
    expect(targetForPush(data)).toEqual({ kind: 'inbox' });
  });

  it('opens the pending task of a pendiente.due push (MOB-13)', () => {
    expect(targetForPush({ type: 'pendiente.due', pendienteId: ID })).toEqual({ kind: 'pending', pendienteId: ID });
  });

  it.each([
    ['no id', { type: 'pendiente.due' }],
    ['a malformed id', { type: 'pendiente.due', pendienteId: '../billing' }],
    ['a conversation id instead', { type: 'pendiente.due', conversationId: ID }],
    ['a pending id on a message push', { type: 'message.new', pendienteId: ID }],
  ])('a reminder push with %s falls back to the inbox', (_title, data) => {
    expect(targetForPush(data)).toEqual({ kind: 'inbox' });
  });

  it('builds only the allowed hrefs', () => {
    expect(hrefForTarget({ kind: 'conversation', conversationId: ID })).toBe(`/conversations/${ID}`);
    expect(hrefForTarget({ kind: 'pending', pendienteId: ID })).toBe(`/organizer/${ID}`);
    expect(hrefForTarget({ kind: 'inbox' })).toBe('/');
  });
});

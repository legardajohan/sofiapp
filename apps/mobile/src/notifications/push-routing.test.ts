import { hrefForTarget, targetForPush } from './push-routing';

// MOB-08 criteria 3 and 8: a push opens only a conversation or the inbox.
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

  it('builds only the two allowed hrefs', () => {
    expect(hrefForTarget({ kind: 'conversation', conversationId: ID })).toBe(`/conversations/${ID}`);
    expect(hrefForTarget({ kind: 'inbox' })).toBe('/');
  });
});

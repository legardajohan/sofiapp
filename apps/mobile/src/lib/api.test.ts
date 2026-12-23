import { useSessionStore } from '@/session/session.store';
import { handleAccessEvent } from './api';

// MOB-05 criterion 4 / D6: revoked or blocked → access screen; expired → login.
describe('handleAccessEvent', () => {
  beforeEach(() => useSessionStore.setState({ status: 'signed-in', user: null }));

  it('a company that is not enabled shows the access screen', () => {
    handleAccessEvent({ type: 'access-unavailable', code: 'SUBSCRIPTION_REQUIRED' });
    expect(useSessionStore.getState().status).toBe('access-unavailable');
  });

  it('a revoked session shows the access screen', () => {
    handleAccessEvent({ type: 'session-ended', reason: 'revoked' });
    expect(useSessionStore.getState().status).toBe('access-unavailable');
  });

  it('an expired session goes back to the login', () => {
    handleAccessEvent({ type: 'session-ended', reason: 'expired' });
    expect(useSessionStore.getState().status).toBe('signed-out');
  });
});

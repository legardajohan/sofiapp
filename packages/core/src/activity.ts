/**
 * Active time (HU-REP-06), the same cadence on web and mobile (MOB-10 D7). The heartbeat interval must
 * match the API's `ACTIVITY_HEARTBEAT_MS`: a client beating slower would look like a gap on every beat
 * and its time would be cut short.
 */
export const ACTIVITY_HEARTBEAT_MS = 60_000;

/** Without interaction for this long, the user stops counting as active. */
export const ACTIVITY_IDLE_MS = 5 * 60_000;

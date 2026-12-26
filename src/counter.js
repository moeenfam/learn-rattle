// Counts visits, chapters started and finished, restored progress and failed downloads of the proof checker, each with
// an invisible image from GoatCounter.
// No script of theirs runs here, there are no cookies, and GoatCounter never receives a learner's code.

/** The site code chosen at goatcounter.com. Empty switches counting off. */
export const COUNTER = 'learn-rattle';
/** Only the published course is counted, not local copies, tests or other people's versions. Change it together with COUNTER. */
export const HOST = 'moeenfam.github.io';

export const counterUrl = (code) => (code ? `https://${code}.goatcounter.com/count` : null);

export const isCounted = (hostname, code = COUNTER) => Boolean(code) && hostname === HOST;

/** The image that counts one visit or, given an event such as `chapter-finished/results`, one of those. */
export function imageUrl(event, unique, code = COUNTER) {
  return `${counterUrl(code)}?${new URLSearchParams({ p: event ?? '/learn-rattle', ...(event && { e: 'true' }), rnd: unique })}`;
}

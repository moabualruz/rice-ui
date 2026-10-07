import type { Item, RunnerInfo } from './api';
import { statusOf, type Status } from './status';

// Catalogue rows retain their stored status. Availability in a fleet view also needs a
// manager report; its absence must not turn a historical idle row into a live runner.
export function runnerStatusOf(runner: Item, info?: RunnerInfo | null): Status & { online: boolean; unreported: boolean } {
  const active = runner.status === 'idle' || runner.status === 'busy';
  const reported = Boolean(info?.lastSeen && Number.isFinite(Date.parse(info.lastSeen)));
  const unreported = active && !reported;
  const status: Status = unreported ? { word: 'Unreported', tone: 'review', rank: 2 } : statusOf(runner);
  return { ...status, online: active && reported, unreported };
}

import { isDone, type Item, type SourcesReport } from './api';
import type { Tone } from '../ui/kit';

export type Status = { word: string; tone: Tone; rank: number };

type SourceHealth = NonNullable<SourcesReport['sources']>[number];
// Match internal/service/sources.go's explicit one-hour policy, independently of metric cadence.
// A clean report remains fresh at the deadline itself; it becomes stale strictly afterward.
const SOURCE_STALE_AFTER = 60 * 60 * 1000;
export function sourceFreshUntil(source: Pick<SourceHealth, 'mode' | 'lastObservation' | 'lastSuccess' | 'failing' | 'stale'>): number | undefined {
  const clock = source.mode === 'watch' ? source.lastObservation : source.lastSuccess;
  const last = clock ? Date.parse(clock) : NaN;
  return !source.failing && !source.stale && Number.isFinite(last) ? last + SOURCE_STALE_AFTER : undefined;
}

export function sourceIsStale(source: Pick<SourceHealth, 'mode' | 'lastObservation' | 'lastSuccess' | 'failing' | 'stale'>, now: number): boolean {
  const until = sourceFreshUntil(source);
  return until === undefined || now > until;
}

// statusOf maps an item onto the design's status set (DESIGN.md section 2): tone picks the colour and
// the mark's shape, word is the label, rank the sort order (ready first). Fleet and people kinds keep
// their own state words (Machine up/down/stale/unknown, Runner idle/busy/offline, Person active);
// reading them as work ("Ready", "In progress") contradicted the fleet strip.
const FLEET_STATUS: Record<string, Status> = {
  up: { word: 'Up', tone: 'ready', rank: 0 },
  idle: { word: 'Idle', tone: 'ready', rank: 0 },
  busy: { word: 'Busy', tone: 'progress', rank: 1 },
  unknown: { word: 'Unknown', tone: 'review', rank: 2 },
  down: { word: 'Down', tone: 'blocked', rank: 3 },
  stale: { word: 'Stale', tone: 'blocked', rank: 3 },
  offline: { word: 'Offline', tone: 'blocked', rank: 3 },
  // A runner the manager keeps off on purpose: not a fault, so it reads as settled, not blocked.
  stopped: { word: 'Stopped', tone: 'done', rank: 4 },
};

// Incidents follow their response lifecycle (ADR-0017): an open one needs a responder and sorts first,
// then acknowledged, mitigated; resolved and postmortem are done.
const INCIDENT_STATUS: Record<string, Status> = {
  open: { word: 'Open', tone: 'blocked', rank: 0 },
  acknowledged: { word: 'Acknowledged', tone: 'progress', rank: 1 },
  mitigated: { word: 'Mitigated', tone: 'review', rank: 2 },
  postmortem: { word: 'Postmortem', tone: 'done', rank: 4 },
};

const CI_KINDS = new Set(['Pipeline', 'Job']);

// Provider observations are signals, never native ready work.
const EVENT_STATUS: Record<string, Status> = {
  normal: { word: 'Normal', tone: 'done', rank: 4 },
  warning: { word: 'Warning', tone: 'blocked', rank: 0 },
  unknown: { word: 'Unknown', tone: 'review', rank: 2 },
};

export function statusOf(it: Item): Status {
  const s = it.status.toLowerCase();
  if (it.kind === 'Event') return EVENT_STATUS[s] ?? EVENT_STATUS.unknown;
  if (it.kind === 'Incident' && INCIDENT_STATUS[s]) return INCIDENT_STATUS[s];
  if (FLEET_STATUS[s]) return FLEET_STATUS[s];
  if (it.kind === 'Person' && s === 'active') return { word: 'Active', tone: 'ready', rank: 0 };
  // CI kinds follow the neutral CI lifecycle (open = running, resolved = passed, failed).
  if (CI_KINDS.has(it.kind) && s === 'open') return { word: 'Running', tone: 'progress', rank: 1 };
  if (CI_KINDS.has(it.kind) && s === 'resolved') return { word: 'Passed', tone: 'done', rank: 4 };
  if (isDone(s)) return { word: 'Done', tone: 'done', rank: 4 };
  if (s === 'claimed') return { word: 'Claimed', tone: 'progress', rank: 1 };
  if (s.includes('progress') || s === 'active') return { word: 'In progress', tone: 'progress', rank: 1 };
  if (s.includes('review')) return { word: 'In review', tone: 'review', rank: 2 };
  if (s === 'failed' || (it.kind === 'Source' && s === 'failing')) return { word: 'Failing', tone: 'blocked', rank: 3 };
  if (s === 'blocked' || it.blockedBy > 0) return { word: 'Blocked', tone: 'blocked', rank: 3 };
  return { word: 'Ready', tone: 'ready', rank: 0 };
}

// priorityRank orders P0 first; an item with no priority sorts after every labelled one.
export const priorityRank = (p?: string) => (p && /^P[0-3]$/.test(p) ? Number(p[1]) : 9);

// shortId is the display id: the forge number (#1171) for a mirrored issue or PR
// (github:owner/name:issue/1171), else the id as stored.
export function shortId(id: string): string {
  const forge = id.match(/:(?:issue|pull|pr|mr|merge_request)s?\/(\d+)$/i);
  if (forge) return `#${forge[1]}`;
  return id;
}

// ago renders how long before now a timestamp was, in the largest whole unit ("" when unknown).
export function ago(ts: string | undefined, now: number): string {
  const t = ts ? Date.parse(ts) : NaN;
  if (Number.isNaN(t)) return '';
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86_400)}d ago`;
}

// ageDays renders whole days since createdAt ("" when unknown).
export function ageDays(createdAt: string | undefined, now: number): string {
  const t = createdAt ? Date.parse(createdAt) : NaN;
  if (Number.isNaN(t)) return '';
  return `${Math.max(0, Math.floor((now - t) / 86_400_000))}d`;
}

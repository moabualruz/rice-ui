import { useEffect, useState } from 'react';

const METRIC_STALE_AFTER = 2 * 60 * 1000;
const MAX_TIMEOUT = 2_147_483_647;

function nextAgeChange(sample: number, now: number) {
  const age = Math.max(0, now - sample);
  const seconds = Math.round(age / 1000);
  if (age === 0 && sample > now) return sample;
  if (seconds < 60) return sample + (seconds + 0.5) * 1000;
  if (seconds < 3600) return sample + (Math.floor(seconds / 60) + 1) * 60_000 - 500;
  if (seconds < 86_400) return sample + (Math.floor(seconds / 3600) + 1) * 3_600_000 - 500;
  return sample + (Math.floor(seconds / 86_400) + 1) * 86_400_000 - 500;
}

function nextDayChange(sample: number, now: number) {
  return sample + (Math.floor(Math.max(0, now - sample) / 86_400_000) + 1) * 86_400_000;
}

function nextCountdownChange(deadline: number, now: number) {
  const remaining = deadline - now;
  if (remaining <= 0) return Number.POSITIVE_INFINITY;
  const seconds = Math.round(remaining / 1000);
  if (seconds < 60) return seconds > 0 ? deadline - (seconds - 0.5) * 1000 : Number.POSITIVE_INFINITY;
  const minutes = Math.ceil(seconds / 60);
  const nextSeconds = minutes === 1 ? 59 : (minutes - 1) * 60;
  return deadline - (nextSeconds + 0.5) * 1000;
}

// Re-render only when a visible age, countdown, metric freshness, or explicit expiry changes.
// Expiries are inclusive deadlines: their state changes one millisecond after the deadline.
export function useTimeLabelClock(
  ages: (string | undefined)[],
  nowOverride?: number,
  countdowns: (string | undefined)[] = [],
  freshness: (string | undefined)[] = [],
  expiries: (number | undefined)[] = [],
) {
  const [wake, tick] = useState(0);
  const ageKey = ages.join('\n');
  const countdownKey = countdowns.join('\n');
  const freshnessKey = freshness.join('\n');
  const expiryKey = expiries.join('\n');

  useEffect(() => {
    if (nowOverride !== undefined) return;
    const now = Date.now();
    const nextAge = ageKey.split('\n').map(Date.parse).filter(Number.isFinite)
      .flatMap((sample) => [nextAgeChange(sample, now), nextDayChange(sample, now)]);
    const nextCountdown = countdownKey.split('\n').map(Date.parse).filter(Number.isFinite).map((deadline) => nextCountdownChange(deadline, now));
    const nextFreshness = freshnessKey.split('\n').map(Date.parse).filter(Number.isFinite)
      .map((sample) => sample + METRIC_STALE_AFTER).filter((at) => at > now);
    const nextExpiry = expiryKey.split('\n').filter(Boolean).map(Number).filter((at) => Number.isFinite(at) && at >= now);
    const next = Math.min(...nextAge, ...nextCountdown, ...nextFreshness, ...nextExpiry);
    if (!Number.isFinite(next)) return;
    const delay = Math.min(MAX_TIMEOUT, Math.max(1, next - now + 1));
    const timeout = window.setTimeout(() => tick((value) => value + 1), delay);
    return () => window.clearTimeout(timeout);
  }, [ageKey, countdownKey, freshnessKey, expiryKey, nowOverride, wake]);

  return nowOverride ?? Date.now();
}

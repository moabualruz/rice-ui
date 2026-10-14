import { type Actor, type AttributionLabels, defaultAttributionLabels } from '@moabualruz/rice-ui-core/status';
import { Text, View } from 'react-native';

import { useTheme } from '../theme.tsx';
import { Badge } from './Badge.tsx';

// Attribution shows who is accountable and who actually did the work, as two separate lines (CB-10). A delegate the
// source did not report is shown as unknown, not as nobody: undefined means not reported, null means the owner acted
// directly. Each line is one accessible element.
export type AttributionProps = {
  owner: Actor | null;
  delegate?: Actor | null;
  labels?: Partial<AttributionLabels>;
};

function Line({ term, actor, empty }: { term: string; actor: Actor | null | undefined; empty: { tone: 'unknown' | 'neutral'; word: string } }) {
  const theme = useTheme();
  const value = actor ? `${actor.name}${actor.kind ? ` ${actor.kind}` : ''}` : empty.word;
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={`${term}: ${value}`} style={{ gap: theme.sp2 }} testID={`attribution-${term}`}>
      <Text style={{ color: theme.fg3, fontSize: theme.fs1, fontWeight: '600', textTransform: 'uppercase' }}>{term}</Text>
      {actor ? (
        <Text style={{ color: theme.fg, fontSize: theme.fs2 }}>
          {actor.name}
          {actor.kind && <Text style={{ color: theme.fg3, fontSize: theme.fs1 }}> {actor.kind}</Text>}
        </Text>
      ) : (
        <Badge decorative tone={empty.tone}>
          {empty.word}
        </Badge>
      )}
    </View>
  );
}

export function Attribution({ owner, delegate, labels }: AttributionProps) {
  const theme = useTheme();
  const l = { ...defaultAttributionLabels, ...labels };
  return (
    <View style={{ gap: theme.sp4 }} testID="attribution">
      <Line term={l.owner} actor={owner} empty={{ tone: 'unknown', word: l.notReported }} />
      <Line term={l.delegate} actor={delegate} empty={delegate === null ? { tone: 'neutral', word: l.actedDirectly } : { tone: 'unknown', word: l.notReported }} />
    </View>
  );
}

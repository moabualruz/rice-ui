import * as stylex from '@stylexjs/stylex';

import { color, space, text, font } from './tokens/tokens.stylex';
import { Button } from './components/Button';
import { Frontier } from './views/Frontier';
import { Config } from './views/Config';

const s = stylex.create({
  app: {
    minHeight: '100vh',
    backgroundColor: color.bg,
    color: color.fg,
    fontFamily: font.sans,
    padding: space.s8,
  },
  h1: {
    fontSize: text.h2Size,
    fontWeight: text.weightSemibold,
    margin: 0,
    marginBottom: space.s2,
  },
  sub: {
    fontSize: text.bodySize,
    color: color.muted,
    marginBottom: space.s6,
  },
  row: { display: 'flex', gap: space.s3 },
});

// Placeholder shell. The real control-plane screens are built once the design system (ticket 08)
// is chosen; this proves the StyleX token pipeline renders.
export default function App() {
  return (
    <div {...stylex.props(s.app)}>
      <h1 {...stylex.props(s.h1)}>rice-observe</h1>
      <p {...stylex.props(s.sub)}>Control plane and observability for humans and agents.</p>
      <div {...stylex.props(s.row)}>
        <Button>Ready frontier</Button>
        <Button variant="secondary">Open graph</Button>
        <Button variant="ghost">Config</Button>
      </div>
      <Frontier />
      <Config />
    </div>
  );
}

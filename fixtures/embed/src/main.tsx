import { createProductClient } from '@moabualruz/rice-ui-core';
import { scales, themes } from '@moabualruz/rice-ui-tokens';
import '@moabualruz/rice-ui-tokens/themes.css';
import { BarChart, Button, LineChart, Menu } from '@moabualruz/rice-ui-web';
import '@moabualruz/rice-ui-web/stylex.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './fixture.css';

const client = createProductClient({ baseUrl: window.location.origin });

function Fixture() {
  const [count, setCount] = useState(0);
  if (new URLSearchParams(window.location.search).has('unsupported-pressable')) {
    return (
      <main>
        <h1>Unsupported strict-CSP control</h1>
        {/* Button is strict-CSP safe; an overlay trigger is the internal React Aria pressable (docs/CSP.md). */}
        <Menu trigger={<Button>Unsupported pressable</Button>} sections={[{ id: 'main', items: [{ id: 'run', label: 'Run' }] }]} onAction={() => undefined} />
      </main>
    );
  }
  return (
    <main data-fixture={JSON.stringify({ client: typeof client.GET, themes: Object.keys(themes), scales: Object.keys(scales).length })}>
      <h1>Embedded Rice UI</h1>
      <p>Published components, extracted CSS and fonts served from a Go executable.</p>
      <Button onClick={() => setCount((current) => current + 1)}>Save changes</Button>
      <p role="status">Saved {count} times</p>
      <a href="./?view=relative">Relative navigation</a>
      <LineChart
        label="Observe issues"
        xTitle="Date"
        yTitle="Issues"
        labels={['1 Sep', '8 Sep', '15 Sep']}
        series={[
          { name: 'open', values: [10, 12, 9], area: true },
          { name: 'blocked', values: [3, 4, 5], dash: true },
        ]}
      />
      {(['group', 'stack', 'diverge'] as const).map((mode) => (
        <BarChart
          key={mode}
          label={`Observe tests ${mode}`}
          xTitle="Run"
          yTitle="Tests"
          labels={['Run 1', 'Run 2']}
          series={[
            { name: 'pass', values: [8, 6] },
            { name: 'fail', values: [1, 3] },
          ]}
          mode={mode}
        />
      ))}
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Fixture />);

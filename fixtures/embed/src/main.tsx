import { createProductClient } from '@moabualruz/rice-ui-core';
import { scales, themes } from '@moabualruz/rice-ui-tokens';
import '@moabualruz/rice-ui-tokens/themes.css';
import { ActionButton } from '@moabualruz/rice-ui-web';
import '@moabualruz/rice-ui-web/stylex.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './fixture.css';

const client = createProductClient({ baseUrl: window.location.origin });

function Fixture() {
  const [count, setCount] = useState(0);
  return (
    <main data-fixture={JSON.stringify({ client: typeof client.GET, themes: Object.keys(themes), scales: Object.keys(scales).length })}>
      <h1>Embedded Rice UI</h1>
      <p>Published components, extracted CSS and fonts served from a Go executable.</p>
      <ActionButton onPress={() => setCount((current) => current + 1)}>Save changes</ActionButton>
      <p role="status">Saved {count} times</p>
      <a href="./?view=relative">Relative navigation</a>
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Fixture />);

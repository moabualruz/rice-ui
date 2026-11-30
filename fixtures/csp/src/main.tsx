import '@moabualruz/rice-ui-tokens/themes.css';
import { ActionButton, Badge, Button, Dialog, Kbd, Menu, Notice, Popover } from '@moabualruz/rice-ui-web';
import '@moabualruz/rice-ui-web/stylex.css';
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import './fixture.css';

function Fixture() {
  const [count, setCount] = useState(0);
  const [message, setMessage] = useState(false);
  const negative = new URLSearchParams(window.location.search).get('negative');
  const activate = () => setCount((current) => current + 1);
  if (negative) {
    return (
      <main data-negative={negative}>
        <h1>Unsupported strict-CSP control</h1>
        {negative === 'pressable' && (
          <Menu trigger={<Button>Unsupported pressable</Button>} sections={[{ id: 'main', items: [{ id: 'run', label: 'Run' }] }]} onAction={activate} />
        )}
        {negative === 'dialog' && (
          <Dialog title="Unsupported dialog" trigger={<Button>Unsupported dialog trigger</Button>} defaultOpen>
            <p>Modal overlay opened from a Button trigger, which renders as the internal React Aria pressable.</p>
          </Dialog>
        )}
        {negative === 'popover' && (
          <Popover aria-label="Unsupported popover" trigger={<Button>Unsupported anchor</Button>} defaultOpen>
            <p>Positioned overlay.</p>
          </Popover>
        )}
        <p role="status">Activated {count} times</p>
      </main>
    );
  }
  return (
    <main data-supported="Button,Kbd,Badge,Notice">
      <h1>Strict-CSP Rice UI subset</h1>
      <p>Same-origin extracted styles, scripts and fonts. No inline style integration.</p>
      <section aria-label="Button contract">
        <h2>Native button semantics</h2>
        <div className="controls">
          <Button onClick={activate}>Default action</Button>
          <Button variant="primary" onClick={activate}>
            Primary action
          </Button>
          <Button variant="ghost" onClick={activate}>
            Ghost action
          </Button>
          <Button variant="danger" onClick={activate}>
            Danger action
          </Button>
          <Button small onClick={activate}>
            Small action
          </Button>
          <Button disabled onClick={activate}>
            Disabled action
          </Button>
          <Button onClick={() => setMessage((current) => !current)}>Toggle notice</Button>
          <Button onClick={activate}>
            Key action <Kbd inButton>Enter</Kbd>
          </Button>
        </div>
        <p role="status">Activated {count} times</p>
        <p>
          Use <Kbd>Tab</Kbd> to focus and <Kbd>Enter</Kbd> or <Kbd>Space</Kbd> to activate.
        </p>
      </section>
      <section aria-label="Badge contract">
        <h2>Text and shape cues</h2>
        <div className="controls">
          <Badge>Plain badge</Badge>
          {(['success', 'info', 'warn', 'danger', 'neutral', 'stale', 'unknown', 'partial'] as const).map((tone) => (
            <Badge key={tone} tone={tone}>
              {tone} badge
            </Badge>
          ))}
        </div>
      </section>
      <section aria-label="Notice contract">
        <h2>Inline notices</h2>
        {(['success', 'info', 'warn', 'danger'] as const).map((tone) => (
          <Notice key={tone} title={`${tone} notice`} tone={tone} actions={<Button onClick={activate}>{tone} notice action</Button>}>
            A bounded inline message.
          </Notice>
        ))}
        <Notice title="Static notice" live={false}>
          Rendered without a live region.
        </Notice>
        {message && (
          <Notice title="Transient notice" tone="info" actions={<Button onClick={() => setMessage(false)}>Dismiss notice</Button>}>
            Mounted after activation, then removed.
          </Notice>
        )}
      </section>
      <section aria-label="Button props contract">
        <h2>Shared Button props</h2>
        <div className="controls">
          <Button onPress={activate}>Press action</Button>
          <ActionButton onPress={activate}>Alias action</ActionButton>
          <Button isPending onPress={activate}>
            Pending action
          </Button>
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root') as HTMLElement).render(<Fixture />);

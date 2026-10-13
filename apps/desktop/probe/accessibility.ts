type Story = { id: string; type: string; title: string; tags?: string[] };
type Violation = { id: string; impact: string | null; nodes: unknown[] };
type AxeWindow = Window & {
  axe: {
    version: string;
    run: (document: Document, options: unknown) => Promise<{ violations: Violation[] }>;
  };
};

async function probe() {
  const reporter = new URLSearchParams(location.search).get('reporter');
  if (!reporter || new URL(reporter).hostname !== '127.0.0.1') throw new Error('accessibility probe needs a loopback reporter');
  const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  const output = document.getElementById('out');
  const frame = document.createElement('iframe');
  frame.title = 'Scoped catalog accessibility probe';
  frame.style.cssText = 'width:1280px;height:800px;border:0';
  document.body.append(frame);
  const report: {
    ok: boolean;
    probe: string;
    scope: string;
    userAgent: string;
    checked: number;
    expected: number;
    violations: unknown[];
    error?: string;
  } = {
    ok: false,
    probe: 'rice-ui-embedded-a11y',
    scope: 'Aria primitives and platform docs, 1280x800, three themes and two modes; no keyboard or screen-reader qualification',
    userAgent: navigator.userAgent,
    checked: 0,
    expected: 0,
    violations: [],
  };

  try {
    const index = (await (await fetch('index.json')).json()) as {
      entries: Record<string, Story>;
    };
    const source = await (await fetch('probe-axe.min.js')).text();
    const stories = Object.values(index.entries).filter(
      (story) => story.type === 'story' && !story.tags?.includes('negative') && (story.title.startsWith('Aria/') || story.title.startsWith('Docs/Platform')),
    );
    if (stories.length < 12) throw new Error('missing scoped catalog stories');
    report.expected = stories.length * 6;
    for (const theme of ['observatory', 'atelier', 'terminal']) {
      for (const mode of ['dark', 'light']) {
        for (const story of stories) {
          frame.src = `iframe.html?id=${encodeURIComponent(story.id)}&viewMode=story&globals=theme:${theme};mode:${mode}`;
          let ready = false;
          for (let attempt = 0; attempt < 100; attempt++) {
            const doc = frame.contentDocument;
            if (
              doc?.body.classList.contains('sb-show-main') &&
              doc.documentElement.dataset.theme === theme &&
              doc.documentElement.dataset.mode === mode &&
              doc.readyState === 'complete' &&
              doc.location.href.includes(`id=${story.id}`)
            ) {
              ready = true;
              break;
            }
            await wait(100);
          }
          if (!ready || !frame.contentDocument || !frame.contentWindow) throw new Error(`${story.id}: story not ready`);
          const doc = frame.contentDocument;
          const script = doc.createElement('script');
          script.textContent = source;
          doc.head.append(script);
          const window = frame.contentWindow as AxeWindow;
          if (window.axe.version !== '4.14.0') throw new Error('wrong rendered axe version');
          // These component story frames are not assembled product pages; the product fixture checks all landmark rules.
          const options = {
            rules: Object.fromEntries(['landmark-one-main', 'page-has-heading-one', 'region'].map((id) => [id, { enabled: false }])),
          };
          let result: { violations: Violation[] };
          try {
            result = await window.axe.run(doc, options);
          } catch (error) {
            if (!String(error).includes('Axe is already running')) throw error;
            await wait(500);
            result = await window.axe.run(doc, options);
          }
          report.checked++;
          report.violations.push(
            ...result.violations.map((violation) => ({
              story: story.id,
              theme,
              mode,
              id: violation.id,
              impact: violation.impact,
              nodes: violation.nodes.length,
            })),
          );
          if (output) output.textContent = `${report.checked}/${report.expected} renders; ${report.violations.length} violations`;
        }
      }
    }
    report.ok = report.checked === report.expected && report.violations.length === 0;
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
  }
  if (output) output.textContent = JSON.stringify(report, null, 2);
  await fetch(`${reporter}/report`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(report),
  });
}
void probe();

// gen-catalog.mjs: writes .maestro/catalog.yaml from catalog/meta.json (ticket rice-ui-v1/11). The flow launches the app
// built with EXPO_PUBLIC_RICE_SCREEN=catalog and visits every component and case in every theme and mode, asserting the
// header texts, the case texts and the accessibility labels. Run: node apps/native-playground/.maestro/gen-catalog.mjs
// `catalog/catalog.test.tsx` fails when the committed flow is stale.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const ALL = JSON.parse(readFileSync(join(here, '../catalog/meta.json'), 'utf8'));
// Components that are taller than the first screen under the pickers have their own screen (catalog/screens.json) and their own
// flow (.maestro/viewers.yaml). The picker list and selected case can also require scrolling on a phone.
const OWN_SCREEN = new Set(Object.values(JSON.parse(readFileSync(join(here, '../catalog/screens.json'), 'utf8'))).flat());
const META = Object.fromEntries(Object.entries(ALL).filter(([name]) => !OWN_SCREEN.has(name)));
// The theme button cycles observatory > atelier > terminal, the mode button dark > light. Visit order keeps the taps few.
const COMBOS = [
  { theme: 'observatory', mode: 'dark', tap: [] },
  { theme: 'observatory', mode: 'light', tap: ['Mode'] },
  { theme: 'atelier', mode: 'light', tap: ['Theme'] },
  { theme: 'atelier', mode: 'dark', tap: ['Mode'] },
  { theme: 'terminal', mode: 'dark', tap: ['Theme'] },
  { theme: 'terminal', mode: 'light', tap: ['Mode'] },
];
const VISUAL = ['Button', 'DataTable', 'Dialog', 'LineChart'];
const q = (s) => JSON.stringify(s);
const rx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const out = ['appId: com.moabualruz.riceuiplayground', '---', '- launchApp:', '    clearState: true', '- assertVisible: "Rice UI native catalog"'];
const scrollTo = (selector, direction) => out.push('- scrollUntilVisible:', `    element: ${q(selector)}`, `    direction: ${direction}`, '    timeout: 20000');
for (const { theme, mode, tap } of COMBOS) {
  scrollTo('Rice UI native catalog', 'UP');
  for (const t of tap) out.push(`- tapOn: ${q(`${t}: .*`)}`);
  out.push(`- assertVisible: ${q(`Theme: ${theme}`)}`, `- assertVisible: ${q(`Mode: ${mode}`)}`);
  for (const [component, cases] of Object.entries(META)) {
    scrollTo('Rice UI native catalog', 'UP');
    const picker = component === 'Button' ? 'Button component' : component;
    scrollTo(`^${picker}$`, 'DOWN');
    out.push(`- tapOn: ${q(`^${picker}$`)}`);
    for (const [index, [name, meta]] of Object.entries(cases).entries()) {
      // Selecting a component selects its first case (the Dialog case opens at once and covers the pickers).
      if (index > 0) {
        scrollTo(`case ${name}`, 'UP');
        out.push(`- tapOn: ${q(`case ${name}`)}`);
      }
      // A dialog covers the page and hides the header texts from the accessibility tree, so its checks run first and the
      // header texts after it is closed.
      const header = () => {
        for (const selector of [`Component: ${component}`, `Case: ${name}`]) {
          scrollTo(selector, 'DOWN');
          out.push(`- assertVisible: ${q(selector)}`);
        }
      };
      if (component !== 'Dialog') {
        header();
      }
      // ConfigForm has its own scroll view: read its first field before scrolling to the pending changes below it.
      const expected = component === 'ConfigForm' ? [meta.expect.at(-1), ...meta.expect.slice(0, -1)] : (meta.expect ?? []);
      for (const selector of [...expected.map((text) => `(?i).*${rx(text)}.*`), ...(meta.labels ?? []).map((label) => `.*${rx(label)}.*`)]) {
        if (component !== 'Dialog') {
          scrollTo(`Component: ${component}`, 'UP');
          scrollTo(selector, 'DOWN');
        }
        out.push(`- assertVisible: ${q(selector)}`);
      }
      const key = mode === 'dark' && VISUAL.includes(component) && Object.keys(cases)[0] === name;
      out.push(`- takeScreenshot: ${key ? `key-${theme}-${component}` : `all-${theme}-${mode}-${component}-${name}`}`);
      if (component === 'Dialog') {
        out.push('- tapOn: "Cancel"', `- assertNotVisible: ${q(meta.expect[0])}`);
        header();
      }
    }
  }
}
writeFileSync(process.env.CATALOG_OUT ?? join(here, 'catalog.yaml'), `${out.join('\n')}\n`);
console.log(`catalog.yaml: ${out.length} lines, ${COMBOS.length} theme and mode combinations, ${Object.values(META).reduce((n, c) => n + Object.keys(c).length, 0)} cases each`);

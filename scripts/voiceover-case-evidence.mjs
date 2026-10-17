import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export function collectVoiceOverCases(log) {
  const cases = new Map();
  const key = (event) => JSON.stringify([event.scene, event.component, event.case]);
  for (const line of log.split('\n')) {
    const match = line.match(/^VOICEOVER-(TARGET|SPOKEN|CASE-RESULT) (\{.*\})\r?$/);
    if (!match) continue;
    const event = JSON.parse(match[2]);
    if (!['scene', 'component', 'case'].every((field) => typeof event[field] === 'string' && event[field].length > 0)) throw new Error('Invalid native case identity');
    const id = key(event);
    if (!cases.has(id)) cases.set(id, { scene: event.scene, component: event.component, case: event.case, nativeNames: [], utterances: [], result: null });
    const item = cases.get(id);
    if (match[1] === 'TARGET') {
      if (typeof event.nativeLabel !== 'string' || !event.nativeLabel.length) throw new Error('Missing complete native name');
      item.nativeNames.push(event.nativeLabel);
    } else if (match[1] === 'SPOKEN') {
      if (event.schema !== 'rice-ui/voiceover-spoken-output/v1' || event.channel !== 'XCUIVoiceOverService.Output.utterance')
        throw new Error('Unsupported native spoken-output channel');
      if (typeof event.utterance !== 'string') throw new Error('Invalid spoken output');
      item.utterances.push(event.utterance);
    } else {
      if (item.result) throw new Error('Duplicate native case result');
      item.result = event;
    }
  }
  return [...cases.values()].map(({ utterances, result, ...item }) => {
    const missingNames = item.nativeNames.filter((name) => !utterances.some((utterance) => utterance.toLocaleLowerCase('en-US').includes(name.toLocaleLowerCase('en-US'))));
    const summaryConsistent =
      result !== null &&
      JSON.stringify(result.nativeNames) === JSON.stringify(item.nativeNames) &&
      JSON.stringify(result.missingNames) === JSON.stringify(missingNames) &&
      result.namesComplete === (missingNames.length === 0);
    return {
      ...item,
      utteranceCount: utterances.length,
      outputDiagnostics: {
        longestUtteranceLength: Math.max(0, ...utterances.map((utterance) => utterance.length)),
        missingNamePrefixes: missingNames.map((name) => {
          const prefixes = utterances.filter(
            (utterance) => utterance.length > 0 && name.toLocaleLowerCase('en-US').startsWith(utterance.toLocaleLowerCase('en-US')) && utterance.length < name.length,
          );
          return { nativeName: name, longestSpokenPrefix: prefixes.sort((a, b) => b.length - a.length)[0] ?? null };
        }),
      },
      missingNames,
      summaryConsistent,
      namesComplete: item.nativeNames.length > 0 && summaryConsistent && missingNames.length === 0,
    };
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 3) throw new Error('Usage: node scripts/voiceover-case-evidence.mjs native.log');
  const log = readFileSync(process.argv[2]);
  console.log(
    JSON.stringify(
      {
        schema: 'rice-ui/voiceover-case-evidence/v1',
        logSHA256: createHash('sha256').update(log).digest('hex'),
        scope: 'Complete native names only. Native test result, role/state assertions, settings restoration and process cleanup require separate evidence.',
        cases: collectVoiceOverCases(log.toString('utf8')),
      },
      null,
      2,
    ),
  );
}

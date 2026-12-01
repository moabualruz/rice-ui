import { createGetKcContextMock } from 'keycloakify/login/KcContext';
import type { KcContextExtension } from '../login/KcContext';

// Keycloakify's own page mocks, with the theme extension, for the adapter and page tests.
export const { getKcContextMock } = createGetKcContextMock({
  kcContextExtension: { themeName: 'rice', properties: {} } satisfies KcContextExtension,
  kcContextExtensionPerPage: {},
});

/** A message lookup that returns the key, or the key with its arguments, so tests read which message was asked for. */
export const keys = {
  msgStr: (key: string, ...args: (string | undefined)[]) => (args.length ? `${key}(${args.join(',')})` : key),
  advancedMsgStr: (key: string, ...args: (string | undefined)[]) => (args.length ? `${key}(${args.join(',')})` : key),
} as never;

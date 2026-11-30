import type { ReactNode } from 'react';
import type { AuthAction, AuthFormTarget, AuthTone } from './authTypes.js';

// The AuthNotice contract: a page of plain text with actions. Keycloak info, error, terms, verify email, logout confirm,
// page expired, identity provider link confirm and email, delete credential and account confirm, OAuth grant, x509 info
// and the WebAuthn prompts; in an app, the sign-in result and the redirect notice. Web
// (packages/web/src/auth/AuthNotice.tsx) and native (packages/native/src/auth/AuthNotice.tsx). Every string is shown
// as text (core `keycloakText` first for a realm message); nothing renders as markup.

export type AuthNoticeProps = AuthFormTarget & {
  tone?: AuthTone;
  /** Paragraphs of plain text; a line break inside one is kept. */
  paragraphs: string[];
  /** A list under the paragraphs (the required actions, the requested scopes). */
  items?: string[];
  /** Links, in-app actions or named submit buttons; the first primary one is the main action. */
  actions?: AuthAction[];
  /** Extra content between the text and the actions (the WebAuthn credential list). */
  children?: ReactNode;
  testID?: string;
};

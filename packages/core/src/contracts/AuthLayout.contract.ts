import type { ReactNode } from 'react';
import type { AuthAction, AuthMessage } from './authTypes.js';

// The AuthLayout contract: the frame of every authentication screen, taken by the web
// (packages/web/src/auth/AuthLayout.tsx) and native (packages/native/src/auth/AuthLayout.tsx) renderers.
// A landmark region with the realm name, the page heading (focused on mount, web), an optional message as a live
// region, a header slot (the LocaleSwitcher), the content and a footer slot (the register prompt).

export type AuthLayoutLabels = {
  /** Shown when Keycloak already knows who is signing in; {username} is the attempted username. */
  signingInAs: string;
};

export const defaultAuthLayoutLabels: AuthLayoutLabels = { signingInAs: 'Signing in as {username}' };

export type AuthLayoutProps = {
  /** The page heading. */
  title: string;
  /** The realm or product name shown above the heading, plain text. */
  realmName?: string;
  /** A live page message. Clear it on edit and show progress before repeating a result. Errors use the alert role. */
  message?: AuthMessage;
  /** The attempted username with its restart action (Keycloak `auth.showUsername` and `url.loginRestartFlowUrl`). */
  attemptedUsername?: { username: string; restart: AuthAction };
  /** Slot above the heading, normally the LocaleSwitcher. */
  header?: ReactNode;
  children: ReactNode;
  /** Slot under the content, normally the register prompt or a back link. */
  footer?: ReactNode;
  labels?: Partial<AuthLayoutLabels>;
  testID?: string;
};

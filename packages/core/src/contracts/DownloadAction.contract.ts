import type { ExportInfo } from '../listStates.js';

// The DownloadAction contract: the one props type the web (packages/web/src/data/states.tsx) and native
// (packages/native/src/data/states.tsx) renderers both take, and its English copy defaults (docs/STANDARD.md).

export type DownloadLabels = { preparing: string; failed: string };
export const defaultDownloadLabels: DownloadLabels = { preparing: 'Preparing', failed: 'The export failed' };

export type DownloadActionProps = {
  /** The action's name, for example "Download audit export". */
  children: string;
  info?: ExportInfo;
  /** A link to a file the product already has: an anchor with the download attribute on web, opened by the platform on native. */
  href?: string;
  /** Web only: the download file name of an `href` link. Ignored on native. */
  filename?: string;
  /** Produces the file on demand (on native, for example, through the platform share sheet); the action is pending while it runs. */
  onDownload?: () => void;
  state?: 'idle' | 'preparing' | 'failed';
  labels?: Partial<DownloadLabels>;
};

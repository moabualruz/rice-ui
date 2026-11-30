import type { ApiError, ErrorLabels } from '../listStates.js';

// The ErrorState contract: the one props type the web (packages/web/src/data/states.tsx) and native
// (packages/native/src/data/states.tsx) renderers both take (docs/STANDARD.md). The English error words are
// defaultErrorLabels in @moabualruz/rice-ui-core/data.

export type ErrorStateProps = {
  error: ApiError;
  /** Retries the request. Shown unless the API said retrying will not help. */
  onRetry?: () => void;
  retryLabel?: string;
  labels?: Partial<ErrorLabels>;
};

import type { Coverage, CoverageLabels } from '../listStates.js';

// The PartialBanner contract: the one props type the web (packages/web/src/data/states.tsx) and native
// (packages/native/src/data/states.tsx) renderers both take, and its English copy default (docs/STANDARD.md).

export type PartialLabels = { title: string };
export const defaultPartialLabels: PartialLabels = { title: 'Partial results' };

export type PartialBannerProps = {
  coverage: Coverage;
  labels?: Partial<PartialLabels & CoverageLabels>;
};

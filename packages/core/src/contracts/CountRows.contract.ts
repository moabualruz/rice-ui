// The count itself is always shown, written in the locale of the I18nProvider. There is no format prop on purpose: it could
// put a percent in the place of the count.
export type CountRowsProps = {
  /** Caller order and localized labels are preserved. Counts must be nonnegative safe integers. */
  rows: readonly { readonly label: string; readonly count: number }[];
};

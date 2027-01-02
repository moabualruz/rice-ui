export type CountRowsProps = {
  /** Caller order and localized labels are preserved. Counts must be nonnegative safe integers. */
  rows: readonly { readonly label: string; readonly count: number }[];
  /** Format the original count, not a fraction. Defaults to its decimal string. */
  format?: (count: number) => string;
};

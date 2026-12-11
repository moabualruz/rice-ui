import type { Density } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import type { ReactNode } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { Checkbox, CheckboxGroup } from '../forms/Checkbox';
import { SearchField } from '../forms/SearchField';
import { Popover } from '../overlays/Popover';
import { IconGlyph } from '../ui/Icon';
import { Seg } from '../ui/kit';

// FilterBar is the toolbar above a table or a list: a search field, the product's own filter controls, which columns
// show, the row density and a Clear action. It owns no data: the product keeps the values (a ViewState from
// @moabualruz/rice-ui-core/data, which serializes and restores them) and passes them in. The region is a search landmark.

const s = stylex.create({
  bar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: t.sp5,
    paddingBlock: t.sp4,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
  },
  grow: { flex: '1 1 16rem', minWidth: 0 },
});

export type FilterBarLabels = {
  search: string;
  columns: string;
  columnsPanel: string;
  density: string;
  comfortable: string;
  compact: string;
  clear: string;
};
export const defaultFilterBarLabels: FilterBarLabels = {
  search: 'Search',
  columns: 'Columns',
  columnsPanel: 'Visible columns',
  density: 'Row density',
  comfortable: 'Comfortable',
  compact: 'Compact',
  clear: 'Clear filters',
};

export type FilterBarProps = {
  /** Names the search landmark, for example "Filter runs". */
  'aria-label': string;
  search: string;
  onSearchChange: (value: string) => void;
  placeholder?: string;
  /** The product's own filter controls (selects, segmented filters). */
  children?: ReactNode;
  columns?: { id: string; label: string }[];
  hiddenColumns?: string[];
  onHiddenColumnsChange?: (hidden: string[]) => void;
  density?: Density;
  onDensityChange?: (density: Density) => void;
  /** True when any filter or search is set; the Clear action shows then. */
  hasFilters?: boolean;
  onClear?: () => void;
  labels?: Partial<FilterBarLabels>;
};

export function FilterBar({
  search,
  onSearchChange,
  placeholder,
  children,
  columns,
  hiddenColumns = [],
  onHiddenColumnsChange,
  density,
  onDensityChange,
  hasFilters,
  onClear,
  labels,
  ...rest
}: FilterBarProps) {
  const l = { ...defaultFilterBarLabels, ...labels };
  const visible = (columns ?? []).map((c) => c.id).filter((id) => !hiddenColumns.includes(id));
  return (
    <search aria-label={rest['aria-label']} {...stylex.props(s.bar)}>
      <div {...stylex.props(s.grow)}>
        <SearchField label={l.search} value={search} onChange={onSearchChange} placeholder={placeholder} />
      </div>
      {children}
      {columns && onHiddenColumnsChange ? (
        <Popover
          trigger={
            <ActionButton>
              <IconGlyph name="align" size={14} />
              <span>{l.columns}</span>
              <IconGlyph name="chevron-down" size={14} />
            </ActionButton>
          }
          aria-label={l.columnsPanel}
        >
          <CheckboxGroup
            label={l.columnsPanel}
            value={visible}
            onChange={(shown) => {
              // At least one column stays visible: the last checked box cannot be unchecked.
              if (shown.length > 0) onHiddenColumnsChange(columns.map((c) => c.id).filter((id) => !shown.includes(id)));
            }}
          >
            {columns.map((c) => (
              <Checkbox key={c.id} value={c.id}>
                {c.label}
              </Checkbox>
            ))}
          </CheckboxGroup>
        </Popover>
      ) : null}
      {density && onDensityChange ? (
        <Seg
          label={l.density}
          value={density}
          onChange={onDensityChange}
          options={[
            { value: 'comfortable', label: l.comfortable },
            { value: 'compact', label: l.compact },
          ]}
        />
      ) : null}
      {hasFilters && onClear ? (
        <ActionButton variant="ghost" onPress={onClear}>
          <IconGlyph name="i-x" size={14} />
          {l.clear}
        </ActionButton>
      ) : null}
    </search>
  );
}

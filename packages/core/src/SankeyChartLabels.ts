export type SankeyChartLabels = {
  data: string;
  nodes: string;
  links: string;
  empty: string;
  clearSelection: string;
  link: string;
};

export const defaultSankeyChartLabels: SankeyChartLabels = {
  data: 'View flow data',
  nodes: 'Nodes',
  links: 'Connections',
  empty: 'No flow data',
  clearSelection: 'Clear selection',
  link: '{source} to {target}: {value}',
};

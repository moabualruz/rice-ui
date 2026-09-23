import * as stylex from '@stylexjs/stylex';
import uPlot from 'uplot';
import 'uplot/dist/uPlot.min.css';
import { useEffect, useRef, useState } from 'react';

import { color, space, font, text } from '../tokens/tokens.stylex';
import { getMetricsRange, MetricsNotConfigured, type VMMatrix } from '../lib/api';

// Fleet renders native uPlot charts (ADR-0011: no Grafana on the default path) over the VictoriaMetrics
// range-query API. promToSeries maps VM's matrix response to uPlot AlignedData; the live query wiring
// is injected via `load` so this is tested without a running VictoriaMetrics.

export type { VMMatrix };

// AlignedData is uPlot's [xs, ...ySeries] tuple plus the human labels for each y series.
export type FleetData = { aligned: uPlot.AlignedData; labels: string[] };

// promToSeries maps a VM matrix response to uPlot AlignedData. The first series' timestamps become the
// shared x-axis (range queries share a step, so series align); each series contributes one y row. A
// series label prefers `instance`, else __name__, else the stringified metric.
export function promToSeries(vm: VMMatrix): FleetData {
  const result = vm.data?.result ?? [];
  if (result.length === 0) return { aligned: [[]], labels: [] };
  const xs = result[0].values.map(([t]) => t);
  const ys = result.map((s) => s.values.map(([, v]) => Number(v)));
  const labels = result.map(
    (s) => s.metric.instance ?? s.metric.__name__ ?? JSON.stringify(s.metric),
  );
  return { aligned: [xs, ...ys], labels };
}

const s = stylex.create({
  chart: { borderWidth: '1px', borderStyle: 'solid', borderColor: color.line, padding: space.s2 },
  msg: { color: color.muted, fontFamily: font.sans, fontSize: text.bodySmSize, paddingBlock: space.s3 },
});

export function Fleet({ load = getMetricsRange }: { load?: () => Promise<VMMatrix> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<FleetData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [unconfigured, setUnconfigured] = useState(false);

  useEffect(() => {
    setData(null);
    setError(null);
    setUnconfigured(false);
    load()
      .then((vm) => setData(promToSeries(vm)))
      .catch((e) => (e instanceof MetricsNotConfigured ? setUnconfigured(true) : setError(String(e))));
  }, [load]);

  useEffect(() => {
    if (!data || !ref.current) return;
    // uPlot draws on a canvas, which cannot read CSS variables, so the series colours are the theme
    // tokens resolved at draw time (DESIGN.md: no hex colours in charts).
    // ponytail: resolved once per draw; a theme switch recolours on the next redraw, not instantly.
    const style = getComputedStyle(ref.current);
    const token = (v: string) => style.getPropertyValue(v.replace(/^var\((.*)\)$/, '$1')).trim();
    const series: uPlot.Series[] = [{}, ...data.labels.map((label, i) => ({
      label,
      stroke: token(i % 2 === 0 ? color.accent : color.warn),
    }))];
    let plot: uPlot | undefined;
    try {
      plot = new uPlot(
        { width: 640, height: 260, series, scales: { x: { time: true } } },
        data.aligned,
        ref.current,
      );
    } catch {
      // jsdom has no real canvas; the mapper is what carries the data. Live browsers render fine.
    }
    return () => plot?.destroy();
  }, [data]);

  if (unconfigured)
    return (
      <p {...stylex.props(s.msg)}>
        No metrics backend configured. Set RICE_VM_URL to a VictoriaMetrics URL to chart fleet metrics; the
        fleet strip below works without it.
      </p>
    );
  if (error) return <p role="alert">{error}</p>;
  if (data === null) return <p {...stylex.props(s.msg)}>Loading...</p>;
  if (data.labels.length === 0) return <p {...stylex.props(s.msg)}>No fleet metrics.</p>;
  return <div {...stylex.props(s.chart)} data-testid="fleet-chart" ref={ref} />;
}

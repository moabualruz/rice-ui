import { Button, useTheme } from '@moabualruz/rice-ui-native';
import { Canvas, Path, Skia } from '@shopify/react-native-skia';
import { useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import Svg, { Polyline } from 'react-native-svg';

// The chart bench of ticket rice-ui-v1/20 (decision C-6), selected with EXPO_PUBLIC_RICE_SCREEN=skia: a 5,000 point line chart
// drawn with react-native-svg and with @shopify/react-native-skia, the same data and the same redraw. A run mounts the chart,
// then redraws it for 240 frames with the data shifted by three points each frame, and reports the time to the first frame
// after mounting and the animation frame intervals seen by the JavaScript thread (requestAnimationFrame). The device side
// (UI thread frame stats on Android, process memory) is read from outside by apps/native-playground/bench/skia-vs-svg.sh.
const DEFAULT_N = 5000;
const W = 340;
const H = 180;
const FRAMES = 240;

const value = (i: number, phase: number) => 50 + Math.sin((i + phase) / 40) * 40 + Math.sin((i + phase) / 7) * 6;

function SvgLine({ phase, color, n: N }: { phase: number; color: string; n: number }) {
  const points = useMemo(() => {
    let s = '';
    for (let i = 0; i < N; i++) s += `${((i / (N - 1)) * W).toFixed(1)},${(H - (value(i, phase) / 100) * H).toFixed(1)} `;
    return s;
  }, [phase, N]);
  return (
    <Svg width={W} height={H}>
      <Polyline points={points} fill="none" stroke={color} strokeWidth={1.5} />
    </Svg>
  );
}

function SkiaLine({ phase, color, n: N }: { phase: number; color: string; n: number }) {
  const path = useMemo(() => {
    const p = Skia.Path.Make();
    for (let i = 0; i < N; i++) {
      const x = (i / (N - 1)) * W;
      const y = H - (value(i, phase) / 100) * H;
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    return p;
  }, [phase, N]);
  return (
    <Canvas style={{ width: W, height: H }}>
      <Path path={path} style="stroke" strokeWidth={1.5} color={color} />
    </Canvas>
  );
}

type Impl = 'svg' | 'skia';

export function ChartBenchScreen() {
  const t = useTheme();
  const [impl, setImpl] = useState<Impl | null>(null);
  const [phase, setPhase] = useState(0);
  const [n, setN] = useState(DEFAULT_N);
  const [result, setResult] = useState('Result: none yet');
  const running = useRef(false);

  const run = (which: Impl) => {
    if (running.current) return;
    running.current = true;
    setResult('Result: running');
    const started = performance.now();
    setPhase(0);
    setImpl(which);
    const deltas: number[] = [];
    let init = 0;
    let last = 0;
    let n = 0;
    const tick = (now: number) => {
      if (n === 0) {
        init = now - started;
        last = now;
      } else deltas.push(now - last);
      last = now;
      n += 1;
      if (n <= FRAMES) {
        setPhase(n * 3);
        requestAnimationFrame(tick);
        return;
      }
      const sorted = [...deltas].sort((a, b) => a - b);
      const pick = (q: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))] ?? 0;
      const text = `Result: ${which} points ${n} init ${init.toFixed(0)} ms frames ${deltas.length} median ${pick(0.5).toFixed(1)} ms p95 ${pick(0.95).toFixed(1)} ms max ${(sorted[sorted.length - 1] ?? 0).toFixed(1)} ms over 33 ms ${deltas.filter((d) => d > 33.4).length}`;
      console.log(`RICEBENCH ${text}`);
      setResult(text);
      running.current = false;
    };
    requestAnimationFrame(tick);
  };

  return (
    <View style={{ flex: 1, backgroundColor: t.bg, padding: t.sp6, paddingTop: 64, gap: t.sp5 }}>
      <Text role="heading" style={{ color: t.fg, fontSize: t.fs5, fontWeight: '700' }}>
        Rice UI chart bench
      </Text>
      <View style={{ flexDirection: 'row', gap: t.sp4 }}>
        <Button onPress={() => run('svg')}>Run svg</Button>
        <Button onPress={() => run('skia')}>Run skia</Button>
      </View>
      <View style={{ flexDirection: 'row', gap: t.sp4 }}>
        <Button variant="ghost" onPress={() => setN(5000)}>
          Use 5000 points
        </Button>
        <Button variant="ghost" onPress={() => setN(50000)}>
          Use 50000 points
        </Button>
      </View>
      <Text testID="bench-result" style={{ color: t.fg }}>
        {result}
      </Text>
      {impl === 'svg' ? <SvgLine phase={phase} color={t.accent} n={n} /> : null}
      {impl === 'skia' ? <SkiaLine phase={phase} color={t.accent} n={n} /> : null}
    </View>
  );
}

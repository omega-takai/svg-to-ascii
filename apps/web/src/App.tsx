import { useMemo, useState } from 'preact/hooks';
import type { CharsetPreset } from 'svg-line-ascii';
import styles from './App.module.css';
import { DiagnosticsPanel } from './components/DiagnosticsPanel';
import { OptionsPanel } from './components/OptionsPanel';
import { OutputPanel } from './components/OutputPanel';
import { SamplePicker } from './components/SamplePicker';
import { SvgInput } from './components/SvgInput';
import { SvgPreview } from './components/SvgPreview';
import { convertSvg } from './lib/convert';
import { useDebouncedValue } from './lib/useDebouncedValue';
import { SVG_SAMPLES } from './samples';

export function App() {
  const initialSample = SVG_SAMPLES[0];
  const [svgInput, setSvgInput] = useState(initialSample.svg);
  const [activeSampleId, setActiveSampleId] = useState<string | null>(initialSample.id);
  const [immediateSeq, setImmediateSeq] = useState(0);

  const [width, setWidth] = useState(40);
  const [aspectRatio, setAspectRatio] = useState(0.5);
  const [charset, setCharset] = useState<CharsetPreset>('ascii');
  const [strict, setStrict] = useState(false);

  const debouncedSvg = useDebouncedValue(svgInput, 250, immediateSeq);

  const outcome = useMemo(
    () => convertSvg(debouncedSvg, { width, aspectRatio, charset, strict }),
    [debouncedSvg, width, aspectRatio, charset, strict],
  );

  const handleSampleSelect = (id: string, svg: string) => {
    setActiveSampleId(id);
    setSvgInput(svg);
    setImmediateSeq((n) => n + 1);
  };

  const handleImmediateLoad = (svg: string) => {
    setActiveSampleId(null);
    setSvgInput(svg);
    setImmediateSeq((n) => n + 1);
  };

  const handleTextChange = (svg: string) => {
    setActiveSampleId(null);
    setSvgInput(svg);
  };

  return (
    <div class={styles.page}>
      <header class={styles.header}>
        <h1 class={styles.h1}>SVG → アスキーアート プレイグラウンド</h1>
        <p class={styles.subtitle}>
          完全ゼロ依存・ベクター直接解析ライブラリ <code>svg-line-ascii</code> のブラウザデモ（ラスタライズなし・すべて端末内で処理）
        </p>
      </header>

      <main class={styles.layout}>
        <div class={styles.pane}>
          <SamplePicker activeSampleId={activeSampleId} onSelect={handleSampleSelect} />
          <SvgInput
            value={svgInput}
            onTextChange={handleTextChange}
            onImmediateLoad={handleImmediateLoad}
          />
          <SvgPreview svg={debouncedSvg} />
        </div>

        <div class={styles.pane}>
          <OptionsPanel
            width={width}
            aspectRatio={aspectRatio}
            charset={charset}
            strict={strict}
            onWidthChange={setWidth}
            onAspectRatioChange={setAspectRatio}
            onCharsetChange={setCharset}
            onStrictChange={setStrict}
          />
          <DiagnosticsPanel
            status={outcome.status}
            diagnostics={outcome.diagnostics}
            errorMessage={outcome.errorMessage}
            onDisableStrict={() => setStrict(false)}
          />
          <OutputPanel
            status={outcome.status}
            output={outcome.output}
            width={outcome.width}
            height={outcome.height}
          />
        </div>
      </main>
    </div>
  );
}

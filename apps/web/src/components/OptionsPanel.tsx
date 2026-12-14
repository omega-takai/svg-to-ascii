import type { CharsetPreset } from 'svg-line-ascii';
import styles from './OptionsPanel.module.css';

const CHARSET_OPTIONS: readonly { value: CharsetPreset; label: string }[] = [
  { value: 'ascii', label: 'ASCII (+-|)' },
  { value: 'ascii-rich', label: 'ASCII Rich (~-_^\\)' },
  { value: 'box', label: 'Box (┌─┐)' },
  { value: 'rounded', label: 'Rounded (╭─╮)' },
  { value: 'box-heavy', label: 'Heavy (┏━┓)' },
  { value: 'box-double', label: 'Double (╔═╗)' },
];

interface OptionsPanelProps {
  width: number;
  aspectRatio: number;
  charset: CharsetPreset;
  strict: boolean;
  onWidthChange: (width: number) => void;
  onAspectRatioChange: (ratio: number) => void;
  onCharsetChange: (charset: CharsetPreset) => void;
  onStrictChange: (strict: boolean) => void;
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function clampRatio(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val * 100) / 100));
}

export function OptionsPanel({
  width,
  aspectRatio,
  charset,
  strict,
  onWidthChange,
  onAspectRatioChange,
  onCharsetChange,
  onStrictChange,
}: OptionsPanelProps) {
  return (
    <section class={styles.panel} aria-label="変換オプション">
      <div class={styles.grid}>
        <div class={styles.field}>
          <label class={styles.label} for="opt-width-num">
            幅（文字数）
          </label>
          <div class={styles.rangeRow}>
            <input
              id="opt-width-range"
              type="range"
              min={8}
              max={200}
              step={1}
              value={width}
              aria-label="幅スライダー"
              onInput={(e) =>
                onWidthChange(clampInt(Number((e.currentTarget as HTMLInputElement).value), 8, 200, 40))
              }
            />
            <input
              id="opt-width-num"
              type="number"
              class={styles.numInput}
              min={8}
              max={200}
              step={1}
              value={width}
              onChange={(e) =>
                onWidthChange(clampInt(Number((e.currentTarget as HTMLInputElement).value), 8, 200, 40))
              }
            />
          </div>
        </div>

        <div class={styles.field}>
          <label class={styles.label} for="opt-charset">
            文字セット
          </label>
          <select
            id="opt-charset"
            class={styles.select}
            value={charset}
            onChange={(e) =>
              onCharsetChange((e.currentTarget as HTMLSelectElement).value as CharsetPreset)
            }
          >
            {CHARSET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div class={styles.field}>
          <label class={styles.label} for="opt-aspect-num">
            文字縦横比（aspectRatio）
          </label>
          <div class={styles.rangeRow}>
            <input
              id="opt-aspect-range"
              type="range"
              min={0.3}
              max={1.0}
              step={0.05}
              value={aspectRatio}
              aria-label="文字縦横比スライダー"
              onInput={(e) =>
                onAspectRatioChange(
                  clampRatio(Number((e.currentTarget as HTMLInputElement).value), 0.3, 1.0, 0.5),
                )
              }
            />
            <input
              id="opt-aspect-num"
              type="number"
              class={styles.numInput}
              min={0.3}
              max={1.0}
              step={0.05}
              value={aspectRatio}
              onChange={(e) =>
                onAspectRatioChange(
                  clampRatio(Number((e.currentTarget as HTMLInputElement).value), 0.3, 1.0, 0.5),
                )
              }
            />
          </div>
          <p class={styles.hint}>文字セルの幅÷高さ。縦横の歪みを補正します</p>
        </div>

        <div class={styles.field}>
          <span class={styles.label}>strict モード</span>
          <label class={styles.toggleRow} for="opt-strict">
            <input
              id="opt-strict"
              type="checkbox"
              checked={strict}
              onChange={(e) => onStrictChange((e.currentTarget as HTMLInputElement).checked)}
            />
            <span>厳格モード（strict）</span>
          </label>
          <p class={styles.hint}>ON: 非対応要素があれば停止 / OFF: スキップして続行</p>
        </div>
      </div>
    </section>
  );
}

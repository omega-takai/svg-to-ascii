import { useEffect, useRef, useState } from 'preact/hooks';
import { copyToClipboard } from '../lib/clipboard';
import type { ConvertStatus } from '../lib/convert';
import styles from './OutputPanel.module.css';

interface OutputPanelProps {
  status: ConvertStatus;
  output: string;
  width: number;
  height: number;
}

export function OutputPanel({ status, output, width, height }: OutputPanelProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const handleCopy = async () => {
    if (!output) return;
    const ok = await copyToClipboard(output);
    if (!ok) return;
    setCopied(true);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setCopied(false);
    }, 1500);
  };

  return (
    <section class={styles.panel} aria-label="出力結果">
      <div class={styles.actionBar}>
        <div class={styles.meta}>
          <span class={styles.title}>アスキーアート出力</span>
          {width > 0 && height > 0 && (
            <span class={styles.dims}>
              {width} × {height}
            </span>
          )}
        </div>
        <button
          type="button"
          class={styles.copyBtn}
          disabled={!output}
          onClick={() => void handleCopy()}
        >
          {copied ? 'コピーしました' : 'コピー'}
        </button>
      </div>

      <p class={styles.note}>※ 貼り付け先でも等幅フォントが必要です（Unicode 罫線使用時は特に欧文等幅推奨）。</p>

      <div class={styles.outputWrap}>
        {status === 'strict-stopped' ? (
          <div class={styles.empty}>
            strict モードが ON のため変換を停止しました。上のボタンから strict を OFF にして部分変換を試せます。
          </div>
        ) : output.length === 0 ? (
          <div class={styles.empty}>変換結果がありません。</div>
        ) : (
          <pre class={styles.pre}>{output}</pre>
        )}
      </div>
    </section>
  );
}

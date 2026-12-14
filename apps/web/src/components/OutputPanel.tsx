import { useEffect, useRef, useState } from 'preact/hooks';
import { copyToClipboard } from '../lib/clipboard';
import type { ConvertStatus } from '../lib/convert';
import styles from './OutputPanel.module.css';

interface OutputCardProps {
  title: string;
  note: string;
  status: ConvertStatus;
  output: string;
  width: number;
  height: number;
  variant: 'mono' | 'proportional';
}

function OutputCard({
  title,
  note,
  status,
  output,
  width,
  height,
  variant,
}: OutputCardProps) {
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
    <div class={styles.card}>
      <div class={styles.actionBar}>
        <div class={styles.meta}>
          <span class={styles.title}>{title}</span>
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

      <p class={styles.note}>{note}</p>

      <div class={styles.outputWrap}>
        {status === 'strict-stopped' ? (
          <div class={styles.empty}>
            strict モードが ON のため変換を停止しました。上のボタンから strict を OFF にして部分変換を試せます。
          </div>
        ) : output.length === 0 ? (
          <div class={styles.empty}>変換結果がありません。</div>
        ) : (
          <pre class={variant === 'mono' ? styles.preMono : styles.preProportional}>{output}</pre>
        )}
      </div>
    </div>
  );
}

interface OutputPanelProps {
  status: ConvertStatus;
  output: string;
  width: number;
  height: number;
  snsOutput: string;
  snsWidth: number;
  snsHeight: number;
}

export function OutputPanel({
  status,
  output,
  width,
  height,
  snsOutput,
  snsWidth,
  snsHeight,
}: OutputPanelProps) {
  return (
    <section class={styles.panel} aria-label="出力結果">
      <OutputCard
        title="等幅フォント向け（GitHub・ターミナル・コード）"
        note="※ 貼り付け先でも等幅フォントが必要です。"
        status={status}
        output={output}
        width={width}
        height={height}
        variant="mono"
      />
      <OutputCard
        title="通常環境向け（X / Twitter・掲示板・SNS）"
        note="※ 点字空白（U+2800）と縦横比補正済み。スマホ X では幅 20〜30 文字が折り返さず見やすくなります。"
        status={status}
        output={snsOutput}
        width={snsWidth}
        height={snsHeight}
        variant="proportional"
      />
    </section>
  );
}

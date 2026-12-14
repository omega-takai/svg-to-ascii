import { useEffect, useRef, useState } from 'preact/hooks';
import { DEFAULT_LIMITS } from 'svg-line-ascii';
import styles from './SvgPreview.module.css';

interface SvgPreviewProps {
  svg: string;
}

export function SvgPreview({ svg }: SvgPreviewProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const activeUrlRef = useRef<string | null>(null);

  const tooLarge = svg.length > DEFAULT_LIMITS.maxInputLength;
  const empty = svg.trim().length === 0;

  const revokeCurrent = () => {
    if (activeUrlRef.current) {
      URL.revokeObjectURL(activeUrlRef.current);
      activeUrlRef.current = null;
    }
  };

  useEffect(() => {
    setLoadError(false);
    revokeCurrent();

    if (empty || tooLarge) {
      setBlobUrl(null);
      return;
    }

    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    activeUrlRef.current = url;
    setBlobUrl(url);

    return () => {
      revokeCurrent();
    };
  }, [svg, empty, tooLarge]);

  return (
    <details class={styles.details} open>
      <summary class={styles.summary}>入力 SVG プレビュー（&lt;img&gt; サンドボックス表示）</summary>
      <div class={styles.body}>
        {tooLarge ? (
          <p class={styles.placeholder}>入力サイズ上限を超えているためプレビューを停止しました。</p>
        ) : empty ? (
          <p class={styles.placeholder}>SVG を入力するとプレビューが表示されます。</p>
        ) : loadError ? (
          <p class={styles.error}>プレビューを表示できません</p>
        ) : blobUrl ? (
          <img
            class={styles.img}
            src={blobUrl}
            alt="入力 SVG プレビュー"
            onLoad={() => revokeCurrent()}
            onError={() => {
              revokeCurrent();
              setLoadError(true);
            }}
          />
        ) : null}
      </div>
    </details>
  );
}

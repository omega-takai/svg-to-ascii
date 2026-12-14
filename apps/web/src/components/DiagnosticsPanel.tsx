import type { Diagnostic } from 'svg-line-ascii';
import type { ConvertStatus } from '../lib/convert';
import styles from './DiagnosticsPanel.module.css';

interface DiagnosticsPanelProps {
  status: ConvertStatus;
  diagnostics: readonly Diagnostic[];
  errorMessage?: string;
  onDisableStrict: () => void;
}

export function DiagnosticsPanel({
  status,
  diagnostics,
  errorMessage,
  onDisableStrict,
}: DiagnosticsPanelProps) {
  const errorCount = diagnostics.filter((d) => d.severity === 'error').length;
  const warningCount = diagnostics.filter((d) => d.severity === 'warning').length;

  let badgeClass = styles.badgeOk;
  let badgeText = '✓ 正常';

  if (status === 'strict-stopped') {
    badgeClass = styles.badgeErr;
    badgeText = '⛔ strict により停止';
  } else if (status === 'error' || status === 'too-large') {
    badgeClass = styles.badgeErr;
    badgeText = `✖ エラー ${errorCount} 件`;
  } else if (status === 'warning') {
    badgeClass = styles.badgeWarn;
    badgeText = `⚠ 警告 ${warningCount} 件`;
  }

  const sorted = [...diagnostics].sort((a, b) => {
    if (a.severity === b.severity) return 0;
    return a.severity === 'error' ? -1 : 1;
  });

  return (
    <section class={styles.panel} aria-label="診断情報">
      <div class={styles.topBar}>
        <span class={`${styles.badge} ${badgeClass}`} data-status={status}>
          {badgeText}
        </span>
        {status === 'strict-stopped' && (
          <button type="button" class={styles.recoverBtn} onClick={onDisableStrict}>
            strict を OFF にして部分変換する
          </button>
        )}
      </div>

      {errorMessage && <p class={styles.errorBanner}>{errorMessage}</p>}

      {sorted.length > 0 && (
        <details class={styles.details} open={status === 'strict-stopped' || status === 'error'}>
          <summary class={styles.summary}>
            診断詳細（{sorted.length} 種類）
          </summary>
          <ul class={styles.list}>
            {sorted.map((d, idx) => (
              <li
                key={`${d.code}-${d.target}-${idx}`}
                class={
                  d.severity === 'error'
                    ? `${styles.item} ${styles.itemError}`
                    : `${styles.item} ${styles.itemWarning}`
                }
              >
                <div class={styles.itemHead}>
                  <code class={styles.target}>{d.target}</code>
                  <span class={styles.code}>{d.code}</span>
                  {d.count > 1 && <span class={styles.count}>×{d.count}</span>}
                </div>
                <div class={styles.message}>{d.message}</div>
                {d.suggestion && <div class={styles.suggestion}>ヒント: {d.suggestion}</div>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

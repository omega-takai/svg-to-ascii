import { useRef, useState } from 'preact/hooks';
import { DEFAULT_LIMITS } from 'svg-line-ascii';
import styles from './SvgInput.module.css';

const MAX_FILE_BYTES = 1_048_576; // 1 MB

interface SvgInputProps {
  value: string;
  onTextChange: (svg: string) => void;
  onImmediateLoad: (svg: string) => void;
}

export function SvgInput({ value, onTextChange, onImmediateLoad }: SvgInputProps) {
  const [dragging, setDragging] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    setFileError(null);
    if (file.size > MAX_FILE_BYTES) {
      setFileError(
        `ファイルサイズ (${(file.size / 1024).toFixed(0)} KB) が上限 (1 MB) を超えています。`,
      );
      return;
    }
    try {
      const text = await file.text();
      onImmediateLoad(text);
    } catch {
      setFileError('ファイルの読み込みに失敗しました。');
    }
  };

  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      void handleFile(file);
    }
  };

  const onFileChange = (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      void handleFile(file);
    }
    input.value = '';
  };

  const overCharLimit = value.length > DEFAULT_LIMITS.maxInputLength;

  return (
    <section class={styles.section} aria-label="SVG コード入力">
      <div class={styles.header}>
        <label class={styles.label} for="svg-code-input">
          SVG コード（貼り付け・編集・ファイル D&amp;D）
        </label>
        <div class={styles.headerActions}>
          <span class={overCharLimit ? `${styles.count} ${styles.countOver}` : styles.count}>
            {value.length.toLocaleString()} / {DEFAULT_LIMITS.maxInputLength.toLocaleString()} 文字
          </span>
          <button
            type="button"
            class={styles.fileBtn}
            onClick={() => fileInputRef.current?.click()}
          >
            SVG ファイルを選択
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".svg,image/svg+xml"
            class={styles.hiddenInput}
            onChange={onFileChange}
          />
        </div>
      </div>

      <div
        class={dragging ? `${styles.dropzone} ${styles.dragging}` : styles.dropzone}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <textarea
          id="svg-code-input"
          class={styles.textarea}
          value={value}
          spellcheck={false}
          placeholder="<svg viewBox=&quot;0 0 24 24&quot;>...</svg> を貼り付けるか、SVG ファイルをドロップ"
          onInput={(e) => {
            setFileError(null);
            onTextChange((e.currentTarget as HTMLTextAreaElement).value);
          }}
        />
        {dragging && <div class={styles.overlay}>ここに SVG ファイルをドロップ</div>}
      </div>

      {fileError && (
        <p class={styles.errorText} role="alert">
          {fileError}
        </p>
      )}
    </section>
  );
}

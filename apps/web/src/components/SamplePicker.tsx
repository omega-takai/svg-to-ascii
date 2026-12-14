import { SVG_SAMPLES } from '../samples';
import styles from './SamplePicker.module.css';

interface SamplePickerProps {
  activeSampleId: string | null;
  onSelect: (id: string, svg: string) => void;
}

export function SamplePicker({ activeSampleId, onSelect }: SamplePickerProps) {
  return (
    <section class={styles.section} aria-label="サンプル選択">
      <div class={styles.label}>サンプル SVG</div>
      <div class={styles.chips}>
        {SVG_SAMPLES.map((sample) => {
          const active = sample.id === activeSampleId;
          return (
            <button
              key={sample.id}
              type="button"
              class={active ? `${styles.chip} ${styles.active}` : styles.chip}
              aria-pressed={active}
              title={sample.description}
              onClick={() => onSelect(sample.id, sample.svg)}
            >
              {sample.label}
            </button>
          );
        })}
      </div>
    </section>
  );
}

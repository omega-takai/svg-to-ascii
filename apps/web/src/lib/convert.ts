import {
  DEFAULT_LIMITS,
  renderSvgToAscii,
  SvgAsciiUnsupportedError,
  type CharsetPreset,
  type Diagnostic,
} from 'svg-line-ascii';

export type ConvertStatus = 'ok' | 'warning' | 'error' | 'strict-stopped' | 'too-large';

export interface ConvertOptions {
  width: number;
  aspectRatio: number;
  charset: CharsetPreset;
  strict: boolean;
}

export interface ConvertOutcome {
  status: ConvertStatus;
  output: string;
  diagnostics: readonly Diagnostic[];
  width: number;
  height: number;
  errorMessage?: string;
}

export function convertSvg(svg: string, options: ConvertOptions): ConvertOutcome {
  if (svg.length > DEFAULT_LIMITS.maxInputLength) {
    return {
      status: 'too-large',
      output: '',
      diagnostics: [
        {
          code: 'LIMIT_EXCEEDED',
          severity: 'error',
          action: 'skipped',
          target: 'input',
          count: 1,
          message: `入力文字数 (${svg.length.toLocaleString()}) が上限 (${DEFAULT_LIMITS.maxInputLength.toLocaleString()}) を超えています。`,
          suggestion: 'SVG を軽量化するか不要なメタデータを削除してください。',
        },
      ],
      width: 0,
      height: 0,
      errorMessage: `入力サイズが上限 (${DEFAULT_LIMITS.maxInputLength.toLocaleString()} 文字) を超えているため変換とプレビューを停止しました。`,
    };
  }

  try {
    const res = renderSvgToAscii(svg, {
      width: options.width,
      aspectRatio: options.aspectRatio,
      charset: options.charset,
      strict: options.strict,
      format: 'string',
    });

    const hasError = res.diagnostics.some((d) => d.severity === 'error');
    const status: ConvertStatus = hasError
      ? 'error'
      : res.diagnostics.length > 0
        ? 'warning'
        : 'ok';

    return {
      status,
      output: res.output,
      diagnostics: res.diagnostics,
      width: res.width,
      height: res.height,
    };
  } catch (err) {
    if (err instanceof SvgAsciiUnsupportedError) {
      return {
        status: 'strict-stopped',
        output: '',
        diagnostics: err.diagnostics,
        width: 0,
        height: 0,
      };
    }
    return {
      status: 'error',
      output: '',
      diagnostics: [
        {
          code: 'INVALID_DATA',
          severity: 'error',
          action: 'skipped',
          target: 'options',
          count: 1,
          message: err instanceof Error ? err.message : '変換中にエラーが発生しました。',
        },
      ],
      width: 0,
      height: 0,
    };
  }
}

export type CharsetPreset =
  | 'ascii'
  | 'ascii-rich'
  | 'box'
  | 'rounded'
  | 'box-heavy'
  | 'box-double';

export const CHARSET_PRESETS: readonly CharsetPreset[] = [
  'ascii',
  'ascii-rich',
  'box',
  'rounded',
  'box-heavy',
  'box-double',
];

export type OutputFormat = 'string' | 'grid' | 'cells';

export type DiagnosticCode =
  | 'UNSUPPORTED_ELEMENT'
  | 'UNSUPPORTED_ATTRIBUTE'
  | 'DEGRADED_FEATURE'
  | 'LIMIT_EXCEEDED'
  | 'INVALID_DATA';

export interface Diagnostic {
  code: DiagnosticCode;
  severity: 'warning' | 'error';
  action: 'skipped' | 'fallback';
  target: string;
  count: number;
  message: string;
  suggestion?: string;
}

export interface Cell {
  char: string;
  x: number;
  y: number;
  sourceId?: string;
}

export interface Limits {
  maxInputLength: number;
  maxElements: number;
  maxDepth: number;
  maxPathCommands: number;
  maxFlatSegments: number;
  maxBezierDepth: number;
}

export const DEFAULT_LIMITS: Readonly<Limits> = {
  maxInputLength: 262_144,
  maxElements: 2_000,
  maxDepth: 32,
  maxPathCommands: 10_000,
  maxFlatSegments: 200_000,
  maxBezierDepth: 8,
};

export interface BaseOptions {
  width?: number;
  height?: number;
  aspectRatio?: number;
  charset?: CharsetPreset;
  spaceChar?: string;
  strict?: boolean;
  onWarning?: (diagnostic: Diagnostic) => void;
  limits?: Partial<Limits>;
}

export type OutputByFormat<F extends OutputFormat> = F extends 'grid'
  ? string[][]
  : F extends 'cells'
    ? Cell[][]
    : string;

export interface RenderResult<F extends OutputFormat = 'string'> {
  output: OutputByFormat<F>;
  diagnostics: readonly Diagnostic[];
  hasUnsupported: boolean;
  width: number;
  height: number;
}

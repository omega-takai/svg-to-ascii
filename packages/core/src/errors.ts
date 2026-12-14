import type { Diagnostic } from './types.js';

export class SvgAsciiUnsupportedError extends Error {
  readonly diagnostics: readonly Diagnostic[];

  constructor(diagnostics: readonly Diagnostic[], message?: string) {
    const first = diagnostics[0];
    const summary =
      message ??
      (first
        ? `Unsupported or invalid SVG features (${diagnostics.length}): ${first.target} - ${first.message}`
        : 'Unsupported or invalid SVG features');
    super(summary);
    this.name = 'SvgAsciiUnsupportedError';
    this.diagnostics = diagnostics;
  }
}

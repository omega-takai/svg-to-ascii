import type { Diagnostic, DiagnosticCode } from './types.js';

export class DiagnosticCollector {
  private readonly map = new Map<string, Diagnostic>();

  add(
    code: DiagnosticCode,
    severity: 'warning' | 'error',
    action: 'skipped' | 'fallback',
    target: string,
    message: string,
    suggestion?: string,
  ): void {
    const key = `${code}|${target}`;
    const existing = this.map.get(key);
    if (existing) {
      existing.count += 1;
      return;
    }
    const entry: Diagnostic = {
      code,
      severity,
      action,
      target,
      count: 1,
      message,
    };
    if (suggestion !== undefined) {
      entry.suggestion = suggestion;
    }
    this.map.set(key, entry);
  }

  toArray(onWarning?: (diagnostic: Diagnostic) => void): Diagnostic[] {
    const result: Diagnostic[] = [];
    for (const d of this.map.values()) {
      const copy: Diagnostic = { ...d };
      result.push(copy);
      if (onWarning) {
        onWarning(copy);
      }
    }
    return result;
  }
}

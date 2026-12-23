import type { FindingSeverity } from '../../scanner/contracts/finding-result.js';
import type { ScannerResult } from '../../scanner/contracts/scanner-result.js';

const deductions: Record<FindingSeverity, number> = {
  CRITICAL: 10,
  HIGH: 8,
  MEDIUM: 6,
  LOW: 4,
  INFORMATIONAL: 0,
};

const severityRank: Record<FindingSeverity, number> = {
  CRITICAL: 5,
  HIGH: 4,
  MEDIUM: 3,
  LOW: 2,
  INFORMATIONAL: 1,
};

export function calculateScanScore(result: ScannerResult): number | null {
  const assessableChecks = result.checks.filter(
    (check) => check.status !== 'ERROR' && check.status !== 'NOT_APPLICABLE',
  );

  if (assessableChecks.length === 0) return null;

  const totalDeductions = assessableChecks.reduce((total, check) => {
    if (check.status !== 'FAIL' && check.status !== 'WARNING') return total;

    const highestSeverity = check.findings.reduce<FindingSeverity | undefined>(
      (highest, finding) =>
        !highest || severityRank[finding.severity] > severityRank[highest]
          ? finding.severity
          : highest,
      undefined,
    );

    return highestSeverity ? total + deductions[highestSeverity] : total;
  }, 0);

  return Math.max(0, 100 - totalDeductions);
}

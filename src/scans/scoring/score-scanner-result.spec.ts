import { describe, expect, it } from 'vitest';
import type { CheckResult } from '../../scanner/contracts/check-result.js';
import type { ScannerResult } from '../../scanner/contracts/scanner-result.js';
import { calculateScanScore } from './score-scanner-result.js';

const resultWith = (...checks: CheckResult[]): ScannerResult => ({
  targetUrl: 'https://example.com',
  checks,
  findings: checks.flatMap((check) => check.findings),
});

const check = (checkName: string, status: CheckResult['status'], findings: CheckResult['findings'] = []): CheckResult => ({
  checkName,
  status,
  details: '',
  findings,
});

const finding = (checkName: string, severity: CheckResult['findings'][number]['severity']) => ({
  checkName,
  title: 'Finding',
  description: 'Description',
  severity,
  recommendation: 'Recommendation',
});

describe('calculateScanScore', () => {
  it('deducts the agreed points for every severity, with informational at zero', () => {
    const result = resultWith(
      check('critical', 'FAIL', [finding('critical', 'CRITICAL')]),
      check('high', 'WARNING', [finding('high', 'HIGH')]),
      check('medium', 'FAIL', [finding('medium', 'MEDIUM')]),
      check('low', 'WARNING', [finding('low', 'LOW')]),
      check('informational', 'FAIL', [finding('informational', 'INFORMATIONAL')]),
    );
    expect(calculateScanScore(result)).toBe(72);
  });

  it('counts only the highest severity finding for each check', () => {
    const result = resultWith(
      check('headers', 'FAIL', [
        finding('headers', 'LOW'),
        finding('headers', 'CRITICAL'),
        finding('headers', 'HIGH'),
      ]),
      check('cookies', 'WARNING', [finding('cookies', 'MEDIUM'), finding('cookies', 'LOW')]),
    );
    expect(calculateScanScore(result)).toBe(84);
  });

  it('ignores PASS, ERROR, and NOT_APPLICABLE checks', () => {
    const result = resultWith(
      check('pass', 'PASS', [finding('pass', 'CRITICAL')]),
      check('error', 'ERROR', [finding('error', 'CRITICAL')]),
      check('not-applicable', 'NOT_APPLICABLE', [finding('not-applicable', 'HIGH')]),
      check('fail', 'FAIL', [finding('fail', 'LOW')]),
    );
    expect(calculateScanScore(result)).toBe(96);
  });

  it('returns 100 when assessable checks have no deductions', () => {
    expect(calculateScanScore(resultWith(check('pass', 'PASS'), check('warning', 'WARNING')))).toBe(100);
  });

  it('floors the score at zero', () => {
    const checks = Array.from({ length: 11 }, (_, index) => check(`critical-${index}`, 'FAIL', [finding(`critical-${index}`, 'CRITICAL')]));
    expect(calculateScanScore(resultWith(...checks))).toBe(0);
  });

  it('returns null when every check is ERROR or NOT_APPLICABLE', () => {
    expect(calculateScanScore(resultWith(check('error', 'ERROR'), check('not-applicable', 'NOT_APPLICABLE')))).toBeNull();
  });
});

import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { ListFindingsDto } from './list-findings.dto.js';

const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
async function validate(value: object) {
  return pipe.transform(value, { type: 'query', metatype: ListFindingsDto });
}

describe('ListFindingsDto validation', () => {
  it('transforms valid pagination and accepts severity/check filters', async () => {
    await expect(validate({ page: '2', limit: '10', severity: 'HIGH', checkName: 'cookie-security' })).resolves.toMatchObject({ page: 2, limit: 10, severity: 'HIGH', checkName: 'cookie-security' });
  });

  it('rejects invalid ranges, severity, and empty check names', async () => {
    for (const value of [{ page: '0' }, { limit: '101' }, { severity: 'UNKNOWN' }, { checkName: '' }]) {
      await expect(validate(value)).rejects.toBeInstanceOf(BadRequestException);
    }
  });

  it('rejects unexpected properties', async () => {
    await expect(validate({ userId: 'other-user' })).rejects.toBeInstanceOf(BadRequestException);
  });
});

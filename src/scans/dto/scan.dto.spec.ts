import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { CreateScanDto } from './create-scan.dto.js';
import { ListScansDto } from './list-scans.dto.js';

const pipe = new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true });
async function validate(metatype: new () => object, value: object) { return pipe.transform(value, { type: 'body', metatype }); }
async function rejects(metatype: new () => object, value: object) { await expect(validate(metatype, value)).rejects.toBeInstanceOf(BadRequestException); }

describe('Scan DTO validation', () => {
  it('requires a non-empty websiteId', async () => { await rejects(CreateScanDto, {}); await rejects(CreateScanDto, { websiteId: '' }); });
  it('validates page and limit ranges and transforms numbers', async () => {
    await rejects(ListScansDto, { page: '0' }); await rejects(ListScansDto, { page: '-1' }); await rejects(ListScansDto, { page: 'abc' });
    await rejects(ListScansDto, { limit: '0' }); await rejects(ListScansDto, { limit: '-1' }); await rejects(ListScansDto, { limit: '101' }); await rejects(ListScansDto, { limit: 'abc' });
    await expect(validate(ListScansDto, { page: '2', limit: '10' })).resolves.toMatchObject({ page: 2, limit: 10 });
  });
  it('rejects invalid scan statuses', async () => { await rejects(ListScansDto, { status: 'UNKNOWN' }); await expect(validate(ListScansDto, { status: 'RUNNING' })).resolves.toMatchObject({ status: 'RUNNING' }); });
  it('rejects lifecycle and ownership properties', async () => { for (const property of ['userId', 'score', 'startedAt', 'completedAt']) await rejects(CreateScanDto, { websiteId: 'w', [property]: 'untrusted' }); });
});

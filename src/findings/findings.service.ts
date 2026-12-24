import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { ListFindingsDto } from './dto/list-findings.dto.js';

function handleKnownPrismaError(error: unknown): never {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : undefined;
  if (code === 'P2025') throw new NotFoundException('Requested scan resource was not found');
  if (code === 'P2002' || code === 'P2003') throw new ConflictException('Finding request conflicts with existing data');
  throw error;
}

@Injectable()
export class FindingsService {
  constructor(private readonly prisma: PrismaService) {}

  async listFindings(userId: string, scanId: string, query: ListFindingsDto = new ListFindingsDto()) {
    try {
      await this.requireOwnedScan(userId, scanId);
      return await this.prisma.finding.findMany({
        where: {
          scanId,
          scan: { website: { userId } },
          ...(query.severity ? { severity: query.severity } : {}),
          ...(query.checkName ? { checkName: query.checkName } : {}),
        },
        orderBy: [{ checkName: 'asc' }, { id: 'asc' }],
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      });
    } catch (error) {
      handleKnownPrismaError(error);
    }
  }

  async listChecks(userId: string, scanId: string) {
    try {
      await this.requireOwnedScan(userId, scanId);
      return await this.prisma.scanCheck.findMany({
        where: { scanId, scan: { website: { userId } } },
        orderBy: [{ checkName: 'asc' }, { id: 'asc' }],
      });
    } catch (error) {
      handleKnownPrismaError(error);
    }
  }

  private async requireOwnedScan(userId: string, scanId: string): Promise<void> {
    const scan = await this.prisma.scan.findFirst({
      where: { id: scanId, website: { userId } },
      select: { id: true },
    });
    if (!scan) throw new NotFoundException('Scan not found');
  }
}

import { ConflictException, HttpException, HttpStatus, Injectable, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { ScanStatus } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ScannerService } from '../scanner/scanner.service.js';
import type { ScannerResult } from '../scanner/contracts/scanner-result.js';
import { CreateScanDto } from './dto/create-scan.dto.js';
import { ListScansDto } from './dto/list-scans.dto.js';
import { calculateScanScore } from './scoring/score-scanner-result.js';

function handleKnownPrismaError(error: unknown): never {
  const code =
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string'
      ? error.code
      : undefined;
  if (code === 'P2025') {
    throw new NotFoundException('Requested scan resource was not found');
  }
  if (code === 'P2002' || code === 'P2003') {
    throw new ConflictException('Scan conflicts with existing data');
  }
  throw error;
}

interface ScanSlotState {
  persistedActiveAtInitialization: number;
  reservations: number;
  initialization?: Promise<void>;
}

@Injectable()
export class ScansService {
  private readonly logger = new Logger(ScansService.name);
  private readonly scanSlotStates = new Map<string, ScanSlotState>();

  constructor(private readonly prisma: PrismaService, private readonly scanner: ScannerService) {}

  async create(userId: string, dto: CreateScanDto) {
    let website;
    try {
      website = await this.prisma.website.findFirst({
        where: { id: dto.websiteId, userId },
        select: { id: true, url: true, verificationStatus: true },
      });
    } catch (error) {
      handleKnownPrismaError(error);
    }
    if (!website) throw new NotFoundException('Website not found');
    if (website.verificationStatus !== 'VERIFIED') throw new ConflictException('Website must be verified before scanning');
    try {
      await this.reserveScanSlot(userId);
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === HttpStatus.TOO_MANY_REQUESTS) throw error;
      try {
        handleKnownPrismaError(error);
      } catch (mappedError) {
        if (mappedError instanceof NotFoundException || mappedError instanceof ConflictException) throw mappedError;
      }
      throw new InternalServerErrorException('Scan could not be started');
    }
    let scan;
    try {
      scan = await this.prisma.scan.create({ data: { websiteId: website.id, status: ScanStatus.PENDING } });
      await this.prisma.scan.update({
        where: { id: scan.id },
        data: { status: ScanStatus.RUNNING, startedAt: new Date() },
      });
      const result = await this.scanner.execute(website.url);
      return await this.persistCompletedScan(scan.id, result);
    } catch (error) {
      if (scan?.id) await this.markScanFailed(scan.id);
      try {
        handleKnownPrismaError(error);
      } catch (mappedError) {
        if (mappedError instanceof NotFoundException || mappedError instanceof ConflictException) throw mappedError;
      }
      throw new InternalServerErrorException('Scan could not be completed');
    } finally {
      this.releaseScanSlot(userId);
    }
  }

  private async reserveScanSlot(userId: string): Promise<void> {
    let state = this.scanSlotStates.get(userId);
    if (!state) {
      state = { persistedActiveAtInitialization: 0, reservations: 0 };
      this.scanSlotStates.set(userId, state);
    }

    if (!state.initialization && state.persistedActiveAtInitialization === 0 && state.reservations === 0) {
      state.initialization = this.initializeScanSlotState(userId, state);
    }
    if (state.initialization) await state.initialization;
    if (state.persistedActiveAtInitialization + state.reservations >= 2) throw this.concurrencyLimitException();
    state.reservations += 1;
  }

  private releaseScanSlot(userId: string): void {
    const state = this.scanSlotStates.get(userId);
    if (!state) return;
    if (state.reservations <= 1) this.scanSlotStates.delete(userId);
    else state.reservations -= 1;
  }

  private async initializeScanSlotState(userId: string, state: ScanSlotState): Promise<void> {
    try {
      state.persistedActiveAtInitialization = await this.prisma.scan.count({
        where: {
          website: { userId },
          status: { in: [ScanStatus.PENDING, ScanStatus.RUNNING] },
        },
      });
    } finally {
      state.initialization = undefined;
    }
  }

  private concurrencyLimitException(): HttpException {
    return new HttpException('Maximum concurrent scans reached', HttpStatus.TOO_MANY_REQUESTS);
  }

  private async persistCompletedScan(scanId: string, result: ScannerResult) {
    try {
      const score = calculateScanScore(result);
      return await this.prisma.$transaction(async (tx) => {
        await tx.scanCheck.createMany({
          data: result.checks.map((check) => ({
            scanId,
            checkName: check.checkName,
            status: check.status,
            details: check.details,
          })),
        });
        await tx.finding.createMany({
          data: result.findings.map((finding) => ({
            scanId,
            title: finding.title,
            description: finding.description,
            severity: finding.severity,
            recommendation: finding.recommendation,
            checkName: finding.checkName,
          })),
        });
        return tx.scan.update({
          where: { id: scanId },
          data: { status: ScanStatus.COMPLETED, completedAt: new Date(), score },
        });
      });
    } catch (error) {
      handleKnownPrismaError(error);
    }
  }

  private async markScanFailed(scanId: string): Promise<void> {
    try {
      await this.prisma.scan.update({
        where: { id: scanId },
        data: { status: ScanStatus.FAILED, completedAt: new Date() },
      });
    } catch (error) {
      this.logger.error(
        `Failed to mark scan ${scanId} as FAILED`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  async list(userId: string, query: ListScansDto = { page: 1, limit: 20 }) {
    try {
      return await this.prisma.scan.findMany({
        where: { website: { userId }, ...(query.status ? { status: query.status } : {}), ...(query.websiteId ? { websiteId: query.websiteId } : {}) },
        orderBy: { createdAt: 'desc' },
        skip: (query.page - 1) * query.limit,
        take: query.limit,
      });
    } catch (error) {
      handleKnownPrismaError(error);
    }
  }

  async get(userId: string, id: string) {
    let scan;
    try {
      scan = await this.prisma.scan.findFirst({ where: { id, website: { userId } }, include: { findings: true, checks: true } });
    } catch (error) {
      handleKnownPrismaError(error);
    }
    if (!scan) throw new NotFoundException('Scan not found');
    return scan;
  }

  async listForWebsite(userId: string, websiteId: string, query: ListScansDto = { page: 1, limit: 20 }) {
    let website;
    try {
      website = await this.prisma.website.findFirst({ where: { id: websiteId, userId }, select: { id: true } });
    } catch (error) {
      handleKnownPrismaError(error);
    }
    if (!website) throw new NotFoundException('Website not found');
    try {
      return await this.prisma.scan.findMany({ where: { websiteId: website.id, ...(query.status ? { status: query.status } : {}) }, orderBy: { createdAt: 'desc' }, skip: (query.page - 1) * query.limit, take: query.limit });
    } catch (error) {
      handleKnownPrismaError(error);
    }
  }
}

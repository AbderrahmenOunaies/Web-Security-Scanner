import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ScanStatus } from '../generated/prisma/index.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateScanDto } from './dto/create-scan.dto.js';
import { ListScansDto } from './dto/list-scans.dto.js';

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

@Injectable()
export class ScansService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateScanDto) {
    let website;
    try {
      website = await this.prisma.website.findFirst({
        where: { id: dto.websiteId, userId },
        select: { id: true, verificationStatus: true },
      });
    } catch (error) {
      handleKnownPrismaError(error);
    }
    if (!website) throw new NotFoundException('Website not found');
    if (website.verificationStatus !== 'VERIFIED') throw new ConflictException('Website must be verified before scanning');
    try {
      return await this.prisma.scan.create({ data: { websiteId: website.id, status: ScanStatus.PENDING } });
    } catch (error) {
      handleKnownPrismaError(error);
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

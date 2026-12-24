import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateWebsiteDto } from './dto/create-website.dto.js';
import { UpdateWebsiteDto } from './dto/update-website.dto.js';
import { ListWebsitesDto } from './dto/list-websites.dto.js';

@Injectable()
export class WebsitesService {
  constructor(private readonly prisma: PrismaService) {}

  private normalizeUrl(value: string): string {
    const url = new URL(value.trim());
    url.hostname = url.hostname.toLowerCase();

    const normalized = url.toString();

    // Preserve the original form when the only difference
    // is the root trailing slash.
    if (url.pathname === '/' && !url.search && !url.hash) {
      return normalized.replace(/\/$/, '');
    }

    return normalized;
  }

  create(userId: string, dto: CreateWebsiteDto) {
    return this.prisma.website.create({
      data: {
        name: dto.name.trim(),
        url: this.normalizeUrl(dto.url),
        userId,
      },
    });
  }

  list(userId: string, query: ListWebsitesDto = { page: 1, limit: 20 }) {
    const search = query.search?.trim();

    return this.prisma.website.findMany({
      where: {
        userId,
        ...(search
          ? {
              OR: [
                { name: { contains: search } },
                { url: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    });
  }

  async get(userId: string, id: string) {
    const website = await this.prisma.website.findFirst({
      where: { id, userId },
    });

    if (!website) {
      throw new NotFoundException('Website not found');
    }

    return website;
  }

  async update(userId: string, id: string, dto: UpdateWebsiteDto) {
    const website = await this.get(userId, id);

    const normalizedUrl =
      dto.url !== undefined ? this.normalizeUrl(dto.url) : undefined;

    const urlChanged =
      normalizedUrl !== undefined && normalizedUrl !== website.url;

    const data = {
      ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
      ...(normalizedUrl !== undefined ? { url: normalizedUrl } : {}),
      ...(urlChanged
        ? {
            verificationStatus: 'PENDING' as const,
            verificationToken: null,
            verifiedAt: null,
          }
        : {}),
    };

    return this.prisma.website.update({
      where: { id },
      data,
    });
  }

  async remove(userId: string, id: string) {
    await this.get(userId, id);

    await this.prisma.website.delete({
      where: { id },
    });

    return { deleted: true };
  }
}

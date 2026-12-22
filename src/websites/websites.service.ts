import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateWebsiteDto } from './dto/create-website.dto.js';
import { UpdateWebsiteDto } from './dto/update-website.dto.js';

@Injectable()
export class WebsitesService {
  constructor(private readonly prisma: PrismaService) {}

  create(userId: string, dto: CreateWebsiteDto) {
    return this.prisma.website.create({
      data: {
        ...dto,
        userId,
      },
    });
  }

  list(userId: string) {
    return this.prisma.website.findMany({
      where: { userId },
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
    await this.get(userId, id);

    return this.prisma.website.update({
      where: { id },
      data: dto,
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
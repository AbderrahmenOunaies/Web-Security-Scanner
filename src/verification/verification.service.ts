
import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { resolveTxt } from 'node:dns/promises';

import { PrismaService } from '../prisma/prisma.service.js';
import { verifyFileOwnership } from './file-verification.utils.js';
import {
  createDnsChallenge,
  createFileChallenge,
  generateVerificationToken,
  matchesDnsTxt,
  normalizeVerificationDomain,
  withTimeout,
} from './verification.utils.js';

@Injectable()
export class VerificationService {
  constructor(private readonly prisma: PrismaService) {}

  private async getOwnedWebsite(userId: string, websiteId: string) {
    const website = await this.prisma.website.findFirst({
      where: { id: websiteId, userId },
    });

    if (!website) {
      throw new NotFoundException('Website not found');
    }

    return website;
  }

  async createChallenge(userId: string, websiteId: string) {
    const website = await this.getOwnedWebsite(userId, websiteId);

    let domain: string;

    try {
      domain = normalizeVerificationDomain(website.url);
    } catch {
      throw new BadRequestException('Invalid website domain');
    }

    const token = generateVerificationToken();

    const updated = await this.prisma.website.updateMany({
      where: {
        id: websiteId,
        userId,
        url: website.url,
      },
      data: {
        verificationToken: token,
        verificationStatus: 'PENDING',
        verifiedAt: null,
      },
    });

    if (updated.count !== 1) {
      throw new BadRequestException(
        'Website changed during challenge generation. Please retry.',
      );
    }

    return {
      websiteId,
      domain,
      dns: createDnsChallenge(domain, token),
      file: createFileChallenge(token),
    };
  }

  private async markWebsiteVerified(
    userId: string,
    websiteId: string,
    websiteUrl: string,
    token: string,
  ) {
    const updated = await this.prisma.website.updateMany({
      where: {
        id: websiteId,
        userId,
        url: websiteUrl,
        verificationToken: token,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedAt: new Date(),
      },
    });

    if (updated.count !== 1) {
      throw new BadRequestException(
        'Verification challenge changed. Generate a new challenge and retry.',
      );
    }

    return {
      verified: true,
      message: 'Website successfully verified',
    };
  }

  async verifyDns(userId: string, websiteId: string) {
    const website = await this.getOwnedWebsite(userId, websiteId);

    if (
      !website.verificationToken ||
      website.verificationStatus !== 'PENDING'
    ) {
      throw new BadRequestException(
        'Generate a verification challenge first',
      );
    }

    let domain: string;

    try {
      domain = normalizeVerificationDomain(website.url);
    } catch {
      throw new BadRequestException('Invalid website domain');
    }

    const token = website.verificationToken;
    const challenge = createDnsChallenge(domain, token);

    let records: string[][];

    try {
      records = await withTimeout(
        () => resolveTxt(challenge.name),
        5000,
      );
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;

      if (code === 'ENODATA' || code === 'ENOTFOUND') {
        return {
          verified: false,
          message: 'DNS verification record not found',
        };
      }

      if (
        error instanceof Error &&
        error.message.includes('timed out')
      ) {
        throw new ServiceUnavailableException(
          'DNS verification timed out. Please retry.',
        );
      }

      throw new ServiceUnavailableException(
        'DNS verification is temporarily unavailable',
      );
    }

    if (!matchesDnsTxt(records, token)) {
      return {
        verified: false,
        message: 'DNS verification record does not match',
      };
    }

    return this.markWebsiteVerified(
      userId,
      websiteId,
      website.url,
      token,
    );
  }

  async verifyFile(userId: string, websiteId: string) {
    const website = await this.getOwnedWebsite(userId, websiteId);

    if (
      !website.verificationToken ||
      website.verificationStatus !== 'PENDING'
    ) {
      throw new BadRequestException(
        'Generate a verification challenge first',
      );
    }

    let parsedUrl: URL;

    try {
      parsedUrl = new URL(website.url);
    } catch {
      throw new BadRequestException('Invalid website URL');
    }

    if (
      parsedUrl.protocol !== 'https:' ||
      parsedUrl.username ||
      parsedUrl.password ||
      (parsedUrl.port !== '' && parsedUrl.port !== '443')
    ) {
      throw new BadRequestException(
        'File verification requires a valid HTTPS website URL',
      );
    }

    const token = website.verificationToken;

    let verified: boolean;

    try {
      verified = await verifyFileOwnership(website.url, token);
    } catch {
      throw new ServiceUnavailableException(
        'File verification is temporarily unavailable. Please retry.',
      );
    }

    if (!verified) {
      return {
        verified: false,
        message: 'Verification file not found or content does not match',
      };
    }

    return this.markWebsiteVerified(
      userId,
      websiteId,
      website.url,
      token,
    );
  }
}

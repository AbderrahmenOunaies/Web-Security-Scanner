
import {
  BadRequestException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { resolveTxt } from 'node:dns/promises';

import { PrismaService } from '../prisma/prisma.service.js';
import { VerificationService } from './verification.service.js';
import { verifyFileOwnership } from './file-verification.utils.js';

vi.mock('node:dns/promises', () => ({
  resolveTxt: vi.fn(),
}));

vi.mock('./file-verification.utils.js', () => ({
  verifyFileOwnership: vi.fn(),
}));

const token = 'a'.repeat(64);

const website = {
  id: 'website-1',
  userId: 'user-1',
  url: 'https://example.com',
  verificationToken: token,
  verificationStatus: 'PENDING',
  verifiedAt: null,
};

describe('VerificationService', () => {
  let service: VerificationService;

  const prisma = {
    website: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  const dnsResolve = vi.mocked(resolveTxt);
  const fileVerify = vi.mocked(verifyFileOwnership);

  beforeEach(() => {
    vi.clearAllMocks();

    service = new VerificationService(
      prisma as unknown as PrismaService,
    );

    prisma.website.findFirst.mockResolvedValue(website);
    prisma.website.updateMany.mockResolvedValue({ count: 1 });

    fileVerify.mockResolvedValue(true);
  });

  // Challenge generation

  it('generates and stores a verification challenge', async () => {
    const result = await service.createChallenge(
      'user-1',
      'website-1',
    );

    expect(prisma.website.findFirst).toHaveBeenCalledWith({
      where: { id: 'website-1', userId: 'user-1' },
    });

    expect(prisma.website.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'website-1',
        userId: 'user-1',
        url: 'https://example.com',
      },
      data: expect.objectContaining({
        verificationStatus: 'PENDING',
        verifiedAt: null,
        verificationToken: expect.stringMatching(/^[a-f0-9]{64}$/),
      }),
    });

    expect(result.domain).toBe('example.com');
    expect(result.dns.name).toBe('_webguard.example.com');
    expect(result.file.path).toBe(
      '/.well-known/webguard-verification.txt',
    );
  });

  it('rejects challenge generation if the website changes', async () => {
    prisma.website.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.createChallenge('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // DNS verification

  it('verifies a website when the DNS record matches', async () => {
    dnsResolve.mockResolvedValue([
      [`webguard-verification=${token}`],
    ]);

    const result = await service.verifyDns(
      'user-1',
      'website-1',
    );

    expect(result).toEqual({
      verified: true,
      message: 'Website successfully verified',
    });

    expect(prisma.website.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'website-1',
        userId: 'user-1',
        url: 'https://example.com',
        verificationToken: token,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedAt: expect.any(Date),
      },
    });
  });

  it('rejects DNS records that do not match', async () => {
    dnsResolve.mockResolvedValue([
      ['webguard-verification=wrong-token'],
    ]);

    const result = await service.verifyDns(
      'user-1',
      'website-1',
    );

    expect(result).toEqual({
      verified: false,
      message: 'DNS verification record does not match',
    });

    expect(prisma.website.updateMany).not.toHaveBeenCalled();
  });

  it('returns false when the DNS record does not exist', async () => {
    const error = Object.assign(new Error('Record not found'), {
      code: 'ENODATA',
    });

    dnsResolve.mockRejectedValue(error);

    const result = await service.verifyDns(
      'user-1',
      'website-1',
    );

    expect(result).toEqual({
      verified: false,
      message: 'DNS verification record not found',
    });
  });

  it('rejects DNS verification when no challenge exists', async () => {
    prisma.website.findFirst.mockResolvedValue({
      ...website,
      verificationToken: null,
    });

    await expect(
      service.verifyDns('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);

    expect(dnsResolve).not.toHaveBeenCalled();
  });

  it('rejects DNS verification when the website is not pending', async () => {
    prisma.website.findFirst.mockResolvedValue({
      ...website,
      verificationStatus: 'VERIFIED',
    });

    await expect(
      service.verifyDns('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);

    expect(dnsResolve).not.toHaveBeenCalled();
  });

  it('does not verify a challenge that changed during DNS lookup', async () => {
    dnsResolve.mockResolvedValue([
      [`webguard-verification=${token}`],
    ]);

    prisma.website.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.verifyDns('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);
  });

  it('handles unexpected DNS errors safely', async () => {
    dnsResolve.mockRejectedValue(new Error('DNS server failure'));

    await expect(
      service.verifyDns('user-1', 'website-1'),
    ).rejects.toThrow(ServiceUnavailableException);
  });

  // File verification

  it('verifies a website when the verification file matches', async () => {
    fileVerify.mockResolvedValue(true);

    const result = await service.verifyFile(
      'user-1',
      'website-1',
    );

    expect(fileVerify).toHaveBeenCalledWith(
      'https://example.com',
      token,
    );

    expect(result).toEqual({
      verified: true,
      message: 'Website successfully verified',
    });

    expect(prisma.website.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'website-1',
        userId: 'user-1',
        url: 'https://example.com',
        verificationToken: token,
        verificationStatus: 'PENDING',
      },
      data: {
        verificationStatus: 'VERIFIED',
        verifiedAt: expect.any(Date),
      },
    });
  });

  it('returns false when the verification file does not match', async () => {
    fileVerify.mockResolvedValue(false);

    const result = await service.verifyFile(
      'user-1',
      'website-1',
    );

    expect(result).toEqual({
      verified: false,
      message: 'Verification file not found or content does not match',
    });

    expect(prisma.website.updateMany).not.toHaveBeenCalled();
  });

  it('rejects file verification when no challenge exists', async () => {
    prisma.website.findFirst.mockResolvedValue({
      ...website,
      verificationToken: null,
    });

    await expect(
      service.verifyFile('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);

    expect(fileVerify).not.toHaveBeenCalled();
  });

  it('rejects file verification when the website is not pending', async () => {
    prisma.website.findFirst.mockResolvedValue({
      ...website,
      verificationStatus: 'VERIFIED',
    });

    await expect(
      service.verifyFile('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);

    expect(fileVerify).not.toHaveBeenCalled();
  });

  it('rejects file verification over HTTP', async () => {
    prisma.website.findFirst.mockResolvedValue({
      ...website,
      url: 'http://example.com',
    });

    await expect(
      service.verifyFile('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);

    expect(fileVerify).not.toHaveBeenCalled();
  });

  it('handles file verification errors safely', async () => {
    fileVerify.mockRejectedValue(
      new Error('Internal network error'),
    );

    await expect(
      service.verifyFile('user-1', 'website-1'),
    ).rejects.toThrow(ServiceUnavailableException);

    expect(prisma.website.updateMany).not.toHaveBeenCalled();
  });

  it('rejects file verification if the challenge changes during verification', async () => {
    prisma.website.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.verifyFile('user-1', 'website-1'),
    ).rejects.toThrow(BadRequestException);
  });

  // Ownership

  it('does not allow access to another user website', async () => {
    prisma.website.findFirst.mockResolvedValue(null);

    await expect(
      service.createChallenge('user-2', 'website-1'),
    ).rejects.toThrow(NotFoundException);

    expect(prisma.website.updateMany).not.toHaveBeenCalled();
  });
});

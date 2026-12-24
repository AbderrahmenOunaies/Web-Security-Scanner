import {
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service.js';
import { RegisterDto } from './dto/register.dto.js';
import { LoginDto } from './dto/login.dto.js';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();

    try {
      const hashedPassword = await argon2.hash(dto.password);

      const user = await this.prisma.user.create({
        data: {
          name: dto.name.trim(),
          email,
          password: hashedPassword,
        },
      });

      return this.issue(user);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('Email already registered');
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (
      !user ||
      user.status !== 'ACTIVE' ||
      !(await argon2.verify(user.password, dto.password))
    ) {
      throw new UnauthorizedException('Invalid credentials');
    }

    return this.issue(user);
  }

  async validateUser(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        status: true,
        createdAt: true,
      },
    });

    return user?.status === 'ACTIVE' ? user : null;
  }

  private issue(user: { id: string; email: string }) {
    return {
      accessToken: this.jwt.sign({ sub: user.id }),
      user: {
        id: user.id,
        email: user.email,
      },
    };
  }
}

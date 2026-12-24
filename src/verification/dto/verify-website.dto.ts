import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum VerificationMethod {
  DNS = 'DNS',
  FILE = 'FILE',
}

export class VerifyWebsiteDto {
  @ApiProperty({
    enum: VerificationMethod,
    example: VerificationMethod.DNS,
    description: 'Website ownership verification method',
  })
  @IsEnum(VerificationMethod)
  method!: VerificationMethod;
}
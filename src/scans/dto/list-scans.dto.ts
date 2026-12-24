import { Type } from 'class-transformer';
import { IsEnum, IsInt, IsNotEmpty, IsOptional, IsString, Max, Min } from 'class-validator';
import { ScanStatus } from '../../generated/prisma/index.js';

export class ListScansDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 20;

  @IsOptional()
  @IsEnum(ScanStatus)
  status?: ScanStatus;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  websiteId?: string;
}

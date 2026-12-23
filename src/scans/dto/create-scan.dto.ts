import { IsNotEmpty, IsString } from 'class-validator';

export class CreateScanDto {
  @IsString()
  @IsNotEmpty()
  websiteId!: string;
}

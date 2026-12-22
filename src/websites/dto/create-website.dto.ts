
import {
  IsNotEmpty,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

import { IsSafeWebsiteUrl } from '../validators/is-safe-website-url.validator.js';

export class CreateWebsiteDto {
  @IsString()
  @IsNotEmpty()
  @MinLength(2)
  @MaxLength(100)
  name!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(2048)
  @IsSafeWebsiteUrl()
  url!: string;
}

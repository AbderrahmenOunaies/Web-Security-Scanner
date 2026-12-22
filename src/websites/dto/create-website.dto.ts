import { IsNotEmpty, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreateWebsiteDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name: string;

  @IsString()
  @IsNotEmpty()
  @IsUrl({
    protocols: ['http', 'https'],
    require_protocol: true,
  })
  @MaxLength(2048)
  url: string;
}
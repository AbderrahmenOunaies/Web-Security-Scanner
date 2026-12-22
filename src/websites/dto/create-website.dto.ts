import { IsString, IsUrl, MinLength } from 'class-validator'; export class CreateWebsiteDto { @IsString() @MinLength(2) name!:string; @IsUrl({ require_protocol:true }) url!:string; }

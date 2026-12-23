import { Module } from '@nestjs/common';
import { ScansController } from './scans.controller.js';
import { ScansService } from './scans.service.js';
import { ScannerModule } from '../scanner/scanner.module.js';

@Module({ imports: [ScannerModule], controllers: [ScansController], providers: [ScansService], exports: [ScansService] })
export class ScansModule {}

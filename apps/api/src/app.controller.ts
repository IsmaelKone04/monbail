import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from './common/decorators/public.decorator.js';

@ApiTags('meta')
@Controller()
export class AppController {
  @Public()
  @Get()
  root(): { service: string; version: string; docs: string } {
    return {
      service: 'monbail-api',
      version: process.env.npm_package_version ?? '0.1.0',
      docs: '/api/docs',
    };
  }
}

import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';

@ApiTags('meta')
@Controller()
export class AppController {
  @Get()
  root(): { service: string; version: string; docs: string } {
    return {
      service: 'monbail-api',
      version: process.env.npm_package_version ?? '0.1.0',
      docs: '/api/docs',
    };
  }
}

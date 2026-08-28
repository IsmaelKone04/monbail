import { Module } from '@nestjs/common';
import { AdminHelpController, HelpController } from './help.controller.js';
import { HelpService } from './help.service.js';

@Module({
  controllers: [HelpController, AdminHelpController],
  providers: [HelpService],
  exports: [HelpService],
})
export class HelpModule {}

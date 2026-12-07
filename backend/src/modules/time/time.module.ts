import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { TimeController } from './time.controller';
import { TimeGateway } from './time.gateway';
import { TimeService } from './time.service';

@Module({
  imports: [JwtModule.register({})],
  controllers: [TimeController],
  providers: [TimeService, TimeGateway],
  exports: [TimeService],
})
export class TimeModule {}

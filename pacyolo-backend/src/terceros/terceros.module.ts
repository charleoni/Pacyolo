import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Tercero } from './entities/tercero.entity.js';
import { TercerosService } from './terceros.service.js';
import { TercerosController } from './terceros.controller.js';
import { RutParserService } from './rut-parser.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([Tercero])],
  controllers: [TercerosController],
  providers: [TercerosService, RutParserService],
  exports: [TercerosService, RutParserService],
})
export class TercerosModule {}

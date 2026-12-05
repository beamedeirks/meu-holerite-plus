import { Module } from '@nestjs/common';
import { ColaboradoresRepository } from './colaboradores.repository.js';

@Module({
  providers: [ColaboradoresRepository],
  exports: [ColaboradoresRepository],
})
export class ColaboradoresModule {}

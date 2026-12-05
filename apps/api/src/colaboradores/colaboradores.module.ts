import { Module } from '@nestjs/common';
import { ColaboradoresRepository } from './colaboradores.repository.js';
import { PerfilController } from './perfil.js';

@Module({
  controllers: [PerfilController],
  providers: [ColaboradoresRepository],
  exports: [ColaboradoresRepository],
})
export class ColaboradoresModule {}

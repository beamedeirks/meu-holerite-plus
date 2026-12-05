import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthModule } from './auth/auth.js';
import { ColaboradoresModule } from './colaboradores/colaboradores.module.js';
import { BancoModule } from './db/db.module.js';
import { SimulacaoModule } from './simulacao/simulacao.js';

@Module({
  imports: [
    BancoModule,
    AuthenticationModule.forRoot({
      session: { absoluteTtl: '12h', idleTtl: '2h' },
    }),
    AuthModule,
    ColaboradoresModule,
    SimulacaoModule,
  ],
})
export class AppModule {}

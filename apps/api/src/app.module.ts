import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthModule } from './auth/auth.js';
import { SimulacaoModule } from './simulacao/simulacao.js';

@Module({
  imports: [
    AuthenticationModule.forRoot({
      session: { absoluteTtl: '12h', idleTtl: '2h' },
    }),
    AuthModule,
    SimulacaoModule,
  ],
})
export class AppModule {}

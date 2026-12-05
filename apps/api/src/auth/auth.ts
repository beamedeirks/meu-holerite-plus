import { Body, Controller, HttpCode, Injectable, Module, Post, UnauthorizedException } from '@nestjs/common';
import {
  AuthenticationRegistry,
  PasswordHasher,
  Public,
  SessionCookieProvider,
  SignInService,
  type SessionRecord,
} from '@nestjs/authentication';
import { z } from 'zod';
import { ColaboradoresModule } from '../colaboradores/colaboradores.module.js';
import { ColaboradoresRepository } from '../colaboradores/colaboradores.repository.js';
import { cadastroSchema, emailSchema, type Cadastro } from '../colaboradores/perfil.js';
import type { Colaborador } from '../simulacao/domain/tipos.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: Colaborador;
  }
}

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
});
export type SignInDto = z.infer<typeof signInSchema>;

/** Lê o cookie de sessão e carrega o colaborador a cada requisição. */
@Injectable()
export class SessionAuth extends SessionCookieProvider<Colaborador> {
  constructor(
    private readonly repo: ColaboradoresRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  validate(session: SessionRecord) {
    return this.repo.findById(session.userId);
  }
}

@Public()
@Controller('auth')
export class AuthController {
  constructor(
    private readonly repo: ColaboradoresRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly signInService: SignInService,
  ) {}

  /** Cadastro na home: cria a conta e já entra (sessão criada pelo SignInService). */
  @Post('sign-up')
  async signUp(@Body({ schema: cadastroSchema }) body: Cadastro) {
    const { password, ...dados } = body;
    const { id } = await this.repo.criar(dados, await this.passwordHasher.hash(password));
    await this.signInService.signIn(id, { method: 'password' });
    return this.repo.findById(id);
  }

  @Post('sign-in')
  @HttpCode(200)
  async signIn(@Body({ schema: signInSchema }) body: SignInDto) {
    const found = await this.repo.findCredentials(body.email);
    // verify() com hash ausente compara contra um hash fictício: o tempo de resposta
    // não revela quais e-mails existem.
    const valido = await this.passwordHasher.verify(body.password, found?.passwordHash);
    if (!valido || !found?.passwordHash) {
      throw new UnauthorizedException('E-mail ou senha inválidos');
    }
    await this.signInService.signIn(found.id, { method: 'password' });
    return { ok: true };
  }

  @Post('sign-out')
  @HttpCode(204)
  async signOut() {
    await this.signInService.signOut();
  }
}

@Module({
  imports: [ColaboradoresModule],
  controllers: [AuthController],
  providers: [SessionAuth],
})
export class AuthModule {}

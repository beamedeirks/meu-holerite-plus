import { Injectable, type OnModuleInit } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { Colaborador } from '../simulacao/domain/tipos.js';
import { COLABORADORES_SEED, SENHA_DEMO } from './colaboradores.seed.js';

interface ColaboradorRow extends Colaborador {
  passwordHash: string | null;
}

const normalizar = (email: string) => email.trim().normalize('NFC').toLowerCase();
const semHash = ({ passwordHash: _, ...c }: ColaboradorRow): Colaborador => structuredClone(c);

/**
 * Repositório em memória. Troque o corpo dos métodos pela integração real
 * (banco de dados / API do RH); o resto da aplicação só enxerga `Colaborador`.
 */
@Injectable()
export class ColaboradoresRepository implements OnModuleInit {
  private readonly rows = new Map<string, ColaboradorRow>();

  constructor(private readonly passwordHasher: PasswordHasher) {}

  async onModuleInit() {
    const hash = await this.passwordHasher.hash(SENHA_DEMO);
    for (const c of COLABORADORES_SEED) {
      this.rows.set(c.id, { ...structuredClone(c), email: normalizar(c.email), passwordHash: hash });
    }
  }

  async findById(id: string): Promise<Colaborador | null> {
    const row = this.rows.get(id);
    return row ? semHash(row) : null;
  }

  async findCredentials(email: string): Promise<{ colaborador: Colaborador; passwordHash: string | null } | null> {
    const alvo = normalizar(email);
    const row = [...this.rows.values()].find((r) => r.email === alvo);
    return row ? { colaborador: semHash(row), passwordHash: row.passwordHash } : null;
  }
}

import type { LancamentoHolerite } from '../src/simulacao/domain/tipos.js';
import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { fileURLToPath } from 'node:url';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { SENHA_DEMO } from './../src/colaboradores/colaboradores.seed.js';
import type { Database } from './../src/db/database.js';
import { CONEXAO_BANCO } from './../src/db/db.module.js';
import { semearDemonstracao } from './../src/db/seed.js';

describe('Meu Holerite+ (e2e)', () => {
  const pglite = new PGlite(); // PostgreSQL em processo: não precisa do Docker para testar
  let app: INestApplication;

  beforeAll(async () => {
    const db = drizzle({ client: pglite });
    // As migrations reais: o teste também valida o SQL versionado.
    await migrate(db, { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) });
    const hasherBarato = new PasswordHasher({ logN: 10 }); // o padrão é lento de propósito
    await semearDemonstracao(db as unknown as Database, hasherBarato);

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(CONEXAO_BANCO)
      .useValue(db)
      .overrideProvider(PasswordHasher)
      .useValue(hasherBarato)
      .compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close(); // o DrizzleModule fecha a conexão (o PGlite) junto
  });

  const http = () => request(app.getHttpServer());

  const login = async (email: string, password = SENHA_DEMO) => {
    const res = await http().post('/api/auth/sign-in').send({ email, password });
    const cookie = [res.headers['set-cookie']].flat().filter(Boolean).map((c) => String(c).split(';')[0]);
    return { res, cookie };
  };

  describe('login e simulação', () => {
    it('recusa simulação sem sessão', async () => {
      await http().get('/api/simulacao').expect(401);
    });

    it('recusa senha errada e e-mail inexistente da mesma forma', async () => {
      expect((await login('ana.souza@exemplo.com', 'errada')).res.status).toBe(401);
      expect((await login('ninguem@exemplo.com')).res.status).toBe(401);
    });

    it('simula com os dados do colaborador logado', async () => {
      const { res, cookie } = await login('ana.souza@exemplo.com');
      expect(res.status).toBe(200);

      const inicial = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      expect(inicial.body.resultado.regime).toBe('CLT');

      const novo = { ...inicial.body.parametros, diasVendidos: 10 };
      const sim = await http().post('/api/simulacao').set('Cookie', cookie).send(novo).expect(200);
      expect(sim.body.resultado.ferias.diasVendidos).toBe(10);
      // 15 dias já programados no seed: o card calcula o saldo
      expect(sim.body.resultado.ferias).toMatchObject({ diasProgramados: 15, diasRestantes: 15, diasGozados: 5 });
    });

    it('valida os parâmetros da simulação', async () => {
      const { cookie } = await login('ana.souza@exemplo.com');
      const inicial = await http().get('/api/simulacao').set('Cookie', cookie);
      await http()
        .post('/api/simulacao')
        .set('Cookie', cookie)
        .send({ ...inicial.body.parametros, diasVendidos: 20 })
        .expect(400);
    });
  });

  describe('perfil (PATCH /api/me)', () => {
    it('lê o perfil vindo do banco, com valores em reais', async () => {
      const { cookie } = await login('ana.souza@exemplo.com');
      const me = await http().get('/api/me').set('Cookie', cookie).expect(200);
      expect(me.body).toMatchObject({ nome: 'Ana Souza', salario: 7500, regime: 'CLT' });
      expect(me.body.clt.valeAlimentacao).toBe(900);
      expect(me.body.horasMediasSemanaisPorMes).toHaveLength(12);
      expect(me.body).not.toHaveProperty('passwordHash');
    });

    it('altera dados e a simulação passa a usá-los na hora', async () => {
      const { cookie } = await login('bruno.lima@exemplo.com');
      const horas = [44, 44, 44, 44, 44, 44, 44, 44, 44, 44, 44, 44];
      const res = await http()
        .patch('/api/me')
        .set('Cookie', cookie)
        .send({ salario: 5000.5, dependentes: 1, horasMediasSemanaisPorMes: horas, clt: { valeAlimentacao: 850.25 } })
        .expect(200);
      expect(res.body).toMatchObject({ salario: 5000.5, dependentes: 1, horasMediasSemanaisPorMes: horas });
      expect(res.body.clt).toMatchObject({ valeAlimentacao: 850.25, descontoValeAlimentacao: 70 });

      const sim = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      expect(sim.body.resultado.mensal.proventos.salario).toBe(5000.5);
      expect(sim.body.parametros.valeAlimentacao).toBe(850.25);
    });

    it('salva convênios e contribuição sindical e desconta na simulação', async () => {
      const { cookie } = await login('ana.souza@exemplo.com');
      const antes = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      expect(antes.body.parametros).toMatchObject({ descontoConvenioMedico: 180, descontoConvenioOdontologico: 32.9 });

      const res = await http()
        .patch('/api/me')
        .set('Cookie', cookie)
        .send({ clt: { descontoConvenioMedico: 210.4, descontoConvenioOdontologico: 0, contribuicaoSindical: 55 } })
        .expect(200);
      expect(res.body.clt).toMatchObject({ descontoConvenioMedico: 210.4, descontoConvenioOdontologico: 0, contribuicaoSindical: 55 });

      const depois = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      const m = depois.body.resultado.mensal;
      expect(m).toMatchObject({ descontoConvenioMedico: 210.4, descontoConvenioOdontologico: 0, contribuicaoSindical: 55 });
      expect(m.liquido).toBeCloseTo(antes.body.resultado.mensal.liquido + 180 + 32.9 - 210.4 - 55, 2);

      await http().patch('/api/me').set('Cookie', cookie).send({ clt: { contribuicaoSindical: -5 } }).expect(400);
    });

    it('salva fechamento do banco e dias de sobreaviso por mês', async () => {
      const { cookie } = await login('ana.souza@exemplo.com');
      const me = await http().get('/api/me').set('Cookie', cookie).expect(200);
      expect(me.body.diasSobreavisoPorMes).toEqual([2, 4, 5, 2, 7, 2, 3, 4, 2, 6, 2, 3]);
      expect(me.body.clt).toMatchObject({ periodoFechamentoBanco: 3, diaFechamentoBanco: 20, horasPorDiaSobreaviso: 24 });

      const dias = [0, 2, 2, 5, 7, 2, 2, 3, 2, 6, 2, 4];
      const res = await http()
        .patch('/api/me')
        .set('Cookie', cookie)
        .send({ diasSobreavisoPorMes: dias, clt: { periodoFechamentoBanco: 6, diaFechamentoBanco: 25 } })
        .expect(200);
      expect(res.body.diasSobreavisoPorMes).toEqual(dias);
      expect(res.body.clt).toMatchObject({ periodoFechamentoBanco: 6, diaFechamentoBanco: 25, mesReferenciaFechamentoBanco: 12 });

      const sim = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      expect(sim.body.resultado.bancoDeHoras.fechamento.ciclos.map((c: { fim: string }) => c.fim)).toEqual([
        `${sim.body.parametros.ano}-06-25`,
        `${sim.body.parametros.ano}-12-25`,
      ]);
      expect(sim.body.resultado.sobreavisoAno.dias).toBe(37);

      await http().patch('/api/me').set('Cookie', cookie).send({ clt: { periodoFechamentoBanco: 4 } }).expect(400);
      await http().patch('/api/me').set('Cookie', cookie).send({ diasSobreavisoPorMes: [40, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }).expect(400);
    });

    it('salva salário por mês e lançamentos do holerite sem mexer no resto do mês', async () => {
      const { cookie } = await login('ana.souza@exemplo.com');
      const antes = await http().get('/api/me').set('Cookie', cookie).expect(200);
      const vazio = { horasSobreaviso: null, horasBancoNormal: null, horasBanco100: null };
      const lancamentos: LancamentoHolerite[] = Array.from({ length: 12 }, () => vazio);
      lancamentos[2] = { horasSobreaviso: 95 + 38 / 60, horasBancoNormal: 56 + 39 / 60, horasBanco100: 9.25 };
      const salarios = [7600, 7600, 7600, 7600, 7600, 7600, null, null, null, null, null, null];

      const res = await http()
        .patch('/api/me')
        .set('Cookie', cookie)
        .send({ salarioPorMes: salarios, lancamentosPorMes: lancamentos, clt: { periodoFechamentoBanco: 3, diaFechamentoBanco: 20 } })
        .expect(200);
      expect(res.body.salarioPorMes).toEqual(salarios);
      expect(res.body.lancamentosPorMes[2].horasSobreaviso).toBeCloseTo(95.6333, 4); // guardado em minutos: 5738
      expect(res.body.lancamentosPorMes[2]).toMatchObject({ horasBancoNormal: 56.65, horasBanco100: 9.25 });
      expect(res.body.lancamentosPorMes[3]).toEqual(vazio);
      // horas e dias de sobreaviso continuam os mesmos
      expect(res.body.horasMediasSemanaisPorMes).toEqual(antes.body.horasMediasSemanaisPorMes);
      expect(res.body.diasSobreavisoPorMes).toEqual(antes.body.diasSobreavisoPorMes);

      const sim = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      const mar = await http()
        .post('/api/simulacao')
        .set('Cookie', cookie)
        .send({ ...sim.body.parametros, mesReferencia: 3 })
        .expect(200);
      const m = mar.body.resultado.mensal;
      expect(m.proventos.salario).toBe(7600);
      expect(m.sobreavisoLancado).toBe(true);
      expect(m.bancoLancado).toMatchObject({ horasNormal: 56.65, horas100: 9.25 });

      await http()
        .patch('/api/me')
        .set('Cookie', cookie)
        .send({ lancamentosPorMes: [{ horasSobreaviso: 800, horasBancoNormal: null, horasBanco100: null }, ...lancamentos.slice(1)] })
        .expect(400);
      await http().patch('/api/me').set('Cookie', cookie).send({ salarioPorMes: [1, 2] }).expect(400);

      // 13º com média das variáveis: padrão DSR nas HE; dá para trocar no perfil
      expect(res.body.clt.dsrSobreVariaveis).toBe('horas_extras');
      expect(mar.body.resultado.decimoTerceiro.media.horasSobreaviso).toBeGreaterThan(0);
      const semDsr = await http().patch('/api/me').set('Cookie', cookie).send({ clt: { dsrSobreVariaveis: 'nenhum' } }).expect(200);
      expect(semDsr.body.clt.dsrSobreVariaveis).toBe('nenhum');
      const sim2 = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      expect(sim2.body.parametros.dsrSobreVariaveis).toBe('nenhum');
      expect(sim2.body.resultado.decimoTerceiro.media.dsr).toBe('nenhum');
      await http().patch('/api/me').set('Cookie', cookie).send({ clt: { dsrSobreVariaveis: 'sempre' } }).expect(400);
      // adiantamento fixo em 40%: não é mais configurável
      await http().patch('/api/me').set('Cookie', cookie).send({ clt: { percentualAdiantamento: 0.5 } }).expect(400);

      // PPR por mês de referência: IR exclusivo, fora do salário
      const ppr = Array(12).fill(0);
      ppr[2] = 10000;
      const comPpr = await http().patch('/api/me').set('Cookie', cookie).send({ pprPorMes: ppr }).expect(200);
      expect(comPpr.body.pprPorMes).toEqual(ppr);
      expect(comPpr.body.salarioPorMes).toEqual(salarios); // o resto do mês continua igual
      const simPpr = await http()
        .post('/api/simulacao')
        .set('Cookie', cookie)
        .send({ ...sim.body.parametros, mesReferencia: 3 })
        .expect(200);
      expect(simPpr.body.resultado.mensal.ppr).toMatchObject({ bruto: 10000, ir: 139.75 });
      expect(simPpr.body.resultado.mensal.proventos.ppr).toBe(10000);
      expect(simPpr.body.resultado.mensal.inss).toBe(m.inss); // PPR fora do INSS
      await http().patch('/api/me').set('Cookie', cookie).send({ pprPorMes: [-1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] }).expect(400);

      // Abono indenizatório em 2 parcelas: sem INSS/FGTS, com IR
      const abono = Array(12).fill(0);
      abono[4] = abono[5] = 165;
      const comAbono = await http().patch('/api/me').set('Cookie', cookie).send({ abonoPorMes: abono }).expect(200);
      expect(comAbono.body.abonoPorMes).toEqual(abono);
      expect(comAbono.body.pprPorMes).toEqual(ppr);
      const mai = await http()
        .post('/api/simulacao')
        .set('Cookie', cookie)
        .send({ ...sim.body.parametros, mesReferencia: 5 })
        .expect(200);
      expect(mai.body.resultado.mensal.proventos.abonoIndenizatorio).toBe(165);
      expect(mai.body.resultado.mensal.baseInss).toBe(mai.body.resultado.mensal.bruto - 165);
    });

    it('conferência do holerite: grava o valor pago e compara com o devido', async () => {
      const { cookie } = await login('bruno.lima@exemplo.com');
      const vazio: Record<'sobreaviso' | 'bancoNormal' | 'banco100' | 'dsr', number | null> = { sobreaviso: null, bancoNormal: null, banco100: null, dsr: null };
      const pagos = Array.from({ length: 12 }, () => ({ ...vazio }));
      pagos[2] = { ...vazio, sobreaviso: 100 };
      const salvo = await http().patch('/api/me').set('Cookie', cookie).send({ valoresPagosPorMes: pagos }).expect(200);
      expect(salvo.body.valoresPagosPorMes).toEqual(pagos);
      const sim = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      const conf = sim.body.resultado.conferenciaHolerite;
      expect(conf.meses).toHaveLength(1);
      expect(conf.meses[0].linhas[0]).toMatchObject({ linha: 'sobreaviso', pago: 100 });
      expect(conf.meses[0].linhas[0].diferenca).toBeCloseTo(conf.meses[0].linhas[0].devido - 100, 2);
      pagos[2] = { ...vazio, dsr: -1 };
      await http().patch('/api/me').set('Cookie', cookie).send({ valoresPagosPorMes: pagos }).expect(400);
      await http().patch('/api/me').set('Cookie', cookie).send({ valoresPagosPorMes: [vazio] }).expect(400);
    });

    it('férias programadas: grava, recalcula o mês e valida a CLT', async () => {
      const { cookie } = await login('bruno.lima@exemplo.com');
      const ano = new Date().getFullYear();
      const ferias = [
        { inicio: `${ano}-07-06`, dias: 20, diasVendidos: 10 },
        { inicio: `${ano}-11-09`, dias: 10, diasVendidos: 0 },
      ];
      const salvo = await http().patch('/api/me').set('Cookie', cookie).send({ feriasProgramadas: ferias }).expect(200);
      expect(salvo.body.feriasProgramadas).toEqual(ferias);

      const sim = await http().get('/api/simulacao').set('Cookie', cookie).expect(200);
      const jul = await http()
        .post('/api/simulacao')
        .set('Cookie', cookie)
        .send({ ...sim.body.parametros, mesReferencia: 7 })
        .expect(200);
      const r = jul.body.resultado;
      expect(r.feriasProgramadas).toHaveLength(2);
      expect(r.feriasProgramadas[0]).toMatchObject({ mes: 7, fim: `${ano}-07-25`, diasGozados: 20, diasVendidos: 10 });
      expect(r.mensal.ferias).toMatchObject({ diasNoMes: 20, diasTrabalhados: 10 });
      expect(r.mensal.ferias.recibos).toHaveLength(1);

      // um período de 14+ dias é obrigatório ao dividir; sem sobreposição; até 3 períodos
      const enviar = (f: unknown) => http().patch('/api/me').set('Cookie', cookie).send({ feriasProgramadas: f });
      await enviar([{ inicio: `${ano}-03-02`, dias: 10, diasVendidos: 0 }, { inicio: `${ano}-08-03`, dias: 10, diasVendidos: 0 }]).expect(400);
      await enviar([{ inicio: `${ano}-03-02`, dias: 20, diasVendidos: 0 }, { inicio: `${ano}-03-15`, dias: 5, diasVendidos: 0 }]).expect(400);
      await enviar([{ inicio: `${ano}-03-02`, dias: 20, diasVendidos: 11 }]).expect(400);
      await enviar([{ inicio: `${ano}-03-02`, dias: 4, diasVendidos: 0 }]).expect(400);
      await enviar([{ inicio: `${ano + 1}-03-02`, dias: 20, diasVendidos: 0 }]).expect(400);

      // lista vazia remove as férias do ano
      const limpo = await enviar([]).expect(200);
      expect(limpo.body.feriasProgramadas).toEqual([]);
    });

    it('troca de regime cria a configuração do novo regime', async () => {
      const { cookie } = await login('carla.mendes@exemplo.com');
      const clt = await http().patch('/api/me').set('Cookie', cookie).send({ regime: 'CLT' }).expect(200);
      expect(clt.body.regime).toBe('CLT');
      expect(clt.body.clt).toMatchObject({ tratamentoHorasExtras: 'banco', formaPagamento: 'integral' });

      // ao voltar para PJ, a configuração anterior foi preservada
      const pj = await http().patch('/api/me').set('Cookie', cookie).send({ regime: 'PJ' }).expect(200);
      expect(pj.body.pj).toMatchObject({ diasRecessoRemunerado: 15, pagaHoraExcedente: true });
    });

    it('recusa campos desconhecidos ou fora dos limites', async () => {
      const { cookie } = await login('ana.souza@exemplo.com');
      await http().patch('/api/me').set('Cookie', cookie).send({ email: 'outro@exemplo.com' }).expect(400);
      await http().patch('/api/me').set('Cookie', cookie).send({ id: 'c-999' }).expect(400);
      await http().patch('/api/me').set('Cookie', cookie).send({ salario: -1 }).expect(400);
      await http().patch('/api/me').set('Cookie', cookie).send({ horasMediasSemanaisPorMes: [40] }).expect(400);
    });

    it('exige sessão', async () => {
      await http().patch('/api/me').send({ nome: 'Invasor' }).expect(401);
    });
  });

  describe('cadastro (POST /api/auth/sign-up)', () => {
    const nova = {
      email: 'Maria.Nova@Exemplo.com ',
      password: 'senha-forte-123',
      nome: 'Maria Nova',
      cargo: 'Analista Financeira',
      regime: 'CLT',
      salario: 6200.9,
      horasSemanaisContrato: 40,
      dataAdmissao: '2025-02-03',
    };
    const cookieDe = (res: request.Response) =>
      [res.headers['set-cookie']].flat().filter(Boolean).map((c) => String(c).split(';')[0]);

    it('cria a conta, já entra e simula com os dados informados', async () => {
      const res = await http().post('/api/auth/sign-up').send(nova).expect(201);
      expect(res.body).toMatchObject({ email: 'maria.nova@exemplo.com', salario: 6200.9, regime: 'CLT', dependentes: 0 });
      expect(res.body.clt).toMatchObject({ tratamentoHorasExtras: 'banco', formaPagamento: 'integral' });
      // sem horas cadastradas: todos os meses valem a jornada contratada
      expect(res.body.horasMediasSemanaisPorMes).toEqual(Array(12).fill(40));
      expect(res.body).not.toHaveProperty('passwordHash');

      const sim = await http().get('/api/simulacao').set('Cookie', cookieDe(res)).expect(200);
      expect(sim.body.resultado.mensal.proventos.salario).toBe(6200.9);
    });

    it('depois consegue entrar com e-mail e senha', async () => {
      const { res } = await login('maria.nova@exemplo.com', 'senha-forte-123');
      expect(res.status).toBe(200);
    });

    it('recusa e-mail já cadastrado (sem diferenciar maiúsculas)', async () => {
      await http().post('/api/auth/sign-up').send({ ...nova, email: 'MARIA.NOVA@exemplo.com' }).expect(409);
    });

    it('cria PJ com a configuração PJ', async () => {
      const res = await http()
        .post('/api/auth/sign-up')
        .send({ ...nova, email: 'pj.nova@exemplo.com', regime: 'PJ', salario: 15000 })
        .expect(201);
      expect(res.body.pj).toMatchObject({ aliquotaImpostos: 0.06, pagaHoraExcedente: false });
      expect(res.body.clt).toBeUndefined();
    });

    it('valida os dados', async () => {
      const base = { ...nova, email: 'valida@exemplo.com' };
      await http().post('/api/auth/sign-up').send({ ...base, password: 'curta' }).expect(400);
      await http().post('/api/auth/sign-up').send({ ...base, email: 'nao-e-email' }).expect(400);
      await http().post('/api/auth/sign-up').send({ ...base, horasSemanaisContrato: 80 }).expect(400);
      await http().post('/api/auth/sign-up').send({ ...base, regime: 'CLT', extra: true }).expect(400);
      const { nome: _, ...semNome } = base;
      await http().post('/api/auth/sign-up').send(semNome).expect(400);
    });
  });
});

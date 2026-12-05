import { Test } from '@nestjs/testing';
import { StandardSchemaValidationPipe, type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from './../src/app.module.js';
import { SENHA_DEMO } from './../src/colaboradores/colaboradores.seed.js';

describe('Login e simulação (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new StandardSchemaValidationPipe());
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  const login = async (email: string, password = SENHA_DEMO) => {
    const res = await request(app.getHttpServer()).post('/api/auth/sign-in').send({ email, password });
    const cookie = [res.headers['set-cookie']].flat().filter(Boolean).map((c) => String(c).split(';')[0]);
    return { res, cookie };
  };

  it('recusa simulação sem sessão', async () => {
    await request(app.getHttpServer()).get('/api/simulacao').expect(401);
  });

  it('recusa senha errada', async () => {
    const { res } = await login('ana.souza@exemplo.com', 'errada');
    expect(res.status).toBe(401);
  });

  it('simula com os dados do colaborador logado', async () => {
    const { res, cookie } = await login('ana.souza@exemplo.com');
    expect(res.status).toBe(200);

    const inicial = await request(app.getHttpServer()).get('/api/simulacao').set('Cookie', cookie).expect(200);
    expect(inicial.body.resultado.regime).toBe('CLT');

    const novo = { ...inicial.body.parametros, diasVendidos: 10 };
    const sim = await request(app.getHttpServer()).post('/api/simulacao').set('Cookie', cookie).send(novo).expect(200);
    expect(sim.body.resultado.ferias.diasVendidos).toBe(10);
  });

  it('valida os parâmetros', async () => {
    const { cookie } = await login('ana.souza@exemplo.com');
    const inicial = await request(app.getHttpServer()).get('/api/simulacao').set('Cookie', cookie);
    await request(app.getHttpServer())
      .post('/api/simulacao')
      .set('Cookie', cookie)
      .send({ ...inicial.body.parametros, diasVendidos: 20 })
      .expect(400);
  });
});

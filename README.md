# Meu Holerite+

Simule banco de horas, 13º, férias (com venda de dias) e salário mensal a partir do seu perfil e das suas horas médias no ano.

- `apps/api`: NestJS (regras de cálculo, login, dados do colaborador)
- `apps/web`: React + Vite

## Rodando

```bash
npm run install:all
npm run dev:api   # terminal 1 → http://localhost:3000
npm run dev:web   # terminal 2 → http://localhost:5173
```

Usuários de demonstração (senha `demo1234`): `ana.souza@exemplo.com` (CLT, banco de horas, adiantamento + sobreaviso), `bruno.lima@exemplo.com` (CLT, HE paga, admitido em 2026), `carla.mendes@exemplo.com` (PJ).

## Testes

```bash
npm test
```

Regras de negócio, arquitetura e skills: veja [CLAUDE.md](CLAUDE.md).

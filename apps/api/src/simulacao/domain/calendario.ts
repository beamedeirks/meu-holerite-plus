/**
 * Datas de pagamento.
 * Regra do 5º dia útil (CLT art. 459 §1º): o sábado conta como dia útil; domingos e
 * feriados não. Consideramos só os feriados nacionais: feriados estaduais/municipais
 * e o calendário da empresa podem antecipar ou adiar a data.
 */

const iso = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Domingo de Páscoa (algoritmo de Meeus/Butcher). */
function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(ano, mes - 1, dia);
}

export function feriadosNacionais(ano: number): Set<string> {
  const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map(
    (md) => `${ano}-${md}`,
  );
  const sextaSanta = pascoa(ano);
  sextaSanta.setDate(sextaSanta.getDate() - 2);
  return new Set([...fixos, iso(sextaSanta)]);
}

function ehDiaUtil(d: Date): boolean {
  return d.getDay() !== 0 && !feriadosNacionais(d.getFullYear()).has(iso(d));
}

/** 5º dia útil do mês seguinte à competência (mes: 1..12). */
export function quintoDiaUtilAposCompetencia(ano: number, mes: number): string {
  const d = new Date(ano, mes, 1); // mês seguinte (Date usa mês 0..11)
  let uteis = 0;
  for (;;) {
    if (ehDiaUtil(d)) uteis++;
    if (uteis === 5) return iso(d);
    d.setDate(d.getDate() + 1);
  }
}

/** Dia 20 da competência; se não for dia útil, antecipa para o dia útil anterior. */
export function dataAdiantamento(ano: number, mes: number): string {
  const d = new Date(ano, mes - 1, 20);
  while (!ehDiaUtil(d)) d.setDate(d.getDate() - 1);
  return iso(d);
}

/**
 * Fator de DSR do mês: dias de descanso (domingos e feriados nacionais) ÷ dias úteis
 * (segunda a sábado que não são feriado). Reflexo das variáveis habituais no descanso
 * semanal remunerado (Lei 605/49, art. 7º; Súmula 172 do TST para horas extras).
 */
export function fatorDSR(ano: number, mes: number): number {
  const { uteis, descanso } = diasUteisEDescanso(ano, mes);
  return descanso / uteis;
}

/** Dias úteis (sábado conta) e de descanso (domingos + feriados nacionais) do mês. */
export function diasUteisEDescanso(ano: number, mes: number): { uteis: number; descanso: number } {
  let uteis = 0;
  let descanso = 0;
  for (const d = new Date(ano, mes - 1, 1); d.getMonth() === mes - 1; d.setDate(d.getDate() + 1)) {
    if (ehDiaUtil(d)) uteis++;
    else descanso++;
  }
  return { uteis, descanso };
}

const deIso = (s: string) => {
  const [a, m, d] = s.split('-').map(Number);
  return new Date(a, m - 1, d);
};

/** Último dia de descanso de férias que começam em `inicio` e duram `dias` dias corridos. */
export function fimDasFerias(inicio: string, dias: number): string {
  const d = deIso(inicio);
  d.setDate(d.getDate() + dias - 1);
  return iso(d);
}

/**
 * Pagamento das férias (CLT art. 145): até 2 dias antes do início. Se esse dia não for útil,
 * antecipa para o dia útil anterior.
 */
export function dataPagamentoFerias(inicio: string): string {
  const d = deIso(inicio);
  d.setDate(d.getDate() - 2);
  while (!ehDiaUtil(d)) d.setDate(d.getDate() - 1);
  return iso(d);
}

/** Dias corridos de férias em cada mês do ano (jan..dez); dias fora do ano não contam. */
export function diasDeFeriasPorMes(inicio: string, dias: number, ano: number): number[] {
  const porMes = Array<number>(12).fill(0);
  const d = deIso(inicio);
  for (let i = 0; i < dias; i++) {
    if (d.getFullYear() === ano) porMes[d.getMonth()]++;
    d.setDate(d.getDate() + 1);
  }
  return porMes;
}

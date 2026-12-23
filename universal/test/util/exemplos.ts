// Arquivos fictícios de assuntos variados, para conferir a escolha dos gráficos pelo caminho completo (arquivo → painel).
const NL = String.fromCharCode(10);
const linhas = (n: number, f: (i: number) => (string | number)[]) => Array.from({ length: n }, (_, i) => f(i).join(';'));
const de = <T>(a: T[], i: number): T => a[((i % a.length) + a.length) % a.length]!;
const dia = (i: number) => `${String((i % 27) + 1).padStart(2, '0')}/${String((i % 10) + 1).padStart(2, '0')}/2025`;

export const EXEMPLOS: Record<string, string> = {
  vendas: ['data;regiao;vendedor;status;quantidade;valor', ...linhas(200, (i) => [dia(i), de(['Norte', 'Sul', 'Leste', 'Oeste', 'Centro'], i * 7 + (i % 3)), de(['Ana', 'Bruno', 'Carla', 'Davi', 'Elisa', 'Fábio', 'Gina'], i * 5), de(['Pago', 'Pendente', 'Cancelado'], i % 4), (i % 9) + 1, `${((i % 9) + 1) * (20 + (i % 5))},50`])].join(NL),
  pessoas: ['setor;cargo;escolaridade;ativo', ...linhas(90, (i) => [de(['Saúde', 'Educação', 'Obras', 'Finanças'], i * 3 + (i % 5)), de(['Técnico', 'Analista', 'Gestor'], i % 7), de(['Fundamental', 'Médio', 'Superior', 'Pós', 'Mestrado'], i % 11), i % 6 ? 'Sim' : 'Não'])].join(NL),
  anos: ['ano;examinados;positivos;taxa;visitas;equipes', '2020;1000;50;5,0;4000;8', '2021;1200;72;6,0;4400;9', '2022;1500;60;4,0;5100;10', '2023;1600;96;6,0;5600;10', '2024;1800;54;3,0;6100;12'].join(NL),
  produtos: ['produto;preco;estoque;vendidos', 'Caneta;2,50;300;120', 'Lápis;1,20;500;260', 'Caderno;18,90;80;45', 'Mochila;149,00;20;9', 'Borracha;0,90;400;150', 'Régua;3,40;210;70'].join(NL),
  mapa: ['nome;categoria;data;quantidade;latitude;longitude', ...linhas(120, (i) => [de(['Sítio Um', 'Vila Dois', 'Serra Três'], i), de(['A', 'B', 'C'], i % 4), dia(i), (i % 17) + 1, `${(-4.4 + i * 0.001).toFixed(4)}`.replace('.', ','), `${(-40.9 + ((i * 7) % 50) * 0.002).toFixed(4)}`.replace('.', ',')])].join(NL),
  alunos: ['aluno;turma;matematica;portugues;faltas', ...linhas(60, (i) => [`Aluno ${i + 1}`, de(['A', 'B', 'C'], i), `${(4 + ((i * 7) % 60) / 10).toFixed(1)}`.replace('.', ','), `${(4 + ((i * 7) % 60) / 11 + (i % 3) / 5).toFixed(1)}`.replace('.', ','), i % 12])].join(NL),
  atendimento: ['canal;resultado;unidade;minutos', ...linhas(120, (i) => { const c = de(['Telefone', 'Balcão', 'Internet'], i); return [c, c === 'Internet' ? de(['Resolvido', 'Resolvido', 'Resolvido', 'Pendente'], i >> 2) : de(['Resolvido', 'Pendente'], i >> 1), de(['Centro', 'Bairro Alto', 'Vila Nova', 'Lagoa'], i * 7 + Math.floor(i / 12)), (i % 23) + 5]; })].join(NL),
  codigos: ['uf;estado;casos', ...linhas(80, (i) => [...de([['CE', 'Ceará'], ['PI', 'Piauí'], ['RN', 'Rio Grande do Norte'], ['PB', 'Paraíba'], ['PE', 'Pernambuco']], i * 3 + (i % 4)), (i % 13) + 1])].join(NL),
  largo: ['protocolo;abertura;encerramento;prazo;bairro;setor;origem;prioridade;tipo;equipe;urgente;reincidente;avaliado;custo;horas;distancia;nota;materiais;deslocamentos;pessoas;situacao;vazia;cidade;obs', ...linhas(150, (i) => [
    `P-${1000 + i}`, dia(i), dia(i + 3), dia(i + 9), `Bairro ${((i * i) % 34) + 1}`, de(['Obras', 'Saúde', 'Limpeza'], i), de(['App', 'Telefone', 'Balcão', 'Ofício'], i * 3), de(['Alta', 'Média', 'Baixa'], i >> 1), de(['Buraco', 'Luz', 'Lixo', 'Água', 'Poda'], i * 7), de(['E1', 'E2', 'E3', 'E4', 'E5', 'E6'], i >> 2),
    i % 3 ? 'Sim' : 'Não', i % 5 ? 'Não' : 'Sim', i % 4 ? 'Sim' : 'Não', `${(i % 40) * 12 + 30},00`, (i % 9) + 1, (i * 7) % 31, (i * 3) % 11, i % 6, i % 5, (i % 4) + 1, de(['Aberto', 'Fechado'], i >> 1), '', 'Tianguá', `Observação número ${i} escrita pelo atendente`])].join(NL),
  casos: ['ano;mes;municipio;casos;obitos', ...linhas(360, (i) => [de([2024, 2022, 2023], i), (i % 12) + 1, `Município ${((i * 7) % 40) + 1}`, (i * 5) % 37, i % 4])].join(NL),
  muitos: ['bairro;ocorrencias', ...linhas(300, (i) => [`Bairro ${((i * i) % 23) + 1}`, (i % 6) + 1])].join(NL),
};

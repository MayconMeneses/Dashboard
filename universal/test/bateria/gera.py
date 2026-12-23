# Gera os documentos fictícios da bateria e o gabarito, com as contas feitas aqui (fora do painel), para servirem de prova independente.
# Uso: python -I test/bateria/gera.py   (grava em test/bateria/arquivos e test/bateria/gabarito.json)
import json
import random
import shutil
from datetime import date, datetime, timedelta
from pathlib import Path
from statistics import mean

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI / 'arquivos'
G = {}
rnd = random.Random(20261222)


def br(v, casas=2):
    s = f'{abs(v):,.{casas}f}'.replace(',', '#').replace('.', ',').replace('#', '.')
    return ('-' if v < 0 else '') + s


def simples(v, casas=2):
    return f'{v:.{casas}f}'.replace('.', ',')


def d(x):
    return x.strftime('%d/%m/%Y')


def grava(nome, tabela, sep=';', **gab):
    (SAIDA / f'{nome}.csv').write_text('\n'.join(sep.join(str(c) for c in l) for l in tabela) + '\n', encoding='utf-8', newline='')
    G[nome] = gab


def por(regs, chave, val):
    out = {}
    for r in regs:
        out[r[chave]] = out.get(r[chave], 0) + r[val]
    return out


def lider(m):
    return max(m, key=m.get)


# grupo: em que etapa o documento entrou. Os três já serviram para corrigir regras; ver a primeira medição em test/bateria.test.ts
def contas_a_pagar():
    regs = []
    for i in range(140):
        v = round(rnd.uniform(80, 2400), 2)
        if i % 17 == 0:
            v = -v
        regs.append(dict(dt=date(2025, 1, 1) + timedelta(days=int(i * 2.6)), forn=rnd.choice(['Alfa', 'Beta', 'Gama', 'Delta']), cat=rnd.choices(['Energia', 'Aluguel', 'Manutenção'], [2, 5, 3])[0], v=v))
    total = round(sum(r['v'] for r in regs), 2)
    linhas = [['Prefeitura Modelo'], ['Contas a pagar - exercício 2025'], [''], ['Vencimento', 'Fornecedor', 'Categoria', 'Valor pago']]
    linhas += [[d(r['dt']), r['forn'], r['cat'], ('-R$ ' + br(-r['v'])) if r['v'] < 0 else 'R$ ' + br(r['v'])] for r in regs]
    linhas += [['TOTAL', '', '', 'R$ ' + br(total)]]
    grava('contas_a_pagar', linhas, grupo='ajuste', linhas=140, tempo=['Vencimento'], categorias=['Fornecedor', 'Categoria'], soma=['Valor pago'], unidades={'Valor pago': 'R$'},
          devem=[{'x': 'Vencimento', 'y': 'Valor pago'}, {'x': 'Categoria'}, {'x': 'Fornecedor'}], indicadores={'Total de Valor pago': total})


def folha():
    linhas = [['matricula', 'nome', 'setor', 'cargo', 'admissao', 'salario', 'horas_extras']]
    regs = []
    for i in range(90):
        r = dict(setor=['Saúde', 'Educação', 'Obras'][i % 3], sal=[2100, 4300, 3150][i % 3] + (i % 7) * 50, he=i % 9)
        regs.append(r)
        linhas.append([10200 + i * 13, f'Servidor {i + 1}', r['setor'], ['Técnico', 'Analista', 'Gestor'][(i // 3) % 3], d(date(2008, 3, 1) + timedelta(days=i * 61)), br(r['sal']), r['he']])
    grava('folha', linhas, grupo='ajuste', linhas=90, tempo=['admissao'], ids=['matricula'], categorias=['setor', 'cargo'], soma=['salario', 'horas_extras'], unidades={'salario': 'R$', 'horas_extras': None},
          devem=[{'x': 'setor'}, {'x': 'cargo'}, {'y': 'salario'}], indicadores={'Total de Salario': sum(r['sal'] for r in regs)}, apelidos={'Total de Salario': 'Total de Salário'})


def boletim():
    linhas = [['Aluno', 'Turma', 'Matemática', 'Português', 'Faltas', 'Situação']]
    n1 = []
    for i in range(72):
        a = round(3 + ((i * 7) % 68) / 10, 1)
        b = round(4 + ((i * 11) % 57) / 10, 1)
        n1.append(a)
        linhas.append([f'Aluno {i + 1}', ['6A', '6B', '7A'][i % 3], simples(a, 1), simples(b, 1), (i * 3) % 14, 'Aprovado' if (a + b) / 2 >= 6 else 'Recuperação'])
    grava('boletim', linhas, grupo='ajuste', linhas=72, categorias=['Turma', 'Situação'], media=['Matemática', 'Português'], soma=['Faltas'], unidades={'Matemática': None, 'Faltas': None},
          devem=[{'x': 'Situação'}, {'x': 'Turma'}, {'y': 'Matemática'}], indicadores={'Média de Matemática': round(mean(n1), 2)})


def atendimentos():
    linhas = [['id_atendimento', 'data', 'unidade', 'sexo', 'idade', 'cid', 'tempo_espera_min']]
    esp = []
    uni = {}
    for i in range(210):
        u = rnd.choices(['UBS Centro', 'UBS Norte', 'UBS Sul'], [6, 3, 1])[0]
        uni[u] = uni.get(u, 0) + 1
        t = rnd.randint(5, 95)
        esp.append(t)
        linhas.append([90001 + i, d(date(2025, 2, 1) + timedelta(days=i % 150)), u, 'F' if i % 5 < 3 else 'M', rnd.randint(1, 88), rnd.choice(['J00', 'I10', 'E11', 'M54']), t])
    grava('atendimentos', linhas, grupo='ajuste', linhas=210, tempo=['data'], ids=['id_atendimento'], categorias=['unidade', 'sexo', 'cid'], media=['idade', 'tempo_espera_min'], unidades={'idade': None, 'tempo_espera_min': None},
          devem=[{'x': 'data'}, {'x': 'unidade'}, {'x': 'cid'}, {'x': 'sexo'}, {'x|y': 'idade'}, {'x|y': 'tempo_espera_min'}], titulos=[[f'“{lider(uni)}” é o mais frequente', f'{br(uni[lider(uni)] / 210 * 100, 1).removesuffix(",0")}%']])


def meses_em_colunas():
    ms = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez']
    linhas = [['Produto'] + ms]
    tot = [0] * 12
    for i, p in enumerate(['Caderno', 'Caneta', 'Mochila', 'Lápis', 'Régua']):
        v = [100 + i * 40 + m * (6 - i) for m in range(12)]
        tot = [a + b for a, b in zip(tot, v)]
        linhas.append([p] + v)
    grava('meses_em_colunas', linhas, grupo='ajuste', evolucao_mensal=tot, total=sum(tot))


def estoque():
    linhas = [['codigo', 'produto', 'categoria', 'preco_unitario', 'estoque', 'valor_total']]
    vt = 0
    q = 0
    cat = {}
    for i in range(48):
        p = round(2.5 + (i * 37 % 190) * 0.75, 2)
        e = 5 + i * 13 % 80
        c = ['Papelaria', 'Limpeza', 'Informática', 'Copa'][i % 4]
        vt += round(p * e, 2)
        q += e
        cat[c] = cat.get(c, 0) + round(p * e, 2)
        linhas.append([f'{i + 41:05d}', f'Item {i + 1}', c, br(p), e, br(p * e)])
    grava('estoque', linhas, grupo='ajuste', linhas=48, ids=['codigo'], categorias=['categoria'], media=['preco_unitario'], soma=['estoque', 'valor_total'], unidades={'preco_unitario': 'R$', 'valor_total': 'R$', 'estoque': None},
          devem=[{'x': 'categoria'}, {'y': 'valor_total'}], indicadores={'Total de Valor total': round(vt, 2), 'Total de Estoque': q})


def sensores():
    linhas = [['data_hora', 'sensor', 'temperatura', 'umidade']]
    for i in range(240):
        t = datetime(2025, 5, 1) + timedelta(hours=i * 6)
        linhas.append([t.strftime('%Y-%m-%d %H:%M:%S'), ['S1', 'S2', 'S3'][i % 3], simples(22 + (i % 24) * 0.35, 1), 45 + i % 30])
    grava('sensores', linhas, grupo='ajuste', linhas=240, tempo=['data_hora'], categorias=['sensor'], media=['temperatura', 'umidade'], unidades={'temperatura': None}, devem=[{'x|y': 'temperatura'}, {'x|y': 'umidade'}, {'x': 'sensor'}])


def satisfacao():
    linhas = [['carimbo', 'canal', 'nota_atendimento', 'recomenda', 'comentario']]
    ns = []
    for i in range(130):
        n = [5, 4, 5, 3, 2, 5, 4, 1][i % 8]
        ns.append(n)
        linhas.append([d(date(2025, 6, 1) + timedelta(days=i % 90)), ['WhatsApp', 'Telefone', 'Balcão'][i % 3], n, 'Sim' if n > 3 else 'Não', f'Comentário número {i + 1} sobre o atendimento recebido no dia, com texto livre'])
    grava('satisfacao', linhas, grupo='ajuste', linhas=130, tempo=['carimbo'], categorias=['canal'], media=['nota_atendimento'], texto=['comentario'], unidades={'nota_atendimento': None}, devem=[{'x': 'canal'}, {'x|y': 'nota_atendimento'}, {'x': 'recomenda'}])


def faturas_euro():
    linhas = [['Fatura', 'Cliente', 'Emissão', 'Montante']]
    s = 0
    for i in range(60):
        v = round(150 + (i * 83 % 900) + 0.5, 2)
        s += v
        linhas.append([f'FT-{i + 1:04d}', ['Porto', 'Lisboa', 'Braga'][i % 3], d(date(2025, 1, 5) + timedelta(days=i * 5)), '€ ' + br(v)])
    grava('faturas_euro', linhas, grupo='ajuste', linhas=60, tempo=['Emissão'], categorias=['Cliente'], soma=['Montante'], unidades={'Montante': '€'}, devem=[{'x': 'Emissão', 'y': 'Montante'}, {'x': 'Cliente'}], indicadores={'Total de Montante': round(s, 2)})


def moedas_misturadas():
    linhas = [['Contrato', 'País', 'Valor']]
    for i in range(40):
        linhas.append([f'C{i + 1}', ['Brasil', 'Estados Unidos'][i % 2], ('R$ ' if i % 2 == 0 else 'US$ ') + br(1000 + i * 25)])
    grava('moedas_misturadas', linhas, grupo='ajuste', linhas=40, categorias=['País'], unidades={'Valor': None}, avisos=['mistura moedas'], sem_soma=['Valor'])


def minuscula():
    grava('minuscula', [['Filial', 'Clientes'], ['Centro', 120], ['Norte', 80], ['Sul', 40]], grupo='ajuste', linhas=3, soma=['Clientes'], devem=[{'y': 'Clientes'}], indicadores={'Total de Clientes': 240}, titulos=[['Centro', '50%']])


def uma_coluna():
    grava('uma_coluna', [['cidade']] + [[['Sobral', 'Tianguá', 'Ipu'][0 if i % 4 < 2 else i % 4 - 1]] for i in range(40)], grupo='ajuste', linhas=40, categorias=['cidade'], devem=[{'x': 'cidade'}], titulos=[['“Sobral” é o mais frequente', '50%']])


def quase_vazia():
    linhas = [['data', 'tipo', 'observacao', 'valor_multa']]
    s = 0
    for i in range(80):
        v = 100 + i if i % 20 == 0 else None
        s += v or 0
        linhas.append([d(date(2025, 1, 1) + timedelta(days=i * 3)), ['Leve', 'Grave'][i % 2] if i % 4 else '', '', br(v) if v else ''])
    grava('quase_vazia', linhas, grupo='ajuste', linhas=80, tempo=['data'], categorias=['tipo'], sem_grafico=['observacao'], devem=[{'x': 'tipo'}], indicadores={'Total de Valor multa': s})


def cabecalho_repetido():
    linhas = [['Mês', 'Vendas', 'Vendas', 'Meta']]
    for i, m in enumerate(['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho']):
        linhas.append([m, 100 + i * 10, 90 + i * 5, 120])
    grava('cabecalho_repetido', linhas, grupo='ajuste', linhas=6, colunas=4, tempo=['Mês'])


def pontas_incompletas():
    regs = [date(2025, 1, 25) + timedelta(days=i) for i in range(135)]  # 25/01 a 08/06: jan e jun incompletos
    linhas = [['data', 'pedidos']] + [[d(x), 10] for x in regs]
    grava('pontas_incompletas', linhas, grupo='ajuste', linhas=135, tempo=['data'], soma=['pedidos'], nao_dizer=['queda', 'jan/2025', 'jun/2025'])


def lucro_prejuizo():
    v = [12000, 8000, -3500, -9000, 4000, 15000]
    linhas = [['mes', 'resultado']] + [[f'{i + 1:02d}/2025', ('(' + br(-x) + ')') if x < 0 else br(x)] for i, x in enumerate(v)]
    grava('lucro_prejuizo', linhas, grupo='ajuste', linhas=6, tempo=['mes'], soma=['resultado'], minimo={'resultado': -9000})


def so_texto():
    (SAIDA / 'so_texto.txt').write_text('Ata da reunião.\nFoi discutida a reforma da praça.\nNada mais havendo, encerrou-se.\n', encoding='utf-8')
    G['so_texto'] = dict(grupo='ajuste', arquivo='so_texto.txt', sem_nenhum_grafico=True)


# ------------------------------------------------------------------ prova
def frota():
    linhas = [['placa', 'data', 'motorista', 'combustivel', 'km_rodado', 'litros', 'custo']]
    c = 0
    km = 0
    for i in range(160):
        k = 40 + i * 17 % 260
        cu = round(k * 0.71, 2)
        c += cu
        km += k
        linhas.append([['ABC1D23', 'QWE4F56', 'RTY7G89', 'UIO0H12'][i % 4], d(date(2025, 3, 1) + timedelta(days=i)), ['Davi', 'Elisa', 'Caio'][i % 3], 'Diesel' if i % 5 else 'Gasolina', k, simples(k / 9.5, 1), 'R$ ' + br(cu)])
    grava('frota', linhas, grupo='prova', linhas=160, tempo=['data'], categorias=['placa', 'motorista', 'combustivel'], soma=['km_rodado', 'litros', 'custo'], unidades={'custo': 'R$', 'km_rodado': None}, devem=[{'x': 'data'}, {'y': 'custo'}, {'x': 'combustivel'}, {'x': 'motorista'}, {'x': 'placa'}],
          indicadores={'Total de Custo': round(c, 2), 'Total de Km rodado': km}, titulos=[['“Diesel” é o mais frequente', '80%']])


def imoveis():
    linhas = [['bairro', 'area_m2', 'quartos', 'aluguel', 'condominio', 'mobiliado']]
    for i in range(85):
        a = 38 + i * 29 % 140
        linhas.append([['Centro', 'Praia', 'Jardim'][i * 5 % 3], a, 1 + a // 50, br(a * 28.5 + i % 9 * 10), br(180 + i % 6 * 40), 'Sim' if i % 3 == 0 else 'Não'])
    grava('imoveis', linhas, grupo='prova', linhas=85, categorias=['bairro'], unidades={'aluguel': 'R$', 'condominio': 'R$', 'area_m2': None}, devem=[{'x': 'bairro'}, {'x|y': 'aluguel'}, {'x|y': 'area_m2'}, {'x': 'mobiliado'}])


def municipios():
    linhas = [['cod_ibge', 'municipio', 'populacao', 'casos', 'incidencia_100mil', 'cobertura_vacinal']]
    p = 0
    k = 0
    for i in range(24):
        po = 8000 + i * i * 730
        ca = 4 + i * 3
        p += po
        k += ca
        linhas.append([2300000 + i * 101, f'Município {chr(65 + i)}', po, ca, simples(ca / po * 100000, 1), f'{60 + i % 13 * 3}%'])
    grava('municipios', linhas, grupo='prova', linhas=24, ids=['cod_ibge'], soma=['populacao', 'casos'], media=['incidencia_100mil', 'cobertura_vacinal'], unidades={'cobertura_vacinal': '%', 'casos': None}, devem=[{'x|y': 'populacao'}, {'x|y': 'casos'}], indicadores={'Total de Casos': k})


def chamados():
    linhas = [['numero_chamado', 'aberto_em', 'prioridade', 'categoria', 'dentro_do_prazo', 'horas_para_resolver']]
    n = 0
    for i in range(180):
        ok = i % 10 < 7
        n += ok
        linhas.append([f'CH{5000 + i}', (datetime(2025, 1, 2, 8) + timedelta(hours=i * 37)).strftime('%d/%m/%Y %H:%M'), ['Alta', 'Média', 'Baixa'][i % 3], ['Rede', 'Impressora', 'Sistema', 'Acesso'][i % 4], 'Sim' if ok else 'Não', simples(1 + i % 23 * 1.5, 1)])
    grava('chamados', linhas, grupo='prova', linhas=180, tempo=['aberto_em'], categorias=['prioridade', 'categoria'], unidades={'horas_para_resolver': None}, devem=[{'x': 'prioridade'}, {'x': 'categoria'}, {'x': 'dentro_do_prazo'}, {'x|y': 'horas_para_resolver'}], titulos=[['“Sim” é o mais frequente', '70%']])


def safras():
    linhas = [['safra', 'cultura', 'area_ha', 'producao_t', 'produtividade_kg_ha']]
    pr = 0
    for a in range(2018, 2025):
        for j, c in enumerate(['Milho', 'Feijão', 'Mandioca']):
            ar = 400 + j * 150 + (a - 2018) * 20
            q = round(ar * (3.2 + j * 1.4), 1)
            pr += q
            linhas.append([f'{a}/{a + 1}', c, ar, br(q, 1), round(q * 1000 / ar)])
    grava('safras', linhas, grupo='prova', linhas=21, tempo=['safra'], categorias=['cultura'], soma=['area_ha', 'producao_t'], media=['produtividade_kg_ha'], devem=[{'x': 'cultura'}, {'x|y': 'producao_t'}, {'x': 'safra'}], indicadores={'Total de Producao t': round(pr, 1)}, apelidos={'Total de Producao t': 'Total de Produção t'})


def dre():
    linhas = [['Mês', 'Receita bruta', 'Custos', 'Despesas', 'Lucro líquido']]
    lb = []
    for i, m in enumerate(['jan/25', 'fev/25', 'mar/25', 'abr/25', 'mai/25', 'jun/25', 'jul/25', 'ago/25']):
        r = 80000 + i * 5000
        c = 31000 + i * 900
        e = 22000 + i % 3 * 1500
        lb.append(r - c - e)
        linhas.append([m, br(r), br(c), br(e), br(r - c - e)])
    linhas.append(['Total', br(sum(80000 + i * 5000 for i in range(8))), br(sum(31000 + i * 900 for i in range(8))), br(sum(22000 + i % 3 * 1500 for i in range(8))), br(sum(lb))])
    grava('dre', linhas, grupo='prova', linhas=8, tempo=['Mês'], unidades={'Custos': 'R$', 'Despesas': 'R$'}, devem=[{'x|y': 'Lucro líquido'}, {'x|y': 'Receita bruta'}], titulos=[['Receita bruta', f'{br((115000 / 80000 - 1) * 100, 1)}%']])


def vendas_eua():
    linhas = [['Date', 'Region', 'Sales', 'Units']]
    s = 0
    u = 0
    for i in range(100):
        v = 1000 + i * 137 % 4000 + 0.25
        s += v
        u += 1 + i % 12
        linhas.append([(date(2025, 1, 13) + timedelta(days=i)).strftime('%m/%d/%Y'), ['East', 'West'][i % 2], f'"{v:,.2f}"', 1 + i % 12])
    grava('vendas_eua', linhas, sep=',', grupo='prova', linhas=100, tempo=['Date'], categorias=['Region'], soma=['Sales', 'Units'], devem=[{'x': 'Date'}, {'x': 'Region'}], indicadores={'Total de Sales': round(s, 2), 'Total de Units': u})


def biblioteca():
    linhas = [['isbn', 'titulo', 'genero', 'ano_publicacao', 'emprestimos']]
    e = 0
    for i in range(64):
        n = i * 7 % 31
        e += n
        linhas.append([9788500000000 + i * 137, f'Livro {i + 1}', ['Romance', 'Poesia', 'História', 'Infantil'][i % 4], 1960 + i * 11 % 64, n])
    grava('biblioteca', linhas, grupo='prova', linhas=64, ids=['isbn'], categorias=['genero'], soma=['emprestimos'], sem_soma=['ano_publicacao'], devem=[{'x': 'genero'}, {'x|y': 'emprestimos'}], indicadores={'Total de Emprestimos': e}, apelidos={'Total de Emprestimos': 'Total de Empréstimos'})


# ------------------------------------------------------------------ inédito: gabarito escrito antes da primeira medição; depois dela as regras foram ajustadas
def eleicao():
    linhas = [['candidato', 'partido', 'votos', 'percentual_validos', 'situacao']]
    v = [5200, 4100, 3300, 2100, 1500, 900, 600, 300]
    for i, x in enumerate(v):
        linhas.append([f'Candidatura {chr(65 + i)}', ['PAA', 'PBB', 'PCC'][i % 3], br(x, 0), simples(x / sum(v) * 100, 2) + '%', 'Eleito' if i < 3 else 'Não eleito'])
    grava('eleicao', linhas, grupo='inedito', linhas=8, categorias=['partido', 'situacao'], soma=['votos'], media=['percentual_validos'], unidades={'votos': None, 'percentual_validos': '%'}, devem=[{'x|y': 'votos'}, {'x': 'candidato'}], indicadores={'Total de Votos': sum(v)}, titulos=[['Candidatura A', f'{br(5200 / sum(v) * 100, 1)}%']])


def obras():
    regs = []
    for i in range(66):
        regs.append(dict(contrato=f'CT-{i + 1:03d}/2024', empresa=['Construtora Um', 'Construtora Dois', 'Construtora Três'][i % 3], inicio=(date(2024, 1, 10) + timedelta(days=i * 5)).isoformat(), valor_contrato=round(150000 + i * 7310.55, 2), execucao_percentual=(i * 7) % 101, situacao=['Em andamento', 'Concluída', 'Paralisada'][0 if i % 6 < 3 else 1 if i % 6 < 5 else 2]))
    (SAIDA / 'obras.json').write_text(json.dumps(regs, ensure_ascii=False), encoding='utf-8')
    G['obras'] = dict(grupo='inedito', arquivo='obras.json', linhas=66, ids=['contrato'], tempo=['inicio'], categorias=['empresa', 'situacao'], soma=['valor_contrato'], media=['execucao_percentual'], unidades={'valor_contrato': 'R$'}, devem=[{'x': 'inicio', 'y': 'valor_contrato'}, {'x': 'empresa'}, {'x': 'situacao'}, {'x|y': 'execucao_percentual'}], indicadores={'Total de Valor contrato': round(sum(r['valor_contrato'] for r in regs), 2)}, titulos=[['“Em andamento” é o mais frequente', '50%']])


def matriculas_por_ano():
    anos = list(range(2018, 2025))
    linhas = [['Município'] + anos]
    tot = [0] * 7
    for i in range(30):
        v = [900 + i * 31 + k * (12 - i % 5) for k in range(7)]
        tot = [a + b for a, b in zip(tot, v)]
        linhas.append([f'Cidade {i + 1}'] + v)
    (SAIDA / 'matriculas_por_ano.tsv').write_text('\n'.join('\t'.join(map(str, l)) for l in linhas), encoding='utf-8', newline='')
    G['matriculas_por_ano'] = dict(grupo='inedito', arquivo='matriculas_por_ano.tsv', linhas=30, colunas=8, evolucao_mensal=tot)


def campeonato():
    linhas = [['Posição', 'Time', 'Jogos', 'Vitórias', 'Gols pró', 'Saldo de gols', 'Aproveitamento']]
    gp = 0
    for i in range(20):
        g = 60 - i * 2
        gp += g
        linhas.append([i + 1, f'Clube {chr(65 + i)}', 38, 24 - i, g, 30 - i * 3, simples((24 - i) / 38 * 100, 1) + '%'])
    grava('campeonato', linhas, grupo='inedito', linhas=20, soma=['Vitórias', 'Gols pró'], media=['Aproveitamento'], ids=['Posição'], unidades={'Aproveitamento': '%'}, devem=[{'x|y': 'Vitórias'}, {'x|y': 'Saldo de gols'}], minimo={'Saldo de gols': -27})


def energia():
    ms = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
    linhas = [['referencia', 'consumo_kwh', 'valor_da_fatura', 'tarifa_media']]
    k = 0
    for i in range(24):
        c = 320 + i * 9 % 110
        k += c
        linhas.append([f'{ms[i % 12]}/{2023 + i // 12}', c, 'R$ ' + br(c * 0.92), 'R$ 0,92' if i % 2 else 'R$ 0,95'])
    grava('energia', linhas, grupo='inedito', linhas=24, tempo=['referencia'], soma=['consumo_kwh', 'valor_da_fatura'], media=['tarifa_media'], unidades={'valor_da_fatura': 'R$'}, devem=[{'x': 'referencia', 'y': 'valor_da_fatura'}, {'x|y': 'consumo_kwh'}])


def clientes():
    linhas = [['Código', 'Nome', 'Nascimento', 'Cidade', 'Renda mensal', 'Ativo']]
    for i in range(95):
        linhas.append([f'{i + 1:04d}', f'João Conceição {i + 1}', d(date(1950, 1, 1) + timedelta(days=i * 211)), ['Sobral', 'Tianguá', 'Camocim'][i % 3], br(1500 + i * 37.5), 'Sim' if i % 5 else 'Não'])
    (SAIDA / 'clientes.csv').write_bytes('\r\n'.join(';'.join(map(str, l)) for l in linhas).encode('cp1252'))
    G['clientes'] = dict(grupo='inedito', linhas=95, ids=['Código', 'Nome'], tempo=['Nascimento'], categorias=['Cidade'], unidades={'Renda mensal': 'R$'}, devem=[{'x': 'Cidade'}, {'x|y': 'Renda mensal'}, {'x': 'Ativo'}], titulos=[['“Sim” é o mais frequente', '80%']])


def exames():
    linhas = [['paciente_id', 'coleta', 'setor', 'glicemia_mg_dl', 'pressao_sistolica', 'resultado']]
    gl = []
    for i in range(120):
        g = 75 + i * 13 % 120
        nd = i % 12 == 5
        if not nd:
            gl.append(g)
        linhas.append([70010 + i * 3, d(date(2025, 3, 3) + timedelta(days=i)), ['Ambulatório', 'Emergência'][i % 2], 'N/D' if nd else g, 105 + i * 7 % 60, 'Alterado' if g > 125 else 'Normal'])
    grava('exames', linhas, grupo='inedito', linhas=120, ids=['paciente_id'], tempo=['coleta'], categorias=['setor', 'resultado'], media=['glicemia_mg_dl', 'pressao_sistolica'], devem=[{'x': 'resultado'}, {'x': 'setor'}, {'x|y': 'glicemia_mg_dl'}, {'x|y': 'pressao_sistolica'}], indicadores={'Média de Glicemia mg dl': round(mean(gl), 2)})


def fretes():
    linhas = [['UF', 'Destino', 'Peso (kg)', 'Frete']]
    tp = tf = 0
    for u in ['CE', 'PI', 'MA']:
        sp = sf = 0
        for i in range(15):
            p = 20 + (i * 11 + len(linhas)) % 90
            f = round(p * 1.35, 2)
            sp += p
            sf += f
            linhas.append([u, f'Rota {i % 5 + 1}', p, br(f)])
        linhas.append(['Subtotal', '', sp, br(sf)])
        tp += sp
        tf += sf
    linhas.append(['Total geral', '', tp, br(tf)])
    grava('fretes', linhas, sep='|', grupo='inedito', linhas=45, categorias=['UF', 'Destino'], soma=['Peso (kg)', 'Frete'], unidades={'Frete': 'R$'}, devem=[{'x': 'UF'}, {'x': 'Destino'}, {'x|y': 'Frete'}], indicadores={'Total de Peso (kg)': tp, 'Total de Frete': round(tf, 2)})


if __name__ == '__main__':
    shutil.rmtree(SAIDA, ignore_errors=True)
    SAIDA.mkdir(parents=True)
    for f in [contas_a_pagar, folha, boletim, atendimentos, meses_em_colunas, estoque, sensores, satisfacao, faturas_euro, moedas_misturadas, minuscula, uma_coluna, quase_vazia, cabecalho_repetido, pontas_incompletas, lucro_prejuizo, so_texto, frota, imoveis, municipios, chamados, safras, dre, vendas_eua, biblioteca, eleicao, obras, matriculas_por_ano, campeonato, energia, clientes, exames, fretes]:
        f()
    (AQUI / 'gabarito.json').write_text(json.dumps(G, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(len(G), 'documentos')

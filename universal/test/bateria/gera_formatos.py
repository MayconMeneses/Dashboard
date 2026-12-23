# Os mesmos documentos da bateria em Excel, PDF e Word, para conferir a leitura de cada formato com o mesmo gabarito.
# Uso: python -I test/bateria/gera_formatos.py   (precisa de openpyxl, reportlab e python-docx; os arquivos gerados ficam no repositório)
import csv
import json
import re
from datetime import datetime
from pathlib import Path

from docx import Document
from openpyxl import Workbook
from reportlab.lib.pagesizes import A4, landscape
from reportlab.platypus import SimpleDocTemplate, Table

AQUI = Path(__file__).resolve().parent
SAIDA = AQUI / 'arquivos'


def linhas(nome):
    with open(SAIDA / f'{nome}.csv', encoding='utf-8', newline='') as f:
        return [r for r in csv.reader(f, delimiter=';')]


def celula(s):
    """Valor de verdade, como uma planilha guarda: data é data, número é número, dinheiro tem formato de moeda."""
    if re.fullmatch(r'\d{2}/\d{2}/\d{4}', s):
        return datetime.strptime(s, '%d/%m/%Y'), 'dd/mm/yyyy'
    m = re.fullmatch(r'(\(?-?)(R\$ )?(-?[\d.]+(?:,\d+)?)(%?)\)?', s)
    if not m or (len(s) > 1 and s[0] == '0' and s.isdigit()):
        return s, None
    v = float(m[3].replace('.', '').replace(',', '.')) * (-1 if m[1] else 1)
    if m[4]:
        return v / 100, '0%'
    return (int(v) if v == int(v) and ',' not in s else v), '"R$" #,##0.00' if m[2] else None


def xlsx(nome):
    wb = Workbook()
    ws = wb.active
    ws.title = 'Dados'
    for i, r in enumerate(linhas(nome), 1):
        for j, c in enumerate(r, 1):
            v, fmt = celula(c)
            if v != '':
                cel = ws.cell(i, j, v)
                if fmt:
                    cel.number_format = fmt
    wb.save(SAIDA / f'{nome}.xlsx')


def pdf(nome):
    SimpleDocTemplate(str(SAIDA / f'{nome}.pdf'), pagesize=landscape(A4), invariant=1).build([Table(linhas(nome), repeatRows=1)])


def docx(nome):
    ls = linhas(nome)
    doc = Document()
    doc.add_heading('Relatório de ' + nome.replace('_', ' '), 1)
    doc.add_paragraph('Quadro com os dados do período.')
    t = doc.add_table(len(ls), len(ls[0]))
    for i, r in enumerate(ls):
        for j, c in enumerate(r):
            t.cell(i, j).text = c
    doc.save(SAIDA / f'{nome}.docx')


if __name__ == '__main__':
    formatos = {xlsx: ['contas_a_pagar', 'dre', 'meses_em_colunas', 'folha', 'estoque', 'municipios'], pdf: ['dre', 'estoque', 'municipios'], docx: ['dre', 'estoque', 'folha']}
    G = {}
    base = json.loads((AQUI / 'gabarito.json').read_text(encoding='utf-8'))
    for f, nomes in formatos.items():
        for n in nomes:
            f(n)
            G[f'{n} ({f.__name__})'] = {**base[n], 'arquivo': f'{n}.{f.__name__}'}
    (AQUI / 'gabarito_formatos.json').write_text(json.dumps(G, ensure_ascii=False, indent=1) + '\n', encoding='utf-8', newline='\n')
    print(len(G), 'arquivos')

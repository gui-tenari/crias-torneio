#!/usr/bin/env python3
"""Gera supabase/seed.local.sql a partir da planilha de inscritos.

Uso: python3 -I scripts/seed-from-xlsx.py <planilha.xlsx> <saida.sql>

Le apenas as colunas Nome e Genero. Biblioteca padrao, sem executar nada da planilha.
"""
import re
import sys
import zipfile
import xml.etree.ElementTree as ET

NS = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
LABELS = {"vagas livres", "inscricoes pagas", "inscrições pagas", "uniformes pagos", "pagamentos pendentes"}


def col_index(ref):
    letters = re.match(r"[A-Z]+", ref).group(0)
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n - 1


def read_rows(path):
    with zipfile.ZipFile(path) as z:
        shared = []
        if "xl/sharedStrings.xml" in z.namelist():
            root = ET.fromstring(z.read("xl/sharedStrings.xml"))
            for si in root.findall("m:si", NS):
                shared.append("".join(t.text or "" for t in si.iter("{%s}t" % NS["m"])))
        sheets = sorted(n for n in z.namelist() if re.match(r"xl/worksheets/sheet\d+\.xml$", n))
        root = ET.fromstring(z.read(sheets[0]))
        rows = []
        for row in root.iter("{%s}row" % NS["m"]):
            cells = {}
            for c in row.findall("m:c", NS):
                t = c.get("t")
                v = c.find("m:v", NS)
                if t == "s" and v is not None:
                    val = shared[int(v.text)]
                elif t == "inlineStr":
                    val = "".join(x.text or "" for x in c.iter("{%s}t" % NS["m"]))
                else:
                    val = v.text if v is not None and v.text is not None else ""
                cells[col_index(c.get("r"))] = val.strip()
            rows.append(cells)
        return rows


def main():
    if len(sys.argv) != 3:
        sys.exit("uso: seed-from-xlsx.py <planilha.xlsx> <saida.sql>")
    rows = read_rows(sys.argv[1])
    header = name_col = gender_col = None
    for i, cells in enumerate(rows):
        inv = {v.lower(): k for k, v in cells.items() if v}
        gk = inv.get("gênero", inv.get("genero"))
        if "nome" in inv and gk is not None:
            header, name_col, gender_col = i, inv["nome"], gk
            break
    if header is None:
        sys.exit("cabecalho com Nome e Genero nao encontrado")

    players, seen, no_gender, bad_gender = [], set(), 0, 0
    for cells in rows[header + 1:]:
        name = " ".join(cells.get(name_col, "").split())
        if not name or name.lower() in LABELS:
            continue
        g = cells.get(gender_col, "").upper()
        if not g:
            no_gender += 1
            print("linha com nome e sem genero (fora do SQL)", file=sys.stderr)
            continue
        if g not in ("M", "F"):
            bad_gender += 1
            print("linha com genero invalido (fora do SQL)", file=sys.stderr)
            continue
        if name in seen:
            continue
        seen.add(name)
        players.append((name, g))

    lines = ["begin;"]
    for name, g in players:
        q = name.replace("'", "''")
        lines.append(
            f"insert into players (name, gender) select '{q}', '{g}' "
            f"where not exists (select 1 from players where name = '{q}');"
        )
    lines.append("commit;")
    with open(sys.argv[2], "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    f_n = sum(1 for _, g in players if g == "F")
    m_n = sum(1 for _, g in players if g == "M")
    print(f"F: {f_n}")
    print(f"M: {m_n}")
    print(f"Total: {len(players)}")
    print(f"Sem genero (fora do SQL): {no_gender}")
    print(f"Genero invalido (fora do SQL): {bad_gender}")


main()

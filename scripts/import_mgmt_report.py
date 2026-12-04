"""นำเข้ารายงานผลการดำเนินงานของฝ่ายบัญชี (ไฟล์ Excel รายเดือน เช่น SAM_10.26_251169_updated.xlsx) → intake/mgmt_report.json
ใช้เพื่อ "เทียบ" กับตัวเลขจาก TRCLOUD เท่านั้น — ไม่แทนตัวเลขใน Dashboard (CEO ต้องการเห็นตัวเลขจากระบบเทียบกับที่ฝ่ายบัญชีทำ)

ใช้:  python3 scripts/import_mgmt_report.py "<path>/SAM_10.26_251169_updated.xlsx"
      แล้วรัน python3 scripts/build_finance.py

อ่าน 3 ชีท (อ่านอย่างเดียว ไม่แก้ไฟล์ต้นฉบับ):
- PL                  งบเพื่อการบริหารรายเดือนปีนี้และปีก่อน + หน่วยขาย PH1/PH2/PH3 + หมายเหตุอธิบาย
- Adj for Management  รายการปรับนอกระบบ (Dr/Cr ต่อบัญชีต่อเดือน) — แบ่งเป็นชุดรายการที่ Dr = Cr แล้วจัดประเภท
- data                งบทดลองจาก TRCLOUD ที่ฝ่ายบัญชีใช้เป็นฐาน (ใช้ตรวจว่าฐานตรงกับ Ledger ที่ Dashboard ดึง)
"""
import json, os, sys, hashlib, datetime, re
import openpyxl

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'intake', 'mgmt_report.json')
BKK = datetime.timezone(datetime.timedelta(hours=7))
MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
# บรรทัดในชีท PL → key
LINES = {'Service': 'service', 'Sales': 'sales', 'Rental Inc.': 'rental', 'Other Income': 'other', 'Total Income': 'income', 'Cost of Goods Sold': 'cogs',
         'Gross Margin': 'gm', 'Selling Expenses': 'selling', 'Salary and Employee Benefits': 'salary', 'Rental': 'rent', 'Repair and Maintenance': 'rm',
         'Utilities': 'util', 'Bank Charges': 'bank', 'Director Fee': 'director', 'Professional Fee': 'prof', 'Insurance': 'ins', 'Donation and CSR': 'csr',
         'Travelling': 'travel', 'Bad Debt': 'baddebt', 'Taxes and Dues': 'taxdues', 'Others': 'others', 'Selling and Admin Exp.': 'sga', 'EBITDA': 'ebitda',
         'Provision for Expenses': 'provision', 'Depreciation': 'dep', 'Amortization': 'amort', 'EBIT': 'ebit', 'Interest Expenses': 'int', 'EBT': 'ebt',
         'Corporate Tax': 'tax', 'Net Income': 'np'}
SAT = lambda v: int(round(float(v) * 100)) if isinstance(v, (int, float)) else 0


def read_pl(ws):
    rows = list(ws.iter_rows(values_only=True))
    hdr = next(r for r in rows if r and sum(1 for x in r if x == 'Jan') >= 1)
    jans = [i for i, x in enumerate(hdr) if x == 'Jan']
    title = next((r for r in rows if r and any(isinstance(x, str) and re.search(r'20\d\d', x) for x in r)), None)
    py = next((int(re.search(r'(20\d\d)', x).group(1)) for x in (title or []) if isinstance(x, str) and re.search(r'20\d\d', x)), None)
    years = [py + 1, py] if py else [None, None]                    # บล็อกซ้าย = ปีนี้ · บล็อกขวา = ปีก่อน (หัว "Jan -Oct 2025")
    out = {}
    for b, j in enumerate(jans[:2]):
        y = years[b]; lab = j - 3
        for r in rows:
            k = LINES.get((r[lab] or '').strip()) if len(r) > lab and isinstance(r[lab], str) else None
            if not k: continue
            out.setdefault(str(y), {})[k] = {f'{y}-{i + 1:02d}': SAT(r[j + i]) for i in range(12) if isinstance(r[j + i], (int, float))}
    # หน่วยขาย (ลบ.ม.) และหมายเหตุใต้ตาราง
    units, notes = {}, []
    for r in rows:
        t = r[1] if len(r) > 1 else None
        if isinstance(t, str) and t.startswith('หน่วยขาย'):
            units[t.split(':')[-1].strip()] = {f'{years[0]}-{i + 1:02d}': float(r[jans[0] + i]) for i in range(12) if isinstance(r[jans[0] + i], (int, float))}
        elif isinstance(t, str) and t.strip() and not LINES.get(t.strip()) and re.search(r'[ก-๙]', t) and not t.startswith('หน่วยขาย'):
            notes.append(t.strip())
        for x in r[jans[0] + 12: jans[0] + 14]:               # หมายเหตุท้ายแถว
            if isinstance(x, str) and re.search(r'[ก-๙]', x): notes.append(x.strip())
    return years[0], out, units, notes


def kind(accs):
    if any(a[:4] in ('4211', '5151', '1211', '1421', '1721') for a in accs): return 'tfrs'
    if '5111002' in accs: return 'pretreat'
    if any(a[0] in '123' for a in accs): return 'accrual'
    return 'reclass'


def read_adj(ws):
    rows = list(ws.iter_rows(values_only=True))
    hdr = rows[0]; mc = [(i, hdr[i].strftime('%Y-%m')) for i, v in enumerate(hdr) if isinstance(v, datetime.datetime)]
    blocks, cur, run, label = [], [], {}, None
    for r in rows[2:]:
        a = str(r[0]).strip() if r[0] is not None else ''
        if not a[:1].isdigit():
            t = next((str(x).strip() for x in r[:3] if x not in (None, '') and not isinstance(x, (int, float))), None)
            if t and not cur: label = t
            continue
        vals = {m: SAT(r[i]) for i, m in mc if isinstance(r[i], (int, float)) and abs(r[i]) >= 0.005}
        cur.append({'acc': a, 'name': str(r[1] or '').strip(), 'm': vals})
        for m, v in vals.items(): run[m] = run.get(m, 0) + v
        if all(abs(v) <= 2 for v in run.values()):
            blocks.append({'label': label, 'kind': kind({x['acc'] for x in cur}), 'rows': cur}); cur, run, label = [], {}, None
    if cur: blocks.append({'label': label, 'kind': kind({x['acc'] for x in cur}), 'rows': cur, 'unbalanced': True})
    return blocks


def read_tb(ws):
    """งบทดลองจาก TRCLOUD ที่ฝ่ายบัญชีใช้ — เฉพาะบัญชี 4/5/6 ต่อเดือน (บาท → สตางค์) · ยอด = เดบิต − เครดิต"""
    rows = list(ws.iter_rows(values_only=True))
    h = next(r for r in rows if r and r[0] == 'รหัสบัญชี'); mc = [(i, x) for i, x in enumerate(h) if isinstance(x, str) and re.fullmatch(r'20\d\d-\d\d', x)]
    tb = {}
    for r in rows:
        a = str(r[0]).strip() if r and r[0] is not None else ''
        if re.fullmatch(r'[456]\d{6}', a): tb[a] = {m: SAT(r[i]) for i, m in mc if isinstance(r[i], (int, float)) and r[i]}
    return tb


if __name__ == '__main__':
    if len(sys.argv) < 2: sys.exit(__doc__)
    path = sys.argv[1]
    raw = open(path, 'rb').read()
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    year, pl, units, notes = read_pl(wb['PL'])
    blocks = read_adj(wb['Adj for Management']) if 'Adj for Management' in wb.sheetnames else []
    tb = read_tb(wb['data']) if 'data' in wb.sheetnames else {}
    out = {'source': {'file': os.path.basename(path), 'sha256': hashlib.sha256(raw).hexdigest(), 'imported_at': datetime.datetime.now(BKK).isoformat(timespec='seconds'),
                      'sheets': ['PL', 'Adj for Management', 'data'], 'note': 'รายงานของฝ่ายบัญชี — ใช้เทียบกับ TRCLOUD เท่านั้น ไม่แทนตัวเลขใน Dashboard'},
           'year': year, 'pl': pl, 'units': units, 'notes': notes, 'adj': blocks, 'tb': tb}
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False)
    print('นำเข้า', out['source']['file'], '· ปี', year, '· บรรทัด PL', len(pl.get(str(year), {})), '· ชุดรายการปรับ', len(blocks),
          '(ไม่สมดุล', sum(1 for b in blocks if b.get('unbalanced')), ') · งบทดลอง', len(tb), 'บัญชี · หมายเหตุ', len(notes))

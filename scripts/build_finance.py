"""งบการเงินเพื่อผู้บริหาร (Financial Summary / Management P&L / YTD งวดบัญชี) จาก TRCLOUD ของ SAM
อ่านยอดรายบัญชีรายเดือนจาก raw/ (get_ledger group_by=acc_code — อ่านอย่างเดียว) แล้วเติมคีย์ "fin" ลง data/snapshot.json

ใช้:  python3 scripts/build_finance.py            เติม/แทนเฉพาะคีย์ fin ใน snapshot เดิม (ส่วนอื่นไม่แตะ)
      (build_snapshot.py เรียก build() นี้เองตอนสร้าง snapshot ใหม่ทั้งชุด)

หลักการ (เหมือน PSG Executive Dashboard):
- ตัวเลขทุกตัวมาจาก Ledger ของ TRCLOUD โดยตรง · หน่วยสตางค์ (int) · รายได้ = เครดิต − เดบิต · ต้นทุน/ค่าใช้จ่าย = เดบิต − เครดิต
- จัดกลุ่มตามหัวบัญชีใน config/pl_mapping.json (ชุดเดียวกับหน้างบบริหารเดิม) — เปลี่ยนกลุ่มได้โดยไม่ต้องแก้โค้ด
- งวดที่แสดง: ม.ค. ถึงเดือนล่าสุดที่มีการคิดค่าเสื่อมราคา (5309) — เดือนหลังจากนั้นถือว่ายังไม่ปิดงวด ไม่แสดงในตาราง
- ไม่มีข้อมูลปีก่อนใน TRCLOUD (เริ่มใช้ปี 2569) จึงยังเทียบ YoY ไม่ได้
"""
import json, os, re, sys, datetime
from decimal import Decimal as D
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW, DATA, CFG = os.path.join(ROOT, 'raw'), os.path.join(ROOT, 'data'), os.path.join(ROOT, 'config')
BKK = datetime.timezone(datetime.timedelta(hours=7))
SAT = lambda x: int((D(str(x)) * 100).quantize(D('1')))

# บรรทัดของงบเพื่อผู้บริหาร: กลุ่มในไฟล์ config → บรรทัด (key ที่หน้าเว็บใช้)
LINE_OF = {'rev_service': 'rev_sales', 'rev_other': 'rev_other',
           'cos_material': 'cos', 'cos_service': 'cos', 'cos_labour': 'cos', 'cos_maint': 'cos', 'cos_lease': 'cos',
           'selling': 'sell', 'admin': 'admin', 'dep_admin': 'dep', 'finance': 'int', 'tax': 'tax'}


def build(snap_meta_asof=None):
    man = json.load(open(os.path.join(RAW, '_manifest.json'), encoding='utf-8'))['calls']
    cfg = json.load(open(os.path.join(CFG, 'pl_mapping.json'), encoding='utf-8'))
    calls = [c for c in man if c['tool'] == 'get_ledger' and (c['params'].get('group_by') or '').startswith('acc_code') and c['ok']]
    if not calls: return None
    checks = []

    def head_of(code):
        best = None
        for g in cfg['groups']:
            for h in g['heads']:
                if code.startswith(h) and (best is None or len(h) > len(best[1])): best = (g, h)
        return best[0] if best else None

    monthly, ytd, names, fetched = {}, None, {}, []
    for c in calls:
        rows = json.load(open(os.path.join(RAW, c['file']), encoding='utf-8'))['result']
        f, t = c['params']['date-from'], c['params']['date-to']
        fetched.append(c['fetched_at'])
        for r in rows:
            if r.get('acc_th'): names[r['acc_code']] = r['acc_th']
        if len(rows) >= int(c['params'].get('limit') or 200): checks.append(('fail', f'Ledger {f}–{t} อาจยังดึงไม่ครบ (ได้เต็มเพดาน {len(rows)} แถว)'))
        if f[:7] == t[:7] and f.endswith('-01'): monthly[f[:7]] = rows
        else: ytd = (f, t, rows)
    months_all = sorted(monthly)

    acc_m = defaultdict(lambda: defaultdict(int)); outside = {}
    for m, rows in monthly.items():
        for r in rows:
            code = r['acc_code']
            if not re.fullmatch(r'[456]\d{6}', code): outside[code] = outside.get(code, 0) + 1; continue
            g = head_of(code)
            if not g: outside[code] = outside.get(code, 0) + 1; continue
            v = SAT(r['dr']) - SAT(r['cr'])
            acc_m[code][m] += -v if g['kind'] == 'revenue' else v
    checks.append(('pass' if not outside else 'fail', 'ไม่มีบัญชีงบดุล/นอกผังใน P&L' if not outside else 'พบบัญชีนอกผัง: ' + ', '.join(sorted(outside))))

    # ยอดรวมทั้งช่วง (คำขอ YTD ครั้งเดียว) ต้องเท่ากับผลรวมรายเดือนทุกบัญชี — กันตกหล่นจากการแบ่งเดือน
    if ytd:
        bad = []
        for r in ytd[2]:
            s = [sum(SAT(x['dr']) for x in monthly.get(m, []) if x['acc_code'] == r['acc_code']) for m in months_all], \
                [sum(SAT(x['cr']) for x in monthly.get(m, []) if x['acc_code'] == r['acc_code']) for m in months_all]
            if (sum(s[0]), sum(s[1])) != (SAT(r['dr']), SAT(r['cr'])): bad.append(r['acc_code'])
        n_m = len({x['acc_code'] for m in months_all for x in monthly[m]})
        checks.append(('pass' if not bad and n_m == len(ytd[2]) else 'fail',
                       f'ยอดรายเดือนรวมกันเท่ากับยอดทั้งช่วง {ytd[0]} ถึง {ytd[1]} ทุกบัญชี ({len(ytd[2])} บัญชี)' if not bad and n_m == len(ytd[2])
                       else 'ยอดรายเดือนไม่เท่ายอดทั้งช่วง: ' + ', '.join(bad[:10])))

    # งวดที่แสดง: ถึงเดือนล่าสุดที่มีค่าเสื่อมราคา (สัญญาณว่าปิดรอบรายเดือนแล้วบางส่วน — ยังไม่ใช่การปิดบัญชีที่ยืนยัน)
    dep_m = sorted(m for m in months_all if any(c.startswith('5309') and acc_m[c].get(m) for c in acc_m))
    last = dep_m[-1] if dep_m else months_all[-1]
    year = last[:4]
    months = [f'{year}-{i:02d}' for i in range(1, int(last[5:]) + 1)]
    after = [m for m in months_all if m > last]

    groups = {g['key']: g for g in cfg['groups']}
    accounts = []
    for code in sorted(acc_m):
        g = head_of(code)
        accounts.append({'acc': code, 'name': names.get(code, code), 'group': g['key'], 'line': LINE_OF.get(g['key'], g['key']),
                         'm': {m: acc_m[code].get(m, 0) for m in months}, 'after': {m: acc_m[code][m] for m in after if acc_m[code].get(m)}})
    L = {k: {m: sum(a['m'][m] for a in accounts if a['line'] == k) for m in months} for k in ('rev_sales', 'rev_other', 'cos', 'sell', 'admin', 'dep', 'int', 'tax')}
    L['income'] = {m: L['rev_sales'][m] + L['rev_other'][m] for m in months}
    L['gm'] = {m: L['income'][m] - L['cos'][m] for m in months}
    L['sga'] = {m: L['sell'][m] + L['admin'][m] for m in months}
    L['ebitda'] = {m: L['gm'][m] - L['sga'][m] for m in months}
    L['ebit'] = {m: L['ebitda'][m] - L['dep'][m] for m in months}
    L['ebt'] = {m: L['ebit'][m] - L['int'][m] for m in months}
    L['np'] = {m: L['ebt'][m] - L['tax'][m] for m in months}
    # กลุ่มต้นทุนย่อย (แสดงเป็นบรรทัดย่อยในตาราง YTD)
    sub = {k: {m: sum(a['m'][m] for a in accounts if a['group'] == k) for m in months} for k in groups}
    ok = all(sum(a['m'][m] for a in accounts if a['line'] in ('rev_sales', 'rev_other')) - sum(a['m'][m] for a in accounts if a['line'] not in ('rev_sales', 'rev_other')) == L['np'][m] for m in months)
    checks.append(('pass' if ok else 'fail', f'สมการงบถูกต้องทุกเดือน: รายได้ − ต้นทุน/ค่าใช้จ่ายทุกบัญชี = กำไรสุทธิ ({len(months)} เดือน)'))
    if after: checks.append(('warn', 'เดือน ' + ', '.join(after) + ' ยังไม่มีการคิดค่าเสื่อมราคา (ถือว่ายังไม่ปิดงวด) จึงยังไม่แสดงในงบ'))
    if not any(L['tax'][m] for m in months): checks.append(('warn', 'ยังไม่มีรายการภาษีเงินได้นิติบุคคล (600) ในงวด — กำไรสุทธิจึงยังไม่หักภาษี'))
    # เดือนสิ้นไตรมาสมีรายการปรับตามสัญญาเช่าการเงิน (TFRS) และปรับค้างจ่ายต้นทุนรายไตรมาส
    q_true = [m for m in months if sub.get('cos_lease', {}).get(m, 0) > 0]
    if q_true: checks.append(('warn', 'เดือน ' + ', '.join(q_true) + ' มีรายการปรับรายไตรมาส (ต้นทุนสัญญาเช่า 515x และต้นทุนบริการ 511x) — ดูผลรายไตรมาสหรือ YTD ประกอบ'))

    mgmt = compare_mgmt(accounts, L, months, checks)
    return {'source': 'TRCLOUD (get_ledger ยอดรายบัญชีรายเดือน · อ่านอย่างเดียว)', 'mgmt': mgmt, 'fetched_at': max(fetched),
            'year': year, 'months': months, 'last': last, 'after': after, 'q_true': q_true,
            'groups': [{'key': g['key'], 'label': g['label'], 'heads': g['heads'], 'line': LINE_OF.get(g['key'], g['key'])} for g in cfg['groups']],
            'accounts': accounts, 'lines': L, 'sub': sub, 'prior': None,
            'checks': [{'level': a, 'msg': b} for a, b in checks]}


KIND_LABEL = {'tfrs': 'กลับรายการบัญชีสัญญาเช่าการเงิน (TFRS) — รายได้ดอกเบี้ย/บริการ TFRS15, ต้นทุนสัญญาเช่า, ค่าเสื่อมงานระบบ',
              'accrual': 'ปรับค้างรับ/ค้างจ่าย/ล่วงหน้า และกลับรายการรายได้',
              'pretreat': 'ค่า Pre-Treatment: หักออกจากรายได้และบันทึกตามหน่วยส่งน้ำจริง (ไม่กระทบกำไร)',
              'reclass': 'ย้ายบัญชีระหว่างหมวดค่าใช้จ่าย (ไม่กระทบกำไร)'}


def compare_mgmt(accounts, L, months, checks):
    """เทียบกับรายงานฝ่ายบัญชี (intake/mgmt_report.json จาก import_mgmt_report.py) — ไม่แทนตัวเลขใน Dashboard
    สะพานกระทบยอดต่อเดือน: EBT จาก TRCLOUD + ผลต่อกำไรของรายการปรับนอกระบบ = EBT ในรายงานบัญชี (ต้องเหลือศูนย์)"""
    p = os.path.join(ROOT, 'intake', 'mgmt_report.json')
    if not os.path.exists(p): return None
    MR = json.load(open(p, encoding='utf-8'))
    Y = str(MR['year']); pl = MR['pl'].get(Y, {}); py = MR['pl'].get(str(int(Y) - 1), {})
    ms = [m for m in months if any(pl.get(k, {}).get(m) for k in ('income', 'ebt'))]
    # 1) ฐานที่ฝ่ายบัญชีใช้ (ชีท data = งบทดลองจาก TRCLOUD) ต้องตรงกับ Ledger ที่ Dashboard ดึง
    led = {a['acc']: a for a in accounts}; tb_diff = []
    for acc in sorted(set(MR['tb']) | set(led)):
        for m in ms:
            t = MR['tb'].get(acc, {}).get(m, 0); a = led.get(acc)
            v = (-a['m'].get(m, 0) if acc[0] == '4' else a['m'].get(m, 0)) if a else 0      # ชีท data ใช้ เดบิต − เครดิต
            if abs(t - v) > 1: tb_diff.append({'acc': acc, 'ym': m, 'file': t, 'trcloud': v})
    checks.append(('pass' if not tb_diff else 'warn', f'ฐานในไฟล์บัญชี (ชีท data) ตรงกับ Ledger ของ TRCLOUD ทุกบัญชีทุกเดือน ({ms[0]} ถึง {ms[-1]})' if not tb_diff
                   else f'ฐานในไฟล์บัญชี (ชีท data) ต่างจาก Ledger {len(tb_diff)} จุด — ไฟล์อาจดึงก่อนบัญชีบันทึกรายการเพิ่ม'))
    # 2) รายการปรับนอกระบบ: ผลต่อกำไร = −เดบิต ของบัญชี 4/5/6 · ผลต่อรายได้ = −เดบิต ของบัญชี 4
    adj_acc, kinds = {}, {}
    for b in MR['adj']:
        for r in b['rows']:
            if r['acc'][0] not in '456': continue
            x = adj_acc.setdefault((r['acc'], b['kind']), {'acc': r['acc'], 'name': r['name'], 'kind': b['kind'], 'm': {}})
            for m, v in r['m'].items(): x['m'][m] = x['m'].get(m, 0) - v
            k = kinds.setdefault(b['kind'], {'label': KIND_LABEL[b['kind']], 'profit': {}, 'income': {}, 'blocks': 0})
            for m, v in r['m'].items():
                k['profit'][m] = k['profit'].get(m, 0) - v
                if r['acc'][0] == '4': k['income'][m] = k['income'].get(m, 0) - v
    for b in MR['adj']: kinds[b['kind']]['blocks'] += 1
    unbal = [b for b in MR['adj'] if b.get('unbalanced')]
    checks.append(('pass' if not unbal else 'warn', f'รายการปรับในไฟล์บัญชีสมดุล (เดบิต = เครดิต) ครบ {len(MR["adj"])} ชุด' if not unbal else f'รายการปรับไม่สมดุล {len(unbal)} ชุด'))
    adj_tot = {m: sum(k['profit'].get(m, 0) for k in kinds.values()) for m in ms}
    bridge = {m: {'trcloud': L['ebt'][m], 'adj': adj_tot[m], 'file': pl.get('ebt', {}).get(m, 0), 'resid': pl.get('ebt', {}).get(m, 0) - L['ebt'][m] - adj_tot[m]} for m in ms}
    bad = {m: b['resid'] for m, b in bridge.items() if abs(b['resid']) > 100}
    checks.append(('pass' if not bad else 'warn', f'กระทบยอดครบ: EBT จาก TRCLOUD + รายการปรับนอกระบบ = EBT ในรายงานบัญชี ทุกเดือน ({len(ms)} เดือน · ส่วนต่างที่อธิบายไม่ได้ 0 บาท)' if not bad
                   else 'มีส่วนต่างที่อธิบายด้วยรายการปรับไม่ได้: ' + ', '.join(f'{m} {v / 100:,.2f}' for m, v in bad.items())))
    if any(pl.get('tax', {}).get(m) for m in ms) and not any(L['tax'][m] for m in ms):
        checks.append(('warn', 'ภาษีเงินได้ในรายงานบัญชีเป็นตัวเลขประมาณการ (ไม่มีใน TRCLOUD บัญชี 600) — กำไรสุทธิของสองฝั่งจึงต่างกันเพิ่มอีกเท่ากับภาษีนี้'))
    return {'source': MR['source'], 'year': Y, 'months': ms, 'lines': pl, 'prior': py, 'units': MR.get('units', {}), 'notes': MR.get('notes', []),
            'bridge': bridge, 'kinds': kinds, 'adj_accounts': sorted(adj_acc.values(), key=lambda x: (x['kind'], x['acc'])), 'tb_diff': tb_diff[:50]}


if __name__ == '__main__':
    p = os.path.join(DATA, 'snapshot.json')
    s = json.load(open(p, encoding='utf-8'))
    fin = build()
    if not fin: sys.exit('ไม่พบผล get_ledger แบบ group_by=acc_code ใน raw/_manifest.json')
    if any(c['level'] == 'fail' for c in fin['checks']):
        for c in fin['checks']: print(' ', c['level'].upper(), c['msg'])
        sys.exit('การตรวจไม่ผ่าน — ไม่เขียนทับ snapshot')
    s['fin'] = fin
    # แสดงผลตรวจในหน้าสถานะข้อมูล (แทนชุดเดิมของงบการเงินถ้ามี)
    s['meta']['checks'] = [c for c in s['meta'].get('checks', []) if not c['name'].startswith('งบการเงิน (Ledger)')] + \
        [{'name': 'งบการเงิน (Ledger): ' + ('ผ่าน' if c['level'] == 'pass' else 'หมายเหตุ'), 'ok': c['level'] != 'fail', 'detail': c['msg'], 'critical': False} for c in fin['checks']]
    json.dump(s, open(p, 'w', encoding='utf-8'), ensure_ascii=False)
    L = fin['lines']; ms = fin['months']
    print('งบ', ms[0], '–', ms[-1], '· รายได้รวม', sum(L['income'].values()) / 100, '· EBITDA', sum(L['ebitda'].values()) / 100, '· กำไรสุทธิ', sum(L['np'].values()) / 100)
    for c in fin['checks']: print(' ', c['level'].upper(), c['msg'])

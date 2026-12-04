/* SAM Executive Snapshot — ส่วนแสดงผล (อ่าน data/snapshot.json ที่สร้างจาก scripts/build_snapshot.py)
   ตัวเลขทุกตัวคำนวณจาก web/metrics.js ด้วยตัวกรองชุดเดียวกัน · ไม่มีการเรียกบริการภายนอก */
(function () {
  'use strict';
  const M = window.SAMM, $ = (s, r) => (r || document).querySelector(s);
  let S = null, st = { page: 'exec', ym: null, unit: '', sub: {}, pj: null }, DR = [], TB = [], MT = [];
  const TH = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  /* โครงเมนูตามกรอบผู้บริหาร: Executive · การขาย · การเงิน · โครงการ · กลยุทธ์ · ปฏิบัติการ · สถานะข้อมูล
     หน้าย่อย (sub) คือหน้าเดิมที่ย้ายเข้ามาเป็นระดับรายละเอียด — สูตร ตัวกรอง และการส่งออก CSV เหมือนเดิมทุกจุด */
  const PAGES = [['exec', 'Executive'], ['sales', 'การขาย'], ['fin', 'การเงิน'], ['proj', 'โครงการ'], ['strat', 'กลยุทธ์'], ['ops', 'ปฏิบัติการ'], ['data', 'สถานะข้อมูล']];
  const SUBS = {
    sales: [['billing', 'ยอดเรียกเก็บและพื้นที่'], ['crm', 'ลูกค้าใหม่และโอกาสขาย']],
    fin: [['sum', 'Financial Summary'], ['pl', 'Management P&L'], ['ytd', 'YTD งวดบัญชี'], ['cmp', 'เทียบรายงานบัญชี'], ['recv', 'ลูกหนี้และการรับชำระ'], ['pay', 'เจ้าหนี้และภาระจัดซื้อ']],
    ops: [['prod', 'การผลิตและสารเคมี'], ['maint', 'Maintenance Snapshot']],
    /* หน้าโครงการ: ภาพรวม + หนึ่งมุมมองต่อหนึ่งแผนงานตามแผนธุรกิจ — รายการจริงสร้างใน start() จาก List ใน ClickUp */
    proj: [['all', 'ภาพรวมตามแผนธุรกิจ']]
  };
  const subOf = p => { const l = SUBS[p]; if (!l) return null; const v = st.sub[p]; return l.some(x => x[0] === v) ? v : l[0][0]; };
  const segTabs = p => { const l = SUBS[p], cur = subOf(p); return `<div class="seg subseg no-print" role="tablist" aria-label="หน้าย่อย">${l.map(x => `<button role="tab" aria-pressed="${x[0] === cur}" ${drill(() => { st.sub[p] = x[0]; render(false); window.scrollTo(0, 0); })}>${esc(x[1])}</button>`).join('')}</div>`; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = (n, d) => Number(n).toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const B = s => nf(s / 100, 2);                                             // สตางค์ → บาท เต็มจำนวน
  const MB = s => Math.abs(s) >= 1e8 ? nf(s / 1e8, 2) + ' ล้านบาท' : nf(s / 100, 0) + ' บาท';
  const MBv = s => Math.abs(s) >= 1e8 ? [nf(s / 1e8, 2), 'ล้านบาท'] : [nf(s / 100, 0), 'บาท'];
  const thD = iso => iso ? +iso.slice(8, 10) + ' ' + TH[+iso.slice(5, 7) - 1] + ' ' + (+iso.slice(0, 4) + 543) : '–';
  const thDs = iso => iso ? +iso.slice(8, 10) + ' ' + TH[+iso.slice(5, 7) - 1] + ' ' + String(+iso.slice(0, 4) + 543).slice(2) : '–';
  const thM = ym => TH[+ym.slice(5, 7) - 1] + ' ' + (+ym.slice(0, 4) + 543);
  const thT = iso => iso ? thD(iso.slice(0, 10)) + ' ' + iso.slice(11, 16) + ' น.' : '–';
  const NA = t => `<span class="na">${t || 'ยังไม่มีข้อมูล'}</span>`;
  const pctTxt = (p, d) => p === null || !isFinite(p) ? NA('N/A') : (p > 0 ? '+' : p < 0 ? '−' : '') + nf(Math.abs(p), d == null ? 1 : d) + '%';
  const delta = (p, label) => p === null || !isFinite(p) ? `<span class="delta na">เทียบไม่ได้ (N/A) ${esc(label || '')}</span>` : `<span class="delta ${p >= 0 ? 'up' : 'down'}">${p >= 0 ? '▲' : '▼'} ${nf(Math.abs(p), 1)}% ${esc(label || '')}</span>`;
  const drill = fn => { DR.push(fn); return `data-drill="${DR.length - 1}"`; };
  const tableSlot = spec => { TB.push(spec); return `<div data-table="${TB.length - 1}"></div>`; };
  /* ช่องที่คอมโพเนนต์ดูแลตัวเอง (วาดซ้ำเฉพาะในช่องนั้น ไม่ต้อง render หน้าใหม่ทั้งหน้า) */
  const mountSlot = fn => { MT.push(fn); return `<div data-mount="${MT.length - 1}"></div>`; };
  const areas = () => M.areaIndex(S);
  const selTo = () => { const e = M.monthEnd(st.ym); return e > S.meta.asof ? S.meta.asof : e; };
  const F = extra => Object.assign({ unit: st.unit }, extra || {});
  const partialNote = ym => ym === S.meta.asof.slice(0, 7) ? ` (ข้อมูลบางเดือน ถึง ${thDs(S.meta.asof)})` : '';

  /* ---------- ตารางเอกสาร: ค้นหา เรียง แบ่งหน้า ส่งออก CSV ---------- */
  const csvCell = M.csvCell;
  function exportCsv(spec, rows) {
    const cols = spec.cols, out = [cols.map(c => csvCell(c.label)).join(',')];
    rows.forEach(r => out.push(cols.map(c => csvCell(c.csv ? c.csv(r) : c.money ? r[c.k] / 100 : r[c.k])).join(',')));
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + out.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    a.download = (spec.file || 'SAM_export') + '_' + S.meta.asof + '.csv'; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function mountTable(el, spec) {
    const v = { q: '', sort: spec.sort || null, dir: spec.dir || -1, page: 0, size: spec.size || 15, filt: {} };
    const val = (r, c) => c.sortv ? c.sortv(r) : r[c.k];
    function rows() {
      let a = spec.rows;
      (spec.filters || []).forEach(f => { const x = v.filt[f.k]; if (x) a = a.filter(r => String(f.get ? f.get(r) : r[f.k]) === x); });
      if (v.q) { const q = v.q.toLowerCase(); a = a.filter(r => spec.cols.some(c => String(c.csv ? c.csv(r) : r[c.k] == null ? '' : r[c.k]).toLowerCase().indexOf(q) >= 0)); }
      if (v.sort) { const c = spec.cols.filter(x => x.k === v.sort)[0]; a = a.slice().sort((x, y) => { const p = val(x, c), q2 = val(y, c); return (p < q2 ? -1 : p > q2 ? 1 : 0) * v.dir; }); }
      return a;
    }
    function draw() {
      const a = rows(), pages = Math.max(1, Math.ceil(a.length / v.size)); if (v.page >= pages) v.page = pages - 1;
      const pg = a.slice(v.page * v.size, (v.page + 1) * v.size), tot = spec.total ? spec.total(a) : null;
      el.innerHTML = `<div class="tools no-print" style="margin-bottom:10px;justify-content:space-between">
        <div class="tools"><input type="search" placeholder="ค้นหาในตาราง" value="${esc(v.q)}" aria-label="ค้นหา">
        ${(spec.filters || []).map(f => `<select data-f="${f.k}" aria-label="${esc(f.label)}"><option value="">${esc(f.label)}: ทั้งหมด</option>${[...new Set(spec.rows.map(r => String(f.get ? f.get(r) : r[f.k])))].sort().map(o => `<option ${v.filt[f.k] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`).join('')}</div>
        <div class="tools"><span class="note">${nf(a.length)} รายการ</span><button class="btn" data-x="csv">ส่งออก CSV</button></div></div>
        <div class="tbl-wrap"><table ${spec.minw ? `style="min-width:${spec.minw}px"` : ''}><thead><tr>${spec.cols.map(c => `<th class="sortable ${c.r ? 'r' : ''}" data-s="${c.k}">${esc(c.label)}${v.sort === c.k ? (v.dir > 0 ? ' ▲' : ' ▼') : ''}</th>`).join('')}</tr></thead>
        <tbody>${pg.length ? pg.map(r => `<tr>${spec.cols.map(c => `<td class="${c.r ? 'r num' : ''}">${c.fmt ? c.fmt(r) : c.money ? B(r[c.k]) : esc(r[c.k])}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${spec.cols.length}"><div class="empty">ไม่พบรายการตามเงื่อนไข</div></td></tr>`}</tbody>
        ${tot ? `<tfoot><tr>${spec.cols.map((c, i) => `<td class="${c.r ? 'r num' : ''}">${i === 0 ? 'รวม ' + nf(a.length) + ' รายการ' : tot[c.k] != null ? B(tot[c.k]) : ''}</td>`).join('')}</tr></tfoot>` : ''}</table></div>
        <div class="pager no-print"><span>หน้า ${v.page + 1} / ${pages}</span><button class="btn" data-x="prev" ${v.page ? '' : 'disabled'}>ก่อนหน้า</button><button class="btn" data-x="next" ${v.page < pages - 1 ? '' : 'disabled'}>ถัดไป</button></div>`;
      const inp = $('input[type=search]', el);
      inp.oninput = () => { v.q = inp.value; v.page = 0; const p = inp.selectionStart; draw(); const n = $('input[type=search]', el); n.focus(); n.setSelectionRange(p, p); };
      el.querySelectorAll('select[data-f]').forEach(s => s.onchange = () => { v.filt[s.dataset.f] = s.value; v.page = 0; draw(); });
      el.querySelectorAll('th[data-s]').forEach(h => h.onclick = () => { if (v.sort === h.dataset.s) v.dir = -v.dir; else { v.sort = h.dataset.s; v.dir = 1; } draw(); });
      el.querySelectorAll('button[data-x]').forEach(b => b.onclick = () => { if (b.dataset.x === 'csv') exportCsv(spec, rows()); else { v.page += b.dataset.x === 'next' ? 1 : -1; draw(); } });
    }
    draw();
  }
  function openTable(spec) {
    const m = $('#modal'), box = $('#modal-box');
    box.innerHTML = `<div class="head"><div><h2 id="modal-title">${esc(spec.title)}</h2><p class="sub">${spec.sub || ''}</p></div><button class="btn" id="modal-x">ปิด</button></div><div id="modal-t"></div>`;
    m.hidden = false; mountTable($('#modal-t'), spec); $('#modal-x').onclick = closeModal; $('#modal-x').focus();
  }
  function closeModal() { $('#modal').hidden = true; $('#modal-box').innerHTML = ''; }

  /* ---------- นิยามคอลัมน์ ---------- */
  const unitName = l => M.unitLabel(M.unitOf(l, areas()), areas());
  const lineCols = () => [
    { k: 'date', label: 'วันที่ออก', fmt: r => thDs(r.date) }, { k: 'doc', label: 'เลขที่ BL' },
    { k: 'unit', label: 'พื้นที่/หน่วยวิเคราะห์', fmt: r => esc(unitName(r)), csv: unitName, sortv: unitName },
    { k: 'name', label: 'รายการ' }, { k: 'svc_to', label: 'ช่วงให้บริการ', fmt: r => r.svc_from ? thDs(r.svc_from) + ' – ' + thDs(r.svc_to) : NA('อ่านจากคำอธิบายไม่ได้'), csv: r => r.svc_from ? r.svc_from + '..' + r.svc_to : '' },
    { k: 'cat', label: 'หมวด', fmt: r => esc(M.CAT[r.cat].label), csv: r => M.CAT[r.cat].label },
    { k: 'qty', label: 'ปริมาณตามเอกสาร', r: 1, fmt: r => nf(+r.qty, 0), sortv: r => +r.qty }, { k: 'price', label: 'ราคา/หน่วย', r: 1, fmt: r => nf(+r.price, 2), sortv: r => +r.price },
    { k: 'amt', label: 'ยอดก่อน VAT (บาท)', r: 1, money: 1 }, { k: 'status', label: 'สถานะ BL', fmt: r => esc(stTh(r.status)), csv: r => stTh(r.status) }];
  const stTh = s => ({ Debtor: 'ยังไม่รับชำระ', Partial: 'ชำระบางส่วน', Paid: 'ออก IV ครบแล้ว', Cash: 'รับเงินแล้ว', 'Billing Note': 'วางบิลแล้ว' }[s] || s);
  const linesTable = (title, lines, sub) => ({ title, sub: (sub || '') + ' · ยอดเรียกเก็บใช้ BL เท่านั้น (ไม่บวก IV ซ้ำ)', cols: lineCols(), rows: lines, sort: 'date', dir: -1, file: 'SAM_BL_lines', total: a => ({ amt: M.sum(a, r => r.amt) }),
    filters: [{ k: 'cat', label: 'หมวด', get: r => M.CAT[r.cat].label }, { k: 'status', label: 'สถานะ', get: r => stTh(r.status) }] });
  const blDocCols = () => [{ k: 'doc', label: 'เลขที่ BL' }, { k: 'date', label: 'วันที่ออก', fmt: r => thDs(r.date) }, { k: 'due', label: 'ครบกำหนด', fmt: r => thDs(r.due) },
    { k: 'age', label: 'เกินกำหนด (วัน)', r: 1, fmt: r => { const d = M.daysBetween(r.due, S.meta.asof); return d > 0 ? nf(d) : d === 0 ? 'วันนี้' : '–'; }, sortv: r => M.daysBetween(r.due, S.meta.asof), csv: r => Math.max(0, M.daysBetween(r.due, S.meta.asof)) },
    { k: 'branch', label: 'ลูกค้า/สาขา', fmt: r => esc((r.org || '').replace(/^บริษัท\s*/, '') + (r.branch ? ' · ' + r.branch : '')), csv: r => r.org + ' ' + r.branch },
    { k: 'dept', label: 'พื้นที่', fmt: r => esc((areas()[r.dept] || {}).name || r.dept), csv: r => (areas()[r.dept] || {}).name || r.dept }, { k: 'note', label: 'รายละเอียด' },
    { k: 'grand', label: 'ยอดรวม VAT', r: 1, money: 1 }, { k: 'payment', label: 'ตัดชำระ/ออก IV แล้ว', r: 1, money: 1 }, { k: 'remaining', label: 'คงเหลือ', r: 1, money: 1 }, { k: 'status', label: 'สถานะ', fmt: r => esc(stTh(r.status)), csv: r => stTh(r.status) }];
  const blDocTable = (title, rows, sub) => ({ title, sub, cols: blDocCols(), rows, sort: 'due', dir: 1, file: 'SAM_BL_docs', total: a => ({ grand: M.sum(a, r => r.grand), payment: M.sum(a, r => r.payment), remaining: M.sum(a, r => r.remaining) }) });
  const recvTable = (title, rows, sub) => ({ title, sub, file: 'SAM_IV_open', sort: 'due', dir: 1, total: a => ({ amount: M.sum(a, r => r.amount) }), rows,
    cols: [{ k: 'doc', label: 'เลขที่ IV (RE)' }, { k: 'date', label: 'วันที่ IV', fmt: r => thDs(r.date) }, { k: 'due', label: 'ครบกำหนด', fmt: r => thDs(r.due) }, { k: 'overdue', label: 'เกินกำหนด (วัน)', r: 1, fmt: r => nf(Math.max(0, M.daysBetween(r.due, S.meta.asof))), sortv: r => M.daysBetween(r.due, S.meta.asof), csv: r => Math.max(0, M.daysBetween(r.due, S.meta.asof)) },
      { k: 'ref', label: 'เอกสารต้นทาง' }, { k: 'ref_kind', label: 'ประเภทต้นทาง', fmt: r => r.ref_kind === 'opening' ? 'ยอดยกมาปี 2568' : r.ref_kind === 'bl' ? 'BL ปี 2569' : 'หาไม่พบ', csv: r => r.ref_kind },
      { k: 'branch', label: 'สาขาลูกค้า' }, { k: 'amount', label: 'คงค้างหลังหัก WHT (บาท)', r: 1, money: 1 }, { k: 'state', label: 'สถานะตรวจสอบ', fmt: () => '<span class="tag wait">รอตรวจสอบการตัดชำระ</span>', csv: () => 'รอตรวจสอบการตัดชำระ' }] });
  const payTable = (title, rows, sub) => ({ title, sub, file: 'SAM_payables', sort: 'due', dir: 1, total: a => ({ amount: M.sum(a, r => r.amount) }), rows, filters: [{ k: 'conv', label: 'ประเภท' }],
    cols: [{ k: 'doc', label: 'เลขที่เอกสาร' }, { k: 'conv', label: 'ประเภท' }, { k: 'vendor', label: 'ผู้ขาย/เจ้าหนี้' }, { k: 'date', label: 'วันที่เอกสาร', fmt: r => thDs(r.date) + (r.future ? ' <span class="tag wait">ลงวันที่อนาคต</span>' : '') }, { k: 'due', label: 'ครบกำหนด', fmt: r => thDs(r.due) },
      { k: 'days', label: 'วันถึงกำหนด', r: 1, fmt: r => { const d = M.daysBetween(S.meta.asof, r.due); return d < 0 ? 'เกิน ' + nf(-d) : d === 0 ? 'วันนี้' : 'อีก ' + nf(d); }, sortv: r => M.daysBetween(S.meta.asof, r.due), csv: r => M.daysBetween(S.meta.asof, r.due) },
      { k: 'dept', label: 'หน่วยงาน/พื้นที่', fmt: r => esc(r.dept ? ((areas()[r.dept] || {}).name || r.dept) : '(ไม่ระบุ)'), csv: r => (areas()[r.dept] || {}).name || r.dept }, { k: 'ref', label: 'อ้างอิง' }, { k: 'amount', label: 'คงค้างหลังหัก WHT (บาท)', r: 1, money: 1 }, { k: 'status', label: 'สถานะ', fmt: r => esc(stTh(r.status)), csv: r => stTh(r.status) }] });
  const poTable = (title, rows) => ({ title, sub: 'PO ที่อนุมัติแล้วและยังตั้งเจ้าหนี้ไม่ครบ — เป็นภาระผูกพัน ไม่ใช่เจ้าหนี้ที่ตั้งบัญชีแล้ว · มูลค่าก่อน VAT ตามรายงาน PO3', file: 'SAM_PO_commitments', sort: 'backlog', dir: -1, total: a => ({ amt: M.sum(a, r => r.amt), backlog: M.sum(a, r => r.backlog) }), rows,
    cols: [{ k: 'doc', label: 'เลขที่ PO' }, { k: 'date', label: 'วันที่', fmt: r => thDs(r.date) }, { k: 'vendor', label: 'ผู้ขาย' }, { k: 'dept', label: 'พื้นที่', fmt: r => esc((areas()[r.dept] || {}).name || r.dept), csv: r => (areas()[r.dept] || {}).name || r.dept },
      { k: 'items', label: 'รายการ', fmt: r => esc(r.items.join(' · ')), csv: r => r.items.join(' | ') }, { k: 'status', label: 'สถานะ PO' }, { k: 'amt', label: 'มูลค่า PO', r: 1, money: 1 }, { k: 'backlog', label: 'ยังไม่ตั้งเจ้าหนี้', r: 1, money: 1 }] });

  /* ---------- กราฟ SVG ---------- */
  function monthlyChart(series, onClick) {
    const W = 760, H = 300, L = 46, R = 10, T = 26, Bm = 44, iw = W - L - R, ih = H - T - Bm;
    const mx = Math.max(1, ...series.map(s => s.gross)), step = niceStep(mx / 100 / 4), top = step * 4 * 100, bw = iw / series.length, y = v => T + ih - v / top * ih;
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = step * i * 100; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--grid)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${nf(v / 1e8, step < 1e6 ? 1 : 0)}</text>`; }
    series.forEach((s, i) => {
      const x = L + i * bw + bw * .18, w = bw * .64, sel = s.ym === st.ym;
      g += `<g class="hit" ${drill(() => onClick(s))} tabindex="0" role="button" aria-label="${thM(s.ym)} ยอดสุทธิ ${MB(s.net)}"><rect class="bg" x="${L + i * bw}" y="${T}" width="${bw}" height="${ih + 30}" style="fill:${sel ? 'var(--sel)' : 'transparent'}"/>
        <rect x="${x}" y="${y(s.gross)}" width="${w}" height="${Math.max(0, y(s.net) - y(s.gross))}" class="gy" style="fill:var(--barded);animation-delay:${(.25 + i * .04).toFixed(2)}s" rx="2"/><rect x="${x}" y="${y(Math.max(0, s.net))}" width="${w}" height="${Math.max(0, y(0) - y(Math.max(0, s.net)))}" class="gy" style="fill:${s.partial ? 'var(--bar3)' : 'var(--bar1)'};animation-delay:${(.2 + i * .04).toFixed(2)}s" rx="2"/>
        <text class="fade" x="${x + w / 2}" y="${y(s.gross) - 6}" text-anchor="middle" font-size="11.5" font-weight="600" style="fill:var(--navy)">${nf(s.net / 1e8, 2)}</text>
        <text x="${x + w / 2}" y="${H - Bm + 18}" text-anchor="middle" font-size="12" style="fill:${sel ? 'var(--navy)' : 'var(--muted)'}" font-weight="${sel ? 600 : 400}">${TH[+s.ym.slice(5) - 1]}${s.partial ? '*' : ''}</text></g>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="ยอดเรียกเก็บรายเดือน"><text x="${L - 40}" y="14" font-size="11" style="fill:var(--muted)">ล้านบาท</text>${g}</svg>
      <div class="legend"><span><i style="background:var(--bar1)"></i>ยอดเรียกเก็บสุทธิก่อน VAT</span><span><i style="background:var(--barded)"></i>รายการหัก Pre-Treatment (ส่วนที่ถูกหักจากค่าบริการ)</span><span><i style="background:var(--bar3)"></i>* เดือนปัจจุบัน ข้อมูลบางเดือน</span></div>`;
  }
  function niceStep(x) { const p = Math.pow(10, Math.floor(Math.log10(x || 1))), f = x / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function lineChart(labels, sets, unit, fmtY) {
    const W = 760, H = 280, L = 56, R = 12, T = 22, Bm = 30, iw = W - L - R, ih = H - T - Bm, all = [].concat(...sets.map(s => s.v.filter(x => x !== null)));
    if (!all.length) return `<div class="empty">ยังไม่มีข้อมูล</div>`;
    const step = niceStep(Math.max(...all) / 4), top = step * 4, x = i => L + (labels.length > 1 ? i * iw / (labels.length - 1) : iw / 2), y = v => T + ih - v / top * ih;
    let g = '';
    for (let i = 0; i <= 4; i++) g += `<line x1="${L}" x2="${W - R}" y1="${y(step * i)}" y2="${y(step * i)}" style="stroke:var(--grid)"/><text x="${L - 6}" y="${y(step * i) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${fmtY(step * i)}</text>`;
    labels.forEach((l, i) => g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="12" style="fill:var(--muted)">${l}</text>`);
    sets.forEach(s => {
      let d = '', pen = false; s.v.forEach((v, i) => { if (v === null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; });
      g += s.dash ? `<path class="fade" d="${d}" fill="none" style="stroke:${s.c}" stroke-width="${s.w || 2.2}" stroke-dasharray="6 5"/>` : `<path class="draw" d="${d}" fill="none" style="stroke:${s.c}" stroke-width="${s.w || 2.2}"/>`;
      s.v.forEach((v, i) => { if (v !== null) g += `<circle class="fade" cx="${x(i)}" cy="${y(v)}" r="${s.dash ? 2 : 3}" style="fill:${s.c}"><title>${s.name} ${labels[i]}: ${fmtY(v)} ${unit}</title></circle>`; });
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img"><text x="4" y="12" font-size="11" style="fill:var(--muted)">${unit}</text>${g}</svg><div class="legend">${sets.map(s => `<span><i style="background:${s.c}"></i>${esc(s.name)}</span>`).join('')}</div>`;
  }
  const bars = (rows, max, cls) => rows.map(r => `<button class="bar-row" ${r.drill ? drill(r.drill) : ''}><span>${esc(r.label)}</span><span class="bar-track"><span class="bar-fill ${r.cls || cls || ''}" style="width:${max ? Math.max(0, r.v) / max * 100 : 0}%"></span></span><b class="num" style="text-align:right;font-weight:600">${r.txt}</b></button>`).join('');

  /* ---------- ต้นทุนจาก PO และใบงานแจ้งซ่อม ---------- */
  const GC = { chem: 'var(--chem)', maint: 'var(--bar1)', capex: 'var(--bar2)', facility: 'var(--bar3)', service: 'var(--sky)', other: 'var(--na)' };
  const gName = g => (S.cost_groups || {})[g] || g;
  const accName = a => a ? a + ' ' + ((S.coa || {})[a] || '') : '(หมวดสินค้า)';
  const poNote = 'มูลค่า PO ก่อน VAT ตามวันที่ออก PO (ไม่รวม PO ยกเลิก) — เป็นมูลค่าสั่งซื้อ ไม่ใช่ค่าใช้จ่ายที่รับรู้ตามงวดบัญชี';
  const poLineTable = (title, rows, sub) => ({ title, sub: (sub ? sub + ' · ' : '') + poNote, file: 'SAM_PO_lines', sort: 'date', dir: -1, rows, minw: 1300, total: a => ({ amt: M.sum(a, r => r.amt) }),
    filters: [{ k: 'grp', label: 'กลุ่มต้นทุน', get: r => gName(r.grp) }, { k: 'dept', label: 'พื้นที่', get: r => (areas()[r.dept] || {}).name || r.dept || '(ไม่ระบุ)' }],
    cols: [{ k: 'date', label: 'วันที่ PO', fmt: r => thDs(r.date) }, { k: 'doc', label: 'เลขที่ PO' }, { k: 'dept', label: 'พื้นที่/หน่วยงาน', fmt: r => esc((areas()[r.dept] || {}).name || r.dept || '(ไม่ระบุ)'), csv: r => (areas()[r.dept] || {}).name || r.dept },
      { k: 'grp', label: 'กลุ่มต้นทุน', fmt: r => esc(gName(r.grp)), csv: r => gName(r.grp) }, { k: 'acc', label: 'บัญชี/รหัสสินค้า', fmt: r => esc(r.acc ? accName(r.acc) : r.pid), csv: r => r.acc || r.pid },
      { k: 'name', label: 'รายการ' }, { k: 'vendor', label: 'ผู้ขาย' }, { k: 'qty', label: 'จำนวน', r: 1, fmt: r => nf(+r.qty, +r.qty % 1 ? 2 : 0) + ' ' + esc(r.unit || ''), sortv: r => +r.qty }, { k: 'amt', label: 'มูลค่าก่อน VAT (บาท)', r: 1, money: 1 }, { k: 'status', label: 'สถานะ PO' }] });
  const woState = r => r.state === 'done' ? 'ปิดงานแล้ว' : r.state === 'rejected' ? 'ถูกปฏิเสธ' : 'ค้าง';
  const slaTxt = r => !r.sla_h ? NA('ไม่ระบุ SLA') : r.state === 'done' ? (r.min_done <= r.sla_h * 60 ? 'ทัน' : '<span class="tag wait">เกิน SLA</span>') : r.state === 'open' ? (M.woAgeDays(r, S.meta.asof) * 24 > r.sla_h ? '<span class="tag sev">เกิน SLA</span>' : 'ยังอยู่ใน SLA') : '–';
  const siteName = r => r.site ? ((areas()[M.siteDept(r.site, areas())] || {}).name || r.site) + ' · ' + r.site : '(ระบุพื้นที่ไม่ได้)';
  const woTable = (title, rows, sub) => ({ title, sub: (sub ? sub + ' · ' : '') + 'ที่มา: ไฟล์ใบงานแจ้งซ่อม ' + (S.maint ? S.maint.source.file : ''), file: 'SAM_work_orders', sort: 'reported', dir: -1, rows, minw: 1700,
    filters: [{ k: 'state', label: 'สถานะ', get: woState }, { k: 'mtype', label: 'ประเภทเครื่องจักร' }, { k: 'owner', label: 'ผู้รับผิดชอบ', get: r => r.owner || '(ยังไม่มอบหมาย)' }],
    cols: [{ k: 'wo', label: 'เลขที่ใบงาน' }, { k: 'reported', label: 'วันที่แจ้ง', fmt: r => thDs(r.reported.slice(0, 10)) }, { k: 'site', label: 'พื้นที่', fmt: r => esc(siteName(r)), csv: siteName },
      { k: 'machine', label: 'เครื่องจักร', fmt: r => esc(r.machine) + (r.qr ? '<br><span class="note">' + esc(r.qr) + '</span>' : ''), csv: r => r.machine + ' [' + r.qr + ']' }, { k: 'mtype', label: 'ประเภท' },
      { k: 'symptom', label: 'อาการเสีย', fmt: r => esc(r.symptom.length > 110 ? r.symptom.slice(0, 110) + '…' : r.symptom), csv: r => r.symptom }, { k: 'fdesc', label: 'รหัสอาการเสีย', fmt: r => esc(r.fcode ? r.fcode + ' ' + r.fdesc : '–'), csv: r => r.fcode + ' ' + r.fdesc },
      { k: 'rdesc', label: 'การซ่อม', fmt: r => esc(r.rcode ? r.rcode + ' ' + r.rdesc : '–'), csv: r => r.rcode + ' ' + r.rdesc }, { k: 'urgency', label: 'ความด่วน' },
      { k: 'state', label: 'สถานะ', fmt: r => esc(r.status), csv: r => r.status },
      { k: 'reporter', label: 'ผู้แจ้งซ่อม', fmt: r => esc(r.reporter || '–'), csv: r => r.reporter || '' },
      { k: 'owner', label: 'ผู้รับผิดชอบ', fmt: r => r.owner ? esc(r.owner) : NA('ยังไม่มอบหมาย'), csv: r => r.owner || '' },
      { k: 'age', label: 'วันนับจากแจ้ง', r: 1, fmt: r => r.state === 'open' ? nf(M.woAgeDays(r, S.meta.asof)) : r.min_done !== null ? nf(r.min_done / 1440, 1) + ' (เสร็จ)' : '–', sortv: r => r.state === 'open' ? M.woAgeDays(r, S.meta.asof) : r.min_done !== null ? r.min_done / 1440 : -1, csv: r => r.state === 'open' ? M.woAgeDays(r, S.meta.asof) : r.min_done !== null ? (r.min_done / 1440).toFixed(2) : '' },
      { k: 'sla', label: 'SLA', fmt: slaTxt, csv: r => r.sla_h ? r.sla_h + ' ชม.' : '' }] });
  /* ปริมาณน้ำรับจริงจากไฟล์ OM ตามตัวกรองพื้นที่ (null = ไม่มีข้อมูลหรือพื้นที่ไม่มีปริมาณน้ำ) */
  function omVol(y, m, unit) {
    const o = M.om(S); if (!o) return null;
    if (!unit) return o.total('volume', 'actual', y, m); if (unit === 'P12') return o.total('volume', 'actual', y, m, 'Phase 1&2'); if (unit === 'OTHER') return null;
    const a = areas()[unit]; return a && a.om_site ? o.get('volume', 'actual', y, m, a.om_site) : null;
  }
  /* สารเคมีต่อปริมาณน้ำ: PO สารเคมีสะสม ÷ ปริมาณน้ำรับจริงสะสม ในเดือนที่มีข้อมูล OM ครบทั้งสองฝั่ง */
  function chemPerM3(unit, toM) {
    const o = M.om(S); if (!o) return null; const last = Math.min(o.last('volume', 'actual', 2026), toM); if (!last) return null;
    let c = 0, v = 0; for (let i = 1; i <= last; i++) { const ym = '2026-' + String(i).padStart(2, '0'), vol = omVol(2026, i, unit); if (vol === null) continue; v += vol; c += M.sum(M.poSelect(S, { from: ym + '-01', to: M.monthEnd(ym), grp: 'chem', unit }), l => l.amt); }
    return v ? { chem: c, vol: v, rate: c / 100 / v, last } : null;
  }
  function stackChart(series, keys, onClick, title) {
    const W = 760, H = 290, L = 46, R = 10, T = 24, Bm = 40, iw = W - L - R, ih = H - T - Bm;
    const tot = s => M.sum(keys, k => Math.max(0, s.g[k.k] || 0)), mx = Math.max(1, ...series.map(tot)), step = niceStep(mx / 100 / 4), top = step * 4 * 100, bw = iw / Math.max(1, series.length), y = v => T + ih - v / top * ih;
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = step * i * 100; g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" style="stroke:var(--grid)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${nf(v / 1e8, step * 4 < 1e6 ? 2 : 1)}</text>`; }
    series.forEach((s, i) => {
      const x = L + i * bw + bw * .18, w = bw * .64, sel = s.ym === st.ym; let base = 0, rects = '';
      keys.forEach((k, j) => { const v = Math.max(0, s.g[k.k] || 0); if (!v) return; rects += `<rect x="${x}" y="${y(base + v)}" width="${w}" height="${Math.max(0, y(base) - y(base + v))}" class="gy" style="fill:${k.c};animation-delay:${(.2 + i * .04 + j * .02).toFixed(2)}s"><title>${esc(k.label)} ${thM(s.ym)}: ${B(v)} บาท</title></rect>`; base += v; });
      g += `<g class="hit" ${drill(() => onClick(s))} tabindex="0" role="button" aria-label="${thM(s.ym)} รวม ${MB(base)}"><rect class="bg" x="${L + i * bw}" y="${T}" width="${bw}" height="${ih + 30}" style="fill:${sel ? 'var(--sel)' : 'transparent'}"/>${rects}
        ${base ? `<text class="fade" x="${x + w / 2}" y="${y(base) - 6}" text-anchor="middle" font-size="11" font-weight="600" style="fill:var(--navy)">${nf(base / 1e8, 2)}</text>` : ''}
        <text x="${x + w / 2}" y="${H - Bm + 18}" text-anchor="middle" font-size="12" style="fill:${sel ? 'var(--navy)' : 'var(--muted)'}" font-weight="${sel ? 600 : 400}">${TH[+s.ym.slice(5) - 1]}</text></g>`;
    });
    return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title || '')}"><text x="${L - 40}" y="13" font-size="11" style="fill:var(--muted)">ล้านบาท</text>${g}</svg><div class="legend">${keys.map(k => `<span><i style="background:${k.c}"></i>${esc(k.label)}</span>`).join('')}</div>`;
  }
  const goPage = p => () => { location.hash = '#/' + p; };
  const goSub = (p, s) => () => { st.sub[p] = s; location.hash === '#/' + p ? render(true) : (location.hash = '#/' + p); };
  /* ราคาและปริมาณตามเอกสาร BL ล่าสุดของแต่ละหมวด — คำนวณจากข้อมูล ไม่ฝังตัวเลขในโค้ด */
  function facts() {
    const last = cat => S.bl_lines.filter(l => l.cat === cat).sort((a, b) => a.date < b.date ? 1 : -1)[0] || null;
    const med = cat => M.median(S.bl_lines.filter(l => l.cat === cat).map(l => +l.price));
    const p12 = last('svc_p12'), dd = last('ded_pretreat');
    return { p12, dd, p3price: med('svc_p3'), net12: p12 && dd ? p12.amt + dd.amt : null, codes: [...new Set(S.bl_lines.filter(l => l.cat === 'ded_pretreat').map(l => l.pid))] };
  }
  /* สารเคมีต่อปริมาณน้ำรายพื้นที่: PO สารเคมีตาม department ÷ ปริมาณน้ำรับจริงตามรหัสพื้นที่ OM (เดือน ม.ค. ถึงเดือนล่าสุดของไฟล์ OM) */
  function chemSites() {
    const o = M.om(S); if (!o) return { rows: [], last: 0, total: null }; const last = o.last('volume', 'actual', 2026);
    const rows = S.areas.filter(a => a.om_site).map(a => { let c = 0, v = 0; for (let i = 1; i <= last; i++) { const ym = '2026-' + String(i).padStart(2, '0'), vol = o.get('volume', 'actual', 2026, i, a.om_site); if (vol === null) continue; v += vol; c += M.sum(M.poSelect(S, { from: ym + '-01', to: M.monthEnd(ym), grp: 'chem' }).filter(l => l.dept === a.code), l => l.amt); }
      return { code: a.code, name: a.name, site: a.om_site, phase: a.phase, chem: c, vol: v, rate: v && c ? c / 100 / v : null }; }).filter(r => r.rate !== null).sort((a, b) => b.rate - a.rate);
    return { rows, last, total: chemPerM3('', last) };
  }
  const chemSiteTable = cs => ({ title: 'สารเคมีต่อปริมาณน้ำรายพื้นที่ · ม.ค.–' + TH[cs.last - 1] + ' 2569', sub: 'PO สารเคมี (หมวด RM) ก่อน VAT ตาม department ÷ ปริมาณน้ำรับจริงตามไฟล์ OM · PO คือการสั่งซื้อ ไม่ใช่ปริมาณที่ใช้จริง', file: 'SAM_chem_per_m3', sort: 'rate', dir: -1, rows: cs.rows,
    cols: [{ k: 'name', label: 'พื้นที่' }, { k: 'site', label: 'รหัส OM' }, { k: 'phase', label: 'เฟส' }, { k: 'chem', label: 'PO สารเคมี (บาท)', r: 1, money: 1 }, { k: 'vol', label: 'ปริมาณน้ำรับจริง (ลบ.ม.)', r: 1, fmt: r => nf(r.vol) }, { k: 'rate', label: 'บาท/ลบ.ม.', r: 1, fmt: r => nf(r.rate, 3), csv: r => r.rate.toFixed(4) }] });
  /* Insight งานซ่อมบำรุงจากใบงาน + PO */
  function maintInsights() {
    if (!S.maint) return []; const asof = S.meta.asof, all = M.woSelect(S, {}), y0 = asof.slice(0, 4) + '-01-01', ytd = M.woSelect(S, { from: y0, to: asof }), stt = M.woStats(ytd, asof), out = [];
    const rep = M.countBy(all.filter(r => r.qr && r.state !== 'rejected'), r => r.qr).filter(x => x.n >= 3), repRows = all.filter(r => rep.some(x => x.k === r.qr));
    const mt = M.countBy(ytd.filter(r => r.state !== 'rejected'), r => r.mtype), top3 = mt.slice(0, 3), t3n = M.sum(top3, x => x.n), base = ytd.filter(r => r.state !== 'rejected').length;
    if (top3.length) out.push({ warn: rep.length > 0, title: `งานซ่อม ${nf(t3n / base * 100, 0)}% อยู่ใน ${top3.length} ประเภทเครื่องจักร` + (rep.length ? ` และมี ${nf(rep.length)} เครื่องที่เสียซ้ำ` : ''), find: `ใบงานปี 2569 ${nf(base)} รายการ (ไม่นับที่ถูกปฏิเสธ) เป็น ${top3.map(x => x.k + ' ' + nf(x.n)).join(' · ')} รวม ${nf(t3n / base * 100, 0)}% · เครื่องจักร (QR) ที่แจ้งซ่อม ≥ 3 ครั้งในไฟล์ ${nf(rep.length)} เครื่อง`,
      nums: `อาการเสียที่พบบ่อย: ${M.countBy(ytd, r => r.fdesc).slice(0, 3).map(x => x.k + ' ' + nf(x.n)).join(' · ')} · วิธีซ่อม: ${M.countBy(ytd, r => r.rdesc).slice(0, 2).map(x => x.k + ' ' + nf(x.n)).join(' · ')}`,
      impact: 'การเสียซ้ำของเครื่องเดิมหมายถึงค่าอะไหล่และเวลาซ่อมที่เกิดซ้ำ และเสี่ยงต่อการผลิตน้ำไม่ได้ตามแผน', act: 'ทำ Root cause และแผน PM สำหรับเครื่องที่เสียซ้ำ — พิจารณาเปลี่ยนวัสดุ/สเปกวาล์วและข้อต่อที่รั่วซึมบ่อย',
      caveat: 'ทุกใบงานบันทึกสถานะเครื่องจักร "ยังใช้งานได้" และไลน์ "ผลิตอยู่" จึงยังวัด Downtime จากไฟล์นี้ไม่ได้', ev: ['ดูใบงานของเครื่องที่เสียซ้ำ', () => openTable(woTable('ใบงานของเครื่องจักรที่แจ้งซ่อม ≥ 3 ครั้ง', repRows, 'ทุกช่วงในไฟล์'))] });
    if (stt.slaN) out.push({ warn: stt.openOver.length > 0, title: (stt.slaPct < 50 ? 'ปิดงานทัน SLA ได้น้อยกว่าครึ่ง' : `ปิดงานทัน SLA ${nf(stt.slaPct, 0)}%`) + (stt.openOver.length ? ' และมีใบงานค้างเกิน SLA ' + nf(stt.openOver.length) + ' รายการ' : ''), find: `ใบงานปี 2569 ที่ปิดแล้วและมี SLA ${nf(stt.slaN)} รายการ ทัน SLA ${nf(stt.slaOk)} รายการ (${nf(stt.slaPct, 0)}%) · ค้างอยู่ ${nf(stt.open)} รายการ เกิน SLA แล้ว ${nf(stt.openOver.length)} รายการ`,
      nums: `ค่ากลางเวลาแจ้ง→มอบหมาย ${stt.medAssignH !== null ? nf(stt.medAssignH, 1) + ' ชม.' : '–'} · แจ้ง→ซ่อมเสร็จ ${stt.medDoneD !== null ? nf(stt.medDoneD, 1) + ' วัน' : '–'} · ใบงานที่ไม่ระบุ SLA ${nf(stt.noSla)} รายการไม่นับ`,
      impact: 'งานที่ค้างนานเพิ่มความเสี่ยงต่อคุณภาพน้ำและปริมาณส่งมอบ', act: 'ทบทวนใบงานค้างเกิน SLA รายสัปดาห์ และแยกสาเหตุ (รออะไหล่/รอจัดซื้อ/รอผู้รับเหมา) ในระบบแจ้งซ่อม',
      own: (() => { const o = M.countBy(M.woStats(all, asof).openRows, r => r.owner || '(ยังไม่มอบหมาย)').slice(0, 3); return o.length ? 'ผู้รับผิดชอบงานค้างมากสุด: ' + o.map(x => x.k + ' ' + nf(x.n) + ' ใบงาน').join(' · ') + ' (ตามช่องผู้รับผิดชอบในใบงาน · ยังไม่มีกำหนดเสร็จในไฟล์)' : ''; })(),
      caveat: 'เวลา "แจ้ง→ซ่อมเสร็จ" รวมเวลารออะไหล่และจัดซื้อ · SLA อ่านจากข้อความระดับความด่วนในใบงาน', ev: ['ดูใบงานค้าง', () => openTable(woTable('ใบงานที่ยังค้าง', M.woStats(all, asof).openRows, 'ณ ' + thD(asof)))] });
    const mx = M.woMatches(S, ytd), po = M.poSelect(S, { from: y0, to: asof, grp: ['maint', 'capex'] });
    out.push({ title: 'ค่าซ่อมจาก PO ยังผูกกับใบงานแจ้งซ่อมไม่ได้', find: `PO ซ่อมบำรุงและสินทรัพย์ปี 2569 ${nf(po.length)} บรรทัด ${MB(M.sum(po, l => l.amt))} ไม่มีเลขที่ใบงาน และใบงานไม่มีเลขที่ PR/PO — จับคู่ที่เป็นไปได้ (พื้นที่ + ช่วงวันที่ + คำสำคัญอุปกรณ์) ได้ ${nf(mx.length)} ใบงาน`,
      nums: `ใบงานปี 2569 ที่ระบุพื้นที่ได้ ${nf(ytd.filter(r => r.site).length)} จาก ${nf(ytd.length)} รายการ · ใบงานที่ "เปลี่ยนอะไหล่" ${nf(ytd.filter(r => r.rcode === 'RC01').length)} รายการ`,
      impact: 'ยังตอบไม่ได้ว่าค่าซ่อมแต่ละบาทเกิดจากเครื่องจักรใด ทำให้วัดต้นทุนซ่อมต่อเครื่องและตัดสินใจซ่อม/เปลี่ยนไม่ได้', act: 'เพิ่มช่องเลขที่ PR/PO ในระบบแจ้งซ่อม และให้ผู้ขอซื้อใส่เลขที่ใบงานในหมายเหตุ PR (invoice_note) ทุกครั้ง',
      caveat: 'ผลการจับคู่ในหน้านี้เป็น "จับคู่ที่เป็นไปได้ (รอยืนยัน)" เท่านั้น ห้ามใช้เป็นต้นทุนจริงของใบงาน', ev: ['ดูคู่ที่เป็นไปได้', () => openTable(matchTable(mx))] });
    return out;
  }
  const matchTable = mx => ({ title: 'ใบงาน ↔ PO: จับคู่ที่เป็นไปได้ (รอยืนยัน)', sub: 'เกณฑ์: พื้นที่เดียวกัน · PO ออกภายใน 7 วันก่อนถึง 60 วันหลังวันแจ้ง · มีคำสำคัญอุปกรณ์ร่วมกัน · แสดงสูงสุด 3 PO ต่อใบงาน — ไม่ใช่การยืนยันต้นทุนจริง', file: 'SAM_wo_po_candidates', sort: 'reported', dir: -1, minw: 1600,
    rows: [].concat(...mx.map(x => x.cands.map((c, i) => ({ wo: x.wo.wo, reported: x.wo.reported.slice(0, 10), site: x.wo.site, machine: x.wo.machine, symptom: x.wo.symptom, rank: i + 1, po: c.l.doc, po_date: c.l.date, item: c.l.name, grp: c.l.grp, amt: c.l.amt, hit: c.hit.join(', '), gap: c.gap })))),
    cols: [{ k: 'wo', label: 'เลขที่ใบงาน' }, { k: 'reported', label: 'วันที่แจ้ง', fmt: r => thDs(r.reported) }, { k: 'site', label: 'พื้นที่' }, { k: 'machine', label: 'เครื่องจักร' }, { k: 'symptom', label: 'อาการเสีย', fmt: r => esc(r.symptom.slice(0, 90) + (r.symptom.length > 90 ? '…' : '')), csv: r => r.symptom },
      { k: 'rank', label: 'ลำดับ', r: 1 }, { k: 'po', label: 'เลขที่ PO' }, { k: 'po_date', label: 'วันที่ PO', fmt: r => thDs(r.po_date) + ' (' + (r.gap >= 0 ? '+' : '') + r.gap + ' วัน)', csv: r => r.po_date }, { k: 'item', label: 'รายการใน PO' }, { k: 'grp', label: 'กลุ่ม', fmt: r => esc(gName(r.grp)), csv: r => gName(r.grp) },
      { k: 'amt', label: 'มูลค่าก่อน VAT (บาท)', r: 1, money: 1 }, { k: 'hit', label: 'คำสำคัญที่ตรงกัน' }, { k: 'state', label: 'สถานะ', fmt: () => '<span class="tag wait">รอยืนยัน</span>', csv: () => 'รอยืนยัน' }] });
  /* ---------- Insight ตามกฎ (ตรวจสอบย้อนได้ ไม่ใช้โมเดลภายนอก) ---------- */
  function insights() {
    const fx = facts(), out = [], asof = S.meta.asof, y0 = asof.slice(0, 4) + '-01-01', o = M.om(S), ar = areas();
    const ytd = M.selectLines(S, { from: y0, to: asof }), yb = M.billing(ytd);
    // 1) เฟส 3: ยอดเรียกเก็บผันตามปริมาณ
    const mon = M.monthly(S, { unit: '' }).map(b => ({ ym: b.ym, p3: b.byCat.svc_p3 || 0, partial: b.partial })).filter(m => !m.partial);
    if (mon.length >= 4) {
      const last = mon[mon.length - 1], h1 = mon.slice(0, 6), avg = M.sum(h1, m => m.p3) / h1.length, ch = avg ? (last.p3 - avg) / avg * 100 : null;
      let vol = '';
      if (o) { const lm = o.last('volume', 'actual', 2026), a = o.total('volume', 'actual', 2026, lm, 'Phase 3'), c = o.total('volume', 'contract', 2026, lm, 'Phase 3'); if (a !== null && c) vol = ` ไฟล์ OM ระบุปริมาณน้ำรับจริงเฟส 3 เดือน ${TH[lm - 1]} ${nf(a)} ลบ.ม. เท่ากับ ${nf(a / c * 100, 0)}% ของปริมาณตามสัญญาที่ OM ระบุ (${nf(c)} ลบ.ม./เดือน)`; }
      if (ch !== null && ch < -15) out.push({ id: 'p3', warn: 1, title: 'ยอดเรียกเก็บเฟส 3 ลดลงต่อเนื่องตั้งแต่ไตรมาส 3', find: `BL เฟส 3 ที่ออกใน ${thM(last.ym)} รวม ${MB(last.p3)} ต่ำกว่าค่าเฉลี่ย ม.ค.–มิ.ย. (${MB(avg)}/เดือน) ${nf(Math.abs(ch), 0)}%`,
        nums: `ช่วงวันที่ออกเอกสาร ${thM(mon[0].ym)} – ${thM(last.ym)} · เฟส 3 คิดตามปริมาณรายสัปดาห์${fx.p3price ? ' (ราคากลาง ' + nf(fx.p3price, 2) + ' บาท/หน่วยตามเอกสาร)' : ''}` + vol, impact: 'รายรับส่วนที่ผันตามปริมาณลดลง ขณะที่เฟส 1&2 เรียกเก็บรวมคงที่' + (fx.p12 ? ' ' + MB(fx.p12.amt) + '/เดือนก่อนรายการหัก' : ''),
        act: 'ให้ OM ยืนยันสาเหตุรายฟาร์ม (หยุดฟาร์ม/รับน้ำน้อย/เหตุฝั่งระบบ) และตรวจเงื่อนไขปริมาณขั้นต่ำของเฟส 3 ในสัญญา', caveat: 'ยังไม่มีหลักฐานสาเหตุของปริมาณที่ลดลง และยังไม่มีเอกสารสัญญายืนยันว่าเฟส 3 มีข้อผูกพันขั้นต่ำหรือไม่ — ระบบจึงไม่สรุปสาเหตุหรือค่าปรับ',
        ev: ['ดู BL เฟส 3 ทั้งปี', () => openTable(linesTable('BL เฟส 3 ปี ' + (+asof.slice(0, 4) + 543), M.selectLines(S, { from: y0, to: asof, cat: 'svc_p3' }), 'ตามวันที่ออกเอกสาร'))] });
    }
    // 2) การกระจุกตัวของลูกค้า
    const cc = M.concentration(ytd);
    if (cc.top && cc.top.share > 80) out.push({ id: 'conc', title: 'ยอดเรียกเก็บเกือบทั้งหมดมาจากลูกค้ารายเดียว', find: `${nf(cc.top.share, 2)}% ของยอดเรียกเก็บสุทธิก่อน VAT สะสมปีอยู่ในชื่อ ${cc.top.name}`, nums: `${MB(cc.top.amt)} จาก ${MB(cc.total)} · BL วันที่ออก ${thDs(y0)} – ${thDs(asof)}`,
      impact: 'ผลประกอบการขึ้นกับสัญญาและแผนการเลี้ยงของคู่สัญญารายเดียว', act: 'ติดตามกำหนดสัญญา/การต่ออายุรายพื้นที่ (ยังไม่มีทะเบียนสัญญาในระบบ)', caveat: 'จัดกลุ่มจากชื่อลูกค้าในเอกสาร ยังไม่ได้ผูกกับเลขสัญญา',
      ev: ['ดูยอดแยกลูกค้า', () => openTable({ title: 'ยอดเรียกเก็บสะสมปีแยกลูกค้า', sub: 'BL ก่อน VAT', file: 'SAM_customers', sort: 'amt', dir: -1, rows: cc.rows, cols: [{ k: 'name', label: 'ลูกค้า' }, { k: 'amt', label: 'ยอดก่อน VAT (บาท)', r: 1, money: 1 }, { k: 'share', label: 'สัดส่วน', r: 1, fmt: r => nf(r.share, 2) + '%', csv: r => r.share.toFixed(4) }] })] });
    // 3) รายการหัก Pre-Treatment
    const ded = yb.byCat.ded_pretreat || 0, p12 = yb.byCat.svc_p12 || 0, pc = yb.byCat.pretreat_charge || 0, codes = [...new Set(ytd.filter(l => l.cat === 'ded_pretreat').map(l => l.pid))];
    if (ded) out.push({ id: 'pre', warn: codes.length > 1, title: 'รายการหัก Pre-Treatment ลดยอดเรียกเก็บเฟส 1&2 ลงเกือบหนึ่งในห้า', find: `หัก Pre-Treatment สะสมปี ${MB(-ded)} = ${nf(-ded / p12 * 100, 1)}% ของค่าบริการเฟส 1&2 ก่อนหัก (${MB(p12)})`,
      nums: `${fx.dd ? 'BL ล่าสุดหัก ' + MB(-fx.dd.amt) + ' (' + nf(Math.abs(+fx.dd.price), 2) + ' บาท × ' + nf(+fx.dd.qty) + ' หน่วยตามเอกสาร) · ' : ''}มี BL "ค่า Pre Treament" เรียกเก็บแยกรายเดือนอีก ${MB(pc)} · รายการหักบันทึกใต้ ${codes.length} รหัส (${codes.join(', ')})`,
      impact: (fx.net12 !== null ? 'ยอดสุทธิเฟส 1&2 เหลือ ' + MB(fx.net12) + '/เดือนก่อน VAT · ' : '') + 'การใช้รหัสบัญชีต่างกันทำให้รายงานต้นทุน/รายได้ไม่สม่ำเสมอ', act: 'ให้ฝ่ายบัญชียืนยันลักษณะรายการ (ส่วนลดตามสัญญา / ต้นทุนที่ลูกค้ารับภาระ / อื่น) และใช้รหัสเดียว',
      caveat: 'ยังไม่มีหลักฐานว่ารายการนี้เป็นค่าปรับ — ระบบแสดงเป็น "รายการหัก" ตามชื่อในเอกสารเท่านั้น', ev: ['ดูบรรทัด Pre-Treatment', () => openTable(linesTable('บรรทัด Pre-Treatment ทั้งรายการหักและรายการเรียกเก็บ', ytd.filter(l => l.cat === 'ded_pretreat' || l.cat === 'pretreat_charge'), 'สะสมปี'))] });
    // 4) ลูกหนี้
    const rv = M.receivables(S);
    if (rv.iv.length || rv.open.length) {
      const od = rv.ivAging.buckets[5];
      out.push({ id: 'ar', warn: 1, title: 'IV ค้างรับช่วงต้นปียังไม่ถูกตัดชำระในระบบ', find: `IV ${nf(rv.iv.length)} ฉบับ รวม ${MB(rv.ivAging.total)} (ออก ม.ค.–ก.พ. 2569) ยังสถานะค้างรับ โดย ${nf(od.count)} ฉบับเกินกำหนดมากกว่า 90 วัน ขณะที่ IV ตั้งแต่ มี.ค. เป็นสถานะรับเงินแล้วทั้งหมด`,
        nums: `แยกจาก BL ปี 2569 ที่ยังไม่รับชำระ ${nf(rv.open.length)} ฉบับ ${MB(rv.openAging.total)} (เกินกำหนด ${MB(rv.openAging.overdue)}) และยอดยกมาปี 2568 ที่ยังเปิด ${nf(rv.openOld.length)} ฉบับ ${MB(rv.openOldTotal)} · ณ ${thDs(asof)}`,
        impact: 'ถ้าเป็นหนี้ค้างจริงคือเงินสดที่ยังไม่ได้รับ ถ้ารับแล้วแต่ไม่ได้ตัดชำระ ยอดลูกหนี้ในระบบสูงเกินจริง', act: 'ให้ฝ่ายบัญชีกระทบยอด IV กลุ่มนี้กับเงินรับในบัญชีธนาคาร และปิดรายการยกยอดปี 2568',
        caveat: 'ชุด IV ค้างรับกับชุด BL ที่ยังไม่รับชำระตรวจแล้วไม่ซ้ำเอกสารกัน แต่ยังไม่รวมเป็นยอดลูกหนี้เดียวจนกว่าจะกระทบยอดเสร็จ', ev: ['ดู IV ค้างรับ', () => openTable(recvTable('IV ค้างรับที่รอตรวจสอบการตัดชำระ', rv.iv, 'จาก get_receivable_due · ยอดหลังหัก WHT'))] });
    }
    // 5) เจ้าหนี้ใกล้ครบกำหนด
    const pv = M.payables(S), soon = pv.groups.today.concat(pv.groups.d7, pv.groups.d30), big = soon.slice().sort((a, b) => b.amount - a.amount)[0];
    if (soon.length) out.push({ id: 'pay', title: 'เจ้าหนี้ที่ครบกำหนดภายใน 30 วัน', find: `${nf(soon.length)} รายการ รวม ${MB(pv.totals.today + pv.totals.d7 + pv.totals.d30)}` + (big ? ` รายการใหญ่สุด ${big.vendor} ${MB(big.amount)} ครบกำหนด ${thDs(big.due)}` : ''),
      nums: `ครบกำหนดแล้ว ${nf(pv.groups.overdue.length)} รายการ ${MB(pv.totals.overdue)} · ณ ${thDs(asof)} · ยอดคงค้างหลังหัก WHT`, impact: 'ต้องเตรียมเงินจ่ายภายในสิ้นเดือน', act: 'ฝ่ายการเงินยืนยันแผนจ่ายและเอกสารประกอบของรายการใหญ่',
      caveat: pv.future.length ? `มีเอกสารลงวันที่อนาคต ${nf(pv.future.length)} รายการ (${MB(pv.totals.future)}) แยกไว้ไม่รวมในยอดนี้` : '', ev: ['ดูรายการ', () => openTable(payTable('เจ้าหนี้ครบกำหนดภายใน 30 วัน', soon, 'ณ ' + thD(asof)))] });
    // 6) สารเคมีต่อปริมาณน้ำรายพื้นที่ (PO ÷ OM)
    const cs = chemSites();
    if (cs.rows.length >= 3) {
      const hi = cs.rows[0], lo = cs.rows[cs.rows.length - 1], med = M.median(cs.rows.map(r => r.rate));
      out.push({ id: 'chem', title: 'ต้นทุนสารเคมีต่อปริมาณน้ำต่างกันมากระหว่างพื้นที่', find: `PO สารเคมีสะสม ม.ค.–${TH[cs.last - 1]} ÷ ปริมาณน้ำรับจริงตามไฟล์ OM: ${hi.name} ${nf(hi.rate, 3)} บาท/ลบ.ม. สูงสุด เทียบ ${lo.name} ${nf(lo.rate, 3)} และค่ากลาง ${nf(med, 3)} บาท/ลบ.ม.`,
        nums: `ทั้งบริษัท ${cs.total ? nf(cs.total.rate, 3) + ' บาท/ลบ.ม. (PO สารเคมี ' + MB(cs.total.chem) + ' ÷ ' + nf(cs.total.vol) + ' ลบ.ม.)' : NA()} · ${nf(cs.rows.length)} พื้นที่ที่มีทั้ง PO และปริมาณน้ำ`,
        impact: 'สารเคมีเป็นต้นทุนผันแปรหลักของการผลิตน้ำ — พื้นที่ที่ใช้สูงกว่าค่ากลางมากอาจมีปัญหาคุณภาพน้ำดิบ การตั้งค่าเครื่องจ่าย หรือการสต็อก', act: 'ให้ OM ตรวจอัตราการจ่ายสารเคมีจริงและสต็อกคงเหลือของพื้นที่ที่สูงสุด 3 อันดับ เทียบกับค่ามาตรฐานการเดินระบบ',
        caveat: 'ใช้มูลค่า PO ตามวันที่สั่งซื้อ ไม่ใช่ปริมาณที่ใช้จริง — การซื้อเข้าสต็อกล่วงหน้าทำให้ค่ารายพื้นที่คลาดได้ · ยังไม่มีข้อมูลการเบิกใช้/สต็อก', ev: ['ดูสารเคมีรายพื้นที่', () => openTable(chemSiteTable(cs))] });
    }
    // 7) งานซ่อมบำรุง
    const mi = maintInsights(); if (mi.length) out.push(Object.assign({ id: 'maint' }, mi[0]));
    return out;
  }
  const insightHtml = i => `<article class="insight ${i.warn ? 'warn' : ''}"><h3>${esc(i.title)}</h3><dl><dt>ข้อค้นพบ</dt><dd>${esc(i.find)}</dd><dt>ตัวเลขและช่วงเวลา</dt><dd>${esc(i.nums)}</dd><dt>ผลต่อการบริหาร</dt><dd>${esc(i.impact)}</dd><dt>สิ่งที่ควรดำเนินการ</dt><dd>${esc(i.act)}</dd><dt>ผู้รับผิดชอบ/กำหนด</dt><dd>${i.own ? esc(i.own) : NA('ยังไม่มีข้อมูลผู้รับผิดชอบและกำหนดเวลา')}</dd>${i.caveat ? `<dt>ข้อจำกัด</dt><dd>${esc(i.caveat)}</dd>` : ''}<dt>หลักฐาน</dt><dd><button class="link" ${drill(i.ev[1])}>${esc(i.ev[0])}</button></dd></dl></article>`;

  /* ---------- งบบริหารจาก Ledger: ตัวช่วยร่วม ----------
     S.pl มาจาก get_ledger ตามการจัดกลุ่มใน config/pl_mapping.json (หน่วยสตางค์)
     ยอดรายเดือนของกลุ่มที่ management=false ถูกรายการปรับตามวิธีลูกหนี้สัญญาเช่า (TFRS) ครอบ
     จึงใช้ by_month_ex_lease (ตัดบรรทัดรายการปรับออก) เป็นตัวเลขที่ใช้วัดผลได้ */
  const PL = () => S.pl || null;
  const plMonths = () => { const p = PL(); return p ? p.months : []; };
  const plLine = (key, ym) => { const p = PL(); if (!p) return null; const l = p.lines.filter(x => x.key === key)[0]; return l ? (ym ? (l.by_month[ym] == null ? null : l.by_month[ym]) : l.total) : null; };
  const plCostUsable = ym => { const p = PL(); if (!p) return null; return ym ? (p.cost_usable[ym] == null ? null : p.cost_usable[ym]) : plMonths().reduce((a, m) => a + (p.cost_usable[m] || 0), 0); };
  const plPartial = ym => ym === S.meta.asof.slice(0, 7);
  const plAccTable = (title, filter, sub) => { const p = PL(), rows = p.accounts.filter(filter), ms = p.months;
    return { title: title, sub: sub || 'จาก get_ledger · ยอดตามเครื่องหมายธรรมชาติของหมวดบัญชี (รายได้ = เครดิต − เดบิต · ต้นทุน/ค่าใช้จ่าย = เดบิต − เครดิต) · ผลเบื้องต้น ยังไม่ปิดบัญชี', file: 'SAM_pl_accounts', sort: 'total', dir: -1, rows: rows,
      total: a => { const t = { total: M.sum(a, r => r.total) }; ms.forEach(m => t['m_' + m] = M.sum(a, r => r.by_month[m] || 0)); return t; },
      minw: 1180,
      cols: [{ k: 'code', label: 'รหัสบัญชี' }, { k: 'name', label: 'ชื่อบัญชี' }, { k: 'group', label: 'กลุ่มในงบ', fmt: r => esc((p.groups[r.group] || {}).label || r.group), csv: r => (p.groups[r.group] || {}).label || r.group }]
        .concat(ms.map(m => ({ k: 'm_' + m, label: TH[+m.slice(5) - 1], r: 1, fmt: r => r.by_month[m] ? B(r.by_month[m]) : '–', sortv: r => r.by_month[m] || 0, csv: r => (r.by_month[m] || 0) / 100 })))
        .concat([{ k: 'total', label: 'รวม', r: 1, money: 1, sortv: r => r.total }, { k: 'rows', label: 'บรรทัด', r: 1 }]) }; };

  /* การ์ดต้นทุน/ค่าใช้จ่ายดำเนินงานจาก Ledger — แสดงเฉพาะเมื่อมีตัวเลขจริงของเดือนที่เลือก */
  function plCard(cm) {
    const p = PL(), ym = st.ym; if (!p) return '';
    const v = plCostUsable(ym); if (v === null) return '';
    const pm = cm.prev ? cm.pfrom.slice(0, 7) : null, pvv = pm ? plCostUsable(pm) : null;
    const kv = MBv(v), ytd = plCostUsable(), st2 = p.month_status[ym] || {};
    return `<button class="card accent kpi" ${drill(goSub('fin', 'pl'))}><span class="lab">การเงิน · ต้นทุนและค่าใช้จ่ายดำเนินงานตามบัญชี · ${thM(ym)}</span>
      <span class="val num">${kv[0]} <small>${kv[1]}</small></span>
      ${plPartial(ym) ? `<span class="delta na">ยังไม่ครบเดือน จึงไม่เทียบกับเดือนก่อน</span>` : delta(pvv ? M.pct(v, pvv) : null, 'เทียบ ' + (pm ? thM(pm) : ''))}
      <span class="full num">สะสม ${TH[+plMonths()[0].slice(5) - 1]}–${TH[+plMonths()[plMonths().length - 1].slice(5) - 1]} ${MB(ytd)}${plPartial(ym) ? partialNote(ym) : ''}</span>
      <span class="full">ทั้งบริษัท ไม่แยกพื้นที่ · ตัดบรรทัดรายการปรับสัญญาเช่าออกแล้ว${st2.adjust_rows ? ' · เดือนนี้มีรายการปรับ ' + nf(st2.adjust_rows) + ' บรรทัด' : ''} · ผลเบื้องต้น ยังไม่ปิดบัญชี</span>
      <span class="more">ดูงบบริหารและต้นทุน →</span></button>`;
  }

  /* แถบ "KPI ที่ยังแสดงไม่ได้" — บอกเหตุผลจริงแทนการแสดงการ์ดศูนย์ */
  function execGaps() {
    const p = PL(), g = [];
    if (!FIN()) g.push({ t: 'กำไร', why: p ? p.profit_blocked_reason : 'ยังไม่มีข้อมูลสมุดบัญชีใน snapshot', go: p ? goSub('fin', 'pl') : goPage('data'), lab: 'ดูงบบริหาร' });
    g.push({ t: 'เงินสดและกระแสเงินสด', why: 'API งบกระแสเงินสด/งบดุลต้องใช้แพ็กเกจ Datawarehouse — ยอดในทะเบียนธนาคารไม่ใช่เงินสดที่ตรวจยืนยันได้ จึงไม่นำมาแสดง · รอ statement ธนาคารจากฝ่ายการเงิน', go: goPage('data'), lab: 'ดูข้อจำกัด' });
    g.push({ t: 'ลูกค้าใหม่และโอกาสขาย (Pipeline)', why: 'ไม่มีข้อมูล lead/quotation ของ SAM ใน TRCLOUD — ยังไม่มีแหล่งข้อมูล CRM/BD', go: goSub('sales', 'crm'), lab: 'ดูหน้า CRM/BD' });
    g.push({ t: 'ต้นทุนต่อหน่วยน้ำ (บาท/ลบ.ม.)', why: 'มีเฉพาะต้นทุนสารเคมีตามมูลค่า PO ÷ ปริมาณน้ำตามไฟล์ OM — ยังไม่มีการเบิกใช้จริงและต้นทุนรวมรายพื้นที่ จึงยังไม่ใช่ต้นทุนต่อหน่วยที่สมบูรณ์', go: goSub('ops', 'prod'), lab: 'ดูการผลิตและสารเคมี' });
    g.push(S.projects
      ? { t: 'ความคืบหน้าโครงการที่ยืนยันแล้ว และ Resource Utilization', why: 'หน้าโครงการแสดงงานจริงจาก ClickUp แล้ว (งานหลัก ' + nf(S.projects.tasks.filter(t => !t.parent).length) + ' รายการ) แต่ประเภทงานทุกรายการยังเป็นข้อเสนอรอผู้รับผิดชอบยืนยัน · ไม่มีเปอร์เซ็นต์ความคืบหน้าที่ผู้ควบคุมงานยืนยัน และไม่มีชั่วโมงทำงานจริง จึงไม่คำนวณ Physical Progress หรือ Utilization', go: goPage('proj'), lab: 'ดูหน้าโครงการ' }
      : { t: 'โครงการและ Resource Utilization', why: 'ไม่มีข้อมูลโครงการและชั่วโมงทำงานจริงในแหล่งที่เข้าถึงได้', go: goPage('proj'), lab: 'ดูหน้าโครงการ' });
    return `<section class="card"><div class="head"><div><h2>KPI ที่ยังแสดงไม่ได้ และเหตุผล</h2><p class="sub">ตามกรอบผู้บริหาร KPI เหล่านี้ต้องมีข้อมูลที่ตรวจยืนยันได้ก่อน — ไม่แสดงเป็นศูนย์หรือค่าประมาณ</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>KPI</th><th>เหตุผลที่ยังแสดงไม่ได้</th><th>ดูต่อ</th></tr></thead><tbody>
      ${g.map(x => `<tr><td style="white-space:nowrap"><b style="font-weight:600;color:var(--navy)">${esc(x.t)}</b></td><td>${esc(x.why)}</td><td><button class="link" ${drill(x.go)}>${esc(x.lab)}</button></td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  /* ---------- หน้า 1: Executive Snapshot ---------- */
  function pExec() {
    const asof = S.meta.asof, y0 = asof.slice(0, 4) + '-01-01', cm = M.compareMonth(S, st.ym, F()), to = selTo(), mo = +st.ym.slice(5, 7);
    const ytdL = M.selectLines(S, F({ from: y0, to })), ytd = M.billing(ytdL), monL = M.selectLines(S, F({ from: cm.from, to: cm.to }));
    const rv = M.receivables(S, { unit: st.unit }), pv = M.payables(S), cmt = M.commitments(S), o = M.om(S), ser = M.monthly(S, F());
    const k1 = MBv(cm.cur.net), cmpLabel = cm.prev ? `เทียบ ${thDs(cm.pfrom)}–${thDs(cm.pto)}` : 'ไม่มีเดือนก่อนในชุดข้อมูล';
    const units = M.byUnit(S, F({ from: cm.from, to: cm.to })), umax = Math.max(1, ...units.map(u => u.net));
    // การผลิต (ไฟล์ OM) — ใช้เดือนที่เลือก หรือเดือนล่าสุดที่มีข้อมูล
    const lm = o ? Math.min(o.last('volume', 'actual', 2026), mo) : 0, va = lm ? omVol(2026, lm, st.unit) : null, vp = lm ? omVol(2025, lm, st.unit) : null;
    let vy = null; if (lm) { vy = 0; for (let i = 1; i <= lm; i++) { const v = omVol(2026, i, st.unit); if (v !== null) vy += v; } }
    // ต้นทุนจาก PO ตามตัวกรองพื้นที่
    const pm = M.poSelect(S, { from: cm.from, to: cm.to, unit: st.unit }), py = M.poSelect(S, { from: y0, to, unit: st.unit });
    const gm = M.costByGroup(pm), gy = M.costByGroup(py), cpm = chemPerM3(st.unit, mo);
    const mwo = M.woSelect(S, { from: cm.from, to: cm.to, unit: st.unit }), wst = M.woStats(M.woSelect(S, { unit: st.unit }), asof);
    /* เดือนที่ยังไม่มี PO ในหมวดนั้นจะไม่โชว์เลข 0 เป็นพาดหัว — เปลี่ยนไปแสดงยอดสะสมปีและบอกตรง ๆ ว่าเดือนนี้ยังไม่มีใบสั่งซื้อ */
    const poKpi = (mv, yv, name) => mv ? { v: mv, lab: ' · ' + thM(st.ym), sum: 'สะสมปี ' + MB(yv), note: '' }
      : { v: yv, lab: ' · สะสมปี ' + (+asof.slice(0, 4) + 543), sum: thM(st.ym) + ' ยังไม่มีใบสั่งซื้อ' + name, note: '' };
    const c3 = poKpi(gm.chem || 0, gy.chem || 0, 'สารเคมี'), c4 = poKpi(gm.maint || 0, gy.maint || 0, 'ซ่อมบำรุง');
    const k3 = MBv(c3.v), k4 = MBv(c4.v);
    const cser = M.costMonthly(S, { unit: st.unit }, +asof.slice(0, 4)), ckeys = [{ k: 'chem', label: 'สารเคมี', c: GC.chem }, { k: 'maint', label: 'ซ่อมบำรุง-เครื่องจักรและอะไหล่', c: GC.maint }, { k: 'capex', label: 'สินทรัพย์ (เครื่องจักร/อาคาร/อุปกรณ์)', c: GC.capex }];
    const all = insights(), ins = ['p3', 'chem', 'maint', 'pre', 'ar'].map(id => all.filter(i => i.id === id)[0]).filter(Boolean);
    const follow = [
      { t: 'IV ค้างรับรอตรวจสอบการตัดชำระ', d: `${nf(rv.iv.length)} ฉบับ · เกิน 90 วัน ${nf(rv.ivAging.buckets[5].count)} ฉบับ`, v: rv.ivAging.total, f: () => openTable(recvTable('IV ค้างรับที่รอตรวจสอบการตัดชำระ', rv.iv, 'ยอดหลังหัก WHT')) },
      { t: 'BL ปี 2569 ที่ยังไม่รับชำระ', d: `${nf(rv.open.length)} ฉบับ · เกินกำหนด ${MB(rv.openAging.overdue)}`, v: rv.openAging.total, f: () => openTable(blDocTable('BL ปี 2569 ที่ยังไม่รับชำระ', rv.open, 'ยอดรวม VAT · ไม่รวมส่วนต่างภาษีหัก ณ ที่จ่าย')) },
      { t: 'เจ้าหนี้ครบกำหนดภายใน 30 วัน', d: `${nf(pv.groups.today.length + pv.groups.d7.length + pv.groups.d30.length)} รายการ · ครบกำหนดแล้วอีก ${MB(pv.totals.overdue)}`, v: pv.totals.today + pv.totals.d7 + pv.totals.d30, f: () => openTable(payTable('เจ้าหนี้ครบกำหนดภายใน 30 วัน', pv.groups.today.concat(pv.groups.d7, pv.groups.d30), 'ณ ' + thD(asof))) },
      { t: 'ภาระ PO ที่อนุมัติแล้วยังไม่ตั้งเจ้าหนี้', d: `${nf(cmt.rows.length)} ใบ · ก่อน VAT`, v: cmt.total, f: () => openTable(poTable('ภาระ PO ที่ยังไม่ตั้งเจ้าหนี้', cmt.rows)) }
    ].filter(x => x.v > 0).sort((a, b) => b.v - a.v);
    return `<div class="grid g4">
      <button class="card accent navy kpi" ${drill(() => openTable(linesTable('ยอดเรียกเก็บ ' + thM(st.ym), monL, `วันที่ออก ${thDs(cm.from)} – ${thDs(cm.to)}`)))}><span class="lab">การขาย · ยอดเรียกเก็บสุทธิก่อน VAT · ${thM(st.ym)}</span><span class="val num">${k1[0]} <small>${k1[1]}</small></span>${delta(cm.pct, cmpLabel)}<span class="full num">${B(cm.cur.net)} บาท${partialNote(st.ym)}</span><span class="full num">สะสมปี ${MB(ytd.net)} · หัก Pre-Treatment ${MB(-ytd.deduction)}</span><span class="more">ดู BL ${nf(cm.cur.docs)} ฉบับ →</span></button>
      <button class="card accent kpi" ${drill(goSub('ops', 'prod'))}><span class="lab">การผลิต · ปริมาณน้ำรับจริง${lm ? ' · ' + TH[lm - 1] + ' 2569' : ''}</span><span class="val num">${va !== null ? nf(va) + ' <small>ลบ.ม.</small>' : NA()}</span>${va !== null ? delta(M.pct(va, vp), 'เทียบ ' + (lm ? TH[lm - 1] : '') + ' 2568') : ''}<span class="full num">${vy !== null && va !== null ? 'สะสม ม.ค.–' + TH[lm - 1] + ' ' + nf(vy) + ' ลบ.ม.' : 'ไฟล์ OM ไม่มีปริมาณน้ำของพื้นที่ที่เลือก'}${lm && lm < mo ? ' · ไฟล์ OM ถึง ' + TH[lm - 1] : ''}</span><span class="more">ดูการผลิตและสารเคมี →</span></button>
      <button class="card accent sky kpi" ${drill(() => (gm.chem ? openTable(poLineTable('PO สารเคมี · ' + thM(st.ym), M.poSelect(S, { from: cm.from, to: cm.to, unit: st.unit, grp: 'chem' })))
        : openTable(poLineTable('PO สารเคมี · สะสมปี', M.poSelect(S, { from: y0, to: to, unit: st.unit, grp: 'chem' })))))}><span class="lab">ต้นทุนผลิต · PO สารเคมี${c3.lab}</span><span class="val num">${k3[0]} <small>${k3[1]}</small></span><span class="full num">${esc(c3.sum)}${cpm ? ' · ' + nf(cpm.rate, 3) + ' บาท/ลบ.ม. (ม.ค.–' + TH[cpm.last - 1] + ')' : ''}</span><span class="full">มูลค่าสั่งซื้อตามวันที่ PO ไม่ใช่ปริมาณที่ใช้จริง</span><span class="more">ดูรายการ PO →</span></button>
      <button class="card accent warn kpi" ${drill(goSub('ops', 'maint'))}><span class="lab">ซ่อมบำรุง · PO เครื่องจักรและอะไหล่${c4.lab}</span><span class="val num">${k4[0]} <small>${k4[1]}</small></span><span class="full num">${esc(c4.sum)} · สินทรัพย์สะสม ${MB(gy.capex || 0)}</span><span class="full">${S.maint ? `ใบงานแจ้งซ่อมเดือนนี้ ${nf(mwo.length)} · ค้าง ${nf(wst.open)} (เกิน SLA ${nf(wst.openOver.length)})` : 'ยังไม่มีไฟล์ใบงานแจ้งซ่อม'}</span><span class="more">ดู Maintenance Snapshot →</span></button>
      ${plCard(cm)}</div>
    ${execGaps()}
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>การขาย: ค่าบริการ รายการหัก และยอดสุทธิรายเดือน</h2><p class="sub">BL ตามวันที่ออกเอกสาร ปี ${+asof.slice(0, 4) + 543} · ก่อน VAT · กดแท่งเพื่อดูเอกสาร${st.unit ? ' · ' + esc(M.unitLabel(st.unit, areas())) : ''}</p></div></div>
        ${monthlyChart(ser, s => openTable(linesTable('ยอดเรียกเก็บ ' + thM(s.ym), M.selectLines(S, F({ from: s.ym + '-01', to: M.monthEnd(s.ym) })), 'ตามวันที่ออกเอกสาร')))}</section>
      <section class="card"><div class="head"><div><h2>ต้นทุนผลิตจาก PO รายเดือน</h2><p class="sub">สารเคมี · ซ่อมบำรุง · สินทรัพย์ — มูลค่า PO ก่อน VAT ตามวันที่ออก PO · กดแท่งเพื่อดูรายการ${st.unit ? ' · ' + esc(M.unitLabel(st.unit, areas())) : ''}</p></div></div>
        ${stackChart(cser, ckeys, s => openTable(poLineTable('PO ต้นทุนผลิต · ' + thM(s.ym), M.poSelect(S, { from: s.ym + '-01', to: M.monthEnd(s.ym), unit: st.unit, grp: ['chem', 'maint', 'capex'] }))), 'ต้นทุนผลิตจาก PO รายเดือน')}</section></div>
    <section class="card"><div class="head"><div><h2>อันดับพื้นที่ตามยอดเรียกเก็บ · ${thM(st.ym)}</h2><p class="sub">สุทธิก่อน VAT${partialNote(st.ym)} · เฟส 1&2 ออกบิลรวมที่สำนักงานใหญ่ จึงแยกรายฟาร์มจาก TRCLOUD ไม่ได้</p></div></div>
      ${units.length ? bars(units.map(u => ({ label: u.label, v: u.net, txt: MB(u.net), cls: u.unit === 'P12' ? '' : u.unit === 'OTHER' ? 'b3' : 'b2', drill: () => openTable(linesTable(u.label + ' · ' + thM(st.ym), M.selectLines(S, { from: cm.from, to: cm.to, unit: u.unit }), 'ตามวันที่ออกเอกสาร')) })), umax) : '<div class="empty">ไม่มี BL ในช่วงที่เลือก</div>'}</section>
    <section class="card"><div class="head"><div><h2>CEO Insights</h2><p class="sub">การขาย · การผลิต · สารเคมี · ซ่อมบำรุง · การรับชำระ — สร้างจากกฎและตัวเลขที่ตรวจย้อนได้ · ข้อมูล ณ ${thD(asof)}</p></div></div><div class="grid g2">${ins.map(insightHtml).join('')}</div></section>
    <section class="card"><div class="head"><div><h2>รายการต้องติดตาม (การเงิน)</h2><p class="sub">เรียงตามมูลค่า · แต่ละชุดแยกกัน ไม่ได้รวมเป็นยอดเดียว · รายละเอียดอยู่ในหน้าลูกหนี้และเจ้าหนี้</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>เรื่อง</th><th>รายละเอียด</th><th class="r">มูลค่า (บาท)</th></tr></thead><tbody>${follow.map(x => `<tr class="rowlink" ${drill(x.f)} tabindex="0"><td><b style="font-weight:600;color:var(--navy)">${esc(x.t)}</b></td><td>${esc(x.d)}</td><td class="r num">${B(x.v)}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  /* ---------- หน้า 2: ยอดเรียกเก็บและพื้นที่ ---------- */
  function pBilling() {
    const asof = S.meta.asof, y0 = asof.slice(0, 4) + '-01-01', cm = M.compareMonth(S, st.ym, F()), to = selTo();
    const mu = M.byUnit(S, F({ from: cm.from, to: cm.to })), yu = M.byUnit(S, F({ from: y0, to })), ym = {}; mu.forEach(u => ym[u.unit] = u);
    const ytd = M.billing(M.selectLines(S, F({ from: y0, to }))), ar = areas();
    const row = u => { const m = ym[u.unit]; return `<tr class="rowlink" ${drill(() => openTable(linesTable(u.label + ' · สะสมปี', M.selectLines(S, { from: y0, to, unit: u.unit }), 'ตามวันที่ออกเอกสาร')))} tabindex="0"><td>${esc(u.label)}</td><td class="r num">${m ? B(m.net) : '–'}</td><td class="r num">${B(u.gross)}</td><td class="r num">${u.deduction ? B(u.deduction) : '–'}</td><td class="r num"><b>${B(u.net)}</b></td><td class="r num">${ytd.net ? nf(u.net / ytd.net * 100, 1) + '%' : '–'}</td><td class="r num">${u.qty !== null ? nf(u.qty) : '–'}</td><td class="r num">${u.qty ? nf(u.gross / 100 / u.qty, 2) : '–'}</td></tr>`; };
    const ops = yu.filter(u => u.unit !== 'OTHER'), adm = yu.filter(u => u.unit === 'OTHER');
    const cats = Object.keys(M.CAT).filter(c => ytd.byCat[c]), mcat = cm.cur.byCat;
    const noBill = S.areas.filter(a => a.kind === 'site' && !S.bl_lines.some(l => l.dept === a.code && l.cat === 'svc_p3'));
    const all = M.selectLines(S, F({ from: y0, to }));
    return `<section class="card"><div class="head"><div><h2>ผลงานรายพื้นที่</h2><p class="sub">BL ตามวันที่ออกเอกสาร · ${thM(st.ym)}${partialNote(st.ym)} และสะสม ม.ค.–${TH[+st.ym.slice(5) - 1]} · บาท ก่อน VAT · กดแถวเพื่อดูเอกสาร</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>พื้นที่ปฏิบัติการ</th><th class="r">${thM(st.ym)}</th><th class="r">ก่อนรายการหัก (สะสม)</th><th class="r">รายการหัก (สะสม)</th><th class="r">สุทธิ (สะสม)</th><th class="r">สัดส่วน</th><th class="r">ปริมาณตามเอกสาร</th><th class="r">ราคาเฉลี่ย/หน่วย</th></tr></thead><tbody>${ops.map(row).join('') || '<tr><td colspan="8"><div class="empty">ไม่มีรายการ</div></td></tr>'}</tbody>
      ${adm.length ? `<thead><tr><th colspan="8" style="padding-top:16px">ส่วนงานบริหาร / รายการอื่น (แยกจากพื้นที่ปฏิบัติการ)</th></tr></thead><tbody>${adm.map(row).join('')}</tbody>` : ''}
      <tfoot><tr><td>รวม</td><td class="r num">${B(cm.cur.net)}</td><td class="r num">${B(ytd.gross)}</td><td class="r num">${B(ytd.deduction)}</td><td class="r num">${B(ytd.net)}</td><td class="r num">100%</td><td></td><td></td></tr></tfoot></table></div>
      <p class="note" style="margin-top:10px">ปริมาณและราคาเฉลี่ยแสดงเฉพาะเฟส 3 ซึ่งคิดตามปริมาณรายสัปดาห์ · ช่องหน่วยใน TRCLOUD ว่าง จึงไม่ติดหน่วย (ไฟล์ OM ใช้ ลบ.ม.) · เฟส 1&2 เรียกเก็บรวม${facts().p12 ? ' ' + nf(+facts().p12.qty) + ' หน่วย/เดือนตามเอกสาร' : ''} ไม่แยกฟาร์ม${noBill.length ? ' · พื้นที่ในทะเบียนที่ไม่มี BL เฟส 3 ปีนี้: ' + esc(noBill.map(a => a.name).join(', ')) : ''}</p></section>
    <section class="card"><div class="head"><div><h2>ประเภทบริการ รายการหัก และผลต่อยอดสุทธิ</h2><p class="sub">จัดหมวดจากชื่อรายการและรหัสสินค้า/บัญชี — ไม่ใช้เครื่องหมายลบตัดสินอย่างเดียว</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>หมวด</th><th>รหัสที่พบ</th><th class="r">${thM(st.ym)}</th><th class="r">สะสมปี</th><th class="r">% ของก่อนหัก</th></tr></thead><tbody>
      ${cats.map(c => `<tr class="rowlink" ${drill(() => openTable(linesTable(M.CAT[c].label, all.filter(l => l.cat === c), 'สะสมปี')))} tabindex="0"><td>${M.CAT[c].group === 'deduction' ? '<span class="tag wait">รายการหัก</span> ' : ''}${esc(M.CAT[c].label)}</td><td>${esc([...new Set(all.filter(l => l.cat === c).map(l => l.pid))].join(', '))}</td><td class="r num">${mcat[c] ? B(mcat[c]) : '–'}</td><td class="r num">${B(ytd.byCat[c])}</td><td class="r num">${nf(ytd.byCat[c] / ytd.gross * 100, 1)}%</td></tr>`).join('')}</tbody>
      <tfoot><tr><td colspan="2">ค่าบริการก่อนรายการหัก</td><td class="r num">${B(cm.cur.gross)}</td><td class="r num">${B(ytd.gross)}</td><td class="r num">100%</td></tr><tr><td colspan="2">รายการหัก</td><td class="r num">${B(cm.cur.deduction)}</td><td class="r num">${B(ytd.deduction)}</td><td class="r num">${nf(ytd.deduction / ytd.gross * 100, 1)}%</td></tr><tr><td colspan="2">ยอดเรียกเก็บสุทธิก่อน VAT</td><td class="r num">${B(cm.cur.net)}</td><td class="r num">${B(ytd.net)}</td><td class="r num">${nf(ytd.net / ytd.gross * 100, 1)}%</td></tr></tfoot></table></div></section>
    <section class="card"><div class="head"><div><h2>เอกสาร BL รายบรรทัด</h2><p class="sub">สะสม ม.ค.–${TH[+st.ym.slice(5) - 1]} ตามตัวกรองด้านบน · ค้นหา กรอง เรียง และส่งออก CSV ได้</p></div></div>${tableSlot(Object.assign(linesTable('', all, ''), { size: 12 }))}</section>`;
  }

  /* ---------- หน้า 3: ลูกหนี้และการรับชำระ ---------- */
  function pRecv() {
    const asof = S.meta.asof, rv = M.receivables(S, { unit: st.unit }), col = M.collection(S), mxA = Math.max(1, ...rv.openAging.buckets.map(b => b.amount), ...rv.ivAging.buckets.map(b => b.amount));
    const agRows = (ag, rows, amt, mk) => ag.buckets.map((b, i) => ({ label: b.name + ' (' + nf(b.count) + ')', v: b.amount, txt: MB(b.amount), cls: i >= 2 ? 'w' : 'b2', drill: () => openTable(mk(b.name, rows.filter(r => M.bucket(r.due, asof) === i))) }));
    const byBr = {}; rv.open.forEach(d => { const k = (d.branch || '(ไม่ระบุ)') + '|' + ((areas()[d.dept] || {}).name || d.dept); const x = byBr[k] = byBr[k] || { k, n: 0, amt: 0, od: 0, rows: [] }; x.n++; x.amt += d.remaining; if (M.daysBetween(d.due, asof) > 0) x.od += d.remaining; x.rows.push(d); });
    const k = (lab, v, sub, f, cls) => `<button class="card accent ${cls || ''} kpi" ${drill(f)}><span class="lab">${lab}</span><span class="val num">${MBv(v)[0]} <small>${MBv(v)[1]}</small></span><span class="full num">${B(v)} บาท</span><span class="full">${sub}</span><span class="more">ดูเอกสาร →</span></button>`;
    return `<div class="empty note-top" style="border-style:solid">ลูกหนี้แสดงเป็น 3 ชุดแยกกัน ซึ่งตรวจแล้วว่าไม่ซ้ำเอกสารกัน (${nf(rv.open.length + rv.openOld.length)} BL ที่ยังเปิด และ ${nf(rv.iv.length)} IV ที่อ้างอิง BL ซึ่งออก IV ครบแล้ว) แต่<b>ยังไม่รวมเป็นยอดลูกหนี้เดียว</b>จนกว่าฝ่ายบัญชีจะกระทบยอด IV ค้างรับช่วงต้นปี · วันที่อ้างอิง ${thD(asof)}${st.unit ? ' · กรองพื้นที่: ' + esc(M.unitLabel(st.unit, areas())) : ''}</div>
    <div class="grid g4">
      ${k('① BL ปี 2569 ที่ยังไม่รับชำระ', rv.openAging.total, `${nf(rv.open.length)} ฉบับ · เกินกำหนด ${MB(rv.openAging.overdue)} · รวม VAT`, () => openTable(blDocTable('BL ปี 2569 ที่ยังไม่รับชำระ', rv.open, 'ยอดรวม VAT')), 'navy')}
      ${k('② IV ค้างรับ (รอตรวจสอบการตัดชำระ)', rv.ivAging.total, `${nf(rv.iv.length)} ฉบับ · ออก ม.ค.–ก.พ. 2569 · หลังหัก WHT`, () => openTable(recvTable('IV ค้างรับที่รอตรวจสอบการตัดชำระ', rv.iv, 'จาก get_receivable_due')), 'warn')}
      ${k('③ ยอดยกมาปี 2568 ที่ยังเปิด', rv.openOldTotal, `${nf(rv.openOld.length)} ฉบับ · เอกสารยกยอดลูกหนี้`, () => openTable(blDocTable('ยอดยกมาปี 2568 ที่ยังไม่ตัดชำระ', rv.openOld, 'ประเภท ยกยอด-ลูกหนี้1')), 'sky')}
      ${k('ส่วนต่างภาษีหัก ณ ที่จ่าย (ไม่ใช่ยอดค้าง)', rv.whtTotal, `${nf(rv.wht.length)} ฉบับสถานะ "ชำระบางส่วน" คงเหลือ 3% พอดี`, () => openTable(blDocTable('BL ที่คงเหลือเท่ากับภาษีหัก ณ ที่จ่าย 3%', rv.wht, 'อนุมานจากส่วนต่าง = 3% ของยอดก่อน VAT — รอฝ่ายบัญชียืนยัน')), '')}</div>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>อายุหนี้ ① BL ที่ยังไม่รับชำระ</h2><p class="sub">ตามวันครบกำหนด เทียบ ${thDs(asof)} · กดแถบเพื่อดูเอกสาร</p></div></div>${bars(agRows(rv.openAging, rv.open, d => d.remaining, (n, r) => blDocTable('BL ที่ยังไม่รับชำระ · ' + n, r, 'ยอดรวม VAT')), mxA)}${rv.openAging.invalid.length ? `<p class="note">วันครบกำหนดหาย/ผิด ${nf(rv.openAging.invalid.length)} ฉบับ — แยกตรวจสอบ</p>` : ''}</section>
      <section class="card"><div class="head"><div><h2>อายุหนี้ ② IV ค้างรับ</h2><p class="sub">ตามวันครบกำหนดของ IV เทียบ ${thDs(asof)}</p></div></div>${bars(agRows(rv.ivAging, rv.iv, r => r.amount, (n, r) => recvTable('IV ค้างรับ · ' + n, r, 'ยอดหลังหัก WHT')), mxA)}</section></div>
    <section class="card"><div class="head"><div><h2>สาขาลูกค้า/พื้นที่ที่ต้องติดตาม (ชุด ①)</h2><p class="sub">เรียงตามยอดคงเหลือ · กดแถวเพื่อดูเอกสาร</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>สาขาลูกค้า</th><th>พื้นที่</th><th class="r">จำนวน BL</th><th class="r">คงเหลือ (บาท)</th><th class="r">เกินกำหนด (บาท)</th></tr></thead><tbody>${Object.values(byBr).sort((a, b) => b.amt - a.amt).map(x => `<tr class="rowlink" ${drill(() => openTable(blDocTable('BL ที่ยังไม่รับชำระ · ' + x.k.replace('|', ' · '), x.rows, 'ยอดรวม VAT')))} tabindex="0"><td>${esc(x.k.split('|')[0])}</td><td>${esc(x.k.split('|')[1])}</td><td class="r num">${nf(x.n)}</td><td class="r num">${B(x.amt)}</td><td class="r num">${x.od ? B(x.od) : '–'}</td></tr>`).join('') || '<tr><td colspan="5"><div class="empty">ไม่มี BL ค้างชำระตามตัวกรอง</div></td></tr>'}</tbody></table></div></section>
    <section class="card"><div class="head"><div><h2>ความสัมพันธ์เอกสาร BL → IV → การรับชำระ</h2><p class="sub">ตามหลักฐานที่มีใน TRCLOUD</p></div><button class="btn" ${drill(() => openTable({ title: 'ระยะเวลาจากออก BL ถึงวันที่ IV รับเงิน', sub: 'IV สถานะรับเงินแล้ว (ประเภท TTB(RV)-BL) · ใช้วันที่ IV เป็นวันที่รับเงินตามเอกสาร รอฝ่ายบัญชียืนยัน', file: 'SAM_collection', sort: 'days', dir: -1, rows: col.rows, total: a => ({ amt: M.sum(a, r => r.amt) }),
        cols: [{ k: 'bl', label: 'BL' }, { k: 'bl_date', label: 'วันที่ BL', fmt: r => thDs(r.bl_date) }, { k: 'due', label: 'ครบกำหนด', fmt: r => thDs(r.due) }, { k: 'iv', label: 'IV (RE)' }, { k: 'iv_date', label: 'วันที่ IV รับเงิน', fmt: r => thDs(r.iv_date) }, { k: 'days', label: 'วันจาก BL', r: 1 }, { k: 'late', label: 'ช้ากว่ากำหนด (วัน)', r: 1, fmt: r => r.late > 0 ? nf(r.late) : '–' }, { k: 'amt', label: 'ยอดรวม VAT', r: 1, money: 1 }] }))}>ดูรายเอกสาร</button></div>
      <div class="cols"><div class="mini" style="flex:1 1 300px"><div class="row"><span>BL ปี 2569 ทั้งหมด</span><b class="num">${nf(S.bl_docs.filter(d => !d.opening).length)} ฉบับ</b></div><div class="row"><span>ออก IV แล้ว (1 BL : 1 IV ทุกฉบับ)</span><b class="num">${nf(S.bl_docs.filter(d => !d.opening && d.iv.length).length)} ฉบับ</b></div><div class="row"><span>IV สถานะรับเงินแล้ว</span><b class="num">${nf(S.iv.filter(x => x.status === 'Cash').length)} ฉบับ</b></div><div class="row"><span>IV สถานะค้างรับ</span><b class="num">${nf(S.iv.filter(x => x.status === 'Debtor').length)} ฉบับ</b></div></div>
      <div class="mini" style="flex:1 1 300px"><div class="row"><span>ค่ากลางจำนวนวันจากออก BL ถึง IV รับเงิน</span><b class="num">${col.median !== null ? nf(col.median) + ' วัน' : NA()}</b></div><div class="row"><span>IV รับเงินหลังวันครบกำหนดของ BL</span><b class="num">${nf(col.lateCount)} จาก ${nf(col.rows.length)} ฉบับ</b></div><div class="row"><span>ใบเสร็จรับเงิน (RV)</span><b>${NA('ค้นไม่พบเอกสาร RV')}</b></div><div class="row"><span>ใบลดหนี้ (CN)</span><b>ไม่พบในช่วงที่ดึง</b></div></div></div>
      <p class="note" style="margin-top:10px">ยอดเรียกเก็บใช้ BL เป็นฐาน และ IV ทุกฉบับอ้างอิง BL จึงไม่นำ IV มาบวกซ้ำ · สถานะ "ออก IV ครบแล้ว" ของ BL ไม่ได้แปลว่ารับเงินแล้ว ต้องดูสถานะของ IV</p></section>`;
  }

  /* ---------- หน้า 4: เจ้าหนี้และภาระจัดซื้อ ---------- */
  function pPay() {
    const asof = S.meta.asof, pv = M.payables(S), cmt = M.commitments(S), g = pv.groups;
    const k = (lab, rows, v, sub, cls) => `<button class="card accent ${cls || ''} kpi" ${drill(() => openTable(payTable(lab, rows, 'ณ ' + thD(asof) + ' · ยอดคงค้างหลังหัก WHT')))}><span class="lab">${lab}</span><span class="val num">${MBv(v)[0]} <small>${MBv(v)[1]}</small></span><span class="full num">${B(v)} บาท · ${nf(rows.length)} รายการ</span><span class="full">${sub}</span><span class="more">ดูเอกสาร →</span></button>`;
    const grp = (key, name) => { const m = {}; pv.rows.forEach(p => { const kk = key(p); const x = m[kk] = m[kk] || { k: kk, n: 0, amt: 0, od: 0, rows: [] }; x.n++; x.amt += p.amount; if (M.daysBetween(asof, p.due) < 0) x.od += p.amount; x.rows.push(p); });
      return `<div class="tbl-wrap"><table><thead><tr><th>${name}</th><th class="r">รายการ</th><th class="r">คงค้าง (บาท)</th><th class="r">ครบกำหนดแล้ว</th></tr></thead><tbody>${Object.values(m).sort((a, b) => b.amt - a.amt).map(x => `<tr class="rowlink" ${drill(() => openTable(payTable('เจ้าหนี้ · ' + x.k, x.rows, 'ณ ' + thD(asof))))} tabindex="0"><td>${esc(x.k)}</td><td class="r num">${nf(x.n)}</td><td class="r num">${B(x.amt)}</td><td class="r num">${x.od ? B(x.od) : '–'}</td></tr>`).join('')}</tbody></table></div>`; };
    return `<div class="grid g4">${k('ครบกำหนดแล้ว', g.overdue, pv.totals.overdue, 'ก่อนวันที่ ' + thDs(asof), 'warn')}${k('ครบกำหนดใน 7 วัน', g.today.concat(g.d7), pv.totals.today + pv.totals.d7, 'ถึง ' + thDs(M.addDays(asof, 7)), 'navy')}${k('ครบกำหนดใน 8–30 วัน', g.d30, pv.totals.d30, 'ถึง ' + thDs(M.addDays(asof, 30)), '')}${k('ครบกำหนดหลัง 30 วัน', g.later, pv.totals.later, 'หลัง ' + thDs(M.addDays(asof, 30)), 'sky')}</div>
    ${pv.future.length ? `<div class="empty" style="border-style:solid">มีเอกสารลงวันที่อนาคต ${nf(pv.future.length)} รายการ รวม ${B(pv.totals.future)} บาท (วันที่เอกสารหลัง ${thDs(asof)}) — แยกไว้ ไม่รวมในยอดด้านบน <button class="link" ${drill(() => openTable(payTable('เอกสารเจ้าหนี้ลงวันที่อนาคต', pv.future, 'แยกจากยอดเจ้าหนี้ปัจจุบัน')))}>ดูรายการ</button></div>` : ''}
    <div class="grid g2"><section class="card"><div class="head"><div><h2>เจ้าหนี้ตามผู้ขาย</h2><p class="sub">รวม ${B(pv.totals.all)} บาท · ${nf(pv.rows.length)} เอกสาร (AP และ EXP ไม่นับซ้ำ)</p></div></div>${grp(p => p.vendor || '(ไม่ระบุ)', 'ผู้ขาย/เจ้าหนี้')}</section>
      <section class="card"><div class="head"><div><h2>เจ้าหนี้ตามหน่วยงาน/พื้นที่ และประเภท</h2><p class="sub">ตาม department ของเอกสาร</p></div></div>${grp(p => p.dept ? ((areas()[p.dept] || {}).name || p.dept) : '(ไม่ระบุหน่วยงาน)', 'หน่วยงาน/พื้นที่')}<div style="height:12px"></div>${grp(p => p.conv === 'AP' ? 'AP — ซื้อสินค้า/บริการผ่านใบสั่งซื้อ' : p.conv === 'EXP' ? 'EXP — ค่าใช้จ่ายอื่น' : p.conv, 'ประเภทเอกสาร')}</section></div>
    <section class="card"><div class="head"><div><h2>ภาระ PO ที่อนุมัติแล้วและยังไม่ตั้งเจ้าหนี้ครบ</h2><p class="sub">แสดงแยกจากเจ้าหนี้ — PO ที่อนุมัติยังไม่ใช่เจ้าหนี้ที่ตั้งบัญชี · ${nf(cmt.rows.length)} ใบ รวม ${B(cmt.total)} บาท (ก่อน VAT ตามรายงาน PO3)</p></div></div>${tableSlot(Object.assign(poTable('', cmt.rows), { size: 10 }))}</section>
    <section class="card"><div class="head"><div><h2>รายการเจ้าหนี้ทั้งหมด</h2><p class="sub">จาก get_payable_due (ครบกำหนดถึง 31 ธ.ค. 2570) · ไม่รวมเอกสารลงวันที่อนาคต</p></div></div>${tableSlot(Object.assign(payTable('', pv.rows, ''), { size: 12 }))}</section>`;
  }

  /* ---------- การเงิน › งบบริหาร (P&L) และต้นทุน — ประกอบจาก get_ledger ---------- */
  function pPL() {
    const p = PL(); if (!p) return `<div class="empty" style="border-style:solid">snapshot นี้ไม่มีข้อมูลสมุดบัญชี (get_ledger) — ดูเหตุผลในหน้าสถานะข้อมูล</div>`;
    const ms = p.months, last = ms[ms.length - 1], gk = Object.keys(p.groups);
    const mcell = (v, cls) => `<td class="r num ${cls || ''}">${v ? B(v) : '–'}</td>`;
    const cu = plCostUsable(st.ym), cuy = plCostUsable();
    const maint = p.accounts.filter(a => p.maint_accounts.indexOf(a.code) >= 0), maintTot = M.sum(maint, a => a.total);
    const adjMonths = ms.filter(m => (p.month_status[m] || {}).adjust_rows);
    const lineRow = l => `<tr class="${l.derived ? 'rowtot' : ''}"><td>${l.derived ? '<b style="font-weight:600;color:var(--navy)">' + esc(l.label) + '</b>' : esc(l.label)}</td>${ms.map(m => mcell(l.by_month[m])).join('')}<td class="r num"><b>${B(l.total)}</b></td></tr>`;
    return `<div class="empty note-top" style="border-style:solid"><b>ยังไม่แสดงกำไรเป็น KPI</b> — ${esc(p.profit_blocked_reason)}</div>
    <div class="grid g3">
      <button class="card accent navy kpi" ${drill(() => openTable(plAccTable('บัญชีต้นทุนและค่าใช้จ่ายที่ใช้วัดผลได้', a => p.cost_usable_groups.indexOf(a.group) >= 0)))}>
        <span class="lab">ต้นทุนและค่าใช้จ่ายดำเนินงาน · ${thM(st.ym)}</span><span class="val num">${cu === null ? NA() : MBv(cu)[0] + ' <small>' + MBv(cu)[1] + '</small>'}</span>
        <span class="full num">สะสมทั้งปีถึง ${thM(last)} ${MB(cuy)}${plPartial(st.ym) ? partialNote(st.ym) : ''}</span>
        <span class="full">กลุ่มที่ใช้วัดผลได้: ${esc(p.cost_usable_groups.map(k => p.groups[k].label).join(' · '))} · ตัดบรรทัดรายการปรับสัญญาเช่าออกแล้ว</span><span class="more">ดูรายบัญชี →</span></button>
      <button class="card accent sky kpi" ${drill(() => openTable(plAccTable('บัญชีค่าซ่อมแซมและบำรุงรักษา', a => p.maint_accounts.indexOf(a.code) >= 0, 'ใช้เทียบกับมูลค่า PO ซ่อมบำรุงในหน้าปฏิบัติการ — PO ไม่ใช่ต้นทุนที่รับรู้')))}>
        <span class="lab">ค่าซ่อมแซมและบำรุงรักษาตามบัญชี · สะสม</span><span class="val num">${MBv(maintTot)[0]} <small>${MBv(maintTot)[1]}</small></span>
        <span class="full num">${nf(maint.length)} บัญชี · ${esc(p.maint_accounts.join(', '))}</span>
        <span class="full">ตัวเลขที่รับรู้ในบัญชี ซึ่งต่างจากมูลค่า PO ที่สั่งซื้อ — ใช้คู่กันเพื่อกระทบยอด</span><span class="more">ดูรายบัญชี →</span></button>
      <div class="card accent warn mini"><h3>สถานะความพร้อมของงบ</h3>
        <div class="row"><span>เดือนที่ปิดบัญชีแล้ว</span><b>${NA('ไม่มี API บอกสถานะปิดบัญชี')}</b></div>
        <div class="row"><span>เดือนที่มีรายการปรับ/กลับรายการ</span><b class="num">${nf(adjMonths.length)} จาก ${nf(ms.length)} เดือน</b></div>
        <div class="row"><span>บรรทัดรายการปรับสัญญาเช่า</span><b class="num">${nf(p.lease_adjust.rows)} บรรทัด · ${nf(p.lease_adjust.docs.length)} เอกสาร</b></div>
        <div class="row"><span>บัญชีนอกผังที่ตัดออก</span><b class="num">${Object.keys(p.excluded).length ? nf(Object.keys(p.excluded).length) + ' รหัส' : 'ไม่มี'}</b></div>
        <p class="note">ทุกเดือนกำกับว่า “ผลเบื้องต้น (ยังไม่ปิดบัญชี)”</p></div></div>
    <section class="card"><div class="head"><div><h2>งบกำไรขาดทุนเพื่อการบริหาร (ตามที่บันทึกในบัญชี)</h2><p class="sub">ประกอบจาก get_ledger ตามการจัดกลุ่มในไฟล์ config · บาท · รายได้ = เครดิต − เดบิต · ต้นทุน/ค่าใช้จ่าย = เดบิต − เครดิต · ${esc(p.note)}</p></div></div>
      <div class="tbl-wrap"><table style="min-width:${180 + (ms.length + 1) * 110}px"><thead><tr><th>บรรทัด</th>${ms.map(m => `<th class="r">${TH[+m.slice(5) - 1]}</th>`).join('')}<th class="r">รวม</th></tr></thead>
      <tbody>${p.lines.map(lineRow).join('')}</tbody></table></div>
      <p class="note" style="margin-top:10px">ตัวเลขติดลบสลับเครื่องหมายในเดือนที่มีรายการปรับเป็นวิธีลูกหนี้สัญญาเช่า — อ่านทั้งกลุ่มและทั้งปี ไม่อ่านแยกเดือน · ไม่นำ “กำไรขั้นต้น” จากรายงานการขาย (ต้นทุน 0) มาใช้</p></section>
    <section class="card"><div class="head"><div><h2>กลุ่มในงบ: ใช้วัดผลได้ และกลุ่มที่ถูกรายการปรับครอบ</h2><p class="sub">คอลัมน์ “สะสม (ตัดรายการปรับ)” ตัดบรรทัดที่อ้างถึงลูกหนี้สัญญาเช่า/การกลับรายการออก · กดแถวเพื่อดูรายบัญชี</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>กลุ่ม</th><th>หมวด</th><th class="r">${thM(st.ym)}</th><th class="r">สะสม (ตามบัญชี)</th><th class="r">สะสม (ตัดรายการปรับ)</th><th>ใช้วัดผลรายเดือน</th></tr></thead><tbody>
      ${gk.map(k => { const g = p.groups[k]; return `<tr class="rowlink" ${drill(() => openTable(plAccTable(g.label, a => a.group === k, g.caveat || '')))} tabindex="0"><td><b style="font-weight:600;color:var(--navy)">${esc(g.label)}</b>${g.caveat ? `<br><span class="note">${esc(g.caveat)}</span>` : ''}</td><td>${g.kind === 'revenue' ? 'รายได้' : g.kind === 'cost' ? 'ต้นทุน' : g.kind === 'tax' ? 'ภาษี' : 'ค่าใช้จ่าย'}</td>${mcell(g.by_month[st.ym])}<td class="r num">${B(g.total)}</td><td class="r num">${B(g.total_ex_lease)}</td><td>${g.management ? 'ใช้ได้' : '<span class="tag wait">ไม่ใช้วัดผล</span>'}</td></tr>`; }).join('')}
      </tbody></table></div></section>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>ต้นทุนและค่าใช้จ่ายดำเนินงานรายเดือน</h2><p class="sub">กลุ่มที่ใช้วัดผลได้ · ตัดบรรทัดรายการปรับสัญญาเช่าออก · ล้านบาท · ${thM(ms[ms.length - 1])} เป็นข้อมูลบางเดือน</p></div></div>
        ${lineChart(ms.map(m => TH[+m.slice(5) - 1]), [{ name: 'ต้นทุน+ค่าใช้จ่ายดำเนินงาน', c: 'var(--navy)', v: ms.map(m => (p.cost_usable[m] || 0) / 1e8) }], 'ล้านบาท', v => nf(v, 1))}</section>
      <section class="card"><div class="head"><div><h2>สถานะรายเดือนของสมุดบัญชี</h2><p class="sub">จำนวนบรรทัด บรรทัดรายการปรับ มูลค่าสัมบูรณ์ของรายการปรับ และบรรทัดประมาณการ/ค้างรับค้างจ่าย</p></div></div>
        <div class="tbl-wrap"><table><thead><tr><th>เดือน</th><th class="r">บรรทัด</th><th class="r">รายการปรับ</th><th class="r">มูลค่ารายการปรับ</th><th class="r">ประมาณการ/ค้าง</th><th>สถานะ</th></tr></thead><tbody>
        ${ms.map(m => { const s = p.month_status[m] || {}; return `<tr><td>${thM(m)}</td><td class="r num">${nf(s.rows || 0)}</td><td class="r num">${s.adjust_rows ? nf(s.adjust_rows) : '–'}</td><td class="r num">${s.adjust_abs ? B(s.adjust_abs) : '–'}</td><td class="r num">${s.estimate_rows ? nf(s.estimate_rows) : '–'}</td><td><span class="tag wait">ผลเบื้องต้น</span></td></tr>`; }).join('')}
        </tbody></table></div></section></div>
    <section class="card"><div class="head"><div><h2>เอกสารที่มีรายการปรับวิธีลูกหนี้สัญญาเช่า</h2><p class="sub">${nf(p.lease_adjust.docs.length)} เอกสาร · มูลค่าสัมบูรณ์รวม ${MB(p.lease_adjust.abs)} — ขาคู่ของรายการเหล่านี้อยู่ในงบดุล ซึ่ง API ที่ใช้ได้อ่านไม่ได้</p></div></div>
      <p class="note">${esc(p.lease_adjust.docs.join(' · ')) || 'ไม่พบ'}</p></section>
    <section class="card"><div class="head"><div><h2>บัญชีทั้งหมดในงบ</h2><p class="sub">${nf(p.accounts.length)} บัญชี · ค้นหา กรอง เรียง และส่งออก CSV ได้</p></div></div>${tableSlot(Object.assign(plAccTable('', () => true), { size: 12 }))}</section>`;
  }

  /* ---------- การเงิน: Financial Summary / Management P&L / YTD งวดบัญชี (แบบเดียวกับ PSG Executive Dashboard) ----------
     แหล่งเดียว: S.fin จาก scripts/build_finance.py — ยอดรายบัญชีรายเดือนจาก Ledger ของ TRCLOUD (สตางค์)
     งวดที่แสดง = ม.ค. ถึงเดือนล่าสุดที่มีค่าเสื่อมราคา · ยังไม่มีปีก่อนใน TRCLOUD จึงเทียบรายเดือน (MoM) และรายไตรมาส (QoQ) แทน YoY */
  const FIN = () => S.fin || null;
  const thML = ym => ['มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน', 'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'][+ym.slice(5, 7) - 1] + ' ' + (+ym.slice(0, 4) + 543);
  const qOf = ym => Math.ceil(+ym.slice(5, 7) / 3), qLab = (y, q) => 'Q' + q + '/' + String(+y + 543).slice(2);
  const bt = s => s === null ? '–' : s < 0 ? '(' + nf(-s / 100, 0) + ')' : nf(s / 100, 0);              // สตางค์ → บาท (ติดลบในวงเล็บ)
  const mbt = s => s === null ? '–' : s < 0 ? '(' + nf(-s / 1e8, 2) + ')' : nf(s / 1e8, 2);            // สตางค์ → ล้านบาท
  const FL = (k, m) => { const f = FIN(); return f && f.lines[k] && f.lines[k][m] !== undefined ? f.lines[k][m] : null; };
  const FS = (k, ms) => ms.length ? ms.reduce((a, m) => a + (FL(k, m) || 0), 0) : null;
  const chg = (a, b, cost) => a === null || b === null || b === 0 || (cost && (b < 0 || a < 0)) ? null : (a - b) / Math.abs(b) * 100;
  const finTags = () => `<span class="tag fact">TRCLOUD</span><span class="tag wait">ผลเบื้องต้น/ยังไม่ปิดบัญชี</span>`;
  const finNone = () => `<div class="empty" style="border-style:solid">snapshot นี้ยังไม่มีงบการเงินจาก Ledger — รัน <code>python3 scripts/build_finance.py</code> หลังดึงยอดรายบัญชีรายเดือน (get_ledger group_by=acc_code)</div>`;
  const ROWS_FS = [['income', 'Income'], ['cos', 'COGS', 1], ['gm', 'Gross Margin'], ['gmp', '% GM'], ['sga', 'SG&A', 1], ['ebitda', 'EBITDA'], ['ebit', 'EBIT'], ['ebt', 'EBT'], ['np', 'Net Income']];
  /* กราฟแท่งกลุ่ม (รองรับค่าติดลบ) — ค่าเป็นสตางค์ แกนเป็นล้านบาท */
  function finBars(labels, sets) {
    const W = 760, H = 280, L = 46, R = 10, T = 18, Bm = 34, iw = W - L - R, ih = H - T - Bm;
    const all = sets.flatMap(s => s.v.filter(x => x !== null)), mx = Math.max(0, ...all) / 1e8, mn = Math.min(0, ...all) / 1e8;
    const step = niceStep(Math.max(mx - mn, 0.1) / 4), top = Math.ceil(mx / step) * step || step, bot = Math.floor(mn / step) * step;
    const y = v => T + (top - v) / (top - bot) * ih, gw = iw / labels.length, bw = Math.min(26, (gw - 10) / sets.length);
    let g = '';
    for (let v = bot; v <= top + 1e-9; v += step) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" style="stroke:${Math.abs(v) < 1e-9 ? 'var(--muted)' : 'var(--grid)'}"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="11" style="fill:var(--muted)">${nf(v, step < 1 ? 1 : 0)}</text>`;
    labels.forEach((lab, i) => {
      const x0 = L + i * gw + (gw - bw * sets.length) / 2;
      sets.forEach((s, j) => { const v = s.v[i]; if (v === null) return; const a = y(Math.max(0, v / 1e8)), b = y(Math.min(0, v / 1e8));
        g += `<rect class="gy" x="${x0 + j * bw}" y="${a}" width="${bw - 3}" height="${Math.max(1, b - a)}" rx="2" style="fill:${s.c}"><title>${esc(lab)} · ${esc(s.name)} ${mbt(v)} ล้านบาท</title></rect>`; });
      g += `<text x="${L + i * gw + gw / 2}" y="${H - 12}" text-anchor="middle" font-size="12" style="fill:var(--muted)">${esc(lab)}</text>`;
    });
    return `<div class="legend" style="margin-bottom:6px">${sets.map(s => `<span><i style="background:${s.c}"></i>${esc(s.name)}</span>`).join('')}<span>ล้านบาท</span></div><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(sets.map(s => s.name).join(', '))}">${g}</svg>`;
  }
  function finSummary() {
    const f = FIN(); if (!f) return finNone();
    const MS = f.months, m = MS.indexOf(st.fsm) >= 0 ? st.fsm : MS[MS.length - 1], i = MS.indexOf(m), pm = MS[i - 1] || null, Y = m.slice(0, 4);
    const q = qOf(m), qm = MS.filter(x => qOf(x) === q && x <= m), k = qm.length;      // QTD ถึงเดือนที่เลือก เทียบเดือนจำนวนเท่ากันของไตรมาสก่อน
    const pq = q > 1 ? MS.filter(x => qOf(x) === q - 1).slice(0, k) : [], ytdM = MS.filter(x => x <= m);
    const val = (key, ms) => key === 'gmp' ? null : FS(key, ms);
    const gmp = ms => { const inc = FS('income', ms); return inc ? FS('gm', ms) / inc * 100 : null; };
    const pctCell = (d, cost) => d === null ? '<td class="r num">–</td>' : `<td class="r num ${d > 0 && cost ? 'fs-warn' : d >= 0 ? 'fs-up' : 'fs-dn'}">${d >= 0 ? '▲ +' : '▼ '}${nf(d, 1)}%</td>`;
    const table = (title, la, lb, A, B2, tag) => `<section class="card fs-t"><h3>${title}</h3><div class="tbl-wrap"><table><thead><tr><th>ล้านบาท</th><th class="r">${la}</th><th class="r">${lb}</th><th class="r">ผลต่าง</th><th class="r">${tag}</th></tr></thead><tbody>${ROWS_FS.map(([key, l, cost]) => {
      if (key === 'gmp') { const a = gmp(A), b = B2.length ? gmp(B2) : null; return `<tr class="fs-sub"><td>${l}</td><td class="r num">${a === null ? '–' : nf(a, 2) + '%'}</td><td class="r num">${b === null ? '–' : nf(b, 2) + '%'}</td><td class="r num">${a === null || b === null ? '–' : (a - b >= 0 ? '+' : '') + nf(a - b, 2) + 'pp'}</td>${pctCell(a === null || b === null ? null : a - b, 0).replace('%', 'pp')}</tr>`; }
      const a = val(key, A), b = B2.length ? val(key, B2) : null; return `<tr${['gm', 'ebitda', 'np'].indexOf(key) >= 0 ? ' class="fs-b"' : ''}><td>${l}</td><td class="r num">${mbt(a)}</td><td class="r num">${mbt(b)}</td><td class="r num">${a === null || b === null ? '–' : mbt(a - b)}</td>${pctCell(chg(a, b, cost), cost)}</tr>`; }).join('')}</tbody></table></div></section>`;
    const ytdTable = () => { const inc = FS('income', ytdM), n = ytdM.length;
      return `<section class="card fs-t"><h3>③ YTD ${thM(ytdM[0]).split(' ')[0]}–${thM(m)} (${n} เดือน)</h3><div class="tbl-wrap"><table><thead><tr><th>ล้านบาท</th><th class="r">YTD</th><th class="r">% ของ Income</th><th class="r">เฉลี่ย/เดือน</th><th class="r">YTD ปีก่อน</th></tr></thead><tbody>${ROWS_FS.map(([key, l]) => {
        if (key === 'gmp') { const a = gmp(ytdM); return `<tr class="fs-sub"><td>${l}</td><td class="r num">${a === null ? '–' : nf(a, 2) + '%'}</td><td class="r num">–</td><td class="r num">–</td><td class="r num">–</td></tr>`; }
        const a = FS(key, ytdM); return `<tr${['gm', 'ebitda', 'np'].indexOf(key) >= 0 ? ' class="fs-b"' : ''}><td>${l}</td><td class="r num">${mbt(a)}</td><td class="r num">${inc ? nf(a / inc * 100, 1) + '%' : '–'}</td><td class="r num">${mbt(Math.round(a / n))}</td><td class="r num"><span class="na">N/A</span></td></tr>`; }).join('')}</tbody></table></div></section>`; };
    const card = (key, l, cost) => { const a = FL(key, m), w = pm ? chg(a, FL(key, pm), cost) : null, qa = FS(key, qm), qb = pq.length ? FS(key, pq) : null, qd = chg(qa, qb, cost), y = FS(key, ytdM);
      const cl = d => d === null ? '' : (d > 0 && cost) ? 'fs-warn' : d >= 0 ? 'fs-up' : 'fs-dn', ft = d => d === null ? 'N/A' : (d >= 0 ? '▲ +' : '▼ ') + nf(d, 1) + '%';
      return `<div class="card accent ${a < 0 ? 'warn' : ''} kpi"><span class="lab">${l} – ${thM(m)}</span><span class="val num">${mbt(a)} <small>ล้านบาท</small></span><span class="full"><span class="${cl(w)}">${ft(w)} MoM</span> · <span class="${cl(qd)}">${ft(qd)} QoQ</span></span><span class="full num">YTD ${mbt(y)} ล้านบาท</span></div>`; };
    const gmCard = () => { const a = gmp([m]), b = pm ? gmp([pm]) : null, y = gmp(ytdM), d = a === null || b === null ? null : a - b;
      return `<div class="card accent kpi"><span class="lab">อัตรากำไรขั้นต้น – ${thM(m)}</span><span class="val num">${a === null ? 'N/A' : nf(a, 1)} <small>%</small></span><span class="full"><span class="${d === null ? '' : d >= 0 ? 'fs-up' : 'fs-dn'}">${d === null ? 'N/A' : (d >= 0 ? '▲ +' : '▼ ') + nf(d, 1) + 'pp'} MoM</span></span><span class="full num">YTD ${y === null ? 'N/A' : nf(y, 1) + '%'}</span></div>`; };
    const ex = [['income', 'รายได้รวม', 0], ['cos', 'ต้นทุนขายและบริการ', 1], ['sga', 'ค่าใช้จ่ายขายและบริหาร', 1], ['ebitda', 'EBITDA', 0], ['dep', 'ค่าเสื่อมราคา', 1], ['np', 'กำไร(ขาดทุน)สุทธิ', 0]].map(([key, l, cost]) => {
      const a = FS(key, qm), b = pq.length ? FS(key, pq) : null, d = chg(a, b, cost), good = d === null ? null : d > 0 && cost ? 'warn' : d >= 0, inc = FS('income', ytdM), y = FS(key, ytdM);
      const txt = `YTD ${mbt(y)} ล้านบาท${key !== 'income' && inc ? ' (' + nf(y / inc * 100, 1) + '% ของรายได้)' : ''} · ${qLab(Y, q)}${k < 3 ? ' (' + k + ' เดือน)' : ''} ${b === null ? mbt(a) : mbt(b) + ' → ' + mbt(a)}`;
      return `<div class="fs-ex"><div><b>${l}</b><div class="note">${txt}</div></div><span class="fs-pill ${good === null ? '' : good === 'warn' ? 'warn' : good ? 'ok' : 'bad'}">${d === null ? 'N/A' : (d >= 0 ? '+' : '') + nf(d, 1) + '%'}</span></div>`; }).join('');
    const pick = `<select id="f-fsm" aria-label="เลือกเดือนรายงาน">${MS.slice().reverse().map(x => `<option value="${x}"${x === m ? ' selected' : ''}>${thML(x)}</option>`).join('')}</select>`;
    const qt = f.q_true.filter(x => x <= m);
    return `<section class="card fs-hero"><div class="head"><div><h2>Financial Summary — ${thML(m)}</h2><p class="sub">สรุปผลประกอบการและเปรียบเทียบผลการดำเนินงาน · ปี ${+Y + 543} จาก TRCLOUD (Ledger) โดยตรง · ดึงข้อมูล ${thT(f.fetched_at)} · หน่วยล้านบาท</p></div><div class="cols" style="gap:8px;align-items:center">${pick}${finTags()}</div>${mountSlot(() => { const s = $('#f-fsm'); if (s) s.onchange = e => { st.fsm = e.target.value; render(false); }; })}</div>
      <div class="grid g5">${card('income', 'Income')}${card('ebitda', 'EBITDA')}${card('np', FL('np', m) < 0 ? 'Net Loss' : 'Net Income')}${gmCard()}${card('cos', 'ต้นทุนขายและบริการ', 1)}</div>
      <div class="grid g3" style="margin-top:12px">
        ${pm ? table(`① ${thM(m)} เทียบ ${thM(pm)} (MoM)`, thM(m), thM(pm), [m], [pm], '% MoM') : '<section class="card fs-t"><h3>① MoM</h3><p class="note">ไม่มีเดือนก่อนหน้าใน TRCLOUD</p></section>'}
        ${pq.length ? table(`② ${qLab(Y, q)}${k < 3 ? ' (' + qm.map(x => TH[+x.slice(5) - 1]).join('–') + ')' : ''} เทียบ ${qLab(Y, q - 1)}${k < 3 ? ' (' + pq.map(x => TH[+x.slice(5) - 1]).join('–') + ')' : ''} (QoQ)`, qLab(Y, q), qLab(Y, q - 1), qm, pq, '% QoQ') : `<section class="card fs-t"><h3>② QoQ</h3><p class="note">${qLab(Y, q)} เป็นไตรมาสแรกที่มีใน TRCLOUD — ยังไม่มีไตรมาสก่อนให้เทียบ</p></section>`}
        ${ytdTable()}
      </div>
      <div class="grid fs-g" style="margin-top:12px">
        <section class="card"><h3>ผลประกอบการรายเดือน (${thM(MS[0]).split(' ')[0]}–${thM(m)})</h3>${mountSlot(el => { el.innerHTML = finBars(ytdM.map(x => TH[+x.slice(5) - 1]), [{ name: 'Income', c: 'var(--bar3)', v: ytdM.map(x => FL('income', x)) }, { name: 'EBITDA', c: 'var(--bar2)', v: ytdM.map(x => FL('ebitda', x)) }, { name: 'Net Income', c: 'var(--bar1)', v: ytdM.map(x => FL('np', x)) }]); })}</section>
        <section class="card"><h3>Executive Summary – ประเด็นสำคัญ</h3><p class="note" style="margin:0 0 4px">ป้าย % = ${qLab(Y, q)} เทียบ ${q > 1 ? qLab(Y, q - 1) + ' (จำนวนเดือนเท่ากัน)' : 'ไตรมาสก่อน'}</p>${ex}</section>
      </div>
      <p class="note fs-legend" style="margin-top:8px"><span class="fs-up">■ เขียว = เพิ่มขึ้น</span> · <span class="fs-dn">■ แดง = ลดลง</span> · <span class="fs-warn">■ ส้ม = ต้นทุน/ค่าใช้จ่ายเพิ่มขึ้น</span> · ต้นทุนเดือนที่ติดลบ (รายการกลับต้นทุนสัญญาเช่า) ไม่คำนวณ % เปลี่ยนแปลง</p>
      <p class="note" style="margin-top:4px">ยังเทียบ YoY ไม่ได้ เพราะ SAM เริ่มใช้ TRCLOUD ปี ${+Y + 543} (ไม่มีข้อมูลปี ${+Y + 542} ในระบบ) จึงเทียบรายเดือน (MoM) และรายไตรมาส (QoQ) แทน${qt.length ? ` · เดือน ${qt.map(x => TH[+x.slice(5) - 1]).join(', ')} มีรายการปรับรายไตรมาส (ต้นทุนสัญญาเช่าการเงิน 515x และต้นทุนบริการ 511x) ตัวเลขรายเดือนของเดือนดังกล่าวจึงสูง/ต่ำกว่าปกติ — อ่านรายไตรมาสหรือ YTD ประกอบ` : ''}
        · จัดกลุ่มตามผังบัญชี: Income = รายได้บริการ (410, 421) + รายได้อื่น · COGS = 510–515 รวมค่าซ่อมแซมเครื่องจักร 513 และต้นทุนสัญญาเช่าการเงิน/ค่าเสื่อมงานระบบ 515 · SG&A = 520 + 530 (ไม่รวมค่าเสื่อม 5309) · EBIT = EBITDA − ค่าเสื่อม 5309
        ${FS('tax', MS) ? '' : ' · ยังไม่มีรายการภาษีเงินได้ในงวด กำไรสุทธิจึงยังไม่หักภาษี'}${f.after.length ? ' · เดือน ' + f.after.map(thM).join(', ') + ' ยังไม่มีค่าเสื่อมราคา (ยังไม่ปิดงวด) จึงยังไม่แสดง' : ''}</p></section>`;
  }
  /* Management P&L — ช่วงงวด YTD หรือรายเดือน + ตาราง P&L รายเดือน + ยอดตามบัญชีของช่วงที่เลือก */
  function finPnl() {
    const f = FIN(); if (!f) return finNone();
    const MS = f.months, per = st.fper && MS.indexOf(st.fper) >= 0 ? st.fper : 'ytd', ms = per === 'ytd' ? MS : [per];
    const perTxt = per === 'ytd' ? `${thM(MS[0]).split(' ')[0]}–${thM(MS[MS.length - 1])} (YTD งวดบัญชี)` : 'งวดบัญชี ' + thML(per);
    const T = k => FS(k, ms), gmp = T('income') ? T('gm') / T('income') * 100 : null;
    const k4 = (lab, v, sub, cls) => `<div class="card accent ${cls || ''} kpi"><span class="lab">${lab}</span><span class="val num">${v}</span><span class="full">${sub}</span></div>`;
    const LN = [['rev_sales', 'รายได้จากการให้บริการ'], ['rev_other', 'รายได้อื่น'], ['income', 'รายได้รวม', 1], ['cos', 'ต้นทุนขายและบริการ'], ['gm', 'กำไรขั้นต้น', 1], ['sell', 'ค่าใช้จ่ายในการขาย'], ['admin', 'ค่าใช้จ่ายในการบริหาร'],
      ['ebitda', 'EBITDA', 1], ['dep', 'ค่าเสื่อมราคา (5309)'], ['ebit', 'EBIT', 1], ['int', 'ต้นทุนทางการเงิน'], ['ebt', 'กำไรก่อนภาษี', 1], ['tax', 'ภาษีเงินได้'], ['np', 'กำไร(ขาดทุน)สุทธิ', 1]];
    const tbl = `<div class="tbl-wrap ytd-t"><table style="min-width:${240 + (MS.length + 1) * 100}px"><thead><tr><th>บาท</th>${MS.map(x => `<th class="r">${thM(x)}</th>`).join('')}<th class="r">รวม</th></tr></thead><tbody>
      ${LN.map(([k, l, s]) => `<tr class="${s ? 'sum' : ''}"><td>${esc(l)}</td>${MS.map(x => `<td class="r num ${s && FL(k, x) < 0 ? 'neg' : ''}">${bt(FL(k, x))}</td>`).join('')}<td class="r num"><b>${bt(FS(k, MS))}</b></td></tr>`).join('')}
      <tr class="ytd-pct"><td>อัตรากำไรขั้นต้น</td>${MS.map(x => { const i = FL('income', x); return `<td class="r num">${i ? nf(FL('gm', x) / i * 100, 1) + '%' : '–'}</td>`; }).join('')}<td class="r num"><b>${FS('income', MS) ? nf(FS('gm', MS) / FS('income', MS) * 100, 1) + '%' : '–'}</b></td></tr></tbody></table></div>`;
    const gl = k => (f.groups.find(g => g.key === k) || {}).label || k;
    const accRows = f.accounts.map(a => ({ acc: a.acc, name: a.name, group: gl(a.group), amt: ms.reduce((t, x) => t + (a.m[x] || 0), 0) })).filter(a => a.amt);
    const pick = `<label>ช่วงงวดบัญชี<select id="f-fper" aria-label="ช่วงงวดบัญชี"><option value="ytd"${per === 'ytd' ? ' selected' : ''}>สะสมตั้งแต่ต้นปี (YTD)</option>${MS.slice().reverse().map(x => `<option value="${x}"${x === per ? ' selected' : ''}>${thML(x)}</option>`).join('')}</select></label>`;
    return `<section class="card"><div class="cols" style="align-items:flex-end;justify-content:space-between">${pick}<div class="cols" style="gap:8px">${finTags()}</div></div><p class="note" style="margin-top:8px">ทุกเดือนเป็นผลเบื้องต้นจาก Ledger — ยังไม่มีข้อมูลยืนยันการปิดบัญชี · KPI ตาราง และยอดตามบัญชีใช้ช่วงเดียวกัน · ทั้งบริษัท (Ledger ไม่แยกพื้นที่) · ดึงข้อมูล ${thT(f.fetched_at)}</p>${mountSlot(() => { const s = $('#f-fper'); if (s) s.onchange = e => { st.fper = e.target.value; render(false); }; })}</section>
    <div class="grid g4">
      ${k4('รายได้รวม', mbt(T('income')) + ' <small>ล้านบาท</small>', perTxt)}
      ${k4('อัตรากำไรขั้นต้น', (gmp === null ? 'N/A' : nf(gmp, 1)) + ' <small>%</small>', 'กำไรขั้นต้น = รายได้รวม − ต้นทุนขายและบริการ (510–515)')}
      ${k4('EBITDA', mbt(T('ebitda')) + ' <small>ล้านบาท</small>', perTxt + ' · ก่อนค่าเสื่อม 5309 ดอกเบี้ย และภาษี')}
      ${k4('กำไร(ขาดทุน)สุทธิ', mbt(T('np')) + ' <small>ล้านบาท</small>', T('tax') ? 'หลังภาษีเงินได้ — ผลเบื้องต้น' : 'ยังไม่มีรายการภาษีเงินได้ในงวด — ผลเบื้องต้น', T('np') < 0 ? 'warn' : 'navy')}
    </div>
    <section class="card"><div class="head"><div><h2>Management P&L จาก Ledger (งวดบัญชี)</h2><p class="sub">รวมค้างรับ/ค้างจ่าย ปรับปรุง และกลับรายการตามธรรมชาติบัญชี · ไม่รวมบัญชีสินทรัพย์/หนี้สิน/ทุน${f.after.length ? ' · รายการเดือน ' + f.after.map(thM).join(', ') + ' (ยังไม่ปิดงวด) ยังไม่แสดง' : ''}</p></div><span class="tag wait">ผลเบื้องต้น/ยังไม่ปิดบัญชี</span></div>${tbl}
      ${f.q_true.length ? `<p class="note" style="margin-top:8px">เดือน ${f.q_true.map(thM).join(', ')} มีรายการปรับรายไตรมาสในต้นทุนสัญญาเช่าการเงิน (515x) และต้นทุนบริการ (511x) — ต้นทุนรายเดือนของเดือนเหล่านี้จึงต่างจากเดือนอื่นมาก</p>` : ''}</section>
    <section class="card"><div class="head"><div><h2>ยอดตามบัญชี (${esc(perTxt)})</h2><p class="sub">กดค้นหา/ส่งออกได้ · ยอดสุทธิตามธรรมชาติบัญชี (รายได้ = เครดิต − เดบิต · ต้นทุน/ค่าใช้จ่าย = เดบิต − เครดิต)</p></div></div>
      ${tableSlot({ cols: [{ k: 'acc', label: 'บัญชี' }, { k: 'name', label: 'ชื่อบัญชี' }, { k: 'group', label: 'กลุ่ม P&L' }, { k: 'amt', label: 'ยอดสุทธิตามธรรมชาติบัญชี', r: 1, money: 1 }], rows: accRows, sort: 'acc', dir: 1, size: 15, file: 'SAM_pnl_accounts', filters: [{ k: 'group', label: 'กลุ่ม' }], total: a => ({ amt: M.sum(a, x => x.amt) }) })}</section>`;
  }
  /* YTD งวดบัญชี: คอลัมน์ทุกเดือน ม.ค. → เดือนล่าสุดที่ปิดรอบ + ยอดตามบัญชีรายเดือน */
  function finYtd() {
    const f = FIN(); if (!f) return finNone();
    const MS = f.months, g = (k, m) => FL(k, m) || 0, sub = (k, m) => (f.sub[k] && f.sub[k][m]) || 0;
    const R = [['รายได้จากการให้บริการ', m => g('rev_sales', m)], ['รายได้อื่น', m => g('rev_other', m)], ['Income (รายได้รวม)', m => g('income', m), 'sum'],
      ['ต้นทุนขายและบริการ (COGS)', m => g('cos', m)], ['  วัสดุและสารเคมี (510)', m => sub('cos_material', m), 'sub'], ['  ค่าบริการและอะไหล่ (511)', m => sub('cos_service', m), 'sub'], ['  บุคลากรทางตรง (512)', m => sub('cos_labour', m), 'sub'],
      ['  ซ่อมแซมและบำรุงรักษา (513–514)', m => sub('cos_maint', m), 'sub'], ['  สัญญาเช่าการเงินและค่าเสื่อมงานระบบ (515)', m => sub('cos_lease', m), 'sub'],
      ['Gross Margin', m => g('gm', m), 'sum'], ['% Gross Margin', null, 'pct'],
      ['  ค่าใช้จ่ายในการขาย', m => g('sell', m), 'sub'], ['  ค่าใช้จ่ายในการบริหาร', m => g('admin', m), 'sub'], ['SG&A รวม', m => g('sga', m)],
      ['EBITDA', m => g('ebitda', m), 'sum'], ['ค่าเสื่อมราคา', m => g('dep', m)], ['EBIT', m => g('ebit', m), 'sum'], ['ดอกเบี้ยจ่าย', m => g('int', m)], ['EBT', m => g('ebt', m), 'sum'], ['ภาษีเงินได้', m => g('tax', m)], ['กำไร(ขาดทุน)สุทธิ', m => g('np', m), 'sum']];
    const cell = (x, t) => `<td class="r num ${t === 'sum' && x < 0 ? 'neg' : ''}">${bt(x)}</td>`;
    const rows = R.map(([l, fn, t]) => {
      if (t === 'pct') { const p = m => g('income', m) ? g('gm', m) / g('income', m) * 100 : null, tot = FS('income', MS) ? FS('gm', MS) / FS('income', MS) * 100 : null;
        return `<tr class="ytd-pct"><td>${l}</td>${MS.map(m => `<td class="r num">${p(m) === null ? '–' : nf(p(m), 1) + '%'}</td>`).join('')}<td class="r num"><b>${tot === null ? '–' : nf(tot, 1) + '%'}</b></td></tr>`; }
      const v = MS.map(fn), tot = v.reduce((a, b) => a + b, 0);
      return `<tr class="${t === 'sum' ? 'sum' : t === 'sub' ? 'ytd-sub' : ''}"><td>${esc(l.trim())}</td>${v.map(x => cell(x, t)).join('')}<td class="r num"><b>${bt(tot)}</b></td></tr>`; }).join('');
    const gl = k => (f.groups.find(x => x.key === k) || {}).label || k;
    const accRows = f.accounts.map(a => { const r = { acc: a.acc, name: a.name, group: gl(a.group), ytd: MS.reduce((t, m) => t + (a.m[m] || 0), 0) }; MS.forEach(m => { r[m] = a.m[m] || 0; }); return r; }).filter(r => MS.some(m => r[m]));
    const cols = [{ k: 'acc', label: 'บัญชี' }, { k: 'name', label: 'ชื่อบัญชี' }].concat(MS.map(m => ({ k: m, label: thM(m), r: 1, money: 1 })), [{ k: 'ytd', label: 'YTD', r: 1, money: 1 }, { k: 'group', label: 'กลุ่ม P&L' }]);
    return `<section class="card"><div class="head"><div><h2>YTD งวดบัญชี ${thM(MS[0]).split(' ')[0]}–${thM(MS[MS.length - 1])} (Management P&L รายเดือน)</h2><p class="sub">หน่วยบาท · จาก TRCLOUD (Ledger) ตามงวดบัญชี · จัดกลุ่มแบบเดียวกับ Financial Summary · ตัวเลขติดลบแสดงในวงเล็บ${f.after.length ? ' · เดือน ' + f.after.map(thM).join(', ') + ' ยังไม่ปิดงวด จึงยังไม่แสดง' : ''}</p></div><span class="tag wait">ผลเบื้องต้น/ยังไม่ปิดบัญชี</span></div>
      <div class="tbl-wrap ytd-t"><table style="min-width:${300 + MS.length * 105 + 120}px"><thead><tr><th>บาท</th>${MS.map(m => `<th class="r">${thM(m)}</th>`).join('')}<th class="r">YTD</th></tr></thead><tbody>${rows}</tbody></table></div>
      ${f.q_true.length ? `<p class="note" style="margin-top:8px">ต้นทุนบรรทัด 511 และ 515 ของเดือน ${f.q_true.map(thM).join(', ')} มีรายการปรับรายไตรมาส (กลับรายการค้างจ่ายและรับรู้ต้นทุนสัญญาเช่าการเงินตาม TFRS) — ดูยอดรวมไตรมาสหรือ YTD ประกอบ</p>` : ''}</section>
    <section class="card"><div class="head"><div><h2>ยอดตามบัญชีรายเดือน (${thM(MS[0]).split(' ')[0]}–${thM(MS[MS.length - 1])})</h2><p class="sub">ทุกบัญชีที่มีรายการ × ทุกเดือน · ยอดสุทธิตามธรรมชาติบัญชี · ค้นหา กรองกลุ่ม เรียง และส่งออก CSV ได้</p></div></div>
      <div class="ytd-t ytd-acc">${tableSlot({ cols, rows: accRows, sort: 'acc', dir: 1, size: 25, minw: 420 + MS.length * 110 + 340, file: 'SAM_pnl_accounts_monthly_' + f.year, filters: [{ k: 'group', label: 'กลุ่ม' }], total: a => { const t = { ytd: M.sum(a, x => x.ytd) }; MS.forEach(m => { t[m] = M.sum(a, x => x[m]); }); return t; } })}</div></section>`;
  }

  /* ---------- การเงิน › เทียบรายงานบัญชี: ตัวเลขจาก TRCLOUD (ระบบ) เทียบกับรายงานที่ฝ่ายบัญชีนำเสนอ ----------
     สะพานกระทบยอด: EBT จาก TRCLOUD + รายการปรับนอกระบบ (ชีท Adj for Management) = EBT ในรายงานบัญชี — ส่วนต่างที่อธิบายไม่ได้ต้องเป็น 0 */
  function finCompare() {
    const f = FIN(), g = f && f.mgmt; if (!f) return finNone();
    if (!g) return `<div class="empty" style="border-style:solid">ยังไม่ได้นำเข้ารายงานของฝ่ายบัญชี — รัน <code>python3 scripts/import_mgmt_report.py "&lt;ไฟล์ SAM_xx.xx.xlsx&gt;"</code> แล้ว <code>python3 scripts/build_finance.py</code></div>`;
    const MS = g.months, per = st.cper && MS.indexOf(st.cper) >= 0 ? st.cper : 'ytd', ms = per === 'ytd' ? MS : [per];
    const perTxt = per === 'ytd' ? `YTD ${thM(MS[0]).split(' ')[0]}–${thM(MS[MS.length - 1])}` : thML(per);
    const fv = (k, list, src) => { const s = src || g.lines; return list.reduce((t, m) => t + ((s[k] || {})[m] || 0), 0); };
    const pyMs = ms.map(m => String(+m.slice(0, 4) - 1) + m.slice(4));
    const R = [['Income (รายได้รวม)', 'income', ['income']], ['COGS (ต้นทุนขาย)', 'cos', ['cogs']], ['SG&A (ค่าใช้จ่ายขายและบริหาร)', 'sga', ['sga']], ['EBITDA', 'ebitda', ['ebitda'], 1],
      ['ค่าเสื่อมราคา + Provision', 'dep', ['dep', 'provision', 'amort']], ['ดอกเบี้ยจ่าย', 'int', ['int']], ['EBT (กำไรก่อนภาษี)', 'ebt', ['ebt'], 1], ['ภาษีเงินได้', 'tax', ['tax']], ['Net Income (กำไรสุทธิ)', 'np', ['np'], 1]];
    const lineRows = R.map(([l, tk, fk, b]) => { const t = FS(tk, ms), a = fk.reduce((s, k) => s + fv(k, ms), 0), p = fk.reduce((s, k) => s + fv(k, pyMs, g.prior), 0), d = a - t;
      return `<tr class="${b ? 'sum' : ''}"><td>${l}</td><td class="r num">${mbt(t)}</td><td class="r num">${mbt(a)}</td><td class="r num ${d ? (d < 0 ? 'fs-dn' : 'fs-up') : ''}">${d ? mbt(d) : '–'}</td><td class="r num note">${Object.keys(g.prior || {}).length ? mbt(p) : '–'}</td></tr>`; }).join('');
    const tE = FS('ebt', ms), adj = ms.reduce((s, m) => s + g.bridge[m].adj, 0), aE = fv('ebt', ms), tax = fv('tax', ms), aN = fv('np', ms), resid = ms.reduce((s, m) => s + g.bridge[m].resid, 0);
    const step = (lab, v, sub, cls) => `<div class="card accent ${cls || ''} kpi"><span class="lab">${lab}</span><span class="val num">${mbt(v)} <small>ล้านบาท</small></span><span class="full">${sub}</span></div>`;
    const K = Object.keys(g.kinds).sort((a, b) => Math.abs(ms.reduce((s, m) => s + (g.kinds[b].profit[m] || 0), 0)) - Math.abs(ms.reduce((s, m) => s + (g.kinds[a].profit[m] || 0), 0)));
    const kindRows = K.map(k => { const x = g.kinds[k], pr = ms.reduce((s, m) => s + (x.profit[m] || 0), 0), inc = ms.reduce((s, m) => s + (x.income[m] || 0), 0);
      return `<tr class="rowlink" tabindex="0" ${drill(() => openTable(cmpAccTable(k)))}><td>${esc(x.label)}<br><span class="note">${nf(x.blocks)} ชุดรายการ · ดูรายบัญชี →</span></td><td class="r num">${inc ? bt(inc) : '–'}</td><td class="r num ${pr < 0 ? 'fs-dn' : pr > 0 ? 'fs-up' : ''}"><b>${pr ? bt(pr) : '0'}</b></td></tr>`; }).join('');
    const cmpAccTable = k => ({ title: 'รายการปรับนอกระบบ · ' + (k ? g.kinds[k].label : 'ทั้งหมด'), sub: 'จากชีท Adj for Management ในไฟล์ ' + esc(g.source.file) + ' · ผลต่อกำไร = −เดบิต (บาท) · เฉพาะบัญชีรายได้/ค่าใช้จ่าย (4–6)',
      rows: g.adj_accounts.filter(a => !k || a.kind === k).map(a => { const r = { acc: a.acc, name: a.name, kind: ({ tfrs: 'สัญญาเช่า TFRS', accrual: 'ค้างรับ/ค้างจ่าย', pretreat: 'Pre-Treatment', reclass: 'ย้ายหมวด' })[a.kind] || a.kind, tot: MS.reduce((s, m) => s + (a.m[m] || 0), 0) }; MS.forEach(m => { r[m] = a.m[m] || 0; }); return r; }),
      cols: [{ k: 'acc', label: 'บัญชี' }, { k: 'name', label: 'ชื่อบัญชี' }, { k: 'kind', label: 'ประเภท' }].concat(MS.map(m => ({ k: m, label: TH[+m.slice(5) - 1], r: 1, money: 1 })), [{ k: 'tot', label: 'รวม', r: 1, money: 1 }]),
      sort: 'tot', dir: 1, minw: 560 + MS.length * 110, file: 'SAM_mgmt_adjustments', filters: [{ k: 'kind', label: 'ประเภท' }],
      total: a => { const t = { tot: M.sum(a, x => x.tot) }; MS.forEach(m => { t[m] = M.sum(a, x => x[m]); }); return t; } });
    const pick = `<label>ช่วงงวด<select id="f-cper" aria-label="ช่วงงวด"><option value="ytd"${per === 'ytd' ? ' selected' : ''}>สะสมตั้งแต่ต้นปี (YTD)</option>${MS.slice().reverse().map(x => `<option value="${x}"${x === per ? ' selected' : ''}>${thML(x)}</option>`).join('')}</select></label>`;
    const ok = Math.abs(resid) <= 100 * ms.length;
    return `<section class="card fs-hero"><div class="head"><div><h2>ตัวเลขจากระบบ (TRCLOUD) เทียบรายงานฝ่ายบัญชี — ${esc(perTxt)}</h2>
        <p class="sub">ฝั่งระบบ = Ledger ของ TRCLOUD ตามที่บันทึก (ดึง ${thT(f.fetched_at)}) · ฝั่งบัญชี = ไฟล์ ${esc(g.source.file)} (นำเข้า ${thT(g.source.imported_at)}) · หน่วยล้านบาท</p></div>
        <div class="cols" style="gap:8px;align-items:flex-end">${pick}<span class="tag ${ok ? 'fact' : 'sev'}">${ok ? 'กระทบยอดครบ' : 'มีส่วนต่างที่อธิบายไม่ได้'}</span></div>${mountSlot(() => { const s = $('#f-cper'); if (s) s.onchange = e => { st.cper = e.target.value; render(false); }; })}</div>
      <div class="grid g5">
        ${step('① กำไรก่อนภาษี ตาม TRCLOUD', tE, 'ตัวเลขในระบบตามที่บันทึกบัญชี', 'navy')}
        ${step('② รายการปรับนอกระบบ', adj, `จากชีท Adj for Management · ${nf(K.reduce((s, k) => s + g.kinds[k].blocks, 0))} ชุดรายการ`, 'warn')}
        ${step('③ กำไรก่อนภาษี ตามรายงานบัญชี', aE, `① + ② = ${mbt(tE + adj)} · อธิบายไม่ได้ ${nf(Math.abs(resid) / 100, 2)} บาท`)}
        ${step('④ ภาษีเงินได้ (ประมาณการของบัญชี)', -tax, 'ไม่มีใน TRCLOUD (บัญชี 600 ยังไม่มีรายการ)', 'warn')}
        ${step('⑤ กำไรสุทธิ ตามรายงานบัญชี', aN, `เทียบกำไรสุทธิตาม TRCLOUD ${mbt(FS('np', ms))} ล้านบาท`, 'sky')}
      </div>
      <div class="insight ${ok ? '' : 'warn'}" style="margin-top:12px"><h3>${ok ? 'ส่วนต่างทั้งหมดอธิบายได้ด้วยรายการปรับที่ฝ่ายบัญชีบันทึกนอกระบบ' : 'มีส่วนต่างที่ยังอธิบายไม่ได้'}</h3>
        <p class="note" style="margin:0">ฐานที่ฝ่ายบัญชีใช้ (ชีท data = งบทดลองจาก TRCLOUD) ตรงกับ Ledger ที่ Dashboard ดึง${g.tb_diff.length ? ` <b>ยกเว้น ${nf(g.tb_diff.length)} จุด</b>` : 'ทุกบัญชีทุกเดือน'} · ส่วนต่างของกำไรก่อนภาษีมาจากรายการปรับในตารางด้านล่างเท่านั้น · ภาษีเงินได้ในรายงานบัญชีเป็นตัวเลขประมาณการ</p></div>
    </section>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>เทียบรายบรรทัด (${esc(perTxt)})</h2><p class="sub">ล้านบาท · ส่วนต่าง = รายงานบัญชี − TRCLOUD</p></div></div>
        <div class="tbl-wrap fs-t"><table><thead><tr><th>บรรทัด</th><th class="r">TRCLOUD</th><th class="r">รายงานบัญชี</th><th class="r">ส่วนต่าง</th><th class="r">ปีก่อน (บัญชี)*</th></tr></thead><tbody>${lineRows}</tbody></table></div>
        <p class="note" style="margin-top:8px">การจัดกลุ่มบรรทัดต่างกัน: รายงานบัญชีย้ายค่าแรงทางตรง (512) และค่าซ่อม (513) ไปอยู่ใน SG&A และแยก Provision (หนี้สงสัยจะสูญ 5312000 + ผลประโยชน์พนักงาน 5301007–8) ไว้ใต้ EBITDA — ส่วนต่างรายบรรทัดจึงรวมผลของการจัดกลุ่ม ส่วนต่างของ EBT คือผลของรายการปรับจริง
        · * ปีก่อน (2568) มีเฉพาะในรายงานบัญชี ยังไม่มีใน TRCLOUD และปี 2568 ยังไม่บันทึกบัญชีสัญญาเช่าการเงิน — ใช้อ้างอิงเท่านั้น</p></section>
      <section class="card"><div class="head"><div><h2>ส่วนต่างมาจากไหน (${esc(perTxt)})</h2><p class="sub">ผลของรายการปรับนอกระบบ แยกตามประเภท · บาท · กดแถวเพื่อดูรายบัญชีรายเดือน</p></div></div>
        <div class="tbl-wrap"><table><thead><tr><th>ประเภทรายการปรับ</th><th class="r">ผลต่อรายได้</th><th class="r">ผลต่อกำไร</th></tr></thead><tbody>${kindRows}
          <tr class="sum"><td>รวมรายการปรับ = ส่วนต่างกำไรก่อนภาษี</td><td class="r num">${bt(K.reduce((s, k) => s + ms.reduce((t, m) => t + (g.kinds[k].income[m] || 0), 0), 0))}</td><td class="r num">${bt(adj)}</td></tr></tbody></table></div>
        <p class="note" style="margin-top:8px">รายการที่ "ไม่กระทบกำไร" เปลี่ยนแค่การแสดงรายได้/ต้นทุน/ค่าใช้จ่าย · ตัวเลขผลต่อกำไรติดลบ = รายงานบัญชีมีกำไรน้อยกว่า TRCLOUD</p>
        <button class="btn" style="margin-top:8px" ${drill(() => openTable(cmpAccTable(null)))}>ดูรายการปรับทั้งหมดรายบัญชี</button></section>
    </div>
    <section class="card"><div class="head"><div><h2>กระทบยอดกำไรก่อนภาษีรายเดือน</h2><p class="sub">บาท · TRCLOUD + รายการปรับนอกระบบ = รายงานบัญชี</p></div></div>
      <div class="tbl-wrap ytd-t"><table style="min-width:${260 + (MS.length + 1) * 105}px"><thead><tr><th>บาท</th>${MS.map(m => `<th class="r">${thM(m)}</th>`).join('')}<th class="r">รวม</th></tr></thead><tbody>
        ${[['EBT ตาม TRCLOUD', 'trcloud'], ['รายการปรับนอกระบบ', 'adj'], ['EBT ตามรายงานบัญชี', 'file', 1], ['ส่วนต่างที่อธิบายไม่ได้', 'resid']].map(([l, k, s]) => `<tr class="${s ? 'sum' : k === 'resid' ? 'ytd-pct' : ''}"><td>${l}</td>${MS.map(m => `<td class="r num">${k === 'resid' ? (Math.abs(g.bridge[m].resid) <= 100 ? '<span class="fs-up">✓ 0</span>' : `<span class="fs-dn">${bt(g.bridge[m].resid)}</span>`) : bt(g.bridge[m][k])}</td>`).join('')}<td class="r num"><b>${k === 'resid' ? (ok ? '<span class="fs-up">✓ 0</span>' : bt(resid)) : bt(MS.reduce((t, m) => t + g.bridge[m][k], 0))}</b></td></tr>`).join('')}
      </tbody></table></div></section>
    ${g.notes.length ? `<section class="card"><h2>หมายเหตุอธิบายผลการดำเนินงาน (จากไฟล์ฝ่ายบัญชี)</h2><ul class="note" style="margin:8px 0 0;padding-left:18px">${g.notes.map(n => `<li>${esc(n)}</li>`).join('')}</ul></section>` : ''}
    <p class="note">ไฟล์ ${esc(g.source.file)} · SHA-256 ${esc(g.source.sha256.slice(0, 12))} · ใช้เพื่อเทียบเท่านั้น ตัวเลขในหน้า Financial Summary / Management P&L / YTD ยังมาจาก TRCLOUD</p>`;
  }

  /* ---------- การขาย › ลูกค้าใหม่และโอกาสขาย (CRM/BD) ---------- */
  function pCRM() {
    const need = [['ลูกค้าใหม่ (จำนวนและมูลค่า)', 'ทะเบียนลูกค้าใหม่พร้อมวันที่เริ่มสัญญา — ใน TRCLOUD ของ SAM ไม่มีเอกสาร lead/quotation'],
      ['โอกาสขายและมูลค่าท่อ (Pipeline)', 'รายการโอกาสขายพร้อมมูลค่า ขั้นตอน และความน่าจะเป็น จากฝ่ายพัฒนาธุรกิจ'],
      ['อัตราการปิดงาน (Win rate)', 'ผลแพ้/ชนะของข้อเสนอที่ยื่น พร้อมเหตุผล'],
      ['ระยะเวลาปิดงานเฉลี่ย', 'วันที่เริ่มคุย ถึงวันที่ลงนามสัญญา'],
      ['การต่อสัญญาและการสูญเสียลูกค้า', 'วันสิ้นสุดสัญญาและผลการต่อสัญญารายพื้นที่']];
    return `<div class="empty note-top" style="border-style:solid"><b>ยังไม่มีแหล่งข้อมูล</b> — ค้นเอกสาร lead และ quotation ของ SAM ใน TRCLOUD แล้วไม่พบรายการ จึงไม่แสดงกรวยการขาย ไม่แสดงอัตราการปิดงาน และไม่แสดงค่าศูนย์ใด ๆ ในหน้านี้</div>
    <section class="card"><div class="head"><div><h2>ข้อมูลที่ต้องได้รับก่อนจึงจะแสดงได้</h2><p class="sub">ส่งถึงฝ่ายพัฒนาธุรกิจ — รายการเดียวกันอยู่ใน docs/DATA-REQUESTS.md</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>KPI</th><th>ข้อมูลที่ต้องการ</th><th>สถานะ</th></tr></thead><tbody>
      ${need.map(n => `<tr><td style="white-space:nowrap"><b style="font-weight:600;color:var(--navy)">${esc(n[0])}</b></td><td>${esc(n[1])}</td><td><span class="tag wait">รอข้อมูล</span></td></tr>`).join('')}
      </tbody></table></div>
      <p class="note" style="margin-top:10px">เมื่อได้ข้อมูลแล้วจะต่อเข้าหน้านี้โดยไม่เปลี่ยนโครงระบบ — ยอดเรียกเก็บปัจจุบันอยู่ในหน้าย่อย “ยอดเรียกเก็บและพื้นที่”</p></section>`;
  }

  /* ---------- โครงการ: งานจาก ClickUp (SAM Space) + ชั้นจำแนกของ Dashboard ----------
     กฎที่หน้านี้ยึด: ไม่ถือว่าทุก Task คือโครงการ · งานหลักกับงานย่อยนับแยกกัน · cancelled/on hold ไม่ใช่กำลังทำงาน ·
     สัดส่วนงานย่อยไม่ใช่ Physical Progress · ไม่คำนวณ Resource Utilization · ทุกประเด็นอ้าง Task ID และเปิด ClickUp ได้ */
  const PJT = {
    delivery_project: { name: 'โครงการส่งมอบ', desc: 'มีขอบเขตและผลส่งมอบชัด', c: 'navy' },
    improvement_initiative: { name: 'งานพัฒนาและแก้ปัญหา', desc: 'ปรับปรุงกระบวนการหรือแก้ปัญหาหน้างาน', c: 'sky' },
    feasibility_opportunity: { name: 'งานศึกษาและโอกาสธุรกิจ', desc: 'ศึกษา/Pilot ที่ยังไม่อนุมัติเป็นงานส่งมอบ', c: 'sky' },
    commercial_contract: { name: 'งานเชิงพาณิชย์/สัญญา', desc: 'เจรจา ซื้อคืน ต่อสัญญา', c: 'navy' },
    recurring_operation: { name: 'งานประจำ', desc: 'เป้าหมายการดำเนินงานต่อเนื่อง', c: '' },
    needs_review: { name: 'รอจำแนก', desc: 'ข้อมูลไม่พอตัดสินประเภท', c: 'warn' },
  };
  const PJG = {
    active: { name: 'กำลังดำเนินการ', tag: 'fact' }, done: { name: 'เสร็จแล้ว', tag: '' },
    notstarted: { name: 'ยังไม่เริ่ม', tag: 'none' }, hold: { name: 'พักไว้', tag: 'wait' }, cancelled: { name: 'ยกเลิก', tag: 'sev' },
  };
  const PJI = {   /* ป้ายของประเด็นแต่ละชนิด */
    overdue: 'เกินกำหนด', nodue: 'ไม่มีกำหนดส่ง', afterparent: 'กำหนดการไม่สอดคล้อง', stale: 'ไม่อัปเดตนาน',
    donewithopen: 'ปิดงานหลักแต่งานย่อยค้าง', kidsdone: 'งานย่อยเสร็จครบแต่งานหลักยังไม่ปิด', needsreview: 'รอจำแนกประเภท',
    recurdone: 'งานประจำที่ต้องยืนยันรอบล่าสุด', nodesc: 'ไม่มีผลส่งมอบให้ตรวจ', noclosed: 'complete แต่ไม่มีวันที่ปิดงาน',
  };
  const pjState = () => (st.pj = st.pj || { q: '', type: '', status: '', list: '', asg: '', flag: '', open: {} });
  const pjLink = t => `<a href="${esc(t.url)}" target="_blank" rel="noopener noreferrer" class="pj-id">${esc(t.id)} ↗</a>`;
  const pjType = t => (t.cls || {}).type ? PJT[t.cls.type] : null;
  const pjTypeTag = t => {
    const c = t.cls; if (!c) return '';
    const st2 = c.state === 'confirmed' ? `<span class="tag fact">ยืนยันแล้ว</span>` : `<span class="tag wait">ข้อเสนอ (proposed)</span>`;
    return `<span class="tag">${esc(PJT[c.type].name)}</span> ${st2}`;
  };
  const pjDue = t => t.due ? thDs(t.due) : NA('ไม่ระบุ');
  const pjAsg = t => t.assignees.length ? esc(t.assignees.join(', ')) : NA('ไม่ระบุ');
  const pjKid = t => t.kid_total == null ? NA('N/A — ไม่มีงานย่อย') : `${t.kid_done}/${t.kid_total}`;
  const pjActions = t => t.issues.filter(i => i.sev === 'action');

  function pProj() {
    const P = S.projects;
    if (!P) return pProjEmpty();
    const v = subOf('proj'), tasks = P.tasks, mains = tasks.filter(t => !t.parent), subs = tasks.filter(t => t.parent);
    const m = P.meta, src = `<div class="empty note-top" style="border-style:solid">งานทั้งหมดมาจาก <b>ClickUp</b> (Workspace ${esc(m.workspace_id)} · SAM Space ${esc(m.space_id)}) อ่านอย่างเดียว ดึงเมื่อ ${thT(m.fetched_to)} — <b>คนละเวลากับข้อมูลบัญชี TRCLOUD</b> (${thT(S.meta.fetched_to)}) การอัปเดตหน้านี้ไม่ได้แปลว่าตัวเลขบัญชีอัปเดตด้วย · วันที่และงานเกินกำหนดคิดตามเวลา ${esc(m.tz)} จากผู้ใช้ ClickUp (วันอ้างอิง ${thD(m.today)}) · <b>ประเภทงานเป็นชั้นจำแนกของ Dashboard</b> ใน <code>config/project_classification.csv</code> ไม่ได้แก้ ClickUp ต้นทาง และทุกรายการยังเป็นข้อเสนอจนผู้รับผิดชอบยืนยัน</div>`;
    return (v === 'all' ? pjOverview(P, mains, subs) : pjPlanView(P, v, mains)) + src;
  }

  /* ภาพรวมงานสำคัญ */
  function pjOverview(P, mains, subs) {
    const m = P.meta, conf = mains.filter(t => (t.cls || {}).state === 'confirmed'), prop = mains.filter(t => (t.cls || {}).state === 'proposed');
    const deliv = mains.filter(t => (t.cls || {}).type === 'delivery_project'), delivConf = deliv.filter(t => t.cls.state === 'confirmed');
    const act = mains.filter(t => t.group === 'active'), od = P.tasks.filter(t => t.issues.some(i => i.k === 'overdue'));
    const odM = od.filter(t => !t.parent), nodue = mains.filter(t => t.issues.some(i => i.k === 'nodue'));
    const g = k => mains.filter(t => t.group === k).length;
    const kpi = (cls, lab, val, unit, full, open) => `<button class="card accent ${cls} kpi" ${drill(open)}><span class="lab">${lab}</span><span class="val num">${val}${unit ? ` <small>${unit}</small>` : ''}</span><span class="full">${full}</span><span class="more">ดูรายการ →</span></button>`;
    const tbl = (title, rows, sub) => () => openTable(pjTable(title, rows, sub));
    const byType = Object.keys(PJT).map(k => ({ k, n: mains.filter(t => (t.cls || {}).type === k).length }));
    const byList = (m.lists || []).map(l => ({ l, n: mains.filter(t => t.list_id === l.id).length, s: subs.filter(t => t.list_id === l.id).length }));
    const asg = {};
    P.tasks.forEach(t => { if (t.group === 'cancelled' || t.group === 'done') return; (t.assignees.length ? t.assignees : ['(ไม่ระบุผู้รับผิดชอบ)']).forEach(a => { const x = asg[a] = asg[a] || { a, main: 0, sub: 0 }; t.parent ? x.sub++ : x.main++; }); });
    const asgRows = Object.values(asg).sort((a, b) => (b.main + b.sub) - (a.main + a.sub)), amax = Math.max(1, ...asgRows.map(r => r.main + r.sub));
    const acts = P.tasks.filter(t => pjActions(t).length);
    return `<div class="grid g3">
      ${kpi('navy', 'งานหลักทั้งหมดใน ClickUp', nf(mains.length), 'รายการ', `งานย่อยอีก ${nf(subs.length)} รายการนับแยก ไม่ถือเป็นโครงการ · รวมทุกรายการในพื้นที่ ${nf(P.tasks.length)}`, tbl('งานหลักทั้งหมด', mains, 'parent = null · ไม่ใช่ทุกรายการคือโครงการ'))}
      ${kpi(delivConf.length ? 'navy' : 'warn', 'โครงการส่งมอบที่ยืนยันแล้ว', delivConf.length ? nf(delivConf.length) : 'ยังไม่ยืนยัน', delivConf.length ? 'โครงการ' : '', `มีข้อเสนอเป็นโครงการส่งมอบ ${nf(deliv.length)} รายการ รอผู้รับผิดชอบยืนยันขอบเขตและเกณฑ์ตรวจรับ — <b>ไม่ได้แปลว่าบริษัทไม่มีโครงการ</b>`, tbl('งานที่เสนอเป็นโครงการส่งมอบ', deliv, 'ยังไม่ยืนยัน — ต้องยืนยันขอบเขตและผลส่งมอบก่อน'))}
      ${kpi('warn', 'รายการที่ยังจัดประเภทแบบข้อเสนอ', nf(prop.length), 'จาก ' + nf(mains.length), `ยืนยันแล้ว ${nf(conf.length)} รายการ · การยืนยันทำที่ <code>config/project_classification.csv</code> (ต้องมีผู้ยืนยันและวันที่)`, tbl('งานหลักที่ยังเป็นข้อเสนอ', prop, 'state = proposed'))}
      ${kpi('sky', 'งานหลักกำลังดำเนินการ', nf(act.length), 'รายการ', `เสร็จ ${g('done')} · ยังไม่เริ่ม ${g('notstarted')} · พักไว้ ${g('hold')} · ยกเลิก ${g('cancelled')} — พักไว้และยกเลิกไม่นับว่ากำลังทำงาน`, tbl('งานหลักกำลังดำเนินการ', act, 'status = in progress'))}
      ${kpi(od.length ? 'warn' : '', 'งานเกินกำหนด', nf(od.length), 'รายการ', od.length ? `งานหลัก ${nf(odM.length)} · งานย่อย ${nf(od.length - odM.length)} — เทียบกำหนดส่งกับ ${thD(m.today)}` : `ไม่มีงานที่เลยกำหนดและยังไม่ปิด ณ ${thD(m.today)} · งานที่ไม่มีกำหนดส่งไม่ถูกนับรวม`, tbl('งานเกินกำหนด', od, 'เลยกำหนดและยังไม่ complete/cancelled'))}
      ${kpi(nodue.length ? 'warn' : '', 'งานหลักที่ไม่มีกำหนดส่ง', nf(nodue.length), 'รายการ', `นับเฉพาะงานที่ยังไม่ปิด · งานย่อยที่ไม่มีกำหนดส่ง ${nf(subs.filter(t => t.issues.some(i => i.k === 'nodue')).length)} รายการ`, tbl('งานที่ไม่มีกำหนดส่ง', P.tasks.filter(t => t.issues.some(i => i.k === 'nodue')), 'due_date ว่าง และยังไม่ปิดงาน'))}
    </div>
    <div class="grid g2" style="margin-top:16px">
      <section class="card"><div class="head"><div><h2>งานหลักตามประเภท</h2><p class="sub">ชั้นจำแนกของ Dashboard · ทุกรายการยังเป็นข้อเสนอ</p></div></div>
        ${bars(byType.map(x => ({ label: PJT[x.k].name, v: x.n, txt: nf(x.n), drill: () => openTable(pjTable(PJT[x.k].name, mains.filter(t => (t.cls || {}).type === x.k), PJT[x.k].desc)) })), Math.max(1, ...byType.map(x => x.n)))}
        <p class="note">กดแถบเพื่อดูรายการของประเภทนั้น (กรองในตารางด้านล่างได้ด้วยช่อง “ประเภท”) · การไม่มี parent ไม่ได้ทำให้เป็นโครงการ และคำว่า “โครงการ” ในชื่อก็ไม่เพียงพอ</p></section>
      <section class="card"><div class="head"><div><h2>แผนงานตามแผนธุรกิจ</h2><p class="sub">หนึ่ง List ใน ClickUp = หนึ่งแผนงาน · กดเพื่อเปิดแผนงานนั้น</p></div></div>
        ${bars(byList.map(x => ({ label: x.l.name || x.l.id, v: x.n + x.s, txt: `${nf(x.n)} + ${nf(x.s)} ย่อย`, drill: () => { st.sub.proj = x.l.id; render(false); window.scrollTo(0, 0); } })), Math.max(1, ...byList.map(x => x.n + x.s)))}
        <p class="note">ตัวเลขหน้าแถบคืองานหลักในแผนนั้น ตามด้วยงานย่อย — งานย่อยไม่ถูกนับเป็นโครงการใหม่</p></section>
    </div>
    <section class="card" style="margin-top:16px"><div class="head"><div><h2>งานหลักและงานย่อยทั้งหมด</h2><p class="sub">กดชื่องานเพื่อดูรายละเอียดและงานย่อย · ค้นหาและกรองได้ · ส่งออก CSV</p></div></div>
      ${mountSlot(el => pjTree(el, P))}</section>
    <section class="card" style="margin-top:16px"><div class="head"><div><h2>ประเด็นที่ต้องดำเนินการ</h2><p class="sub">จากข้อมูลจริงใน ClickUp · ทุกข้อมี Task ID และวันที่อ้างอิง</p></div></div>
      ${pjIssues(P)}
      <p class="note">หน้านี้ไม่ให้คะแนนความเสี่ยงและไม่สรุปว่าใครทำงานช้า — วันที่อัปเดตบอกได้เพียงว่าไม่มีการบันทึกใน ClickUp ไม่ได้บอกว่างานไม่เดิน</p></section>
    <div class="grid g2" style="margin-top:16px">
      <section class="card"><div class="head"><div><h2>ภาระงานตามจำนวนรายการ</h2><p class="sub">นับงานที่ยังไม่ปิดต่อผู้รับผิดชอบ</p></div></div>
        ${asgRows.length ? bars(asgRows.map(r => ({ label: r.a, v: r.main + r.sub, txt: `${nf(r.main)} หลัก + ${nf(r.sub)} ย่อย`, drill: () => openTable(pjTable('งานของ ' + r.a, P.tasks.filter(t => t.group !== 'done' && t.group !== 'cancelled' && (t.assignees.length ? t.assignees : ['(ไม่ระบุผู้รับผิดชอบ)']).indexOf(r.a) >= 0), 'งานที่ยังไม่ปิด')) })), amax) : '<div class="empty">ไม่มีงานที่ยังไม่ปิด</div>'}
        <div class="state warn" style="margin-top:12px"><b>ไม่ใช่อัตราการใช้กำลังคน</b> — งานใน SAM Space ไม่มี Time Estimate (${nf(m.time_evidence.tasks_with_estimate)} รายการ) และไม่มี Time Spent (${nf(m.time_evidence.tasks_with_time_spent)} รายการ) · ช่วง ${esc(m.time_evidence.window.from || '–')} ถึง ${esc(m.time_evidence.window.to || '–')} ไม่พบ time entry ของงานในพื้นที่นี้ จึงไม่คำนวณ Resource Utilization ชั่วโมงแรงงาน หรือต้นทุนแรงงานจากจำนวนผู้รับผิดชอบหรืออายุงาน</div></section>
      <section class="card"><div class="head"><div><h2>ความคืบหน้าที่แสดงได้และที่ยังแสดงไม่ได้</h2><p class="sub">แยกสถานะงาน · สัดส่วนงานย่อย · ความคืบหน้าที่ยืนยัน</p></div></div>
        <div class="tbl-wrap"><table><thead><tr><th>ชั้นข้อมูล</th><th>สถานะ</th><th>ที่มา/สูตร</th></tr></thead><tbody>
          <tr><td>สถานะงานหลักจาก ClickUp</td><td><span class="tag fact">ใช้ได้</span></td><td>ชื่อสถานะในระบบ (${esc(Object.entries(m.counts.by_status).map(([k, n]) => k + ' ' + n).join(' · '))}) — ไม่ใช้ date_closed ตัดสิน เพราะมีงาน complete ที่ไม่มีวันที่ปิด ${nf(P.tasks.filter(t => t.issues.some(i => i.k === 'noclosed')).length)} รายการ</td></tr>
          <tr><td>สัดส่วนงานย่อยที่ปิดแล้ว</td><td><span class="tag fact">ใช้ได้</span></td><td>งานย่อยที่สถานะ complete ÷ งานย่อยทั้งหมดของงานนั้น <b>ไม่รวมงานย่อยที่ยกเลิก</b> (ตัดออก ${nf(M.sum(P.tasks, t => t.kid_cancelled || 0))} รายการ) · งานหลักไม่ถูกนับรวมในตัวหารของตัวเอง · ไม่มีงานย่อย = N/A ไม่ใช่ 0%</td></tr>
          <tr><td>เปอร์เซ็นต์ความคืบหน้าที่ผู้ควบคุมงานยืนยัน</td><td><span class="tag wait">รอข้อมูล</span></td><td>ClickUp ไม่มีช่องนี้ และ Custom field ใน Space มีเพียง ${esc((m.custom_fields || []).map(f => f.name).join(', ') || 'ไม่มี')} ซึ่งไม่มีค่าในงานที่ดึงได้ — <b>จึงไม่ใช้สัดส่วนงานย่อยเป็น Physical Progress หรือมูลค่างานสำเร็จ</b></td></tr>
          <tr><td>งบประมาณและต้นทุนจริงรายโครงการ</td><td><span class="tag wait">รอข้อมูล</span></td><td>ต้องมี mapping รหัสโครงการ ↔ เอกสาร TRCLOUD ที่ยืนยันแล้ว — ไม่ผูกด้วยชื่อที่คล้ายกันเพียงอย่างเดียว</td></tr>
        </tbody></table></div></section>
    </div>
    ${pjDupes(P)}
    <section class="card" style="margin-top:16px"><div class="head"><div><h2>การตรวจข้อมูลและข้อจำกัด</h2><p class="sub">ผลตรวจอัตโนมัติตอนนำเข้า ClickUp</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>รายการตรวจ</th><th>ผล</th><th>รายละเอียด</th></tr></thead><tbody>
      ${(m.checks || []).map(c => `<tr><td>${esc(c.name)}</td><td>${c.ok ? '<span class="tag fact">ผ่าน</span>' : '<span class="tag sev">ไม่ผ่าน</span>'}</td><td>${esc(c.detail)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="tbl-wrap" style="margin-top:14px"><table><thead><tr><th>หัวข้อ</th><th>ข้อจำกัด</th></tr></thead><tbody>
      ${(m.limits || []).map(l => `<tr><td style="white-space:nowrap"><b style="font-weight:600;color:var(--navy)">${esc(l.topic)}</b></td><td>${esc(l.detail)}</td></tr>`).join('')}
      </tbody></table></div>
      <p class="note" style="margin-top:10px">อัปเดตข้อมูลหน้านี้: ให้ผู้ช่วยดึง ClickUp ด้วยเครื่องมืออ่านอย่างเดียว แล้วรัน <code>python3 scripts/ingest_clickup.py &lt;transcript&gt;</code> → <code>python3 scripts/import_clickup.py</code> → <code>python3 scripts/build_snapshot.py</code> → <code>node scripts/build-static.js --key &lt;กุญแจ&gt;</code> · ดึงล่าสุด ${thT(m.fetched_from)} – ${thT(m.fetched_to)} จาก ${nf((m.calls || []).length)} คำขอ</p></section>`;
  }

  /* มุมมองรายแผนงานตามแผนธุรกิจ (หนึ่ง List = หนึ่งแผนงาน) */
  function pjPlanView(P, listId, mains) {
    const L = (P.meta.lists || []).filter(l => l.id === listId)[0] || { id: listId, name: listId };
    const rows = mains.filter(t => t.list_id === listId);
    const kids = id => P.tasks.filter(t => t.parent === id);
    if (!rows.length) return `<div class="state">แผนงาน “${esc(L.name)}” ยังไม่มีงานหลักใน ClickUp — ไม่ได้แปลว่าไม่มีงานตามแผน ตรวจที่ List นี้ใน ClickUp</div>`;
    const g = k => rows.filter(t => t.group === k).length;
    const tys = Object.keys(PJT).map(k => ({ k, n: rows.filter(t => (t.cls || {}).type === k).length })).filter(x => x.n);
    return `<div class="grid g3">
      <div class="card accent navy mini"><h3>แผนงาน: ${esc(L.name)}</h3>
        <div class="row"><span>งานหลักในแผนนี้</span><b class="num">${nf(rows.length)} รายการ</b></div>
        <div class="row"><span>งานย่อยใต้งานเหล่านี้</span><b class="num">${nf(M.sum(rows, t => kids(t.id).length))} รายการ</b></div>
        <div class="row"><span>ยืนยันประเภทแล้ว</span><b class="num">${nf(rows.filter(t => (t.cls || {}).state === 'confirmed').length)} / ${nf(rows.length)}</b></div>
        <p class="note">ประเภทในแผนนี้: ${tys.map(x => esc(PJT[x.k].name) + ' ' + x.n).join(' · ') || '–'}</p></div>
      <div class="card accent sky mini"><h3>สถานะใน ClickUp</h3>
        <div class="row"><span>กำลังดำเนินการ</span><b class="num">${nf(g('active'))}</b></div>
        <div class="row"><span>เสร็จแล้ว</span><b class="num">${nf(g('done'))}</b></div>
        <div class="row"><span>ยังไม่เริ่ม / พักไว้ / ยกเลิก</span><b class="num">${nf(g('notstarted'))} / ${nf(g('hold'))} / ${nf(g('cancelled'))}</b></div>
        <p class="note">พักไว้และยกเลิกแสดงแยก ไม่ตีความว่ากำลังทำงานตามปกติ</p></div>
      <div class="card accent warn mini"><h3>ประเด็นที่ต้องดำเนินการ</h3>
        <div class="row"><span>งานที่มีประเด็น</span><b class="num">${nf(rows.filter(t => pjActions(t).length).length)} / ${nf(rows.length)}</b></div>
        <div class="row"><span>เกินกำหนด</span><b class="num">${nf(rows.filter(t => t.issues.some(i => i.k === 'overdue')).length)}</b></div>
        <div class="row"><span>ไม่มีกำหนดส่ง</span><b class="num">${nf(rows.filter(t => t.issues.some(i => i.k === 'nodue')).length)}</b></div>
        <p class="note">นับรวมงานย่อยในตารางด้านล่าง</p></div>
    </div>
    <section class="card" style="margin-top:16px"><div class="head"><div><h2>เหตุผลการจัดประเภทและสิ่งที่ต้องยืนยัน</h2><p class="sub">ข้อเสนอจากข้อมูล — เปลี่ยนเป็น “ยืนยันแล้ว” ได้เฉพาะเมื่อผู้รับผิดชอบยืนยัน</p></div></div>
      <div class="tbl-wrap"><table style="min-width:900px"><thead><tr><th>งานหลักในแผนนี้</th><th>ประเภทและสถานะจัดประเภท</th><th>เหตุผล / สิ่งที่ต้องยืนยัน</th><th>หลักฐานที่ใช้</th></tr></thead><tbody>
      ${rows.map(t => `<tr><td><b style="font-weight:600;color:var(--navy)">${esc(t.name)}</b><br>${pjLink(t)} · <span class="tag ${PJG[t.group].tag}">${esc(PJG[t.group].name)}</span></td>
        <td>${pjTypeTag(t) || '<span class="note">–</span>'}${(t.cls || {}).state === 'confirmed' ? `<br><span class="note">${esc(t.cls.confirmed_by || '')} · ${esc(t.cls.confirmed_on || '')}</span>` : ''}</td>
        <td>${esc((t.cls || {}).reason || '')}</td><td class="note">${esc((t.cls || {}).evidence || '')}</td></tr>`).join('')}
      </tbody></table></div></section>
    <section class="card" style="margin-top:16px"><div class="head"><div><h2>รายละเอียดงานและงานย่อย</h2><p class="sub">กดชื่องานเพื่อขยาย</p></div></div>
      ${mountSlot(el => pjTree(el, P, null, listId))}</section>`;
  }

  /* ตาราง hierarchy: ค้นหา กรอง ขยาย/ย่อ ส่งออก CSV — ดูแลตัวเองในช่องของมันเอง */
  function pjTree(el, P, fixedType, fixedList) {
    const ps = pjState(), tasks = P.tasks, byId = {};
    tasks.forEach(t => byId[t.id] = t);
    const kids = {};
    tasks.forEach(t => { if (t.parent) (kids[t.parent] = kids[t.parent] || []).push(t); });
    const asgList = [...new Set(tasks.reduce((a, t) => a.concat(t.assignees), []))].sort();
    const flags = [['action', 'มีประเด็นต้องดำเนินการ'], ['overdue', 'เกินกำหนด'], ['nodue', 'ไม่มีกำหนดส่ง'], ['stale', 'ไม่อัปเดตนาน'],
      ['afterparent', 'กำหนดการไม่สอดคล้อง'], ['needsreview', 'รอจำแนกประเภท'], ['nodesc', 'ไม่มีผลส่งมอบให้ตรวจ']];
    function pass(t) {
      const q = ps.q.trim().toLowerCase();
      if (q && [t.name, t.id, t.list_name || '', t.assignees.join(' '), t.desc].join(' ').toLowerCase().indexOf(q) < 0) return false;
      const ty = fixedType || ps.type;
      if (ty) { const root = t.parent ? byId[t.parent] : t; if (((root.cls || {}).type || '') !== ty) return false; }
      if (ps.status && t.group !== ps.status) return false;
      const li = fixedList || ps.list;
      if (li && t.list_id !== li) return false;
      if (ps.asg && t.assignees.indexOf(ps.asg) < 0) return false;
      if (ps.flag === 'action' ? !pjActions(t).length : ps.flag ? !t.issues.some(i => i.k === ps.flag) : false) return false;
      return true;
    }
    function visible() {
      /* งานย่อยที่ผ่านตัวกรองต้องเห็นงานหลักของมันด้วย เพื่อให้ลำดับชั้นไม่ขาด (งานหลักที่ถูกดึงมาจะติดธง via) */
      const hit = tasks.filter(pass), ids = new Set(hit.map(t => t.id)), out = [];
      tasks.filter(t => !t.parent).forEach(t => {
        const ch = (kids[t.id] || []).filter(k => ids.has(k.id));
        if (!ids.has(t.id) && !ch.length) return;
        out.push({ t, via: !ids.has(t.id), kids: ids.has(t.id) ? (kids[t.id] || []) : ch });
      });
      return out;
    }
    function draw() {
      const rows = visible(), nMain = rows.filter(r => !r.via).length, nSub = M.sum(rows, r => r.kids.length);
      const sel = (k, label, opts) => `<select data-k="${k}" aria-label="${esc(label)}"><option value="">${esc(label)}: ทั้งหมด</option>${opts.map(o => `<option value="${esc(o[0])}" ${ps[k] === o[0] ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
      el.innerHTML = `<div class="tools no-print" style="margin-bottom:10px;justify-content:space-between">
        <div class="tools"><input type="search" placeholder="ค้นหาชื่องาน Task ID ผู้รับผิดชอบ หรือรายละเอียด" value="${esc(ps.q)}" aria-label="ค้นหา" style="min-width:260px">
          ${fixedType ? '' : sel('type', 'ประเภท', Object.keys(PJT).map(k => [k, PJT[k].name]))}
          ${sel('status', 'สถานะ', Object.keys(PJG).map(k => [k, PJG[k].name]))}
          ${fixedList ? '' : sel('list', 'แผนงาน', (P.meta.lists || []).map(l => [l.id, l.name || l.id]))}
          ${sel('asg', 'ผู้รับผิดชอบ', asgList.map(a => [a, a]))}
          ${sel('flag', 'สถานะข้อมูล', flags)}
          <button class="btn" data-x="reset">ล้างตัวกรองของหน้านี้</button></div>
        <div class="tools"><span class="note">งานหลัก ${nf(nMain)} · งานย่อย ${nf(nSub)}</span>
          <button class="btn" data-x="exp">ขยายทั้งหมด</button><button class="btn" data-x="col">ย่อทั้งหมด</button><button class="btn" data-x="csv">ส่งออก CSV</button></div></div>
        <div class="tbl-wrap"><table style="min-width:1180px"><thead><tr><th>งาน</th><th>ประเภท</th><th>แผนงาน</th><th>สถานะ</th><th>ผู้รับผิดชอบ</th><th>เริ่ม</th><th>กำหนดส่ง</th><th>อัปเดตล่าสุด</th><th class="r">งานย่อยเสร็จ</th><th>ประเด็น</th></tr></thead>
        <tbody>${rows.length ? rows.map(r => rowHtml(r)).join('') : `<tr><td colspan="10"><div class="empty">ไม่พบงานตามเงื่อนไข — ล้างตัวกรองเพื่อดูทั้งหมด</div></td></tr>`}</tbody></table></div>`;
      const inp = el.querySelector('input[type=search]');
      inp.oninput = () => { ps.q = inp.value; const p = inp.selectionStart; draw(); const n = el.querySelector('input[type=search]'); n.focus(); n.setSelectionRange(p, p); };
      el.querySelectorAll('select[data-k]').forEach(s => s.onchange = () => { ps[s.dataset.k] = s.value; draw(); });
      el.querySelectorAll('button[data-x]').forEach(b => b.onclick = () => {
        const x = b.dataset.x;
        if (x === 'reset') { ps.q = ps.type = ps.status = ps.list = ps.asg = ps.flag = ''; }
        else if (x === 'exp') visible().forEach(r => ps.open[r.t.id] = true);
        else if (x === 'col') ps.open = {};
        else if (x === 'csv') return csvOut(visible());
        draw();
      });
      el.querySelectorAll('[data-t]').forEach(a => a.onclick = e => {
        if (e.target.closest('a.pj-id')) return;                 // ลิงก์ไป ClickUp ไม่ถือเป็นการกดขยาย
        e.preventDefault(); const id = a.dataset.t; ps.open[id] = !ps.open[id]; draw();
      });
    }
    function issueTags(t) {
      const a = pjActions(t);
      if (!a.length) return t.issues.length ? `<span class="tag none">ข้อจำกัดข้อมูล ${t.issues.length}</span>` : '<span class="note">–</span>';
      return a.map(i => `<span class="tag ${i.k === 'overdue' ? 'sev' : 'wait'}">${esc(PJI[i.k] || i.k)}</span>`).join(' ');
    }
    function rowHtml(r) {
      const t = r.t, op = !!ps.open[t.id], ch = r.kids;
      let h = `<tr${r.via ? ' style="opacity:.75"' : ''}><td style="min-width:300px"><button class="pj-tog" data-t="${esc(t.id)}" aria-expanded="${op}">${ch.length || t.desc || t.issues.length ? (op ? '▾' : '▸') : '·'}</button> <b style="font-weight:600;color:var(--navy)">${esc(t.name)}</b>${r.via ? ' <span class="tag none">แสดงเพราะงานย่อยเข้าเงื่อนไข</span>' : ''}<br><span class="note">${pjLink(t)}${ch.length ? ' · งานย่อย ' + nf(ch.length) + ' รายการ' : ''}</span></td>
        <td>${pjTypeTag(t) || '<span class="note">–</span>'}</td><td>${esc(t.list_name || '–')}</td>
        <td><span class="tag ${PJG[t.group].tag}">${esc(PJG[t.group].name)}</span><br><span class="note">${esc(t.status || '')}</span></td>
        <td>${pjAsg(t)}</td><td class="num">${t.start ? thDs(t.start) : NA('ไม่ระบุ')}</td><td class="num">${pjDue(t)}</td><td class="num">${thDs(t.updated)}</td>
        <td class="r num">${pjKid(t)}</td><td>${issueTags(t)}</td></tr>`;
      if (!op) return h;
      h += `<tr class="pj-det"><td colspan="10"><div class="pj-box">
        ${t.desc ? `<div><b>รายละเอียดจาก ClickUp</b><div class="pj-desc">${esc(t.desc)}</div></div>` : '<div class="note">ไม่มี description ใน ClickUp</div>'}
        ${t.cls ? `<div><b>การจัดประเภท</b> — ${esc(PJT[t.cls.type].name)} · ${t.cls.state === 'confirmed' ? 'ยืนยันโดย ' + esc(t.cls.confirmed_by) + ' ' + esc(t.cls.confirmed_on) : 'ข้อเสนอ ยังไม่ยืนยัน'}<div class="note">${esc(t.cls.reason || '')}${t.cls.evidence ? ' · หลักฐาน: ' + esc(t.cls.evidence) : ''}</div></div>` : ''}
        ${t.issues.length ? `<div><b>ประเด็นและข้อจำกัด</b><ul class="pj-ul">${t.issues.map(i => `<li><span class="tag ${i.sev === 'action' ? (i.k === 'overdue' ? 'sev' : 'wait') : 'none'}">${esc(PJI[i.k] || i.k)}</span> ${esc(i.txt)} <span class="note">(${esc(t.id)} · อ้างวันที่ ${thDs(P.meta.today)})</span></li>`).join('')}</ul></div>` : ''}
        <div class="note">พบจาก: ${esc((t.sources || []).join(', '))} · สร้าง ${thDs(t.created)} · ${t.closed ? 'ปิดงาน ' + thDs(t.closed) : 'ClickUp ไม่มีวันที่ปิดงาน'} · ความสำคัญ ${esc(t.priority || 'ไม่ระบุ')}</div>
        <div><a class="btn" href="${esc(t.url)}" target="_blank" rel="noopener noreferrer">เปิดงานนี้ใน ClickUp ↗</a></div></div></td></tr>`;
      ch.forEach(k => {
        h += `<tr class="pj-sub"><td style="padding-left:34px"><span class="note">↳</span> ${esc(k.name)}<br><span class="note">${pjLink(k)} · งานย่อยของ ${esc(t.name)}</span></td>
          <td><span class="note">งานย่อย — ไม่นับเป็นโครงการ</span></td><td>${esc(k.list_name || '–')}</td>
          <td><span class="tag ${PJG[k.group].tag}">${esc(PJG[k.group].name)}</span><br><span class="note">${esc(k.status || '')}</span></td>
          <td>${pjAsg(k)}</td><td class="num">${k.start ? thDs(k.start) : NA('ไม่ระบุ')}</td><td class="num">${pjDue(k)}</td><td class="num">${thDs(k.updated)}</td>
          <td class="r num">${pjKid(k)}</td><td>${issueTags(k)}</td></tr>`;
        if (k.issues.length) h += `<tr class="pj-det"><td colspan="10"><div class="pj-box" style="margin-left:34px"><ul class="pj-ul">${k.issues.map(i => `<li><span class="tag ${i.sev === 'action' ? (i.k === 'overdue' ? 'sev' : 'wait') : 'none'}">${esc(PJI[i.k] || i.k)}</span> ${esc(i.txt)} <span class="note">(${esc(k.id)})</span></li>`).join('')}</ul><div><a class="btn" href="${esc(k.url)}" target="_blank" rel="noopener noreferrer">เปิดงานย่อยใน ClickUp ↗</a></div></div></td></tr>`;
      });
      return h;
    }
    function csvOut(rows) {
      const flat = [];
      rows.forEach(r => { flat.push([r.t, null]); r.kids.forEach(k => flat.push([k, r.t])); });
      const head = ['Task ID', 'ระดับ', 'ชื่องาน', 'งานหลัก', 'ประเภท (ชั้นจำแนก)', 'สถานะจัดประเภท', 'แผนงานตามแผนธุรกิจ', 'สถานะ ClickUp', 'กลุ่มสถานะ', 'ผู้รับผิดชอบ', 'วันเริ่ม', 'กำหนดส่ง', 'อัปเดตล่าสุด', 'งานย่อยเสร็จ/ทั้งหมด', 'ประเด็นที่ต้องดำเนินการ', 'URL'];
      const out = [head.map(csvCell).join(',')];
      flat.forEach(([t, p]) => out.push([t.id, t.parent ? 'งานย่อย' : 'งานหลัก', t.name, p ? p.name : '', (t.cls || {}).type ? PJT[t.cls.type].name : '', (t.cls || {}).state || '',
        t.list_name || '', t.status || '', PJG[t.group].name, t.assignees.join(' / '), t.start ? t.start.slice(0, 10) : '', t.due ? t.due.slice(0, 10) : '',
        t.updated ? t.updated.slice(0, 10) : '', t.kid_total == null ? 'N/A' : t.kid_done + '/' + t.kid_total,
        pjActions(t).map(i => (PJI[i.k] || i.k) + ': ' + i.txt).join(' | '), t.url].map(csvCell).join(',')));
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + out.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      a.download = 'SAM_clickup_tasks_' + P.meta.today + '.csv'; document.body.appendChild(a); a.click();
      setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }
    draw();
  }

  /* ตารางงานแบบ modal (ใช้กับ KPI) */
  function pjTable(title, rows, sub) {
    return {
      title, sub: (sub ? sub + ' · ' : '') + 'ข้อมูลจาก ClickUp ดึงเมื่อ ' + thT(S.projects.meta.fetched_to), file: 'SAM_clickup', sort: 'due', dir: 1, rows, minw: 1100,
      filters: [{ k: 'lv', label: 'ระดับ', get: r => r.parent ? 'งานย่อย' : 'งานหลัก' }, { k: 'gr', label: 'สถานะ', get: r => PJG[r.group].name }],
      cols: [{ k: 'name', label: 'ชื่องาน', fmt: r => `<b style="font-weight:600;color:var(--navy)">${esc(r.name)}</b><br><span class="note">${pjLink(r)}${r.parent ? ' · งานย่อย' : ''}</span>`, csv: r => r.name },
        { k: 'type', label: 'ประเภท', fmt: r => pjTypeTag(r) || '<span class="note">งานย่อย</span>', sortv: r => (r.cls || {}).type || '', csv: r => (r.cls || {}).type ? PJT[r.cls.type].name : '' },
        { k: 'list_name', label: 'แผนงาน', csv: r => r.list_name || '' },
        { k: 'group', label: 'สถานะ', fmt: r => `<span class="tag ${PJG[r.group].tag}">${esc(PJG[r.group].name)}</span>`, csv: r => r.status || '' },
        { k: 'asg', label: 'ผู้รับผิดชอบ', fmt: r => pjAsg(r), sortv: r => r.assignees.join(' '), csv: r => r.assignees.join(' / ') },
        { k: 'due', label: 'กำหนดส่ง', r: true, fmt: r => pjDue(r), sortv: r => r.due || '9999', csv: r => r.due ? r.due.slice(0, 10) : '' },
        { k: 'updated', label: 'อัปเดตล่าสุด', r: true, fmt: r => thDs(r.updated), csv: r => r.updated ? r.updated.slice(0, 10) : '' },
        { k: 'kid', label: 'งานย่อยเสร็จ', r: true, fmt: r => pjKid(r), sortv: r => r.kid_total == null ? -1 : r.kid_done / r.kid_total, csv: r => r.kid_total == null ? 'N/A' : r.kid_done + '/' + r.kid_total },
        { k: 'iss', label: 'ประเด็น', fmt: r => pjActions(r).map(i => `<span class="tag ${i.k === 'overdue' ? 'sev' : 'wait'}">${esc(PJI[i.k] || i.k)}</span>`).join(' ') || '<span class="note">–</span>', sortv: r => -pjActions(r).length, csv: r => pjActions(r).map(i => (PJI[i.k] || i.k) + ': ' + i.txt).join(' | ') }],
    };
  }

  /* ประเด็นที่ต้องดำเนินการ — จัดกลุ่มตามชนิด ทุกข้ออ้าง Task ID และเปิด ClickUp ได้ */
  function pjIssues(P) {
    const order = ['overdue', 'afterparent', 'donewithopen', 'kidsdone', 'needsreview', 'recurdone', 'nodesc', 'nodue', 'stale'];
    const grp = order.map(k => ({ k, rows: P.tasks.filter(t => t.issues.some(i => i.k === k)) })).filter(g => g.rows.length);
    if (!grp.length) return '<div class="empty">ไม่พบประเด็นจากข้อมูลที่ดึงได้</div>';
    return grp.map(g => `<details class="pj-grp" ${['overdue', 'afterparent', 'donewithopen', 'kidsdone', 'needsreview'].indexOf(g.k) >= 0 ? 'open' : ''}>
      <summary><b>${esc(PJI[g.k] || g.k)}</b> <span class="tag ${g.k === 'overdue' ? 'sev' : 'wait'}">${nf(g.rows.length)} รายการ</span></summary>
      <ul class="pj-ul">${g.rows.map(t => { const i = t.issues.filter(x => x.k === g.k)[0]; return `<li><b style="font-weight:600;color:var(--navy)">${esc(t.name)}</b> ${t.parent ? '<span class="tag none">งานย่อย</span>' : ''} — ${esc(i.txt)} <span class="note">· ${esc(t.list_name || '')} · ${pjAsg(t)} · อัปเดต ${thDs(t.updated)}</span> ${pjLink(t)}</li>`; }).join('')}</ul></details>`).join('');
  }

  /* งานชื่อซ้ำ — ไม่รวมให้อัตโนมัติ แสดงเป็นรายการรอตรวจความสัมพันธ์ */
  function pjDupes(P) {
    if (!P.name_dupes.length) return '';
    return `<section class="card" style="margin-top:16px"><div class="head"><div><h2>งานที่อาจเกี่ยวข้องกันและควรตรวจความซ้ำ</h2><p class="sub">ชื่อเหมือนกันแต่เป็นคนละ Task ID — ไม่รวมให้โดยอัตโนมัติ</p></div></div>
      <ul class="pj-ul">${P.name_dupes.map(d => { const ts = d.ids.map(i => P.tasks.filter(t => t.id === i)[0]).filter(Boolean);
        return `<li><b style="font-weight:600;color:var(--navy)">${esc(d.name)}</b> — ${nf(ts.length)} รายการ: ${ts.map(t => `${pjLink(t)} <span class="note">(${esc(PJG[t.group].name)}${t.parent ? ' · งานย่อยของ ' + esc((P.tasks.filter(x => x.id === t.parent)[0] || {}).name || '') : ''})</span>`).join(' · ')}</li>`; }).join('')}</ul>
      <p class="note">ให้ผู้รับผิดชอบยืนยันว่าเป็นงานเดียวกันหรือไม่ ก่อนจะรวมหรือปิดรายการใด</p></section>`;
  }

  /* ยังไม่มี data/projects.json — บอกวิธีนำเข้า ไม่แสดงตัวเลขสมมุติ */
  function pProjEmpty() {
    const need = [['รายชื่องานและโครงการ', 'ยังไม่ได้นำเข้าข้อมูล ClickUp — รัน scripts/ingest_clickup.py แล้ว scripts/import_clickup.py'],
      ['ความคืบหน้าเทียบแผน', 'แผนงานและเปอร์เซ็นต์ความคืบหน้าที่ผู้ควบคุมงานยืนยัน'],
      ['ต้นทุนโครงการเทียบงบ', 'งบประมาณรายโครงการ และการผูกเอกสาร PO/AP เข้ากับรหัสโครงการ'],
      ['Resource Utilization', 'ชั่วโมงทำงานจริงรายบุคคล/ทีม — ไม่คำนวณจากจำนวนผู้รับผิดชอบหรืออายุงานแทน']];
    return `<div class="empty note-top" style="border-style:solid"><b>ยังไม่มีข้อมูลโครงการในรุ่นนี้</b> — หน้านี้อ่านจาก <code>data/projects.json</code> ที่สร้างจาก ClickUp (อ่านอย่างเดียว)</div>
    <section class="card"><div class="head"><div><h2>ข้อมูลที่ต้องได้รับก่อนจึงจะแสดงได้</h2></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>KPI</th><th>ข้อมูลที่ต้องการ</th><th>สถานะ</th></tr></thead><tbody>
      ${need.map(n => `<tr><td style="white-space:nowrap"><b style="font-weight:600;color:var(--navy)">${esc(n[0])}</b></td><td>${esc(n[1])}</td><td><span class="tag wait">รอข้อมูล</span></td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  /* ---------- กลยุทธ์: แนวโน้มและการเติบโต ---------- */

  /* ---------- Insight กลยุทธ์: แนวโน้มปริมาณน้ำ · ปริมาณขั้นต่ำ Pre-Treatment · คุณภาพน้ำ · งานซ่อม · ClickUp ---------- */
  function stratInsights() {
    const out = [], o = M.om(S), raw = S.om || {}, y = 2026;
    const sumM = (k, yr, a, b) => { let t = 0; for (let m = a; m <= b; m++) t += o.total(k[0], k[1], yr, m) || 0; return t; };
    if (o) {
      const lm = o.last('volume', 'actual', y);
      if (lm >= 9) {
        const h1 = sumM(['volume', 'actual'], y, 1, 6) / 6, a = 7, cur = sumM(['volume', 'actual'], y, a, lm), py = sumM(['volume', 'actual'], y - 1, a, lm), bud = sumM(['volume', 'budget'], y, a, lm);
        const mon = []; for (let m = 1; m <= lm; m++) mon.push({ m, v: o.total('volume', 'actual', y, m) || 0 });
        const low = mon.slice(6).reduce((x, z) => z.v < x.v ? z : x), last = mon[lm - 1], prev = mon[lm - 2];
        const ytd = sumM(['volume', 'actual'], y, 1, lm), ytdP = sumM(['volume', 'actual'], y - 1, 1, lm), ytdB = sumM(['volume', 'budget'], y, 1, lm);
        const rv = sumM(['revenue', 'actual'], y, 1, lm), rvB = sumM(['revenue', 'budget'], y, 1, lm), rvP = sumM(['revenue', 'actual'], y - 1, 1, lm);
        const site = o.sites.map(s => { const c = sumM(['volume', 'actual'], y, a, lm) && (() => { let t = 0, t0 = 0; for (let m = a; m <= lm; m++) { t += o.get('volume', 'actual', y, m, s.code) || 0; t0 += o.get('volume', 'actual', y - 1, m, s.code) || 0; } return { code: s.code, phase: s.phase, cur: t, prev: t0, d: t - t0 }; })(); return c; }).filter(Boolean).sort((p, q) => p.d - q.d);
        out.push({ warn: 1, title: `ปริมาณน้ำครึ่งปีหลังลดลง ${nf(Math.abs(M.pct(cur, py)), 0)}% จากปีก่อน — ต่ำสุด${TH[low.m - 1]} และเริ่มฟื้นใน${TH[lm - 1]}`,
          find: `ปริมาณน้ำรับจริง ${TH[a - 1]}–${TH[lm - 1]} ${y + 543} รวม ${nf(cur)} ลบ.ม. เทียบช่วงเดียวกันปี ${y + 542} ${nf(py)} ลบ.ม. และงบประมาณ ${nf(bud)} ลบ.ม. · ครึ่งปีแรกเฉลี่ย ${nf(h1)} ลบ.ม./เดือน แต่${TH[low.m - 1]}เหลือ ${nf(low.v)} ลบ.ม. ก่อนขึ้นเป็น ${nf(last.v)} ลบ.ม. ใน${TH[lm - 1]} (${pctTxt(M.pct(last.v, prev.v))} จากเดือนก่อน)`,
          nums: `สะสม ม.ค.–${TH[lm - 1]}: ปริมาณ ${nf(ytd)} ลบ.ม. (${pctTxt(M.pct(ytd, ytdP))} เทียบปีก่อน · ${pctTxt(M.pct(ytd, ytdB))} เทียบงบ) · รายได้ตามไฟล์ OM ${MB(rv)} (${pctTxt(M.pct(rv, rvP))} เทียบปีก่อน · ${pctTxt(M.pct(rv, rvB))} เทียบงบ) · พื้นที่ที่ลดลงมากสุด: ${site.slice(0, 3).map(s => s.code + ' ' + nf(s.d)).join(' · ')} ลบ.ม.`,
          impact: 'รายได้สะสมยังใกล้งบเพราะครึ่งปีแรกสูงกว่างบ แต่ถ้าปริมาณไม่กลับสู่ระดับครึ่งปีแรก ฐานรายได้ปี ' + (y + 544) + ' จะต่ำกว่าปีนี้ — รายได้ลดน้อยกว่าปริมาณ จึงควรยืนยันว่าส่วนต่างมาจากเงื่อนไขขั้นต่ำหรือค่าบริการคงที่ในสัญญา',
          act: 'ให้ OM ระบุสาเหตุรายฟาร์ม (รอบเลี้ยง/พักบ่อ/ปิดฟาร์ม) ของพื้นที่ที่ลดลงมากสุด และทำประมาณการปริมาณรายเดือนปี ' + (y + 544) + ' ร่วมกับลูกค้าก่อนตั้งงบ',
          caveat: 'ปริมาณและรายได้ในข้อนี้มาจากไฟล์ OM ไม่ใช่เอกสารบัญชี · ไฟล์ไม่ได้ระบุสาเหตุที่ปริมาณลดลง',
          ev: ['ดูปริมาณรายพื้นที่', () => openTable({ title: `ปริมาณน้ำรับจริง ${TH[a - 1]}–${TH[lm - 1]} เทียบปีก่อน`, sub: 'ลบ.ม. · ไฟล์ OM ' + o.source.file, file: 'SAM_om_h2', sort: 'd', dir: 1, rows: site,
            cols: [{ k: 'code', label: 'พื้นที่' }, { k: 'phase', label: 'เฟส' }, { k: 'cur', label: 'ปี ' + (y + 543), r: 1, fmt: r => nf(r.cur) }, { k: 'prev', label: 'ปี ' + (y + 542), r: 1, fmt: r => nf(r.prev) }, { k: 'd', label: 'ส่วนต่าง', r: 1, fmt: r => nf(r.d) }] })] });
      }
    }
    const pt = (raw.pretreat || []).filter(d => d.contract_min && Object.keys(d.sites).length);
    if (pt.length >= 3) {
      const rows = pt.map(d => { const v = M.sum(Object.values(d.sites), x => x), c = M.sum(Object.values(d.cost_sites || {}), x => x); return { ym: d.ym, v, min: d.contract_min, pct: v / d.contract_min * 100, cost: c }; });
      const below = rows.filter(r => r.v < r.min), l4 = rows.slice(-4), last = rows[rows.length - 1], lowest = rows.reduce((x, z) => z.v < x.v ? z : x);
      out.push({ warn: below.length > 0, title: `น้ำส่งเข้าระบบ Pre-Treatment เฟส 1&2 ต่ำกว่าปริมาณขั้นต่ำตามสัญญาทุกเดือน — ${nf(M.sum(l4, r => r.pct) / l4.length, 0)}% ใน 4 เดือนล่าสุด`,
        find: `ปริมาณขั้นต่ำ (Minimum take) ${nf(last.min)} ลบ.ม./เดือน · ส่งมอบจริงต่ำกว่าขั้นต่ำ ${nf(below.length)} จาก ${nf(rows.length)} เดือน (${thM(rows[0].ym)}–${thM(last.ym)}) · ต่ำสุด${thM(lowest.ym)} ${nf(lowest.v)} ลบ.ม. (${nf(lowest.pct, 0)}%) · ${thM(last.ym)} ${nf(last.v)} ลบ.ม. (${nf(last.pct, 0)}%)`,
        nums: `เฉลี่ย ${thM(l4[0].ym)}–${thM(last.ym)} ${nf(M.sum(l4, r => r.v) / l4.length)} ลบ.ม./เดือน เทียบช่วง ม.ค.–มิ.ย. ${y + 543} เฉลี่ย ${nf(M.sum(rows.filter(r => r.ym >= y + '-01' && r.ym <= y + '-06'), r => r.v) / 6)} ลบ.ม./เดือน · ค่า Pretreatment ตามไฟล์${thM(last.ym)} ${nf(last.cost)} บาท`,
        impact: 'ปริมาณต่ำกว่าขั้นต่ำต่อเนื่องสัมพันธ์กับรายการหัก Pre-Treatment ในบิลเฟส 1&2 — ต้องรู้ว่าสัญญาให้ใครรับภาระส่วนที่ขาดจากขั้นต่ำ เพื่อประเมินผลต่อรายได้สุทธิ',
        act: 'ฝ่ายสัญญา/การเงินยืนยันเงื่อนไข Minimum take และวิธีคิดค่า Pretreatment ในสัญญา แล้วกระทบยอดกับรายการหักใน BL รายเดือน',
        caveat: 'ตัวเลขมาจากชีท Pretreatment P1&2 ในไฟล์ OM · ไฟล์ไม่ได้ระบุว่าส่วนที่ขาดจากขั้นต่ำมีการเรียกเก็บหรือหักหรือไม่',
        ev: ['ดูรายเดือน', () => openTable({ title: 'ปริมาณส่งมอบ Pre-Treatment เทียบ Minimum take', sub: 'ลบ.ม. · ไฟล์ OM ชีท Pretreatment P1&2', file: 'SAM_pretreat', sort: 'ym', dir: 1, rows,
          cols: [{ k: 'ym', label: 'เดือน', fmt: r => thM(r.ym) }, { k: 'v', label: 'ส่งมอบจริง', r: 1, fmt: r => nf(r.v) }, { k: 'min', label: 'ขั้นต่ำตามสัญญา', r: 1, fmt: r => nf(r.min) }, { k: 'pct', label: '% ของขั้นต่ำ', r: 1, fmt: r => nf(r.pct, 0) + '%' }, { k: 'cost', label: 'ค่า Pretreatment (บาท)', r: 1, fmt: r => nf(r.cost) }] })] });
    }
    const q = raw.quality || [];
    if (q.length) {
      const lmq = Math.max(...q.filter(x => x.year === y).map(x => x.month).concat([o ? o.last('volume', 'actual', y) : 0]));
      const cnt = (t, yr) => M.sum(q.filter(x => x.test === t && x.year === yr && x.month <= lmq), x => x.count);
      const tests = [...new Set(q.map(x => x.test))], bySite = M.countBy([].concat(...q.filter(x => x.year === y).map(x => Array(x.count).fill(x.site))), s => s);
      out.push({ title: `ผลตรวจพบเชื้อในน้ำลดลงจากปีก่อน — ${tests.map(t => t + ' ' + nf(cnt(t, y)) + ' ครั้ง (ปีก่อน ' + nf(cnt(t, y - 1)) + ')').join(' · ')}`,
        find: `ช่วง ม.ค.–${TH[lmq - 1]} ${y + 543} ไฟล์ OM บันทึกผลพบเชื้อ ${tests.map(t => t + ' ' + nf(cnt(t, y)) + ' ครั้ง').join(' และ ')} เทียบช่วงเดียวกันปี ${y + 542} ${tests.map(t => t + ' ' + nf(cnt(t, y - 1)) + ' ครั้ง').join(' และ ')}`,
        nums: bySite.length ? `ปี ${y + 543} พบที่ ${bySite.slice(0, 4).map(x => x.k + ' ' + nf(x.n) + ' ครั้ง').join(' · ')}` : `ปี ${y + 543} ไม่มีบันทึกผลพบเชื้อ`,
        impact: 'คุณภาพน้ำเป็นเหตุผลหลักที่ลูกค้าใช้บริการ — ตัวเลขที่ดีขึ้นใช้เป็นหลักฐานในการเจรจาต่อสัญญาหรือขยายพื้นที่ได้',
        act: 'ให้ OM ยืนยันจำนวนครั้งที่ตรวจทั้งหมดต่อเดือน เพื่อรายงานเป็นอัตราพบเชื้อต่อการตรวจ แทนจำนวนครั้งที่พบ',
        caveat: 'ไฟล์บันทึกเฉพาะจำนวนครั้งที่พบเชื้อ ไม่มีจำนวนครั้งที่ตรวจ · เซลล์ว่างอ่านเป็นไม่พบ จึงต้องยืนยันว่าปีนี้ยังตรวจ Vibrio ตามรอบเดิม',
        ev: ['ดูผลรายพื้นที่', () => openTable({ title: 'ผลตรวจพบเชื้อรายพื้นที่รายเดือน', sub: 'จำนวนครั้ง · ไฟล์ OM ชีทคุณภาพ', file: 'SAM_quality', sort: 'k', dir: -1, rows: q.map(x => Object.assign({ k: x.year * 100 + x.month }, x)),
          cols: [{ k: 'k', label: 'เดือน', fmt: r => TH[r.month - 1] + ' ' + (r.year + 543) }, { k: 'test', label: 'เชื้อ' }, { k: 'site', label: 'พื้นที่' }, { k: 'count', label: 'ครั้ง', r: 1 }, { k: 'cell', label: 'เซลล์ในไฟล์' }] })] });
    }
    if (S.maint) {
      const all = M.woSelect(S, {}), ms = M.countBy(all, r => (r.reported || '').slice(0, 7)).map(x => x.k).filter(Boolean).sort(), ym = ms[ms.length - 2];   // เดือนล่าสุดในไฟล์มักเป็นข้อมูลบางวัน จึงใช้เดือนก่อนหน้า
      if (ym) {
        const mon = all.filter(r => (r.reported || '').slice(0, 7) === ym && r.state !== 'rejected'), y0 = ym.slice(0, 4) + '-01';
        const prior = M.countBy(all.filter(r => r.reported && r.reported.slice(0, 7) >= y0 && r.reported.slice(0, 7) < ym && r.state !== 'rejected'), r => r.reported.slice(0, 7)).sort((p, q) => p.k.localeCompare(q.k)), avg = prior.length ? M.sum(prior, x => x.n) / prior.length : 0;
        const st = M.countBy(mon, r => r.site || '(ไม่ระบุพื้นที่)'), mt = M.countBy(mon, r => r.mtype || '–'), open = mon.filter(r => r.state === 'open').length;
        if (avg && mon.length > avg * 1.3) out.push({ warn: 1, title: `ใบงานแจ้งซ่อม${thM(ym)}สูงกว่าค่าเฉลี่ย ${nf(M.pct(mon.length, avg), 0)}% — กระจุกที่ ${st[0].k}`,
          find: `${thM(ym)} มีใบงาน ${nf(mon.length)} ใบ (เฉลี่ย ${thM(prior[0].k)}–${thM(prior[prior.length - 1].k)} ${nf(avg, 0)} ใบ/เดือน) · ${st.slice(0, 2).map(x => x.k + ' ' + nf(x.n) + ' ใบ').join(' · ')} · ประเภท ${mt.slice(0, 2).map(x => x.k + ' ' + nf(x.n)).join(' · ')}`,
          nums: `ยังค้าง ${nf(open)} ใบ · ปิดแล้ว ${nf(mon.length - open)} ใบ`,
          impact: 'งานซ่อมที่กระจุกในพื้นที่และระบบเดียวบ่งชี้ปัญหาเชิงระบบ (เช่น อายุเมมเบรน/อุปกรณ์) มากกว่าการเสียทั่วไป — ถ้าเป็นเช่นนั้นควรวางแผนเปลี่ยนทั้งชุดแทนการซ่อมรายครั้ง',
          act: `ให้ทีมซ่อมบำรุงสรุปสาเหตุของใบงาน ${st[0].k} ใน${thM(ym)} และประเมินว่าต้องเปลี่ยนชุดอุปกรณ์หรือไม่ พร้อมงบประมาณปี ${+ym.slice(0, 4) + 544}`,
          ev: ['ดูใบงาน', () => openTable(woTable('ใบงานแจ้งซ่อม · ' + thM(ym), mon, 'ตามวันที่แจ้ง'))] });
      }
    }
    if (S.projects) {
      const P = S.projects, to = P.meta.fetched_to, today = (P.meta.today || to || '').slice(0, 10), d30 = new Date(new Date(to).getTime() - 30 * 864e5).toISOString().slice(0, 10);
      const upd = P.tasks.filter(t => (t.updated || '').slice(0, 10) >= d30), od = P.tasks.filter(t => t.due && t.due.slice(0, 10) < today && ['complete', 'cancelled'].indexOf(t.status) < 0);
      const ex = P.tasks.filter(t => !t.parent && t.group !== 'done' && t.list_name && /new business|sales/i.test(t.list_name));
      out.push({ warn: od.length > 0, title: `ClickUp: ${nf(upd.length)} งานมีความเคลื่อนไหวใน 30 วัน${od.length ? ' · ' + nf(od.length) + ' งานเลยกำหนด' : ''}`,
        find: (upd.length ? upd.slice().sort((a, b) => b.updated.localeCompare(a.updated)).slice(0, 4).map(t => `${t.name} (${t.status}${t.due ? ' · กำหนด ' + thDs(t.due.slice(0, 10)) : ''})`).join(' · ') : 'ไม่มีงานที่อัปเดตใน 30 วัน'),
        nums: `งานทั้งหมด ${nf(P.tasks.length)} · งานหลักกลุ่มธุรกิจใหม่/การขายที่ยังไม่ปิด ${nf(ex.length)} งาน · ข้อมูล ณ ${thD(today)}`,
        impact: 'งานส่วนใหญ่ไม่มีการอัปเดตเกิน 30 วัน — สถานะใน ClickUp อาจไม่สะท้อนความคืบหน้าจริงของโครงการเชิงกลยุทธ์',
        act: 'กำหนดรอบอัปเดตสถานะรายสัปดาห์ให้ผู้รับผิดชอบงานหลัก และให้ระบุวันส่งใหม่เมื่อเลื่อนกำหนด',
        ev: ['ดูงานที่อัปเดต', () => openTable(pjTable('งานที่อัปเดตใน 30 วัน และงานเลยกำหนด', upd.concat(od.filter(t => upd.indexOf(t) < 0)), 'ตั้งแต่ ' + thDs(d30)))] });
    }
    return out;
  }
  function pStrat() {
    const asof = S.meta.asof, y = +asof.slice(0, 4), y0 = y + '-01-01', to = selTo(), ar = areas();
    const ser = M.monthly(S, F()), ms = ser.map(s => s.ym);
    const cur = M.billing(M.selectLines(S, F({ from: y0, to }))), prevY = M.billing(M.selectLines(S, F({ from: (y - 1) + '-01-01', to: (y - 1) + '-12-31' })));
    const cats = Object.keys(M.CAT).filter(c => cur.byCat[c] && M.CAT[c].group !== 'deduction');
    const units = M.byUnit(S, F({ from: y0, to })).filter(u => u.net), umax = Math.max(1, ...units.map(u => u.net));
    const phase = {}; S.areas.forEach(a => { if (a.phase) phase[a.code] = a.phase; });
    const byPhase = {}; M.selectLines(S, F({ from: y0, to })).forEach(l => { const k = phase[l.dept] || 'ไม่ระบุเฟส'; byPhase[k] = (byPhase[k] || 0) + l.amt; });
    const o = M.om(S), lm = o ? o.last('volume', 'actual', y) : 0;
    const vol = []; for (let i = 1; i <= 12; i++) vol.push(i <= lm ? omVol(y, i, st.unit) : null);
    const volP = []; for (let i = 1; i <= 12; i++) volP.push(omVol(y - 1, i, st.unit));
    const sets = [{ name: 'ยอดเรียกเก็บสุทธิ ' + (y + 543), c: 'var(--navy)', v: ms.map(m => (ser.filter(s => s.ym === m)[0] || {}).net / 1e8 || null) }];
    const trend = M.monthly(S, F()).map(s => s.net);
    const g = trend.length >= 4 ? M.pct(M.sum(trend.slice(-3), x => x), M.sum(trend.slice(-6, -3), x => x)) : null;
    return `<div class="empty note-top" style="border-style:solid">หน้านี้ดูแนวโน้มจากข้อมูลที่ตรวจย้อนได้เท่านั้น — ยอดเรียกเก็บตาม BL ปริมาณน้ำตามไฟล์ OM และมูลค่า PO · <b>ไม่คำนวณมูลค่าลูกค้าตลอดอายุ (CLV)</b> เพราะยังไม่มีนิยามอายุสัญญาและต้นทุนต่อลูกค้าที่ฝ่ายบัญชียืนยัน และไม่ตั้งเป้าหมายหรือเกณฑ์ขึ้นเอง</div>
    <div class="grid g3">
      <div class="card accent navy mini"><h3>การเติบโตของยอดเรียกเก็บ</h3>
        <div class="row"><span>สะสม ${TH[0]}–${TH[+to.slice(5, 7) - 1]} ${y + 543}</span><b class="num">${MB(cur.net)}</b></div>
        <div class="row"><span>ทั้งปี ${y + 542}</span><b class="num">${prevY.net ? MB(prevY.net) : NA('ไม่มี BL ปีก่อนในชุดข้อมูล')}</b></div>
        <div class="row"><span>3 เดือนล่าสุดเทียบ 3 เดือนก่อนหน้า</span><b class="num">${pctTxt(g)}</b></div>
        <p class="note">ยอดสุทธิก่อน VAT หลังหักรายการ Pre-Treatment · เดือนล่าสุดเป็นข้อมูลบางเดือน</p></div>
      <div class="card accent sky mini"><h3>การเติบโตของปริมาณน้ำ</h3>
        <div class="row"><span>สะสม ${TH[0]}–${lm ? TH[lm - 1] : '–'} ${y + 543}</span><b class="num">${lm ? nf(M.sum(vol.filter(v => v !== null), v => v)) + ' ลบ.ม.' : NA()}</b></div>
        <div class="row"><span>ช่วงเดียวกันปี ${y + 542}</span><b class="num">${lm && volP.slice(0, lm).every(v => v !== null) ? nf(M.sum(volP.slice(0, lm), v => v)) + ' ลบ.ม.' : NA('ไฟล์ OM ไม่มีข้อมูลครบ')}</b></div>
        <div class="row"><span>เทียบปีก่อน</span><b class="num">${lm && volP.slice(0, lm).every(v => v !== null) ? pctTxt(M.pct(M.sum(vol.filter(v => v !== null), v => v), M.sum(volP.slice(0, lm), v => v))) : NA()}</b></div>
        <p class="note">ปริมาณน้ำรับจริงจากไฟล์ OM ไม่ใช่เอกสารบัญชี</p></div>
      <div class="card accent mini"><h3>โครงสร้างรายได้ตามเฟส</h3>
        ${Object.keys(byPhase).sort().map(k => `<div class="row"><span>${esc(k)}</span><b class="num">${MB(byPhase[k])} · ${nf(byPhase[k] / cur.net * 100, 1)}%</b></div>`).join('')}
        <p class="note">เฟส 1&2 ออกบิลรวมที่สำนักงานใหญ่ จึงแยกรายฟาร์มไม่ได้</p></div></div>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>แนวโน้มยอดเรียกเก็บรายเดือน</h2><p class="sub">ล้านบาท · สุทธิก่อน VAT · ปี ${y + 543}${st.unit ? ' · ' + esc(M.unitLabel(st.unit, ar)) : ''}</p></div></div>
        ${lineChart(ms.map(m => TH[+m.slice(5) - 1]), sets, 'ล้านบาท', v => nf(v, 1))}</section>
      <section class="card"><div class="head"><div><h2>การเติบโตตามประเภทบริการ</h2><p class="sub">สะสมปีนี้เทียบปีก่อน · ก่อนรายการหัก · กดแถวเพื่อดูเอกสาร</p></div></div>
        <div class="tbl-wrap"><table><thead><tr><th>ประเภทบริการ</th><th class="r">สะสม ${y + 543}</th><th class="r">ทั้งปี ${y + 542}</th><th class="r">เทียบ</th></tr></thead><tbody>
        ${cats.map(c => `<tr class="rowlink" ${drill(() => openTable(linesTable(M.CAT[c].label, M.selectLines(S, F({ from: y0, to })).filter(l => l.cat === c), 'สะสมปี ' + (y + 543))))} tabindex="0"><td>${esc(M.CAT[c].label)}</td><td class="r num">${B(cur.byCat[c])}</td><td class="r num">${prevY.byCat[c] ? B(prevY.byCat[c]) : '–'}</td><td class="r num">${prevY.byCat[c] ? pctTxt(M.pct(cur.byCat[c], prevY.byCat[c])) : NA('ไม่มีปีก่อน')}</td></tr>`).join('')}
        </tbody></table></div></section></div>
    <section class="card"><div class="head"><div><h2>อันดับพื้นที่ตามยอดเรียกเก็บสะสม ${y + 543}</h2><p class="sub">สุทธิก่อน VAT · กดแถบเพื่อดูเอกสาร</p></div></div>
      ${bars(units.map(u => ({ label: u.label, v: u.net, txt: MB(u.net) + ' · ' + nf(u.net / cur.net * 100, 1) + '%', cls: u.unit === 'OTHER' ? 'b3' : 'b2', drill: () => openTable(linesTable(u.label + ' · สะสมปี', M.selectLines(S, { from: y0, to, unit: u.unit }), 'ตามวันที่ออกเอกสาร')) })), umax)}</section>
    ${(() => { const si = stratInsights(); return si.length ? `<section class="card"><div class="head"><div><h2>Strategy Insights</h2><p class="sub">ปริมาณน้ำ · Pre-Treatment · คุณภาพน้ำ · งานซ่อม · โครงการ — สร้างจากกฎและตัวเลขที่ตรวจย้อนได้ (ไฟล์ OM ${esc(S.om ? S.om.source.file : '')} · ใบงานแจ้งซ่อม · ClickUp)</p></div></div><div class="grid g2">${si.map(insightHtml).join('')}</div></section>` : ''; })()}`;
  }

  /* ---------- หน้า 5: การเดินระบบ (OM) ---------- */
  function pOps() {
    const o = M.om(S); if (!o) return `<div class="state">ยังไม่มีข้อมูล OM — นำเข้าด้วย <code>python3 scripts/import_om.py om/&lt;ไฟล์&gt;.xlsx</code></div>`;
    const last = o.last('volume', 'actual', 2026), m = Math.min(last, +st.ym.slice(5, 7)), lab = TH.slice(0, last), mm = lab.map((_, i) => i + 1);
    const tv = (k, y, ph) => mm.map(i => o.total('volume', k, y, i, ph));
    const sites = o.sites.map(s => { const a = o.get('volume', 'actual', 2026, m, s.code), c = o.get('volume', 'contract', 2026, m, s.code), p = o.get('volume', 'cp_plan', 2026, m, s.code), b = o.get('volume', 'budget', 2026, m, s.code), y = o.get('volume', 'actual', 2025, m, s.code), x = o.get('volume', 'max_capacity', 2026, m, s.code);
      const ya = M.sum(mm.filter(i => i <= m), i => o.get('volume', 'actual', 2026, i, s.code) || 0), yc = M.sum(mm.filter(i => i <= m), i => o.get('volume', 'contract', 2026, i, s.code) || 0);
      return { site: s.code, phase: s.phase, a, c, p, b, y, x, rc: M.ratio(a, c), rp: M.ratio(a, p), yoy: M.pct(a, y), ya, yc, ryc: M.ratio(ya, yc) }; });
    const rr = (v, d) => v === null ? NA('N/A') : nf(v, d || 0) + '%';
    const tA = o.total('volume', 'actual', 2026, m), tC = o.total('volume', 'contract', 2026, m), tY = o.total('volume', 'actual', 2025, m), rA = o.total('revenue', 'actual', 2026, m), rY = o.total('revenue', 'actual', 2025, m), rB = o.total('revenue', 'budget', 2026, m);
    const ytdA = M.sum(mm.filter(i => i <= m), i => o.total('volume', 'actual', 2026, i) || 0), ytdY = M.sum(mm.filter(i => i <= m), i => o.total('volume', 'actual', 2025, i) || 0);
    // เทียบรายได้ OM กับ BL ตามเดือนให้บริการ (เฟส 3)
    const x3 = mm.map(i => { const ym = '2026-' + String(i).padStart(2, '0'); const bl = M.billing(M.selectLines(S, { from: ym + '-01', to: M.monthEnd(ym), basis: 'service', cat: 'svc_p3' })).net; const om3 = o.total('revenue', 'actual', 2026, i, 'Phase 3'); return { i, bl, om: om3 === null ? null : Math.round(om3 * 100) }; });
    const sc = { title: 'ปริมาณน้ำรายพื้นที่ · ' + TH[m - 1] + ' 2569', sub: 'ที่มา: ไฟล์ OM · ลบ.ม.', file: 'SAM_OM_sites', sort: 'rc', dir: 1, rows: sites, cols: [{ k: 'site', label: 'พื้นที่' }, { k: 'phase', label: 'เฟส' }, { k: 'a', label: 'รับจริง', r: 1, fmt: r => r.a === null ? NA() : nf(r.a) }, { k: 'c', label: 'ตามสัญญา (OM ระบุ)', r: 1, fmt: r => r.c === null ? NA() : nf(r.c) }, { k: 'rc', label: 'จริง/สัญญา', r: 1, fmt: r => rr(r.rc), sortv: r => r.rc === null ? 1e9 : r.rc },
      { k: 'p', label: 'แผนรับน้ำ CP', r: 1, fmt: r => r.p === null ? NA() : nf(r.p) }, { k: 'rp', label: 'จริง/แผน CP', r: 1, fmt: r => rr(r.rp), sortv: r => r.rp === null ? 1e9 : r.rp }, { k: 'b', label: 'แผนธุรกิจ', r: 1, fmt: r => r.b === null ? NA() : nf(r.b) }, { k: 'y', label: 'เดือนเดียวกันปี 2568', r: 1, fmt: r => r.y === null ? NA() : nf(r.y) }, { k: 'yoy', label: 'YoY', r: 1, fmt: r => pctTxt(r.yoy, 0), sortv: r => r.yoy === null ? 1e9 : r.yoy },
      { k: 'ryc', label: 'สะสม จริง/สัญญา', r: 1, fmt: r => rr(r.ryc), sortv: r => r.ryc === null ? 1e9 : r.ryc }] };
    return `<div class="empty note-top" style="border-style:solid">ที่มา: ไฟล์ Excel ของ OM "${esc(o.source.file)}" (นำเข้า ${thT(o.source.imported_at)} · revision ${o.source.revision}) ข้อมูลถึง ${TH[last - 1]} 2569 · ตัวเลข "ตามสัญญา" และ "Max capacity" เป็นค่าที่ OM ระบุในไฟล์ ยังไม่ได้ตรวจกับเอกสารสัญญา · ปริมาณน้ำ ยอดเรียกเก็บ และเงินรับ วิเคราะห์แยกกัน${+st.ym.slice(5, 7) > last ? ` · เดือนที่เลือกยังไม่มีข้อมูล OM จึงแสดง ${TH[last - 1]}` : ''}</div>
    <div class="grid g4">
      <div class="card accent navy"><div class="kpi" style="cursor:default"><span class="lab">ปริมาณน้ำรับจริงรวม · ${TH[m - 1]} 2569</span><span class="val num">${nf(tA)} <small>ลบ.ม.</small></span>${delta(M.pct(tA, tY), 'เทียบ ' + TH[m - 1] + ' 2568 (' + nf(tY) + ')')}<span class="full">สะสม ม.ค.–${TH[m - 1]}: ${nf(ytdA)} · ${pctTxt(M.pct(ytdA, ytdY))} เทียบปีก่อน</span></div></div>
      <div class="card accent"><div class="kpi" style="cursor:default"><span class="lab">รับจริงเทียบปริมาณตามสัญญา (OM ระบุ)</span><span class="val num">${rr(M.ratio(tA, tC))}</span><span class="full num">${nf(tA)} จาก ${nf(tC)} ลบ.ม.</span><span class="full">เฟส 1&2 ${rr(M.ratio(o.total('volume', 'actual', 2026, m, 'Phase 1&2'), o.total('volume', 'contract', 2026, m, 'Phase 1&2')))} · เฟส 3 ${rr(M.ratio(o.total('volume', 'actual', 2026, m, 'Phase 3'), o.total('volume', 'contract', 2026, m, 'Phase 3')))}</span></div></div>
      <div class="card accent sky"><div class="kpi" style="cursor:default"><span class="lab">รายได้จริงตามไฟล์ OM · ${TH[m - 1]} 2569</span><span class="val num">${nf(rA / 1e6, 2)} <small>ล้านบาท</small></span>${delta(M.pct(rA, rY), 'เทียบ ' + TH[m - 1] + ' 2568')}<span class="full">เทียบแผนธุรกิจ ${rr(M.ratio(rA, rB))} · ตัวเลขของ OM ไม่ใช่ยอด BL</span></div></div>
      <div class="card accent warn"><div class="kpi" style="cursor:default"><span class="lab">คุณภาพน้ำ · Downtime · เหตุส่งมอบขาด</span><span class="val" style="font-size:20px">${NA('ยังไม่มีข้อมูล')}</span><span class="full">รอไฟล์ผลตรวจคุณภาพน้ำ บันทึกหยุดระบบ และเหตุผลรายวันจาก OM (แม่แบบใน templates/)</span></div></div></div>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>ปริมาณน้ำรับจริงรวม ปี 2569 เทียบ 2568</h2><p class="sub">ลบ.ม./เดือน · ทุกพื้นที่ · ไฟล์ OM</p></div></div>${lineChart(lab, [{ name: 'รับจริง 2569', c: 'var(--bar1)', v: tv('actual', 2026), w: 2.8 }, { name: 'รับจริง 2568', c: 'var(--bar3)', v: tv('actual', 2025) }, { name: 'แผนรับน้ำ CP 2569', c: 'var(--blue)', v: tv('cp_plan', 2026), dash: 1 }, { name: 'แผนธุรกิจ 2569', c: 'var(--warn)', v: tv('budget', 2026), dash: 1 }], 'ลบ.ม.', v => nf(v / 1e6, 2) + 'M')}</section>
      <section class="card"><div class="head"><div><h2>เฟส 3: รับจริงเทียบปริมาณตามสัญญาที่ OM ระบุ</h2><p class="sub">ลบ.ม./เดือน · 6 พื้นที่ · ยังไม่ใช่การประเมินค่าปรับ</p></div></div>${lineChart(lab, [{ name: 'รับจริง เฟส 3', c: 'var(--bar1)', v: tv('actual', 2026, 'Phase 3'), w: 2.8 }, { name: 'ตามสัญญา (OM ระบุ)', c: 'var(--warn)', v: tv('contract', 2026, 'Phase 3'), dash: 1 }, { name: 'แผนรับน้ำ CP', c: 'var(--blue)', v: tv('cp_plan', 2026, 'Phase 3'), dash: 1 }, { name: 'รับจริง เฟส 1&2', c: 'var(--bar3)', v: tv('actual', 2026, 'Phase 1&2') }], 'ลบ.ม.', v => nf(v / 1e6, 2) + 'M')}</section></div>
    <section class="card"><div class="head"><div><h2>รายพื้นที่ · ${TH[m - 1]} 2569</h2><p class="sub">แยกตัวเลขแต่ละชนิด: รับจริง / ตามสัญญา / แผนรับน้ำของ CP / แผนธุรกิจ / กำลังการผลิตสูงสุด ไม่ใช้แทนกัน · จุดวัด: ${NA('ยังไม่ระบุในไฟล์')}</p></div></div>${tableSlot(Object.assign(sc, { size: 13 }))}</section>
    <section class="card"><div class="head"><div><h2>ตรวจเทียบ: รายได้เฟส 3 ตามไฟล์ OM กับ BL ตามเดือนให้บริการ</h2><p class="sub">BL จัดเดือนตามวันสิ้นสุดช่วงให้บริการที่อ่านจากคำอธิบาย · ใช้ดูความสอดคล้องของสองแหล่ง ไม่ใช่การปรับยอด</p></div></div>
      <div class="tbl-wrap"><table><thead><tr><th>เดือนให้บริการ</th><th class="r">รายได้เฟส 3 ตาม OM (บาท)</th><th class="r">BL เฟส 3 ก่อน VAT (บาท)</th><th class="r">ผลต่าง (บาท)</th><th class="r">ผลต่าง %</th></tr></thead><tbody>${x3.map(x => `<tr><td>${TH[x.i - 1]} 2569</td><td class="r num">${x.om === null ? NA() : B(x.om)}</td><td class="r num">${B(x.bl)}</td><td class="r num">${x.om === null ? '–' : B(x.bl - x.om)}</td><td class="r num">${x.om ? pctTxt((x.bl - x.om) / x.om * 100) : NA('N/A')}</td></tr>`).join('')}</tbody></table></div>
      <p class="note" style="margin-top:8px">รอบบิลเฟส 3 เป็นรายสัปดาห์และคร่อมเดือน จึงคาดว่ามีผลต่างระหว่างเดือนได้ · เดือนล่าสุดอาจยังออก BL ไม่ครบ</p></section>
    ${chemSection()}`;
  }
  function chemSection() {
    const asof = S.meta.asof, y0 = asof.slice(0, 4) + '-01-01', cs = chemSites(), ser = M.costMonthly(S, {}, +asof.slice(0, 4)), py = M.poSelect(S, { from: y0, to: asof, grp: 'chem' });
    const items = {}; py.forEach(l => { const k = l.pid || '(ไม่ระบุ)'; const x = items[k] = items[k] || { k, names: {}, amt: 0, n: 0 }; x.amt += l.amt; x.n++; x.names[l.name] = 1; });
    const it = Object.values(items).sort((a, b) => b.amt - a.amt), imax = Math.max(1, ...it.map(x => x.amt)), rmax = Math.max(0.0001, ...cs.rows.map(r => r.rate));
    return `<div class="section-title">ต้นทุนการผลิต: สารเคมี</div>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>PO สารเคมีรายเดือน ปี ${+asof.slice(0, 4) + 543}</h2><p class="sub">สะสม ${MB(M.sum(py, l => l.amt))} · ${nf(py.length)} บรรทัด · กดแท่งเพื่อดูรายการ · ${esc(poNote)}</p></div></div>
        ${stackChart(ser, [{ k: 'chem', label: 'สารเคมี (หมวด RM)', c: GC.chem }], s => openTable(poLineTable('PO สารเคมี · ' + thM(s.ym), M.poSelect(S, { from: s.ym + '-01', to: M.monthEnd(s.ym), grp: 'chem' }))), 'PO สารเคมีรายเดือน')}
        <div style="margin-top:12px">${bars(it.map(x => ({ label: x.k + ' ' + Object.keys(x.names)[0].slice(0, 28), v: x.amt, txt: MB(x.amt), cls: 'c', drill: () => openTable(poLineTable('PO สารเคมี ' + x.k, py.filter(l => (l.pid || '(ไม่ระบุ)') === x.k), 'สะสมปี')) })), imax)}</div></section>
      <section class="card"><div class="head"><div><h2>สารเคมีต่อปริมาณน้ำรายพื้นที่ (บาท/ลบ.ม.)</h2><p class="sub">PO สารเคมีตาม department ÷ ปริมาณน้ำรับจริงตามไฟล์ OM · ม.ค.–${cs.last ? TH[cs.last - 1] : '–'} 2569${cs.total ? ' · ทั้งบริษัท ' + nf(cs.total.rate, 3) + ' บาท/ลบ.ม.' : ''}</p></div></div>
        ${cs.rows.length ? bars(cs.rows.map(r => ({ label: r.name + ' · ' + r.site, v: r.rate, txt: nf(r.rate, 3), cls: 'c', drill: () => openTable(poLineTable('PO สารเคมี · ' + r.name, M.poSelect(S, { grp: 'chem' }).filter(l => l.dept === r.code), 'ทั้งปี')) })), rmax) : '<div class="empty">ยังไม่มีข้อมูล</div>'}
        <p class="note" style="margin-top:8px">PO สั่งซื้อเข้าสต็อกล่วงหน้าได้ ค่ารายพื้นที่จึงเป็นค่าประมาณจนกว่าจะมีข้อมูลการเบิกใช้ · PO ที่ไม่ระบุพื้นที่หรือออกที่ส่วนกลางไม่ถูกนับในรายพื้นที่</p>
        <div style="margin-top:10px">${tableSlot(Object.assign(chemSiteTable(cs), { size: 8 }))}</div></section></div>`;
  }

  /* ---------- หน้า 6: Maintenance Snapshot (ใบงานแจ้งซ่อม + PO ซ่อมบำรุง) ---------- */
  /* งานค้างตามผู้รับผิดชอบ — ชื่อมาจากช่อง "ผู้รับผิดชอบ" ในใบงาน ไม่ได้อนุมานจากข้อมูลอื่น */
  function ownerTable(sa, ytd, asof) {
    const m = {};
    const put = (r, key) => { const k = r.owner || '(ยังไม่มอบหมาย)'; const x = m[k] = m[k] || { k, open: 0, over: 0, done: 0, oldest: null, rows: [] }; x[key]++; if (key === 'open') { const d = M.woAgeDays(r, asof); if (x.oldest === null || d > x.oldest) x.oldest = d; } };
    sa.openRows.forEach(r => { put(r, 'open'); if (sa.openOver.indexOf(r) >= 0) put(r, 'over'); });
    ytd.filter(r => r.state === 'done').forEach(r => put(r, 'done'));
    Object.keys(m).forEach(k => m[k].rows = ytd.filter(r => (r.owner || '(ยังไม่มอบหมาย)') === k).concat(sa.openRows.filter(r => (r.owner || '(ยังไม่มอบหมาย)') === k && ytd.indexOf(r) < 0)));
    const rows = Object.values(m).sort((a, b) => b.open - a.open || b.done - a.done);
    if (!rows.length) return '<div class="empty">ไม่มีใบงานตามตัวกรอง</div>';
    return `<div class="tbl-wrap"><table><thead><tr><th>ผู้รับผิดชอบ</th><th class="r">งานค้าง</th><th class="r">เกิน SLA</th><th class="r">ค้างนานสุด (วัน)</th><th class="r">ปิดแล้วปีนี้</th></tr></thead><tbody>
      ${rows.map(x => `<tr class="rowlink" ${drill(() => openTable(woTable('ใบงานของ ' + x.k, x.rows, 'ปี 2569 และงานค้างทั้งหมด')))} tabindex="0"><td>${x.k === '(ยังไม่มอบหมาย)' ? NA('ยังไม่มอบหมาย') : esc(x.k)}</td><td class="r num">${x.open ? nf(x.open) : '–'}</td><td class="r num">${x.over ? nf(x.over) : '–'}</td><td class="r num">${x.oldest === null ? '–' : nf(x.oldest)}</td><td class="r num">${x.done ? nf(x.done) : '–'}</td></tr>`).join('')}
      </tbody></table></div>`;
  }
  function pMaint() {
    const asof = S.meta.asof, y0 = asof.slice(0, 4) + '-01-01', cm = M.compareMonth(S, st.ym, F()), to = selTo(), u = st.unit, mt = S.maint;
    const pm = M.poSelect(S, { from: cm.from, to: cm.to, unit: u }), py = M.poSelect(S, { from: y0, to, unit: u }), gm = M.costByGroup(pm), gy = M.costByGroup(py);
    const ppm = cm.prev ? M.costByGroup(M.poSelect(S, { from: cm.pfrom, to: cm.pto, unit: u })) : null;
    const cser = M.costMonthly(S, { unit: u }, +asof.slice(0, 4)), mkeys = [{ k: 'maint', label: 'ซ่อมบำรุง-เครื่องจักรและอะไหล่ (5131xxx · 5111001 · SU)', c: GC.maint }, { k: 'capex', label: 'สินทรัพย์ (1701xxx)', c: GC.capex }, { k: 'facility', label: 'ซ่อมอาคาร/สำนักงาน/ยานพาหนะ (5308xxx)', c: GC.facility }];
    const maintLines = py.filter(l => ['maint', 'capex', 'facility'].indexOf(l.grp) >= 0);
    const banner = `<div class="empty note-top" style="border-style:solid">ค่าซ่อมบำรุงใช้<b>มูลค่าใบสั่งซื้อ PO</b> จาก TRCLOUD (ก่อน VAT ตามวันที่ออก PO ไม่รวม PO ยกเลิก) จัดกลุ่มตามรหัสบัญชี — เป็นมูลค่าสั่งซื้อ ไม่ใช่ค่าใช้จ่ายที่รับรู้ตามงวด · ใบงานแจ้งซ่อมมาจากไฟล์ ${mt ? `"${esc(mt.source.file)}" (นำเข้า ${thT(mt.source.imported_at)} · แจ้งซ่อม ${thDs(mt.source.reported_from)} – ${thDs(mt.source.reported_to)})` : NA('ยังไม่ได้นำเข้า')} · ใบงานกับ PO ไม่มีเลขอ้างอิงถึงกัน${u ? ' · ตัวกรองพื้นที่ไม่แสดงใบงานที่ระบุพื้นที่ไม่ได้' : ''}</div>`;
    const costKpi = `<button class="card accent warn kpi" ${drill(() => openTable(poLineTable('PO ซ่อมบำรุงและสินทรัพย์ · ' + thM(st.ym), pm.filter(l => ['maint', 'capex', 'facility'].indexOf(l.grp) >= 0))))}><span class="lab">PO ซ่อมบำรุง-เครื่องจักรและอะไหล่ · ${thM(st.ym)}</span><span class="val num">${MBv(gm.maint || 0)[0]} <small>${MBv(gm.maint || 0)[1]}</small></span>${ppm ? delta(M.pct(gm.maint || 0, ppm.maint || 0), cm.prev ? 'เทียบ ' + thDs(cm.pfrom) + '–' + thDs(cm.pto) : '') : ''}<span class="full num">สะสมปี ${MB(gy.maint || 0)} · สินทรัพย์ ${MB(gy.capex || 0)} · ซ่อมอาคาร/สำนักงาน ${MB(gy.facility || 0)}</span><span class="more">ดูรายการ PO →</span></button>`;
    if (!mt) return banner + `<div class="grid g4">${costKpi}</div><section class="card"><div class="head"><div><h2>PO ซ่อมบำรุงรายเดือน</h2></div></div>${stackChart(cser, mkeys, s => openTable(poLineTable('PO ซ่อมบำรุง · ' + thM(s.ym), M.poSelect(S, { from: s.ym + '-01', to: M.monthEnd(s.ym), unit: u, grp: ['maint', 'capex', 'facility'] }))), 'PO ซ่อมบำรุงรายเดือน')}</section><div class="state">ยังไม่มีใบงานแจ้งซ่อม — นำเข้าด้วย <code>python3 scripts/import_maintenance.py om/&lt;ไฟล์&gt;.xlsx</code></div>`;
    const all = M.woSelect(S, { unit: u }), mon = M.woSelect(S, { from: cm.from, to: cm.to, unit: u }), prv = cm.prev ? M.woSelect(S, { from: cm.pfrom, to: cm.pto, unit: u }) : null, ytd = M.woSelect(S, { from: y0, to, unit: u });
    const sm = M.woStats(mon, asof), sa = M.woStats(all, asof), sy = M.woStats(ytd, asof);
    const oldest = sa.openRows.slice().sort((a, b) => a.reported < b.reported ? -1 : 1)[0];
    // แนวโน้มใบงานรายเดือน ปีปัจจุบัน
    const ms = M.months(S), lab = ms.map(x => TH[+x.slice(5) - 1]), opened = ms.map(x => all.filter(r => r.reported.slice(0, 7) === x).length), closed = ms.map(x => all.filter(r => r.done_at && r.done_at.slice(0, 7) === x).length);
    const backlog = ms.map(x => { const e = M.monthEnd(x) > asof ? asof : M.monthEnd(x); return all.filter(r => r.state !== 'rejected' && r.reported.slice(0, 10) <= e && !(r.done_at && r.done_at.slice(0, 10) <= e)).length; });
    const base = ytd.filter(r => r.state !== 'rejected');
    const cnt = (key, n) => { const c = M.countBy(base, key).slice(0, n || 8), mx = Math.max(1, ...c.map(x => x.n)); return c.length ? bars(c.map(x => ({ label: x.k, v: x.n, txt: nf(x.n), drill: () => openTable(woTable(x.k, base.filter(r => key(r) === x.k), 'ปี 2569')) })), mx) : '<div class="empty">ไม่มีใบงาน</div>'; };
    // เครื่องจักรที่แจ้งซ่อมซ้ำ (ทั้งไฟล์)
    const rep = M.countBy(all.filter(r => r.qr && r.state !== 'rejected'), r => r.qr).filter(x => x.n >= 3).map(x => { const rs = all.filter(r => r.qr === x.k); const l = rs.slice().sort((a, b) => a.reported < b.reported ? 1 : -1)[0]; return { qr: x.k, n: x.n, machine: l.machine, mtype: l.mtype, site: siteName(l), last: l.reported.slice(0, 10), open: rs.filter(r => r.state === 'open').length, rows: rs }; });
    // รายพื้นที่: ใบงาน + PO
    const ar = areas(), sites = S.areas.filter(a => a.om_site && (!u || M.deptUnit(a.code, ar) === u)).map(a => { const w = ytd.filter(r => r.site === a.om_site), pl = py.filter(l => l.dept === a.code), g = M.costByGroup(pl);
      return { name: a.name, site: a.om_site, phase: a.phase, wo: w.filter(r => r.state !== 'rejected').length, open: sa.openRows.filter(r => r.site === a.om_site).length, maint: g.maint || 0, capex: g.capex || 0, chem: g.chem || 0, rows: w, lines: pl }; });
    const nosite = ytd.filter(r => !r.site && r.state !== 'rejected').length, other = py.filter(l => !(ar[l.dept] || {}).om_site && ['maint', 'capex', 'facility'].indexOf(l.grp) >= 0);
    const accs = {}; maintLines.forEach(l => { const k = l.acc || (l.pcat ? 'หมวด ' + l.pcat : l.pid); const x = accs[k] = accs[k] || { k, amt: 0, n: 0 }; x.amt += l.amt; x.n++; });
    const acc = Object.values(accs).sort((a, b) => b.amt - a.amt), amax = Math.max(1, ...acc.map(x => x.amt));
    const mx = M.woMatches(S, ytd), mi = maintInsights();
    return banner + `<div class="grid g4">
      <button class="card accent navy kpi" ${drill(() => openTable(woTable('ใบงานแจ้งซ่อม · ' + thM(st.ym), mon, 'ตามวันที่แจ้ง')))}><span class="lab">ใบงานแจ้งซ่อม · ${thM(st.ym)}</span><span class="val num">${nf(mon.length)} <small>ใบงาน</small></span>${prv ? delta(M.pct(mon.length, prv.length), 'เทียบ ' + thDs(cm.pfrom) + '–' + thDs(cm.pto) + ' (' + nf(prv.length) + ')') : ''}<span class="full">ปิดแล้ว ${nf(sm.done)} · ค้าง ${nf(sm.open)} · ถูกปฏิเสธ ${nf(sm.rejected)} · ด่วนมาก ${nf(sm.urgent)}</span><span class="more">ดูใบงาน →</span></button>
      <button class="card accent warn kpi" ${drill(() => openTable(woTable('ใบงานที่ยังค้าง', sa.openRows, 'ณ ' + thD(asof))))}><span class="lab">ใบงานค้าง · ณ ${thDs(asof)}</span><span class="val num">${nf(sa.open)} <small>ใบงาน</small></span><span class="full">เกิน SLA แล้ว ${nf(sa.openOver.length)} ใบงาน</span><span class="full">${oldest ? 'ค้างนานสุด ' + nf(M.woAgeDays(oldest, asof)) + ' วัน (แจ้ง ' + thDs(oldest.reported.slice(0, 10)) + ')' : 'ไม่มีใบงานค้าง'}</span><span class="more">ดูใบงานค้าง →</span></button>
      <button class="card accent kpi" ${drill(() => openTable(woTable('ใบงานปี 2569 ที่ปิดแล้วและมี SLA', ytd.filter(r => r.state === 'done' && r.sla_h), 'เทียบเวลาแจ้ง→ซ่อมเสร็จกับ SLA ในใบงาน')))}><span class="lab">ปิดงานทัน SLA · ปี 2569</span><span class="val num">${sy.slaPct !== null ? nf(sy.slaPct, 0) + '<small>%</small>' : NA('N/A')}</span><span class="full">${nf(sy.slaOk)} จาก ${nf(sy.slaN)} ใบงานที่มี SLA · ไม่ระบุ SLA ${nf(sy.noSla)}</span><span class="full">ค่ากลาง: มอบหมาย ${sy.medAssignH !== null ? nf(sy.medAssignH, 1) + ' ชม.' : '–'} · ซ่อมเสร็จ ${sy.medDoneD !== null ? nf(sy.medDoneD, 1) + ' วัน' : '–'}</span><span class="more">ดูใบงาน →</span></button>
      ${costKpi}</div>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>PO ซ่อมบำรุงและสินทรัพย์รายเดือน</h2><p class="sub">มูลค่า PO ก่อน VAT ตามวันที่ออก PO · กดแท่งเพื่อดูรายการ${u ? ' · ' + esc(M.unitLabel(u, ar)) : ''}</p></div></div>
        ${stackChart(cser, mkeys, s => openTable(poLineTable('PO ซ่อมบำรุงและสินทรัพย์ · ' + thM(s.ym), M.poSelect(S, { from: s.ym + '-01', to: M.monthEnd(s.ym), unit: u, grp: ['maint', 'capex', 'facility'] }))), 'PO ซ่อมบำรุงรายเดือน')}</section>
      <section class="card"><div class="head"><div><h2>ใบงานแจ้งซ่อมรายเดือน ปี ${+asof.slice(0, 4) + 543}</h2><p class="sub">แจ้งใหม่ (ตามวันที่แจ้ง) · ปิดงาน (ตามวันที่ซ่อมเสร็จ) · ค้างสิ้นเดือน · ไม่นับใบงานที่ถูกปฏิเสธในยอดค้าง</p></div></div>
        ${lineChart(lab, [{ name: 'แจ้งใหม่', c: 'var(--bar1)', v: opened, w: 2.6 }, { name: 'ปิดงาน', c: 'var(--chem)', v: closed }, { name: 'ค้าง ณ สิ้นเดือน', c: 'var(--warn)', v: backlog, dash: 1 }], 'ใบงาน', v => nf(v))}</section></div>
    <div class="grid g3">
      <section class="card"><div class="head"><div><h2>ประเภทเครื่องจักรที่แจ้งซ่อม</h2><p class="sub">ปี 2569 · ไม่นับที่ถูกปฏิเสธ (${nf(base.length)} ใบงาน)</p></div></div>${cnt(r => r.mtype)}</section>
      <section class="card"><div class="head"><div><h2>อาการเสีย</h2><p class="sub">ตามรหัสอาการเสียในใบงาน</p></div></div>${cnt(r => r.fdesc ? r.fcode + ' ' + r.fdesc : '')}</section>
      <section class="card"><div class="head"><div><h2>วิธีซ่อม</h2><p class="sub">ตามรหัสอาการซ่อมในใบงาน</p></div></div>${cnt(r => r.rdesc ? r.rcode + ' ' + r.rdesc : '')}</section></div>
    <div class="grid g2">
      <section class="card"><div class="head"><div><h2>รายพื้นที่: ใบงานและ PO ปี 2569</h2><p class="sub">ใบงานจับพื้นที่จากรหัส QR/ชื่อโครงการในคำอธิบาย · PO ตาม department · ใบงานระบุพื้นที่ไม่ได้ ${nf(nosite)} รายการ · PO ซ่อมบำรุงที่ออกในหน่วยงานส่วนกลาง ${MB(M.sum(other, l => l.amt))}</p></div></div>
        <div class="tbl-wrap"><table><thead><tr><th>พื้นที่</th><th>เฟส</th><th class="r">ใบงาน</th><th class="r">ค้าง</th><th class="r">PO ซ่อมบำรุง</th><th class="r">PO สินทรัพย์</th><th class="r">PO สารเคมี</th></tr></thead><tbody>${sites.sort((a, b) => (b.maint + b.capex) - (a.maint + a.capex)).map(r => `<tr class="rowlink" ${drill(() => openTable(poLineTable('PO · ' + r.name, r.lines, 'ปี 2569')))} tabindex="0"><td>${esc(r.name)} <span class="note">${esc(r.site)}</span></td><td>${esc((r.phase || '').replace('Phase ', 'เฟส '))}</td><td class="r num">${nf(r.wo)}</td><td class="r num">${r.open ? nf(r.open) : '–'}</td><td class="r num">${B(r.maint)}</td><td class="r num">${B(r.capex)}</td><td class="r num">${B(r.chem)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card"><div class="head"><div><h2>PO ซ่อมบำรุงตามรหัสบัญชี</h2><p class="sub">ปี 2569 · รวม ${MB(M.sum(maintLines, l => l.amt))} · ${nf(maintLines.length)} บรรทัด</p></div></div>${bars(acc.map(x => ({ label: x.k.indexOf('หมวด') === 0 ? x.k + ' (อะไหล่/วัสดุ)' : accName(x.k), v: x.amt, txt: MB(x.amt), drill: () => openTable(poLineTable(x.k, maintLines.filter(l => (l.acc || (l.pcat ? 'หมวด ' + l.pcat : l.pid)) === x.k), 'ปี 2569')) })), amax)}</section></div>
    <section class="card"><div class="head"><div><h2>Maintenance Insights</h2><p class="sub">สร้างจากกฎและตัวเลขที่ตรวจย้อนได้ · ใบงานจากไฟล์แจ้งซ่อม · ค่าใช้จ่ายจาก PO</p></div></div><div class="grid g2">${mi.map(insightHtml).join('')}</div></section>
    <section class="card"><div class="head"><div><h2>เครื่องจักรที่แจ้งซ่อมซ้ำ (≥ 3 ใบงาน)</h2><p class="sub">นับตามรหัส QR ทุกช่วงในไฟล์ (${thDs(mt.source.reported_from)} – ${thDs(mt.source.reported_to)}) · ไม่นับใบงานที่ถูกปฏิเสธ</p></div></div>${rep.length ? tableSlot({ title: '', file: 'SAM_repeat_machines', sort: 'n', dir: -1, size: 8, rows: rep,
      cols: [{ k: 'qr', label: 'QR Code' }, { k: 'machine', label: 'เครื่องจักร' }, { k: 'mtype', label: 'ประเภท' }, { k: 'site', label: 'พื้นที่' }, { k: 'n', label: 'ใบงาน', r: 1 }, { k: 'open', label: 'ค้าง', r: 1 }, { k: 'last', label: 'แจ้งล่าสุด', fmt: r => thDs(r.last) }, { k: 'x', label: '', fmt: r => `<button class="link" ${drill(() => openTable(woTable('ใบงานของ ' + r.qr, r.rows)))}>ดูใบงาน</button>`, csv: () => '' }] }) : '<div class="empty">ไม่มีเครื่องที่แจ้งซ่อมซ้ำ</div>'}</section>
    <section class="card"><div class="head"><div><h2>งานค้างตามผู้รับผิดชอบ</h2><p class="sub">ชื่อผู้รับผิดชอบตามที่บันทึกในใบงาน · ณ ${thD(asof)} · เรียงตามจำนวนงานค้าง · กดแถวเพื่อดูใบงานของผู้รับผิดชอบนั้น</p></div></div>${ownerTable(sa, ytd, asof)}</section>
    <section class="card"><div class="head"><div><h2>ใบงานที่ยังค้าง</h2><p class="sub">ณ ${thD(asof)} · เรียงจากค้างนานสุด · SLA อ่านจากระดับความด่วนในใบงาน</p></div></div>${tableSlot(Object.assign(woTable('', sa.openRows), { sort: 'age', dir: -1, size: 10 }))}</section>
    <section class="card"><div class="head"><div><h2>ใบงาน ↔ PO: จับคู่ที่เป็นไปได้ <span class="tag wait">รอยืนยัน</span></h2><p class="sub">${nf(mx.length)} ใบงานปี 2569 มี PO ที่อาจเกี่ยวข้อง — ใช้เป็นจุดเริ่มตรวจสอบเท่านั้น จนกว่าจะเพิ่มเลขที่ PR/PO ในใบงาน</p></div></div>${tableSlot(Object.assign(matchTable(mx), { size: 10 }))}</section>
    <section class="card"><div class="head"><div><h2>รายการ PO ซ่อมบำรุงและสินทรัพย์</h2><p class="sub">ปี 2569 ถึง ${thDs(to)}${u ? ' · ' + esc(M.unitLabel(u, ar)) : ''}</p></div></div>${tableSlot(Object.assign(poLineTable('', maintLines), { size: 12 }))}</section>`;
  }

  /* ---------- หน้า 7: สถานะข้อมูล ---------- */
  function pData() {
    const m = S.meta, bad = m.checks.filter(c => !c.ok), o = S.om, ar = S.areas.filter(a => a.kind === 'site' || S.bl_lines.some(l => l.dept === a.code));
    const defs = [['ยอดเรียกเก็บสุทธิก่อน VAT', 'ผลรวม before_vat ของทุกบรรทัด BL (รายงาน B3) ตามวันที่ออกเอกสาร รวมรายการหักที่ติดลบ · ไม่บวก IV'], ['ค่าบริการก่อนรายการหัก', 'ผลรวมบรรทัด BL ทุกหมวดที่ไม่ใช่รายการหัก'], ['รายการหัก', 'บรรทัดที่ชื่อระบุ Pre-Treatment และยอดติดลบ (รหัส 5111002 / 5131000)'],
      ['BL ที่ยังชำระไม่ครบ', 'BL ปี 2569 สถานะ Debtor · คงเหลือ = grand_total − payment (รวม VAT) · BL สถานะ Partial ที่คงเหลือ = 3% ของยอดก่อน VAT จัดเป็นส่วนต่าง WHT ไม่นับเป็นค้างชำระ'], ['IV ค้างรับ', 'รายการจาก get_receivable_due (amount = คงค้างหลังหัก WHT) แสดงแยก สถานะ "รอตรวจสอบการตัดชำระ"'],
      ['อายุหนี้', 'วันที่อ้างอิง − วันครบกำหนด: ยังไม่ครบ / วันนี้ / 1–30 / 31–60 / 61–90 / >90 วัน'], ['เจ้าหนี้ครบกำหนด', 'get_payable_due (amount = คงค้างหลังหัก WHT) จัดกลุ่มตามวันครบกำหนดเทียบวันที่อ้างอิง · เอกสารลงวันที่อนาคตแยกออก · AP/EXP ไม่นับซ้ำด้วยประเภท+เลขที่'],
      ['ภาระ PO', 'PO อนุมัติแล้ว สถานะ New/Partial และ backlog_ap > 0 (ก่อน VAT) — แยกจากเจ้าหนี้'], ['เทียบเดือน', 'เดือนเต็มเทียบเดือนเต็ม · เดือนปัจจุบันเทียบช่วงวันเท่ากันของเดือนก่อน · ฐานเป็นศูนย์หรือไม่มีข้อมูลแสดง N/A'], ['การปัดเศษ', 'คำนวณด้วย Decimal ปัดครึ่งขึ้นเป็นสตางค์ต่อบรรทัด แล้วรวมเป็นจำนวนเต็ม'],
      ['ต้นทุนจาก PO', 'บรรทัด PO (รายงาน PO3) ไม่รวม PO ยกเลิก · มูลค่าก่อน VAT ตามวันที่ออก PO — เป็นมูลค่าสั่งซื้อ ไม่ใช่ค่าใช้จ่ายที่รับรู้ตามงวดบัญชี'],
      ['กลุ่มต้นทุน', 'สารเคมี = หมวดสินค้า RM (บัญชี 5101004) · ซ่อมบำรุง = 5131xxx, 5111001 และหมวดสินค้า SU · สินทรัพย์ = 1701xxx · บริการ/ตรวจวิเคราะห์ = 5111000, 5111002, 5141000, 5306002 · ซ่อมอาคาร/สำนักงาน/ยานพาหนะ = 5308xxx · อื่น ๆ = ที่เหลือ'],
      ['สารเคมีต่อปริมาณน้ำ', 'PO สารเคมีสะสม ÷ ปริมาณน้ำรับจริงตามไฟล์ OM ในเดือนเดียวกัน (ม.ค. ถึงเดือนล่าสุดของไฟล์ OM) · รายพื้นที่ใช้ department ของ PO จับกับรหัสพื้นที่ OM'],
      ['ใบงานค้าง / SLA', 'ค้าง = สถานะที่ไม่ใช่ ปิดงาน / ซ่อมแล้ว รอประเมิน / ถูกปฏิเสธ · ทัน SLA = เวลาแจ้ง→ซ่อมเสร็จ ≤ SLA ที่ระบุในระดับความด่วน · ระดับที่ไม่ระบุ SLA ไม่นับ'],
      ['เครื่องจักรเสียซ้ำ', 'รหัส QR เดียวกันมีใบงาน (ไม่นับที่ถูกปฏิเสธ) ตั้งแต่ 3 ใบขึ้นไปในไฟล์ — เป็นเกณฑ์แสดงผล ไม่ใช่มาตรฐานของบริษัท'],
      ['จับคู่ใบงาน ↔ PO', 'พื้นที่เดียวกัน + PO ออกภายใน 7 วันก่อนถึง 60 วันหลังวันแจ้ง + มีคำสำคัญอุปกรณ์ร่วมกัน (วาล์ว ปั๊ม ท่อ ไดอะแฟรม ฯลฯ) · สถานะ "รอยืนยัน" เสมอ']];
    return `<div class="grid g3">
      <div class="card accent navy mini"><h3>แหล่งข้อมูลและช่วงที่ดึง</h3><div class="row"><span>โหมด</span><b>Snapshot (ไม่ได้เชื่อมต่อสด)</b></div><div class="row"><span>แหล่ง</span><b style="white-space:normal;text-align:right">${esc(m.source)}</b></div><div class="row"><span>ดึงข้อมูล</span><b>${thT(m.fetched_from)} – ${m.fetched_to.slice(11, 16)} น.</b></div><div class="row"><span>ช่วงวันที่เอกสาร</span><b>${thDs(m.period_from)} – ${thDs(m.period_to)}</b></div><div class="row"><span>วันที่อ้างอิง (อายุหนี้)</span><b>${thD(m.asof)}</b></div></div>
      <div class="card accent ${bad.length ? 'warn' : ''} mini"><h3>ผลการตรวจและกระทบยอด</h3><div class="row"><span>ผ่าน</span><b class="num">${nf(m.checks.length - bad.length)} จาก ${nf(m.checks.length)} ข้อ</b></div>${bad.map(c => `<div class="row"><span>${esc(c.name)}</span><b style="white-space:normal;text-align:right;color:var(--warn)">${esc(c.detail)}</b></div>`).join('')}</div>
      <div class="card accent mini"><h3>ไฟล์ OM</h3>${o ? `<div class="row"><span>ไฟล์</span><b style="white-space:normal;text-align:right">${esc(o.source.file)}</b></div><div class="row"><span>นำเข้า</span><b>${thT(o.source.imported_at)} · rev ${o.source.revision}</b></div><div class="row"><span>จำนวนค่า / ตาราง</span><b class="num">${nf(o.series.length)} / ${nf(o.blocks.length)}</b></div><div class="row"><span>ข้อมูลถึง</span><b>${TH[M.om(S).last('volume', 'actual', 2026) - 1]} 2569</b></div><div class="row"><span>sha256</span><b>${esc(o.source.sha256.slice(0, 16))}…</b></div>` : NA()}</div>
      <div class="card accent sky mini"><h3>ไฟล์ใบงานแจ้งซ่อม</h3>${S.maint ? `<div class="row"><span>ไฟล์</span><b style="white-space:normal;text-align:right">${esc(S.maint.source.file)}</b></div><div class="row"><span>นำเข้า</span><b>${thT(S.maint.source.imported_at)}</b></div><div class="row"><span>ใบงาน</span><b class="num">${nf(S.maint.source.rows)} รายการ · ระบุพื้นที่ได้ ${nf(S.maint.rows.filter(r => r.site).length)}</b></div><div class="row"><span>วันที่แจ้ง</span><b>${thDs(S.maint.source.reported_from)} – ${thDs(S.maint.source.reported_to)}</b></div><div class="row"><span>sha256</span><b>${esc(S.maint.source.sha256.slice(0, 16))}…</b></div><div class="row"><span>ระบุผู้รับผิดชอบ</span><b class="num">${nf(S.maint.rows.filter(r => r.owner).length)} จาก ${nf(S.maint.rows.length)} ใบงาน</b></div><p class="note">ไม่มีคอลัมน์ค่าใช้จ่าย · มีชื่อผู้แจ้งซ่อมและผู้รับผิดชอบ (ข้อมูลส่วนบุคคล เปิดได้เฉพาะผู้มีสิทธิ์) · ช่องวันที่คาดว่าจะเสร็จกรอกเพียง ${nf(S.maint.rows.filter(r => r.due).length)} ใบงาน จึงยังวัดการส่งมอบตามกำหนดไม่ได้</p>` : NA()}</div></div>
    <section class="card"><div class="head"><div><h2>ชุดข้อมูล</h2><p class="sub">จำนวนแถว/เอกสาร วันที่เอกสารล่าสุด และความครบถ้วนของแต่ละชุด</p></div></div><div class="tbl-wrap"><table><thead><tr><th>ชุดข้อมูล</th><th>เครื่องมือ (อ่านอย่างเดียว)</th><th class="r">คำขอ</th><th class="r">แถว</th><th class="r">เอกสาร</th><th>เอกสารล่าสุด</th><th>ดึงเมื่อ</th><th>ครบถ้วน</th><th>หมายเหตุ</th></tr></thead><tbody>
      ${m.datasets.map(d => `<tr><td>${esc(d.label)}</td><td>${esc(d.tools.join(', '))}</td><td class="r num">${d.calls}</td><td class="r num">${nf(d.rows)}</td><td class="r num">${d.docs == null ? '–' : nf(d.docs)}</td><td>${d.last_doc_date ? thDs(d.last_doc_date) : '–'}</td><td>${d.fetched_at ? d.fetched_at.slice(11, 16) + ' น.' : '–'}</td><td>${d.complete ? 'ครบ' : '<span class="tag wait">ตรวจสอบ</span>'}</td><td>${esc(d.note)}</td></tr>`).join('')}</tbody></table></div></section>
    <section class="card"><div class="head"><div><h2>ผลการตรวจทั้งหมด</h2></div></div><div class="tbl-wrap"><table><thead><tr><th>การตรวจ</th><th>ผล</th><th>รายละเอียด</th></tr></thead><tbody>${m.checks.map(c => `<tr><td>${esc(c.name)}</td><td>${c.ok ? 'ผ่าน' : '<span class="tag wait">ต้องตรวจสอบ</span>'}</td><td>${esc(c.detail)}</td></tr>`).join('')}</tbody></table></div></section>
    <div class="grid g2"><section class="card"><div class="head"><div><h2>ข้อมูลที่ขาดและข้อจำกัดสิทธิ์</h2></div></div><div class="tbl-wrap"><table><tbody>${m.limits.map(l => `<tr><td style="white-space:nowrap"><b style="font-weight:600;color:var(--navy)">${esc(l.topic)}</b></td><td>${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div></section>
      <section class="card"><div class="head"><div><h2>Mapping พื้นที่</h2><p class="sub">department (TRCLOUD) ↔ รหัสพื้นที่ในไฟล์ OM · อนุมานจากชื่อ รอ OM ยืนยัน</p></div></div><div class="tbl-wrap"><table><thead><tr><th>รหัส</th><th>ชื่อใน TRCLOUD</th><th>ประเภท</th><th>รหัส OM</th><th>เฟส</th><th>สถานะ</th></tr></thead><tbody>${ar.map(a => `<tr><td>${esc(a.code)}</td><td>${esc(a.name)}</td><td>${a.kind === 'site' ? 'พื้นที่ปฏิบัติการ' : 'ส่วนงานบริหาร'}</td><td>${a.om_site ? esc(a.om_site) : a.kind === 'site' ? '<span class="tag wait">map ไม่ได้</span>' : '–'}</td><td>${esc(a.phase || '–')}</td><td>${a.kind !== 'site' ? '–' : a.confirmed ? 'ยืนยันแล้ว' : '<span class="tag wait">รอยืนยัน</span>'}</td></tr>`).join('')}</tbody></table></div></section></div>
    <section class="card"><div class="head"><div><h2>นิยามและสูตร KPI</h2></div></div><div class="tbl-wrap"><table><tbody>${defs.map(d => `<tr><td style="white-space:nowrap"><b style="font-weight:600;color:var(--navy)">${d[0]}</b></td><td>${d[1]}</td></tr>`).join('')}</tbody></table></div></section>`;
  }

  /* ---------- หน้าที่มีหน้าย่อย: การขาย · การเงิน · ปฏิบัติการ ---------- */
  const pSales = () => segTabs('sales') + ({ billing: pBilling, crm: pCRM }[subOf('sales')])();
  const pFin = () => segTabs('fin') + ({ sum: finSummary, pl: () => FIN() ? finPnl() : pPL(), ytd: finYtd, cmp: finCompare, recv: pRecv, pay: pPay }[subOf('fin')])();
  const pOpsGrp = () => segTabs('ops') + ({ prod: pOps, maint: pMaint }[subOf('ops')])();
  const pProjGrp = () => (S.projects ? segTabs('proj') : '') + pProj();

  /* ---------- โครงหน้า ---------- */
  function header() {
    const m = S.meta, ms = M.months(S), lastBl = S.bl_lines.reduce((a, l) => l.date > a ? l.date : a, '');
    const asofTxt = thD(m.asof), cmp = M.compareMonth(S, st.ym, F());
    /* หน้าโครงการใช้ข้อมูล ClickUp ซึ่งไม่มีงวดบัญชีและไม่ผูกกับพื้นที่ OM — ปิดตัวกรองเดือน/พื้นที่ไว้
       แล้วบอกตรง ๆ ว่าใช้ตัวกรองของหน้านั้นเอง เพื่อไม่ให้เข้าใจว่ากรองแล้วทั้งที่ตัวเลขไม่เปลี่ยน */
    const finLedger = st.page === 'fin' && ['sum', 'pl', 'ytd', 'cmp'].indexOf(subOf('fin')) >= 0 && FIN();
    if (finLedger) {
      $('#filters').innerHTML = `<div class="hint" style="flex:1 1 auto">หน้านี้ใช้<b>งวดบัญชีจาก Ledger</b> ของ TRCLOUD (ม.ค.–${thM(FIN().last)}) และมีตัวเลือกเดือนของตัวเอง — ตัวกรองเดือน/พื้นที่ของเอกสาร BL ไม่ใช้กับหน้านี้ (Ledger ไม่แยกพื้นที่)</div>
        <button class="btn primary no-print" id="f-p">พิมพ์ / บันทึก PDF</button>`;
      $('#f-p').onclick = () => window.print();
    } else if (st.page === 'proj') {
      const p = S.projects;
      $('#filters').innerHTML = `<div class="hint" style="flex:1 1 auto">ตัวกรอง<b> ปี / เดือน / พื้นที่</b> ใช้กับเอกสารบัญชี TRCLOUD จึงปิดไว้ในหน้านี้ — งานและโครงการมาจาก ClickUp ที่ไม่มีงวดบัญชีและไม่ผูกกับรหัสพื้นที่ OM · ใช้ตัวกรองของหน้านี้ (ค้นหา แผนงาน ประเภท สถานะ ผู้รับผิดชอบ สถานะข้อมูล) ด้านล่าง${p ? ' · ข้อมูล ClickUp ดึงเมื่อ ' + thT(p.meta.fetched_to) + ' (คนละเวลากับข้อมูลบัญชี)' : ''}</div>
        <button class="btn primary no-print" id="f-p">พิมพ์ / บันทึก PDF</button>`;
      $('#f-p').onclick = () => window.print();
    } else
    $('#filters').innerHTML = `<label>ปี<select id="f-y" aria-label="ปี"><option>${+m.asof.slice(0, 4) + 543}</option></select></label>
      <label>เดือน<select id="f-m">${ms.map(x => `<option value="${x}" ${x === st.ym ? 'selected' : ''}>${TH[+x.slice(5) - 1]}${x === m.asof.slice(0, 7) ? ' (บางเดือน)' : ''}</option>`).join('')}</select></label>
      <label class="grow">พื้นที่<select id="f-u"><option value="">ทุกพื้นที่</option>${M.unitOptions(S).map(u => `<option value="${u[0]}" ${u[0] === st.unit ? 'selected' : ''}>${esc(u[1])}</option>`).join('')}</select></label>
      <button class="btn no-print" id="f-r" ${st.unit || st.ym !== m.asof.slice(0, 7) ? '' : 'disabled'}>ล้างตัวกรอง</button>
      <button class="btn primary no-print" id="f-p">พิมพ์ / บันทึก PDF</button>
      <div class="hint">ช่วงที่เลือก ${thDs(cmp.from)} – ${thDs(cmp.to)}${cmp.partial ? ' (ข้อมูลบางเดือน)' : ''} · ${cmp.prev ? 'เทียบกับ ' + thDs(cmp.pfrom) + ' – ' + thDs(cmp.pto) + (cmp.partial ? ' (ช่วงวันเท่ากันของเดือนก่อน)' : '') : 'ไม่มีเดือนก่อนในชุดข้อมูล'} · พื้นที่: ${esc(st.unit ? M.unitLabel(st.unit, areas()) : 'ทุกพื้นที่')} · วันที่อ้างอิงลูกหนี้/เจ้าหนี้ ${asofTxt}</div>`;
    if ($('#f-m')) {
      $('#f-m').onchange = e => { st.ym = e.target.value; render(false); }; $('#f-u').onchange = e => { st.unit = e.target.value; render(false); }; $('#f-p').onclick = () => window.print();
      $('#f-r').onclick = () => { st.unit = ''; st.ym = m.asof.slice(0, 7); render(false); };
    }
    const pg = (PAGES.filter(p => p[0] === st.page)[0] || PAGES[0])[1], sb = subOf(st.page);
    const sbLabel = sb ? (SUBS[st.page].filter(x => x[0] === sb)[0] || [])[1] : '', key = sb ? st.page + '/' + sb : st.page;
    $('#ptitle').textContent = pg + (sbLabel ? ' · ' + sbLabel : '') + (['exec', 'sales/billing', 'ops/maint'].indexOf(key) >= 0 || (key === 'fin/pl' && !FIN()) ? ' · ' + thM(st.ym) : '');
    $('#psub').textContent = 'SAM WATER SUPPLY · ' + ({
      'exec': 'สรุปสำหรับผู้บริหาร · อ่านได้ในหนึ่งนาที',
      'sales/billing': 'ยอดเรียกเก็บตามเอกสาร BL ใน TRCLOUD',
      'sales/crm': 'ลูกค้าใหม่และโอกาสขาย — ยังไม่มีแหล่งข้อมูล',
      'fin/sum': 'สรุปผลประกอบการสำหรับผู้บริหาร · TRCLOUD (Ledger) ตามงวดบัญชี',
      'fin/pl': 'งบกำไรขาดทุนเพื่อการบริหารจาก Ledger ตามงวดบัญชี',
      'fin/cmp': 'ตัวเลขจาก TRCLOUD เทียบกับรายงานผลการดำเนินงานของฝ่ายบัญชี พร้อมกระทบยอดทีละรายการ',
      'fin/ytd': 'งบกำไรขาดทุนรายเดือนและยอดตามบัญชี ม.ค. ถึงเดือนล่าสุดที่ปิดรอบ',
      'fin/recv': 'ลูกหนี้และการรับชำระจากเอกสารบัญชีใน TRCLOUD',
      'fin/pay': 'เจ้าหนี้และภาระจัดซื้อจากเอกสารบัญชีใน TRCLOUD',
      'proj': 'โครงการ — ยังไม่ได้นำเข้าข้อมูล ClickUp',
      'proj/all': 'แผนงานตามแผนธุรกิจและงานจริงใน ClickUp (SAM Space) — อ่านอย่างเดียว',
      'strat': 'แนวโน้มและการเติบโตจากข้อมูลที่ตรวจย้อนได้',
      'ops/prod': 'ปริมาณน้ำจากไฟล์ OM · สารเคมีจาก PO ใน TRCLOUD',
      'ops/maint': 'ใบงานแจ้งซ่อมจากระบบแจ้งซ่อม · ค่าใช้จ่ายจาก PO ใน TRCLOUD',
      'data': 'สำหรับผู้ตรวจสอบข้อมูล'
    }[key] || (st.page === 'proj' && sb ? 'แผนงานตามแผนธุรกิจ “' + sbLabel + '” · งานจริงจาก ClickUp' : 'ข้อมูลเอกสารบัญชีจาก TRCLOUD'));
    $('#status').innerHTML = `<span class="chip"><span class="dot"></span>Snapshot — ไม่ใช่ข้อมูลสด</span><span class="chip plain">ดึงจาก TRCLOUD ${thT(m.fetched_to)}</span><span class="chip plain">BL ล่าสุด ${thDs(lastBl)}</span><span class="chip plain">วันที่อ้างอิง ${thDs(m.asof)}</span>${S.om ? `<span class="chip plain">ไฟล์ OM ถึง ${TH[M.om(S).last('volume', 'actual', 2026) - 1]} ${String(2569).slice(2)}</span>` : ''}${S.maint ? `<span class="chip plain">ใบงานแจ้งซ่อมถึง ${thDs(S.maint.source.reported_to)}</span>` : ''}<span class="chip warn">ข้อมูลบางส่วน: ยังไม่ปิดบัญชี · ไม่มีเงินสดและคุณภาพน้ำ</span>`;
    $('#tabs').innerHTML = PAGES.map(p => `<a href="#/${p[0]}" ${p[0] === st.page ? 'aria-current="page"' : ''}>${p[1]}</a>`).join('');
    $('#foot').innerHTML = `ใช้ภายในเพื่อการตรวจรับ · ข้อมูลการเงินของบริษัท ห้ามเผยแพร่ · สร้าง snapshot ${thT(m.built_at)} · ไม่มีปุ่มรีเฟรชเพราะระบบอ่านจาก snapshot — อัปเดตข้อมูลตาม README`;
  }
  function render(anim) {
    document.body.classList.toggle('no-anim', anim === false);
    DR = []; TB = []; MT = []; try { sessionStorage.setItem('sam-st', JSON.stringify(st)); } catch (e) { /* ไม่มี storage ก็ใช้งานได้ */ }
    header();
    const fn = { exec: pExec, sales: pSales, fin: pFin, proj: pProjGrp, strat: pStrat, ops: pOpsGrp, data: pData }[st.page] || pExec, main = $('#main');
    try { main.innerHTML = fn(); } catch (e) { console.error(e); main.innerHTML = `<div class="state err">แสดงหน้านี้ไม่สำเร็จ: ${esc(e.message)}</div>`; return; }
    main.querySelectorAll('[data-table]').forEach(el => mountTable(el, TB[+el.dataset.table]));
    main.querySelectorAll('[data-mount]').forEach(el => MT[+el.dataset.mount](el));
    document.title = 'SAM Executive Snapshot · ' + (PAGES.filter(p => p[0] === st.page)[0] || PAGES[0])[1];
    if (anim !== false) countUp(main);
  }
  /* ตัวเลข KPI นับขึ้นจาก 0 ถึงค่าจริง (คงรูปแบบทศนิยม/คอมมาเดิม) — ค่าสุดท้ายคือข้อความเดิมทุกตัวอักษร */
  function countUp(root) {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelectorAll('.kpi .val').forEach(el => {
      const tn = [...el.childNodes].find(n => n.nodeType === 3 && /\d/.test(n.nodeValue)); if (!tn) return;
      const txt = tn.nodeValue, m = txt.match(/-?[\d,]+(\.\d+)?/); if (!m) return;
      const target = parseFloat(m[0].replace(/,/g, '')), dec = m[1] ? m[1].length - 1 : 0, pre = txt.slice(0, m.index), post = txt.slice(m.index + m[0].length);
      if (!isFinite(target) || !target) return;
      const t0 = performance.now(), dur = 900, fmt = v => v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
      const step = t => { const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3); tn.nodeValue = k < 1 ? pre + fmt(target * e) + post : txt; if (k < 1) requestAnimationFrame(step); };
      tn.nodeValue = pre + fmt(0) + post; requestAnimationFrame(step);
    });
  }
  document.addEventListener('click', e => { const t = e.target.closest('[data-drill]'); if (t) { e.preventDefault(); DR[+t.dataset.drill](); } else if (e.target.id === 'modal') closeModal(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('tr[data-drill], g[data-drill]')) { e.preventDefault(); DR[+e.target.dataset.drill](); } });
  /* ลิงก์เดิมของเว็บรุ่นก่อน (#/billing ฯลฯ) ยังใช้ได้ — พาไปหน้าย่อยที่ย้ายเข้าไป */
  const LEGACY = { billing: ['sales', 'billing'], recv: ['fin', 'recv'], pay: ['fin', 'pay'], maint: ['ops', 'maint'] };
  function route(p) {
    if (PAGES.some(x => x[0] === p)) return p;
    if (LEGACY[p]) { st.sub[LEGACY[p][0]] = LEGACY[p][1]; return LEGACY[p][0]; }
    return null;
  }
  window.addEventListener('hashchange', () => { const p = route(location.hash.replace('#/', '')); if (p && (p !== st.page || SUBS[p])) { st.page = p; render(true); window.scrollTo(0, 0); } });
  /* ---------- ธีม: ปกติ (Corporate SAM) / มืด / สว่าง — จำค่าที่เลือก ---------- */
  function setTheme(t) {
    if (['sam', 'dark', 'light'].indexOf(t) < 0) t = 'sam';
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('sam-theme', t); } catch (e) { /* ใช้ค่าในหน้านี้อย่างเดียว */ }
    document.querySelectorAll('#theme button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.t === t)));
  }
  let theme = 'sam'; try { theme = localStorage.getItem('sam-theme') || 'sam'; } catch (e) { /* ค่าเริ่มต้น */ }
  setTheme(theme);
  document.querySelectorAll('#theme button').forEach(b => b.onclick = () => { setTheme(b.dataset.t); if (S) render(false); });

  /* ---------- เริ่มทำงาน: เว็บจริงรับข้อมูลที่ถอดรหัสแล้วจาก gate.js (เข้าสู่ระบบ M365) · ในเครื่องอ่าน data/snapshot.json ---------- */
  function start(d) {
    S = d; if (!S || !S.bl_lines || !S.bl_lines.length) { $('#main').innerHTML = '<div class="state">snapshot ไม่มีข้อมูล BL — ตรวจการนำเข้าข้อมูล</div>'; return; }
    try { Object.assign(st, JSON.parse(sessionStorage.getItem('sam-st') || '{}')); } catch (e) { /* ใช้ค่าเริ่มต้น */ }
    if (!st.sub || typeof st.sub !== 'object') st.sub = {};
    const sp = route(st.page); st.page = sp || 'exec';
    const hp = route(location.hash.replace('#/', '')); if (hp) st.page = hp;
    if (!st.ym || M.months(S).indexOf(st.ym) < 0) st.ym = S.meta.asof.slice(0, 7);
    /* หน้าย่อยของหน้าโครงการ = แผนงานตามแผนธุรกิจ (หนึ่ง List ใน ClickUp = หนึ่งแผนงาน) สร้างจากข้อมูลจริง ไม่ fix ชื่อไว้ในโค้ด */
    if (S.projects) SUBS.proj = [['all', 'ภาพรวมตามแผนธุรกิจ']].concat((S.projects.meta.lists || []).map(l => [l.id, l.name || l.id]));
    else delete SUBS.proj;
    window.SAM = { snap: S, state: st }; render(true);
  }
  window.DASHApp = { start: start };
  if (!window.DASH_STATIC) {
    fetch('../data/snapshot.json', { cache: 'no-store' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }).then(start)
      .catch(e => { $('#main').innerHTML = `<div class="state err">โหลด data/snapshot.json ไม่สำเร็จ (${esc(e.message)}) — โหมดทดสอบในเครื่อง: รัน <code>node scripts/serve.js</code> แล้วเปิด http://127.0.0.1:8090/web/ · เว็บใช้งานจริงอยู่บน GitHub Pages (เข้าสู่ระบบด้วย Microsoft 365)</div>`; });
  }
})();

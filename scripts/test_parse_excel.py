"""Quick test for attendance Excel parsing (run: .venv\\Scripts\\python scripts\\test_parse_excel.py)"""
import io
import re
import sys
from datetime import datetime, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import openpyxl
from openpyxl.utils.datetime import from_excel

PUNCH_HDR_RE = re.compile(r'^Punch\s*(\d+)\s*$', re.IGNORECASE)


def format_time(t_val):
    if not t_val:
        return None
    if isinstance(t_val, datetime):
        return t_val.strftime('%H:%M')
    if isinstance(t_val, time):
        return t_val.strftime('%H:%M')
    if isinstance(t_val, (int, float)):
        try:
            t_obj = from_excel(t_val)
            if isinstance(t_obj, datetime):
                return t_obj.strftime('%H:%M')
            if isinstance(t_obj, time):
                return t_obj.strftime('%H:%M')
        except Exception:
            pass
    t_str = str(t_val).strip()
    if ':' in t_str:
        parts = t_str.split(':')
        if len(parts) >= 2:
            try:
                h, m = int(parts[0]), int(parts[1])
                return f'{h:02d}:{m:02d}'
            except ValueError:
                pass
    return None


def parse_sheet(sheet):
    header_row_idx = 5
    col_map = {}
    punch_by_num = {}
    for col_idx in range(1, sheet.max_column + 1):
        val = sheet.cell(row=header_row_idx, column=col_idx).value
        if not val:
            continue
        val_str = str(val).strip()
        m = PUNCH_HDR_RE.match(val_str)
        if m:
            punch_by_num[int(m.group(1))] = col_idx
            continue
        if val_str in ('วันที่', 'วัน'):
            col_map['date'] = col_idx
        elif val_str == 'ชื่อ':
            col_map['name'] = col_idx
    if 1 in punch_by_num:
        col_map['punch1'] = punch_by_num[1]
    if 2 in punch_by_num:
        col_map['punch2'] = punch_by_num[2]
    punch_columns = [punch_by_num[n] for n in sorted(punch_by_num)]

    rows = []
    for r_idx in range(header_row_idx + 1, header_row_idx + 4):
        date_val = sheet.cell(row=r_idx, column=col_map['date']).value
        p1 = sheet.cell(row=r_idx, column=col_map.get('punch1', 0)).value if col_map.get('punch1') else None
        p2 = sheet.cell(row=r_idx, column=col_map.get('punch2', 0)).value if col_map.get('punch2') else None
        t_in, t_out = format_time(p1), format_time(p2)
        if (not t_in or not t_out) and punch_columns:
            punches = [format_time(sheet.cell(row=r_idx, column=c).value) for c in punch_columns]
            punches = [t for t in punches if t]
            if punches:
                t_in = t_in or punches[0]
                t_out = t_out or (punches[1] if len(punches) > 1 else None)
        rows.append({'date': date_val, 'in': t_in, 'out': t_out})
    return punch_by_num, col_map, rows


def main():
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.append(['From :', '01-05-2026'])
    ws.append(['To :', '31-05-2026'])
    ws.append(['ส่งออกวันที่และเวลา', '26-05-2026', '13:53'])
    ws.append([])
    ws.append(['วันที่', 'ชื่อ', 'ID', 'แผนก', 'ตำแหน่ง', 'Punch 1', 'Punch 2', 'Punch 3', 'Punch 4', 'Punch 5', 'Punch 6', 'Punch 7', 'Punch 8', 'Punch 9', 'Punch 10'])
    ws.append(['01-05-2026', 'ทดสอบ', '0028', 'สต็อค', 'พนักงาน', '08:00', '17:11', None, None, None, None, None, None, None, None])
    ws.append(['04-05-2026', 'ทดสอบ', '0028', 'สต็อค', 'พนักงาน', datetime(1900, 1, 1, 14, 27), datetime(1900, 1, 1, 17, 31), None, None, None, None, None, None, None, None])

    punch_by_num, col_map, rows = parse_sheet(ws)
    print('punch_by_num:', punch_by_num)
    print('col_map punch1/2:', col_map.get('punch1'), col_map.get('punch2'))
    for r in rows:
        print('row:', r)
    assert punch_by_num[1] == 6 and punch_by_num[2] == 7
    assert rows[0]['in'] == '08:00' and rows[0]['out'] == '17:11'
    assert rows[1]['in'] == '14:27' and rows[1]['out'] == '17:31'
    print('OK')


if __name__ == '__main__':
    main()

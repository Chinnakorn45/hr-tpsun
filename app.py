from flask import Flask, request, jsonify, send_from_directory, session
import sqlite3, os, uuid
from datetime import datetime, timedelta
from functools import wraps

app = Flask(__name__)
app.secret_key = os.environ.get('SECRET_KEY', 'sunsolar-hr-secret-2026')
app.config['PERMANENT_SESSION_LIFETIME'] = timedelta(hours=12)
app.config['SESSION_COOKIE_SAMESITE'] = 'Lax'
app.config['SESSION_COOKIE_HTTPONLY'] = True

DB_PATH = os.environ.get('DB_PATH', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hr.db'))
STATIC  = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'static')
UPLOAD_FOLDER = os.path.join(STATIC, 'uploads', 'slips')
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
os.makedirs(UPLOAD_FOLDER, exist_ok=True)

# ── DB ──────────────────────────────────────────────────────────
def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute('PRAGMA journal_mode=WAL')
    return conn

def q(sql, p=(), one=False):
    db = get_db()
    cur = db.execute(sql, p)
    r = cur.fetchone() if one else cur.fetchall()
    db.close()
    return dict(r) if (one and r) else ([dict(x) for x in r] if not one else None)

def run(sql, p=()):
    db = get_db()
    cur = db.execute(sql, p)
    db.commit()
    db.close()
    return cur.lastrowid

def init_db_migrations():
    new_cols = [
        ('dob', 'TEXT'),
        ('address', 'TEXT'),
        ('email', 'TEXT'),
        ('phone', 'TEXT'),
        ('bank_account', 'TEXT'),
        ('bank_name', 'TEXT'),
        ('welfare', 'TEXT'),
        ('id_card', 'TEXT'),
        ('emergency_name', 'TEXT'),
        ('emergency_relation', 'TEXT'),
        ('emergency_phone', 'TEXT')
    ]
    db = get_db()
    cursor = db.cursor()
    cursor.execute("PRAGMA table_info(employees)")
    existing_cols = [row[1] for row in cursor.fetchall()]
    for col_name, col_type in new_cols:
        if col_name not in existing_cols:
            try:
                db.execute(f"ALTER TABLE employees ADD COLUMN {col_name} {col_type}")
                print(f"Migration: Added column {col_name} ({col_type}) to employees table.")
            except Exception as e:
                print(f"Migration Error adding {col_name}: {e}")
                
    # Create calendar_notes table if not exists
    try:
        db.execute("""
        CREATE TABLE IF NOT EXISTS calendar_notes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            employee_id INTEGER NOT NULL,
            note_date TEXT NOT NULL,
            note_text TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now')),
            UNIQUE(employee_id, note_date)
        )""")
        print("Migration: calendar_notes table is verified/created.")
    except Exception as e:
        print(f"Migration Error creating calendar_notes table: {e}")
        
    db.commit()
    db.close()

init_db_migrations()

# ── CORS ────────────────────────────────────────────────────────
@app.after_request
def cors(resp):
    resp.headers['Access-Control-Allow-Origin'] = request.headers.get('Origin', '*')
    resp.headers['Access-Control-Allow-Credentials'] = 'true'
    resp.headers['Access-Control-Allow-Headers'] = 'Content-Type'
    resp.headers['Access-Control-Allow-Methods'] = 'GET,POST,PUT,DELETE,OPTIONS'
    return resp

@app.before_request
def handle_options():
    if request.method == 'OPTIONS':
        return '', 204

# ── Role helpers ─────────────────────────────────────────────────
# Roles: admin > hr > employee
# is_admin()  — สิทธิ์สูงสุด
# is_hr()     — admin หรือ hr
# is_staff()  — ทุก role ที่ login แล้ว
def role(): return session.get('role', '')
def is_admin(): return role() in ('admin', 'hr')
def is_hr():    return role() in ('admin', 'hr')

def login_required(f):
    @wraps(f)
    def d(*a, **kw):
        if not session.get('user_id'):
            return jsonify({'error': 'unauthorized'}), 401
        return f(*a, **kw)
    return d

def hr_required(f):
    """admin หรือ hr เท่านั้น"""
    @wraps(f)
    def d(*a, **kw):
        if not session.get('user_id'):
            return jsonify({'error': 'unauthorized'}), 401
        if not is_hr():
            return jsonify({'error': 'forbidden', 'detail': 'ต้องการสิทธิ์ HR ขึ้นไป'}), 403
        return f(*a, **kw)
    return d

def admin_required(f):
    """admin เท่านั้น"""
    @wraps(f)
    def d(*a, **kw):
        if not session.get('user_id'):
            return jsonify({'error': 'unauthorized'}), 401
        if not is_admin():
            return jsonify({'error': 'forbidden', 'detail': 'ต้องการสิทธิ์ Admin'}), 403
        return f(*a, **kw)
    return d

# ── Health ──────────────────────────────────────────────────────
@app.route('/api/health')
def health():
    return jsonify({'status': 'ok', 'time': datetime.now().isoformat(), 'parser_version': 3})

# ── Login / Logout / Me ─────────────────────────────────────────
@app.route('/api/login', methods=['POST'])
def login():
    d = request.json or {}
    user = q('SELECT id, full_name, role FROM employees WHERE username=? AND password=?',
             (d.get('username','').strip(), d.get('password','')), one=True)
    if not user:
        return jsonify({'status': 'error', 'message': 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'}), 401
    session.permanent = True
    session['user_id'] = user['id']
    session['role']    = user['role'] or 'employee'
    session['name']    = user['full_name']
    return jsonify({'status': 'success', 'user': {'id': user['id'], 'name': user['full_name'], 'role': session['role']}})

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'status': 'ok'})

@app.route('/api/me')
def me():
    if not session.get('user_id'):
        return jsonify({'logged_in': False})
    user = q('SELECT first_name, last_name, position FROM employees WHERE id=?', (session['user_id'],), one=True)
    return jsonify({'logged_in': True, 'id': session['user_id'],
                    'name': session['name'], 'role': session['role'],
                    'first_name': user['first_name'] if user else '',
                    'last_name': user['last_name'] if user else '',
                    'position': user['position'] if user else ''})

@app.route('/api/change-password', methods=['POST'])
@login_required
def change_password():
    d = request.json or {}
    u = q('SELECT password FROM employees WHERE id=?', (session['user_id'],), one=True)
    if not u or u['password'] != d.get('old_password',''):
        return jsonify({'error': 'รหัสผ่านเดิมไม่ถูกต้อง'}), 400
    run('UPDATE employees SET password=? WHERE id=?', (d['new_password'], session['user_id']))
    return jsonify({'ok': True})

@app.route('/api/my-profile', methods=['PUT'])
@login_required
def update_my_profile():
    d = request.json or {}
    uid = session['user_id']
    
    # Fields that an employee is allowed to edit themselves
    ALLOWED_FIELDS = [
        'nickname', 'first_name', 'last_name', 'dob', 'address', 'email', 'phone', 
        'bank_account', 'bank_name', 'id_card', 
        'emergency_name', 'emergency_relation', 'emergency_phone'
    ]
    
    sets = ', '.join(f'{f}=?' for f in ALLOWED_FIELDS if f in d)
    vals = [d[f] for f in ALLOWED_FIELDS if f in d] + [uid]
    
    if sets:
        run(f'UPDATE employees SET {sets} WHERE id=?', vals)
        
    return jsonify(q('SELECT * FROM employees WHERE id=?', (uid,), one=True))

@app.route('/api/calendar-notes', methods=['GET'])
@login_required
def get_calendar_notes():
    uid = session['user_id']
    m = request.args.get('month', type=int)
    y = request.args.get('year', type=int)
    sql = "SELECT id, note_date, note_text FROM calendar_notes WHERE employee_id=?"
    params = [uid]
    if m and y:
        prefix = f"{y:04d}-{m:02d}-%"
        sql += " AND note_date LIKE ?"
        params.append(prefix)
    notes = q(sql, params)
    return jsonify(notes)

@app.route('/api/calendar-notes', methods=['POST'])
@login_required
def save_calendar_note():
    d = request.json or {}
    uid = session['user_id']
    date_str = d.get('note_date')
    text = d.get('note_text', '').strip()
    if not date_str:
        return jsonify({'error': 'missing note_date'}), 400
    if not text:
        run("DELETE FROM calendar_notes WHERE employee_id=? AND note_date=?", (uid, date_str))
        return jsonify({'ok': True, 'action': 'delete'})
    else:
        run("""INSERT OR REPLACE INTO calendar_notes (employee_id, note_date, note_text)
               VALUES (?, ?, ?)""", (uid, date_str, text))
        return jsonify({'ok': True, 'action': 'save'})

@app.route('/api/pending-requests')
@login_required
def pending_requests():
    uid = session['user_id']
    # Today's active unread notes count for the logged-in user
    notes_count = q("""SELECT COUNT(*) as c FROM calendar_notes 
                       WHERE employee_id=? AND note_date=date('now', 'localtime')
                       AND ('cal_note_' || id) NOT IN (SELECT notif_key FROM notification_reads WHERE employee_id=?)""", 
                    (uid, uid), one=True)['c']
    if not is_hr():
        # สำหรับพนักงาน: นับรายการที่เพิ่งอนุมัติ/ปฏิเสธ (ใน 7 วันล่าสุด) ที่ยังไม่ได้อ่าน
        leaves = q("""SELECT COUNT(*) as c FROM leave_requests
                      WHERE employee_id=? AND status IN ('approved','rejected')
                      AND created_at >= datetime('now','-7 days')
                      AND ('leave_' || id) NOT IN (SELECT notif_key FROM notification_reads WHERE employee_id=?)""",
                   (uid, uid), one=True)['c']
        advances = q("""SELECT COUNT(*) as c FROM advance_requests
                        WHERE employee_id=? AND status IN ('approved','rejected')
                        AND created_at >= datetime('now','-7 days')
                        AND ('advance_' || id) NOT IN (SELECT notif_key FROM notification_reads WHERE employee_id=?)""",
                     (uid, uid), one=True)['c']
        return jsonify({'count': leaves + advances + notes_count})
    leaves = q("SELECT COUNT(*) as c FROM leave_requests WHERE status='pending'", one=True)['c']
    advances = q("SELECT COUNT(*) as c FROM advance_requests WHERE status='pending'", one=True)['c']
    return jsonify({'count': leaves + advances + notes_count})

@app.route('/api/notifications')
@login_required
def get_notifications():
    items = []
    uid = session['user_id']
    
    # ดึงรายการแจ้งเตือนความจำปฏิทินของวันนี้ที่ยังไม่ได้อ่าน
    notes = q("""SELECT id, note_text, created_at FROM calendar_notes 
                 WHERE employee_id=? AND note_date=date('now', 'localtime')
                 AND ('cal_note_' || id) NOT IN (SELECT notif_key FROM notification_reads WHERE employee_id=?)""",
              (uid, uid))
    for n in notes:
        items.append({
            'type': 'calendar_note',
            'icon': '📌',
            'title': 'แจ้งเตือนความจำวันนี้',
            'detail': n['note_text'],
            'time': n['created_at'],
            'href': '/attendance.html',
            'key': f"cal_note_{n['id']}"
        })

    if is_hr():
        # HR/Admin: รายการรออนุมัติลา
        pending_leaves = q("""SELECT lr.id, lr.leave_type, lr.start_date, lr.end_date, lr.days, lr.created_at,
                              e.full_name FROM leave_requests lr
                              JOIN employees e ON lr.employee_id=e.id
                              WHERE lr.status='pending' ORDER BY lr.created_at DESC LIMIT 10""")
        for l in pending_leaves:
            items.append({
                'type': 'leave_pending',
                'icon': '📋',
                'title': f"{l['full_name']} ขอลา{l['leave_type']}",
                'detail': f"{l['days']} วัน ({l['start_date'][:10] if l['start_date'] else ''})",
                'time': l['created_at'],
                'href': '/hr-leave.html',
                'key': f"hr_leave_{l['id']}"
            })
        # HR/Admin: รายการรออนุมัติเบิก
        pending_advances = q("""SELECT ar.id, ar.amount, ar.reason, ar.created_at,
                                e.full_name FROM advance_requests ar
                                JOIN employees e ON ar.employee_id=e.id
                                WHERE ar.status='pending' ORDER BY ar.created_at DESC LIMIT 10""")
        for a in pending_advances:
            items.append({
                'type': 'advance_pending',
                'icon': '💳',
                'title': f"{a['full_name']} ขอเบิกเงิน",
                'detail': f"฿{a['amount']:,.0f}" + (f" — {a['reason']}" if a.get('reason') else ''),
                'time': a['created_at'],
                'href': '/hr-advance.html',
                'key': f"hr_advance_{a['id']}"
            })
    else:
        # Employee: รายการลาที่อนุมัติ/ปฏิเสธ (7 วันล่าสุด) — ยังไม่ได้อ่าน
        read_keys = [r['notif_key'] for r in q("SELECT notif_key FROM notification_reads WHERE employee_id=?", (uid,))]

        my_leaves = q("""SELECT id, leave_type, status, days, approved_by, created_at
                         FROM leave_requests WHERE employee_id=? AND status IN ('approved','rejected')
                         AND created_at >= datetime('now','-7 days')
                         ORDER BY created_at DESC LIMIT 10""", (uid,))
        for l in my_leaves:
            key = f"leave_{l['id']}"
            if key in read_keys:
                continue
            status_th = 'อนุมัติแล้ว' if l['status'] == 'approved' else 'ถูกปฏิเสธ'
            icon = '✅' if l['status'] == 'approved' else '❌'
            items.append({
                'type': 'leave_result',
                'icon': icon,
                'title': f"การลา{l['leave_type']} {status_th}",
                'detail': f"{l['days']} วัน" + (f" โดย {l['approved_by']}" if l.get('approved_by') else ''),
                'time': l['created_at'],
                'href': '/leave-balance.html',
                'key': key
            })
        # Employee: รายการเบิกที่อนุมัติ/ปฏิเสธ (7 วันล่าสุด)
        my_advances = q("""SELECT id, amount, status, created_at
                           FROM advance_requests WHERE employee_id=? AND status IN ('approved','rejected')
                           AND created_at >= datetime('now','-7 days')
                           ORDER BY created_at DESC LIMIT 10""", (uid,))
        for a in my_advances:
            key = f"advance_{a['id']}"
            if key in read_keys:
                continue
            status_th = 'อนุมัติแล้ว' if a['status'] == 'approved' else 'ถูกปฏิเสธ'
            icon = '✅' if a['status'] == 'approved' else '❌'
            items.append({
                'type': 'advance_result',
                'icon': icon,
                'title': f"การเบิกเงิน ฿{a['amount']:,.0f} {status_th}",
                'detail': '',
                'time': a['created_at'],
                'href': '/advance.html',
                'key': key
            })
    # เรียงตามเวลาล่าสุดก่อน
    items.sort(key=lambda x: x.get('time') or '', reverse=True)
    return jsonify({'items': items, 'count': len(items)})

@app.route('/api/notifications/read', methods=['POST'])
@login_required
def mark_notification_read():
    d = request.json or {}
    key = d.get('key')
    if not key:
        return jsonify({'error': 'missing key'}), 400
    uid = session['user_id']
    # ป้องกัน duplicate ด้วย INSERT OR IGNORE
    run("INSERT OR IGNORE INTO notification_reads (employee_id, notif_key) VALUES (?,?)", (uid, key))
    return jsonify({'ok': True})

# ── Employees ───────────────────────────────────────────────────
@app.route('/api/employees')
@login_required
def get_employees():
    # hr/admin เห็นทุกคน, employee เห็นแค่ตัวเอง
    if is_hr():
        return jsonify(q('SELECT * FROM employees ORDER BY emp_no'))
    r = q('SELECT * FROM employees WHERE id=?', (session['user_id'],), one=True)
    return jsonify([r] if r else [])

@app.route('/api/employees/<int:eid>')
@login_required
def get_employee(eid):
    if not is_hr() and session['user_id'] != eid:
        return jsonify({'error': 'forbidden'}), 403
    r = q('SELECT * FROM employees WHERE id=?', (eid,), one=True)
    return jsonify(r) if r else (jsonify({'error': 'not found'}), 404)

@app.route('/api/employees/<int:eid>', methods=['PUT'])
@hr_required
def update_employee(eid):
    d = request.json or {}

    # ดึง role เดิมของพนักงานที่จะแก้
    target = q('SELECT role FROM employees WHERE id=?', (eid,), one=True)
    if not target:
        return jsonify({'error': 'ไม่พบพนักงาน'}), 404

    # HR ห้ามแก้ไข admin ทุกกรณี (ปิดใช้งานเพื่อให้ HR มีสิทธิ์เหมือน Admin)
    # if role() == 'hr' and target['role'] == 'admin':
    #     return jsonify({'error': 'HR ไม่มีสิทธิ์แก้ไขข้อมูล Admin'}), 403

    # HR ห้ามเปลี่ยน role / username ของคนอื่น (ปิดใช้งานเพื่อให้ HR มีสิทธิ์เหมือน Admin)
    # HR_BLOCKED_FIELDS = {'role', 'username', 'password', 'new_password'}
    # if role() == 'hr':
    #     blocked = HR_BLOCKED_FIELDS & set(d.keys())
    #     if blocked:
    #         return jsonify({'error': f'HR ไม่มีสิทธิ์แก้ไข: {", ".join(blocked)}'}), 403

    # ตรวจ username ซ้ำ (admin เท่านั้นที่ส่ง username มาได้)
    if 'username' in d and d['username']:
        ex = q('SELECT id FROM employees WHERE username=? AND id!=?', (d['username'], eid), one=True)
        if ex:
            return jsonify({'error': f"Username '{d['username']}' ถูกใช้งานแล้ว"}), 400

    # ตรวจ emp_no ซ้ำ
    if 'emp_no' in d and d['emp_no'] is not None:
        try:
            emp_no = int(d['emp_no'])
        except ValueError:
            return jsonify({'error': 'รหัสพนักงานต้องเป็นตัวเลขเท่านั้น'}), 400
        ex_emp = q('SELECT id FROM employees WHERE emp_no=? AND id!=?', (emp_no, eid), one=True)
        if ex_emp:
            return jsonify({'error': f"รหัสพนักงาน '{emp_no:04d}' ถูกใช้งานแล้ว"}), 400
        d['emp_no'] = emp_no

    # fields ที่ HR แก้ได้
    HR_FIELDS    = ['emp_no', 'nickname','first_name','last_name','full_name','position','status',
                    'salary','daily_rate','social_security','start_date','end_date',
                    'leave_personal','leave_sick','leave_vacation',
                    'leave_ordain','leave_wedding','leave_nun',
                    'dob', 'address', 'email', 'phone', 'bank_account', 'bank_name', 'welfare', 'id_card',
                    'emergency_name', 'emergency_relation', 'emergency_phone']
    # fields เพิ่มเติมที่ admin แก้ได้
    ADMIN_FIELDS = HR_FIELDS + ['username', 'role']

    allowed = ADMIN_FIELDS if is_admin() else HR_FIELDS
    sets = ', '.join(f'{f}=?' for f in allowed if f in d)
    vals = [d[f] for f in allowed if f in d] + [eid]
    if sets:
        run(f'UPDATE employees SET {sets} WHERE id=?', vals)

    # reset password — admin เท่านั้น
    if is_admin() and d.get('new_password'):
        run('UPDATE employees SET password=? WHERE id=?', (d['new_password'], eid))

    return jsonify(q('SELECT * FROM employees WHERE id=?', (eid,), one=True))

@app.route('/api/employees', methods=['POST'])
@admin_required          # เพิ่มพนักงานใหม่ — admin เท่านั้น
def add_employee():
    d = request.json or {}
    if not d.get('full_name'):
        return jsonify({'error': 'กรุณาระบุชื่อพนักงาน'}), 400
    if d.get('username'):
        ex = q('SELECT id FROM employees WHERE username=?', (d['username'],), one=True)
        if ex:
            return jsonify({'error': f"Username '{d['username']}' ถูกใช้งานแล้ว"}), 400
    emp_no = d.get('emp_no')
    if emp_no:
        try:
            emp_no = int(emp_no)
        except ValueError:
            return jsonify({'error': 'รหัสพนักงานต้องเป็นตัวเลขเท่านั้น'}), 400
        ex_emp = q('SELECT id FROM employees WHERE emp_no=?', (emp_no,), one=True)
        if ex_emp:
            return jsonify({'error': f"รหัสพนักงาน '{emp_no:04d}' ถูกใช้งานแล้ว"}), 400
    else:
        max_no = q('SELECT MAX(emp_no) m FROM employees', one=True)['m'] or 0
        emp_no = max_no + 1

    eid = run(
        '''INSERT INTO employees
           (emp_no,nickname,first_name,last_name,full_name,position,status,
            salary,daily_rate,social_security,start_date,end_date,
            leave_personal,leave_sick,leave_vacation,
            leave_ordain,leave_wedding,leave_nun,
            username,password,role,
            dob,address,email,phone,bank_account,bank_name,welfare,id_card,
            emergency_name,emergency_relation,emergency_phone)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
        (emp_no, d.get('nickname',''), d.get('first_name',''), d.get('last_name',''),
         d.get('full_name',''), d.get('position',''), d.get('status','พนักงานประจำ'),
         d.get('salary',0), d.get('daily_rate',0), d.get('social_security',0),
         d.get('start_date',''), d.get('end_date'),
         d.get('leave_personal',3),
         d.get('leave_sick',30), d.get('leave_vacation',6),
         d.get('leave_ordain',15), d.get('leave_wedding',3), d.get('leave_nun',15),
         d.get('username'), d.get('password','1234'), d.get('role','employee'),
         d.get('dob',''), d.get('address',''), d.get('email',''), d.get('phone',''),
         d.get('bank_account',''), d.get('bank_name',''), d.get('welfare',''), d.get('id_card',''),
         d.get('emergency_name',''), d.get('emergency_relation',''), d.get('emergency_phone',''))
    )
    return jsonify({'id': eid, 'ok': True})

@app.route('/api/employees/<int:eid>', methods=['DELETE'])
@hr_required          # ลบ — admin และ hr ทำได้
def delete_employee(eid):
    if eid == session['user_id']:
        return jsonify({'error': 'ไม่สามารถลบบัญชีตัวเองได้'}), 400
    
    if not is_admin():
        target = q('SELECT role FROM employees WHERE id=?', (eid,), one=True)
        if target and target['role'] == 'admin':
            return jsonify({'error': 'HR ไม่มีสิทธิ์ลบผู้ดูแลระบบ'}), 403

    run('DELETE FROM attendance WHERE employee_id=?', (eid,))
    run('DELETE FROM salary_records WHERE employee_id=?', (eid,))
    run('DELETE FROM advance_requests WHERE employee_id=?', (eid,))
    run('DELETE FROM leave_requests WHERE employee_id=?', (eid,))
    
    run('DELETE FROM employees WHERE id=?', (eid,))
    return jsonify({'ok': True})

# ── Attendance helpers ───────────────────────────────────────────
PUBLIC_HOLIDAYS = {
    '01-01': True, '04-13': True, '04-14': True, '04-15': True, '05-01': True,
    '10-13': True, '10-23': True, '12-05': True, '12-10': True, '12-31': True,
    '2026-03-03': True, '2026-05-31': True, '2026-07-29': True, '2026-07-30': True,
}

def _hhmm_to_minutes(hhmm):
    if not hhmm:
        return None
    parts = str(hhmm).strip().split(':')
    if len(parts) < 2:
        return None
    try:
        return int(parts[0]) * 60 + int(parts[1])
    except ValueError:
        return None

def is_rest_day(year, month, day):
    dt = datetime(year, month, day)
    if dt.weekday() == 6:
        return True
    mm, dd = f'{month:02d}', f'{day:02d}'
    return PUBLIC_HOLIDAYS.get(f'{year}-{mm}-{dd}') or PUBLIC_HOLIDAYS.get(f'{mm}-{dd}')

def calc_work_and_ot(check_in, check_out, is_rest=False,
                     standard_hours=8.0, lunch_hours=1.0, standard_end='17:00'):
    """คำนวณชั่วโมงทำงานและ OT จากเวลาเข้า-ออก"""
    mi, mo = _hhmm_to_minutes(check_in), _hhmm_to_minutes(check_out)
    if mi is None or mo is None:
        return None, 0.0, 0
    if mo < mi:
        mo += 24 * 60

    # ปรับเวลาเข้างานเริ่มต้น: หากเข้างานก่อน 08:00 น. ให้คิดเริ่มต้นที่ 08:00 น.
    end_m = _hhmm_to_minutes(standard_end)
    if end_m is not None:
        start_m = end_m - int(standard_hours * 60) - int(lunch_hours * 60)
        mi_adjusted = max(mi, start_m)
    else:
        mi_adjusted = mi

    gross = (mo - mi_adjusted) / 60.0
    work = gross - lunch_hours if gross >= 5 else gross
    work = round(max(0.0, work), 2)
    if is_rest:
        ot = work
        return work, ot, (1 if ot > 0 else 0)
    
    # วันทำงานปกติ: ต้องทำงานครบ 8 ชั่วโมงก่อน จึงจะเริ่มคิด OT จากชั่วโมงส่วนเกิน (การมาสายจะถูกหักลบอัตโนมัติ)
    ot_hours = 0.0
    if work > standard_hours:
        ot_hours = round(work - standard_hours, 2)
    return work, ot_hours, (1 if ot_hours > 0 else 0)


LATE_THRESHOLD = 8 * 60 + 10  # 08:10 น. — หลังจากนี้ถือว่ามาสาย

def calc_late_minutes(check_in):
    """คำนวณนาทีที่มาสาย (หลัง 08:10) คืน 0 ถ้าไม่สาย"""
    mi = _hhmm_to_minutes(check_in)
    if mi is None:
        return 0
    # หากเข้างานหลัง 08:10 น. (LATE_THRESHOLD) ให้นับเวลาสายหลังจาก 08:10 น.
    if mi > LATE_THRESHOLD:
        return mi - LATE_THRESHOLD
    return 0


def calc_salary_deductions(employee_id, month, year, base_salary, emp_status=None):
    """คำนวณยอดหักลางานไม่รับเงิน + มาสาย จากข้อมูล attendance
    หมายเหตุ: วันที่มี OT (ot_hours > 0) จะไม่ถูกหักสาย
    เพราะถือว่าทำงานครบ 8 ชม.แล้วและยังทำต่อ ไม่จำเป็นต้องหักเวลาสาย
    """
    if not base_salary or base_salary <= 0:
        return 0.0, 0.0

    # ดึงสถานะและอัตราจ้างรายวันจาก DB เพื่อให้คำนวณยอดหักมาสายสำหรับรายวันได้ถูกต้อง
    emp = q("SELECT status, daily_rate FROM employees WHERE id=?", (employee_id,), one=True)
    is_daily = emp and emp['status'] in ('พาร์ทไทม์', 'นักศึกษาฝึกงาน')
    
    if is_daily and emp and emp['daily_rate'] and emp['daily_rate'] > 0:
        daily_rate = emp['daily_rate']
    else:
        daily_rate = base_salary / 30.0          # อัตรารายวัน
        
    hourly_rate = daily_rate / 8.0           # อัตรารายชั่วโมง
    per_minute = hourly_rate / 60.0          # อัตรารายนาที

    rows = q(
        "SELECT status, check_in, late_minutes, ot_approved FROM attendance WHERE employee_id=? AND month=? AND year=?",
        (employee_id, month, year)
    )
    unpaid_days = sum(1 for r in rows if r['status'] == 'ลางานไม่รับเงิน')
    if emp_status in ('พาร์ทไทม์', 'นักศึกษาฝึกงาน'):
        unpaid_days = 0
    # ไม่นับนาทีสายสำหรับวันที่อนุมัติ OT แล้ว (ot_approved=1) เท่านั้น
    total_late_min = sum(
        (r['late_minutes'] or 0)
        for r in rows
        if not r['ot_approved']
    )

    unpaid_deduct = round(unpaid_days * daily_rate, 2)
    late_deduct   = round(total_late_min * per_minute, 2)
    return unpaid_deduct, late_deduct

# ── Attendance ──────────────────────────────────────────────────
@app.route('/api/attendance/<int:eid>')
@login_required
def get_attendance(eid):
    if not is_hr() and session['user_id'] != eid:
        return jsonify({'error': 'forbidden'}), 403
    m = request.args.get('month', type=int)
    y = request.args.get('year',  type=int)
    sql, p = 'SELECT * FROM attendance WHERE employee_id=?', [eid]
    if m: sql += ' AND month=?'; p.append(m)
    if y: sql += ' AND year=?';  p.append(y)
    return jsonify(q(sql + ' ORDER BY year,month,day', p))

@app.route('/api/attendance/summary/<int:eid>')
@login_required
def att_summary(eid):
    if not is_hr() and session['user_id'] != eid:
        return jsonify({'error': 'forbidden'}), 403
    m = request.args.get('month', type=int, default=datetime.now().month)
    y = request.args.get('year',  type=int, default=datetime.now().year)
    rows = q('SELECT status, late_minutes FROM attendance WHERE employee_id=? AND month=? AND year=?', (eid,m,y))
    out  = {'มา':0,'หยุด':0,'ลา':0,'ลาป่วย':0,'ลากิจ':0,'ลาพักร้อน':0,'ลาคลอด':0,'ลาบวช':0,'ลาแต่งงาน':0,'ลาบวชชี':0,'ลางานไม่รับเงิน':0}
    total_late_min = 0
    for r in rows:
        s = r['status']
        if s in out: out[s] += 1
        elif s and 'ลา' in s: out['ลา'] += 1
        total_late_min += r['late_minutes'] or 0
    out['late_minutes'] = total_late_min
    return jsonify(out)

# ─────────────────────────────────────────────────────────────────
# Map: สถานะการลา → column ใน employees (สำหรับหักสิทธิ์)
# ─────────────────────────────────────────────────────────────────
LEAVE_STATUS_COL = {
    'ลาป่วย':    'leave_sick',
    'ลากิจ':    'leave_personal',
    'ลาพักร้อน': 'leave_vacation',
    'ลาบวช':    'leave_ordain',
    'ลาแต่งงาน': 'leave_wedding',
    'ลาบวชชี':  'leave_nun',
}


def _deduct_leave_quota(employee_id, old_status, new_status):
    """หักสิทธิ์การลา 1 วัน เมื่อ HR ลงสถานะการลา
       ถ้าเปลี่ยนจากสถานะลาหนึ่งไปอีกสถานะ จะคืนของเดิมก่อนแล้วหักของใหม่"""
    old_col = LEAVE_STATUS_COL.get(old_status)
    new_col = LEAVE_STATUS_COL.get(new_status)
    if old_col == new_col:
        return  # ไม่มีการเปลี่ยนแปลง
    if old_col:  # คืนสิทธิ์เดิม
        run(f'UPDATE employees SET {old_col}={old_col}+1 WHERE id=?', (employee_id,))
    if new_col:  # หักสิทธิ์ใหม่
        run(f'UPDATE employees SET {new_col}=MAX(0,{new_col}-1) WHERE id=?', (employee_id,))


@app.route('/api/attendance/edit', methods=['POST'])
@hr_required             # HR แก้เวลาได้
def edit_attendance():
    d = request.json or {}
    ci, co = d.get('check_in'), d.get('check_out')
    new_status = d.get('status', 'มา')
    # คำนวณชั่วโมงทำงาน
    if ci and co:
        rest = d.get('is_holiday') or is_rest_day(d['year'], d['month'], d['day'])
        hw, _, _ = calc_work_and_ot(ci, co, rest)
        d['hours_worked'] = hw
    # คำนวณนาทีมาสาย (เฉพาะสถานะ 'มา' และมีเวลาเข้า)
    late_min = 0
    if new_status == 'มา' and ci:
        # ใช้ ot_approved จาก payload ที่ HR ส่งมาเท่านั้น (default = 0 = ยังไม่อนุมัติ)
        # ไม่ใช้ค่าอัตโนมัติจาก calc_work_and_ot เพราะมันจะถือว่าอนุมัติเสมอเมื่อมี OT hours
        if not d.get('ot_approved', 0):
            late_min = calc_late_minutes(ci)
    ex = q('SELECT id, status FROM attendance WHERE employee_id=? AND month=? AND year=? AND day=?',
           (d['employee_id'], d['month'], d['year'], d['day']), one=True)
    old_status = ex['status'] if ex else None
    # หักสิทธิ์การลาเมื่อสถานะเปลี่ยน
    _deduct_leave_quota(d['employee_id'], old_status, new_status)
    if ex:
        run('UPDATE attendance SET check_in=?,check_out=?,status=?,hours_worked=?,ot_hours=?,ot_approved=?,late_minutes=? WHERE id=?',
            (d.get('check_in'), d.get('check_out'), new_status, d.get('hours_worked'),
             d.get('ot_hours', 0), d.get('ot_approved', 0), late_min, ex['id']))
    else:
        run('INSERT INTO attendance (employee_id,month,year,day,status,check_in,check_out,hours_worked,ot_hours,ot_approved,late_minutes) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
            (d['employee_id'], d['month'], d['year'], d['day'], new_status,
             d.get('check_in'), d.get('check_out'), d.get('hours_worked'),
             d.get('ot_hours', 0), d.get('ot_approved', 0), late_min))
    return jsonify({'ok': True, 'late_minutes': late_min})

@app.route('/api/attendance/clear', methods=['POST'])
@hr_required             # HR ล้างข้อมูลเวลาได้
def clear_attendance():
    d = request.json or {}
    eid = d.get('employee_id')
    m = d.get('month')
    y = d.get('year')
    if not (eid and m and y):
        return jsonify({'error': 'ข้อมูลไม่ครบถ้วน'}), 400
    
    # คืนสิทธิ์การลา (ถ้ามี)
    rows = q('SELECT status FROM attendance WHERE employee_id=? AND month=? AND year=? AND status IS NOT NULL', (eid, m, y))
    if rows:
        for r in rows:
            _deduct_leave_quota(eid, r['status'], None)
            
    run('DELETE FROM attendance WHERE employee_id=? AND month=? AND year=?', (eid, m, y))
    return jsonify({'ok': True})

# ── Leave ───────────────────────────────────────────────────────
@app.route('/api/leaves')
@login_required
def get_leaves():
    eid    = request.args.get('employee_id', type=int)
    status = request.args.get('status')
    if not is_hr():
        eid = session['user_id']   # employee เห็นแค่ของตัวเอง
    sql = '''SELECT lr.*, e.full_name, e.position FROM leave_requests lr
             JOIN employees e ON lr.employee_id=e.id WHERE 1=1'''
    p = []
    if eid:    sql += ' AND lr.employee_id=?'; p.append(eid)
    if status: sql += ' AND lr.status=?';      p.append(status)
    return jsonify(q(sql + ' ORDER BY lr.created_at DESC', p))

@app.route('/api/leaves', methods=['POST'])
@login_required
def create_leave():
    # Support both JSON and multipart form data (for file attachments)
    if request.content_type and 'multipart/form-data' in request.content_type:
        d = {
            'employee_id': request.form.get('employee_id', type=int),
            'leave_type': request.form.get('leave_type', ''),
            'start_date': request.form.get('start_date', ''),
            'end_date': request.form.get('end_date', ''),
            'reason': request.form.get('reason', ''),
        }
        file = request.files.get('attachment')
    else:
        d = request.json or {}
        file = None

    if not is_hr():
        d['employee_id'] = session['user_id']
    try:
        days = (datetime.strptime(d['end_date'],'%Y-%m-%d') -
                datetime.strptime(d['start_date'],'%Y-%m-%d')).days + 1
    except:
        days = d.get('days', 1)

    # Handle file attachment
    attachment_path = None
    if file and file.filename:
        ext = os.path.splitext(file.filename)[1].lower()
        if ext in ['.png', '.jpg', '.jpeg', '.webp', '.pdf']:
            leave_upload = os.path.join(STATIC, 'uploads', 'leaves')
            os.makedirs(leave_upload, exist_ok=True)
            new_name = f"leave_{d['employee_id']}_{uuid.uuid4().hex[:8]}{ext}"
            file.save(os.path.join(leave_upload, new_name))
            attachment_path = f"uploads/leaves/{new_name}"

    lid = run('''INSERT INTO leave_requests
                 (employee_id,leave_type,start_date,end_date,days,reason,status,attachment)
                 VALUES (?,?,?,?,?,?,?,?)''',
              (d['employee_id'], d['leave_type'], d['start_date'], d['end_date'],
               days, d.get('reason',''), 'pending', attachment_path))
    return jsonify({'id': lid, 'days': days, 'status': 'pending'})

@app.route('/api/leaves/<int:lid>/approve', methods=['POST'])
@hr_required             # HR อนุมัติการลาได้
def approve_leave(lid):
    action = (request.json or {}).get('action','approve')
    status = 'approved' if action == 'approve' else 'rejected'
    row = q('SELECT * FROM leave_requests WHERE id=?', (lid,), one=True)
    if not row:
        return jsonify({'error': 'not found'}), 404
    run('UPDATE leave_requests SET status=?,approved_by=? WHERE id=?',
        (status, session['name'], lid))
    if status == 'approved':
        col = LEAVE_STATUS_COL.get(row['leave_type'])
        if col:
            run(f'UPDATE employees SET {col}=MAX(0,{col}-?) WHERE id=?',
                (row['days'], row['employee_id']))
        elif row['leave_type'] == 'ลาออก':
            run("UPDATE employees SET status='ลาออก' WHERE id=?", (row['employee_id'],))
    return jsonify({'ok': True, 'status': status})

@app.route('/api/leaves/<int:lid>', methods=['DELETE'])
@hr_required
def delete_leave(lid):
    row = q('SELECT * FROM leave_requests WHERE id=?', (lid,), one=True)
    if not row:
        return jsonify({'error': 'not found'}), 404
    if row['status'] == 'approved':
        col = LEAVE_STATUS_COL.get(row['leave_type'])
        if col:
            run(f'UPDATE employees SET {col}={col}+? WHERE id=?',
                (row['days'], row['employee_id']))
    run('DELETE FROM leave_requests WHERE id=?', (lid,))
    return jsonify({'ok': True})

# ── Salary ──────────────────────────────────────────────────────
@app.route('/api/salary/summary')
@hr_required             # HR ดูสรุปเงินเดือนได้
def salary_summary():
    m = request.args.get('month', type=int, default=datetime.now().month)
    y = request.args.get('year',  type=int, default=datetime.now().year)
    rows = q('''SELECT e.id as employee_id, e.status, e.full_name, e.position, e.daily_rate,
                e.salary as default_base_salary, e.social_security as default_social_security,
                sr.id as salary_record_id, sr.transfer_slip,
                sr.base_salary, sr.ot_amount, sr.bonus, sr.special_allowance, sr.social_security, sr.advance, sr.other_deductions, sr.unpaid_leave_deduction, sr.late_deduction, sr.net_salary,
                (SELECT SUM(ot_hours) FROM attendance a WHERE a.employee_id=e.id AND a.month=? AND a.year=? AND a.ot_approved=1) as approved_ot_hours,
                (SELECT SUM(amount) FROM advance_requests ar WHERE ar.employee_id=e.id AND ar.status='approved' AND CAST(strftime('%m', ar.created_at) AS INTEGER)=? AND CAST(strftime('%Y', ar.created_at) AS INTEGER)=?) as approved_advance,
                (SELECT COUNT(DISTINCT day) FROM attendance a WHERE a.employee_id=e.id AND a.month=? AND a.year=? AND a.check_in IS NOT NULL) as worked_days
                FROM employees e
                LEFT JOIN salary_records sr ON e.id=sr.employee_id AND sr.month=? AND sr.year=?
                WHERE e.status != 'ลาออก'
                ORDER BY e.emp_no''', (m, y, m, y, m, y, m, y))

    # ── Auto-calculate OT & net for records without saved values ──
    for r in rows:
        ot_hours   = r.get('approved_ot_hours') or 0
        daily_rate = r.get('daily_rate') or 0
        base_sal = r.get('base_salary') if r.get('base_salary') is not None else (r.get('default_base_salary') or 0)
        
        if r.get('status') in ('พาร์ทไทม์', 'นักศึกษาฝึกงาน') and r.get('base_salary') is None:
            worked_days = r.get('worked_days') or 0
            base_sal = (r.get('daily_rate') or 0) * worked_days
            r['base_salary'] = base_sal

        if daily_rate <= 0:
            if base_sal > 0:
                daily_rate = base_sal / 30.0
        # คำนวณ OT อัตโนมัติ: (ค่าแรงรายวัน / 8 ชม.) × 1.5 × ชม.OT ที่อนุมัติ
        if (r.get('ot_amount') is None or r.get('ot_amount') == 0) and ot_hours > 0 and daily_rate > 0:
            calculated_ot = round((daily_rate / 8) * 1.5 * ot_hours, 2)
            r['ot_amount'] = calculated_ot
            if r.get('net_salary') is not None:
                r['net_salary'] = round(r['net_salary'] + calculated_ot, 2)
        # ใช้ค่าประกันสังคมจากข้อมูลพนักงานเป็นค่าเริ่มต้น ถ้ายังไม่มี salary_record
        if r.get('social_security') is None:
            r['social_security'] = r.get('default_social_security') or 0
        # ใช้ยอดเบิกล่วงหน้าที่อนุมัติแล้วในเดือนนั้น ถ้ายังไม่มี salary_record
        if r.get('advance') is None:
            r['advance'] = r.get('approved_advance') or 0
        # คำนวณหักลางานไม่รับเงิน + มาสาย อัตโนมัติ
        if r.get('unpaid_leave_deduction') is None:
            unpaid_d, late_d = calc_salary_deductions(r['employee_id'], m, y, base_sal, r.get('status'))
            r['unpaid_leave_deduction'] = unpaid_d
            r['late_deduction'] = late_d
            if r.get('net_salary') is not None:
                r['net_salary'] = round(r['net_salary'] - unpaid_d - late_d, 2)
        # คำนวณเงินเดือนสุทธิอัตโนมัติ ถ้ายังไม่มี salary_record
        if r.get('net_salary') is None:
            base  = base_sal
            ot    = r.get('ot_amount') or 0
            bonus = r.get('bonus') or 0
            special = r.get('special_allowance') or 0
            soc   = r.get('social_security') or 0
            adv   = r.get('advance') or 0
            other = r.get('other_deductions') or 0
            unpaid_d = r.get('unpaid_leave_deduction') or 0
            late_d   = r.get('late_deduction') or 0
            r['net_salary'] = round(base + ot + bonus + special - soc - adv - other - unpaid_d - late_d, 2)

    total_base = sum((r['base_salary'] if r['base_salary'] is not None else r.get('default_base_salary')) or 0 for r in rows)
    total_net  = sum(r['net_salary'] or 0 for r in rows)
    return jsonify({'records': rows, 'total_base': total_base, 'total_net': total_net})

@app.route('/api/salary/<int:eid>')
@login_required
def get_salary(eid):
    if not is_hr() and session['user_id'] != eid:
        return jsonify({'error': 'forbidden'}), 403
    m = request.args.get('month', type=int)
    y = request.args.get('year',  type=int)
    if m and y:
        r = q('SELECT * FROM salary_records WHERE employee_id=? AND month=? AND year=?', (eid,m,y), one=True)
    else:
        r = q('SELECT * FROM salary_records WHERE employee_id=? ORDER BY year DESC,month DESC LIMIT 1', (eid,), one=True)
    if r:
        r = dict(r)
        emp = q('SELECT status, salary, daily_rate FROM employees WHERE id=?', (eid,), one=True)
        if emp:
            base = emp.get('salary') or 0
            daily_rate = emp.get('daily_rate') or 0
            if daily_rate <= 0 and base > 0:
                daily_rate = base / 30.0
            
            worked_days = 0
            if emp.get('status') in ('พาร์ทไทม์', 'นักศึกษาฝึกงาน'):
                wd_row = q('SELECT COUNT(DISTINCT day) as days FROM attendance WHERE employee_id=? AND month=? AND year=? AND check_in IS NOT NULL', (eid, r['month'], r['year']), one=True)
                worked_days = wd_row['days'] if wd_row else 0

            ot_row = q('SELECT SUM(ot_hours) as total_ot FROM attendance WHERE employee_id=? AND month=? AND year=? AND ot_approved=1',
                       (eid, r['month'], r['year']), one=True)
            ot_hours = (ot_row.get('total_ot') or 0) if ot_row else 0
            if (r.get('ot_amount') is None or r.get('ot_amount') == 0) and ot_hours > 0 and daily_rate > 0:
                calculated_ot = round((daily_rate / 8) * 1.5 * ot_hours, 2)
                r['ot_amount'] = calculated_ot
                r['net_salary'] = round((r['net_salary'] or 0) + calculated_ot, 2)
            # เพิ่มการหักลางานไม่รับเงิน + มาสาย
            if r.get('unpaid_leave_deduction') is None:
                unpaid_d, late_d = calc_salary_deductions(eid, r['month'], r['year'], base, emp.get('status'))
                r['unpaid_leave_deduction'] = unpaid_d
                r['late_deduction'] = late_d
                r['net_salary'] = round((r['net_salary'] or 0) - unpaid_d - late_d, 2)
            
            # ส่งข้อมูลกลับเพื่อแสดงผลที่หน้าจอ UI
            r['status'] = emp.get('status')
            r['worked_days'] = worked_days
            r['daily_rate'] = daily_rate
        return jsonify(r)

    # ── ยังไม่มี salary_record → คำนวณอัตโนมัติจากข้อมูลพนักงาน ──
    if not (m and y):
        return jsonify({}), 404
    emp = q('SELECT status, salary, daily_rate, social_security FROM employees WHERE id=?', (eid,), one=True)
    if not emp:
        return jsonify({}), 404

    base = emp.get('salary') or 0
    soc  = emp.get('social_security') or 0
    daily_rate = emp.get('daily_rate') or 0
    if daily_rate <= 0 and base > 0:
        daily_rate = base / 30.0

    worked_days = 0
    if emp.get('status') in ('พาร์ทไทม์', 'นักศึกษาฝึกงาน'):
        wd_row = q('SELECT COUNT(DISTINCT day) as days FROM attendance WHERE employee_id=? AND month=? AND year=? AND check_in IS NOT NULL', (eid, m, y), one=True)
        worked_days = wd_row['days'] if wd_row else 0
        base = daily_rate * worked_days

    # ดึงชั่วโมง OT ที่อนุมัติแล้ว
    ot_row = q('SELECT SUM(ot_hours) as total_ot FROM attendance WHERE employee_id=? AND month=? AND year=? AND ot_approved=1',
               (eid, m, y), one=True)
    ot_hours = (ot_row.get('total_ot') or 0) if ot_row else 0
    ot_amount = round((daily_rate / 8) * 1.5 * ot_hours, 2) if ot_hours > 0 and daily_rate > 0 else 0

    # ดึงยอดเงินเบิกล่วงหน้าที่อนุมัติแล้ว
    adv_row = q("SELECT SUM(amount) as total_adv FROM advance_requests WHERE employee_id=? AND status='approved' AND CAST(strftime('%m', created_at) AS INTEGER)=? AND CAST(strftime('%Y', created_at) AS INTEGER)=?",
                (eid, m, y), one=True)
    adv_amount = (adv_row.get('total_adv') or 0) if adv_row else 0

    # หักลางานไม่รับเงิน + มาสาย
    unpaid_d, late_d = calc_salary_deductions(eid, m, y, base, emp.get('status'))

    net = round(base + ot_amount - soc - adv_amount - unpaid_d - late_d, 2)
    return jsonify({
        'employee_id': eid, 'month': m, 'year': y, 'status': emp.get('status'), 'worked_days': worked_days, 'daily_rate': daily_rate,
        'base_salary': base, 'ot_amount': ot_amount, 'bonus': 0, 'special_allowance': 0,
        'social_security': soc, 'advance': adv_amount, 'other_deductions': 0,
        'unpaid_leave_deduction': unpaid_d, 'late_deduction': late_d,
        'net_salary': net, 'auto_calculated': True
    })

@app.route('/api/salary/<int:eid>', methods=['PUT'])
@hr_required             # HR แก้เงินเดือนได้
def update_salary(eid):
    d = request.json or {}
    m, y = d.get('month', datetime.now().month), d.get('year', datetime.now().year)
    # คำนวณหักลางานไม่รับเงิน + มาสาย อัตโนมัติ (ถ้าไม่ได้ส่งมา)
    base_sal = d.get('base_salary', 0) or 0
    unpaid_d = d.get('unpaid_leave_deduction')
    late_d   = d.get('late_deduction')
    if unpaid_d is None or late_d is None:
        emp_status_row = q('SELECT status FROM employees WHERE id=?', (eid,), one=True)
        emp_status = emp_status_row['status'] if emp_status_row else None
        auto_unpaid, auto_late = calc_salary_deductions(eid, m, y, base_sal, emp_status)
        if unpaid_d is None: unpaid_d = auto_unpaid
        if late_d is None:   late_d = auto_late
    net = (d.get('base_salary',0) + d.get('ot_amount',0) + d.get('bonus',0) + d.get('special_allowance',0)
           - d.get('social_security',0) - d.get('advance',0)
           - d.get('other_deductions',0) - unpaid_d - late_d)
    ex = q('SELECT id FROM salary_records WHERE employee_id=? AND month=? AND year=?', (eid,m,y), one=True)
    if ex:
        run('''UPDATE salary_records SET base_salary=?,ot_amount=?,bonus=?,special_allowance=?,
               social_security=?,advance=?,other_deductions=?,
               unpaid_leave_deduction=?,late_deduction=?,net_salary=? WHERE id=?''',
            (d.get('base_salary'), d.get('ot_amount',0), d.get('bonus',0), d.get('special_allowance',0),
             d.get('social_security',0), d.get('advance',0), d.get('other_deductions',0),
             unpaid_d, late_d, net, ex['id']))
    else:
        run('''INSERT INTO salary_records
               (employee_id,month,year,base_salary,ot_amount,bonus,special_allowance,social_security,advance,other_deductions,unpaid_leave_deduction,late_deduction,net_salary)
               VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)''',
            (eid, m, y, d.get('base_salary'), d.get('ot_amount',0), d.get('bonus',0), d.get('special_allowance',0),
             d.get('social_security',0), d.get('advance',0), d.get('other_deductions',0),
             unpaid_d, late_d, net))
    return jsonify({'ok': True, 'net_salary': net, 'unpaid_leave_deduction': unpaid_d, 'late_deduction': late_d})

@app.route('/api/salary/<int:eid>', methods=['DELETE'])
@hr_required
def delete_salary(eid):
    m = request.args.get('month', type=int)
    y = request.args.get('year', type=int)
    if not m or not y:
        return jsonify({'error': 'missing month or year'}), 400
    run('DELETE FROM salary_records WHERE employee_id=? AND month=? AND year=?', (eid, m, y))
    return jsonify({'ok': True})

# ── Advances ────────────────────────────────────────────────────
@app.route('/api/advances')
@login_required
def get_advances():
    if is_hr():
        eid = request.args.get('employee_id', type=int)  # HR/admin ดูทุกคน หรือ filter ได้
    else:
        eid = session['user_id']   # employee เห็นแค่ของตัวเอง
    sql = 'SELECT ar.*,e.full_name FROM advance_requests ar JOIN employees e ON ar.employee_id=e.id'
    p   = []
    if eid: sql += ' WHERE ar.employee_id=?'; p.append(eid)
    return jsonify(q(sql + ' ORDER BY ar.created_at DESC', p))

@app.route('/api/advances', methods=['POST'])
@login_required
def create_advance():
    d = request.json or {}
    if not is_hr():
        d['employee_id'] = session['user_id']
    lid = run('INSERT INTO advance_requests (employee_id,amount,reason) VALUES (?,?,?)',
              (d['employee_id'], d['amount'], d.get('reason','')))
    return jsonify({'id': lid, 'status': 'pending'})

@app.route('/api/advances/<int:aid>', methods=['DELETE'])
@hr_required
def delete_advance(aid):
    run('DELETE FROM advance_requests WHERE id=?', (aid,))
    return jsonify({'ok': True})

# ── File Upload ────────────────────────────────────────────────
@app.route('/api/upload-slip', methods=['POST'])
@hr_required
def upload_slip():
    if 'file' not in request.files:
        return jsonify({'error': 'no file part'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'no selected file'}), 400
    
    t = request.form.get('type') # 'salary' or 'advance'
    record_id = request.form.get('id')
    
    if not t or not record_id:
        return jsonify({'error': 'missing type or id'}), 400

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in ['.png', '.jpg', '.jpeg', '.webp', '.pdf']:
        return jsonify({'error': 'invalid file type'}), 400

    new_name = f"{t}_{record_id}_{uuid.uuid4().hex[:8]}{ext}"
    filepath = os.path.join(app.config['UPLOAD_FOLDER'], new_name)
    file.save(filepath)

    db_path = f"uploads/slips/{new_name}"

    if t == 'salary':
        run('UPDATE salary_records SET transfer_slip=? WHERE id=?', (db_path, record_id))
    elif t == 'advance':
        run('UPDATE advance_requests SET transfer_slip=? WHERE id=?', (db_path, record_id))
    else:
        return jsonify({'error': 'invalid type'}), 400

    return jsonify({'ok': True, 'path': db_path})

@app.route('/api/attendance/parse-excel', methods=['POST'])
@hr_required
def parse_attendance_excel():
    if 'file' not in request.files:
        return jsonify({'error': 'กรุณาอัปโหลดไฟล์ Excel'}), 400
    file = request.files['file']
    if file.filename == '':
        return jsonify({'error': 'ไม่ได้เลือกไฟล์'}), 400
        
    employee_id = request.args.get('employee_id', type=int) or request.form.get('employee_id', type=int)
    if not employee_id:
        return jsonify({'error': 'กรุณาระบุพนักงานที่ต้องการนำเข้าข้อมูล'}), 400
        
    # Get active employee
    employee = q("SELECT id, emp_no, full_name, nickname, position FROM employees WHERE id=?", (employee_id,), one=True)
    if not employee:
        return jsonify({'error': 'ไม่พบข้อมูลพนักงานในระบบ'}), 400
    
    ext = os.path.splitext(file.filename)[1].lower()
    if ext != '.xlsx':
        return jsonify({'error': 'รองรับเฉพาะไฟล์ .xlsx เท่านั้น (กรุณา Save As เป็น .xlsx)'}), 400
        
    try:
        import openpyxl
        import io
        import re
        from datetime import time
        from openpyxl.utils.datetime import from_excel

        PUNCH_HDR_RE = re.compile(r'^Punch\s*(\d+)\s*$', re.IGNORECASE)
    except ImportError:
        import sys
        return jsonify({
            'error': 'ไม่พบไลบรารี openpyxl ใน Python ที่รันเซิร์ฟเวอร์อยู่',
            'detail': f'กรุณาติดตั้งด้วยคำสั่ง: "{sys.executable} -m pip install openpyxl"'
        }), 500

    try:
        
        # Read file stream into BytesIO to avoid issues with Flask FileStorage
        file_bytes = file.read()
        wb = openpyxl.load_workbook(io.BytesIO(file_bytes), data_only=True)
        sheet = wb.active
        
        # Find header row
        header_row_idx = None
        debug_log_path = os.path.join(STATIC, 'excel_debug.log')
        with open(debug_log_path, 'w', encoding='utf-8') as dbg_f:
            dbg_f.write("--- Excel Parsing Debug ---\n")
            
        for r_idx in range(1, 20):  # Check first 20 rows
            row_vals = [sheet.cell(row=r_idx, column=c_idx).value for c_idx in range(1, 15)]
            with open(debug_log_path, 'a', encoding='utf-8') as dbg_f:
                dbg_f.write(f"Row {r_idx}: {[x for x in row_vals if x is not None]}\n")
            
            # Convert values to clean strings
            row_str_vals = [str(val).strip() for val in row_vals if val is not None]
            
            # The header row must contain "วันที่" and "Punch" or "เข้า"/"ออก" (excluding "ส่งออก")
            has_date = any("วันที่" in val for val in row_str_vals)
            has_punch = any("Punch" in val or 
                            ("เข้า" in val and "ส่งออก" not in val) or 
                            ("ออก" in val and "ส่งออก" not in val) for val in row_str_vals)
            
            if has_date and has_punch:
                header_row_idx = r_idx
                break
                
        if not header_row_idx:
            header_row_idx = 5  # Fallback to row 5
            
        col_map = {}
        punch_by_num = {}
        for col_idx in range(1, sheet.max_column + 1):
            val = sheet.cell(row=header_row_idx, column=col_idx).value
            if not val:
                continue
            val_str = str(val).strip()
            punch_m = PUNCH_HDR_RE.match(val_str)
            if punch_m:
                punch_by_num[int(punch_m.group(1))] = col_idx
                continue
            if val_str in ("วันที่", "วัน") and 'date' not in col_map:
                col_map['date'] = col_idx
            elif val_str == "ชื่อ" and 'name' not in col_map:
                col_map['name'] = col_idx
            elif val_str in ("ID", "รหัส") and 'emp_id' not in col_map:
                col_map['emp_id'] = col_idx
            elif val_str == "แผนก" and 'dept' not in col_map:
                col_map['dept'] = col_idx
            elif val_str == "ตำแหน่ง" and 'pos' not in col_map:
                col_map['pos'] = col_idx

        # Second pass: fuzzy header names (do not touch Punch columns)
        for col_idx in range(1, sheet.max_column + 1):
            val = sheet.cell(row=header_row_idx, column=col_idx).value
            if not val:
                continue
            val_str = str(val).strip()
            if PUNCH_HDR_RE.match(val_str):
                continue
            if "วัน" in val_str and 'date' not in col_map:
                col_map['date'] = col_idx
            elif "ชื่อ" in val_str and 'name' not in col_map:
                col_map['name'] = col_idx
            elif ("ID" in val_str or "รหัส" in val_str) and 'emp_id' not in col_map:
                col_map['emp_id'] = col_idx

        punch_columns = [punch_by_num[n] for n in sorted(punch_by_num)]
        if 1 in punch_by_num:
            col_map['punch1'] = punch_by_num[1]
        if 2 in punch_by_num:
            col_map['punch2'] = punch_by_num[2]

        with open(debug_log_path, 'a', encoding='utf-8') as dbg_f:
            dbg_f.write(f"Header Row: {header_row_idx}\n")
            dbg_f.write(f"Col Map: {col_map}\n")
            dbg_f.write(f"Punch By Num: {punch_by_num}\n")
            dbg_f.write(f"Punch Cols: {punch_columns}\n")

        # Require at least Date to proceed
        required = ['date']
        missing = [r for r in required if r not in col_map]
        if missing:
            return jsonify({'error': f'ไม่พบหัวตารางที่จำเป็น: {", ".join(missing)}'}), 400

        parsed_records = []
        for r_idx in range(header_row_idx + 1, sheet.max_row + 1):
            date_val = sheet.cell(row=r_idx, column=col_map['date']).value
            name_val = sheet.cell(row=r_idx, column=col_map['name']).value if col_map.get('name') else None
            id_val = sheet.cell(row=r_idx, column=col_map['emp_id']).value if col_map.get('emp_id') else None
            
            if not date_val and not name_val and not id_val:
                continue
                
            parsed_date = None
            if isinstance(date_val, datetime):
                parsed_date = date_val
            elif isinstance(date_val, (int, float)):
                # Excel serial date (e.g. 45678.0)
                try:
                    parsed_date = from_excel(date_val)
                except Exception:
                    parsed_date = None
            elif date_val:
                date_str = str(date_val).strip()
                # Try common formats
                for fmt_str in ('%d-%m-%Y', '%Y-%m-%d', '%d/%m/%Y', '%d-%m-%y', '%d/%m/%y'):
                    try:
                        parsed_date = datetime.strptime(date_str, fmt_str)
                        break
                    except ValueError:
                        continue
            
            if not parsed_date:
                continue  # Need a valid date
                
            def format_time(t_val):
                if t_val is None or t_val == '':
                    return None
                if isinstance(t_val, datetime):
                    return t_val.strftime('%H:%M')
                if isinstance(t_val, time):
                    return t_val.strftime('%H:%M')
                if isinstance(t_val, timedelta):
                    total = int(t_val.total_seconds())
                    return f"{total // 3600:02d}:{(total % 3600) // 60:02d}"
                if isinstance(t_val, (int, float)):
                    if 0 < t_val < 1:
                        try:
                            t_obj = from_excel(t_val)
                            if isinstance(t_obj, datetime):
                                return t_obj.strftime('%H:%M')
                            if isinstance(t_obj, time):
                                return t_obj.strftime('%H:%M')
                        except Exception:
                            pass
                    n = int(t_val)
                    if 0 < n < 2400:
                        h, m = n // 100, n % 100
                        if 0 <= h < 24 and 0 <= m < 60:
                            return f"{h:02d}:{m:02d}"
                t_str = str(t_val).strip()
                if ':' in t_str:
                    parts = t_str.replace('.', ':').split(':')
                    if len(parts) >= 2:
                        try:
                            h, m = int(parts[0]), int(parts[1])
                            if 0 <= h < 24 and 0 <= m < 60:
                                return f"{h:02d}:{m:02d}"
                        except ValueError:
                            pass
                return None

            row_punches = []
            for p_col in punch_columns:
                t_val = format_time(sheet.cell(row=r_idx, column=p_col).value)
                if t_val:
                    row_punches.append(t_val)
            if len(row_punches) >= 2:
                t_in, t_out = row_punches[0], row_punches[-1]
            elif len(row_punches) == 1:
                t_in, t_out = row_punches[0], None
            else:
                p1_idx = col_map.get('punch1')
                p2_idx = col_map.get('punch2')
                t_in = format_time(sheet.cell(row=r_idx, column=p1_idx).value) if p1_idx else None
                t_out = format_time(sheet.cell(row=r_idx, column=p2_idx).value) if p2_idx else None

            rest = is_rest_day(parsed_date.year, parsed_date.month, parsed_date.day)
            hours_worked, ot_hours, ot_approved = calc_work_and_ot(t_in, t_out, rest)
            status = 'มา' if (t_in or t_out) else ''
            if not (t_in or t_out):
                if rest:
                    status = 'หยุด (วันอาทิตย์)' if parsed_date.weekday() == 6 else 'หยุด'
                
            parsed_records.append({
                'year': parsed_date.year,
                'month': parsed_date.month,
                'day': parsed_date.day,
                'date_str': parsed_date.strftime('%Y-%m-%d'),
                'excel_id': str(id_val) if id_val is not None else "",
                'excel_name': str(name_val) if name_val is not None else "",
                'dept': str(sheet.cell(row=r_idx, column=col_map['dept']).value or '') if col_map.get('dept') else '',
                'pos': str(sheet.cell(row=r_idx, column=col_map['pos']).value or '') if col_map.get('pos') else '',
                'check_in': t_in,
                'check_out': t_out,
                'hours_worked': hours_worked,
                'ot_hours': ot_hours,
                'ot_approved': ot_approved,
                'status': status,
                'matched_employee': employee
            })
            
        return jsonify({
            'success': True,
            'parser_version': 3,
            'punch_columns': punch_columns,
            'records': parsed_records
        })
    except Exception as e:
        import traceback
        try:
            with open(os.path.join(STATIC, 'excel_error.log'), 'w', encoding='utf-8') as err_f:
                traceback.print_exc(file=err_f)
        except:
            pass
        traceback.print_exc()
        return jsonify({'error': f'เกิดข้อผิดพลาดในการประมวลผลไฟล์: {str(e)}'}), 500


@app.route('/api/attendance/recalc-ot', methods=['POST'])
@hr_required
def recalc_attendance_ot():
    """คำนวณ OT และเวลาสายใหม่จากเวลาเข้า-ออกที่บันทึกไว้แล้ว"""
    d = request.json or {}
    eid = d.get('employee_id')
    month = d.get('month')
    year = d.get('year')
    if not eid or not month or not year:
        return jsonify({'error': 'ต้องระบุ employee_id, month, year'}), 400
    rows = q(
        'SELECT id, day, check_in, check_out, status, ot_approved FROM attendance WHERE employee_id=? AND month=? AND year=?',
        (eid, month, year),
    )
    updated = 0
    for row in rows:
        ci, co = row.get('check_in'), row.get('check_out')
        if not ci or not co:
            continue
        rest = is_rest_day(int(year), int(month), int(row['day']))
        hw, ot, _ = calc_work_and_ot(ci, co, rest)   # ไม่ใช้ appr จาก auto-calc

        # ใช้ค่า ot_approved ที่มีอยู่ใน DB (HR อนุมัติจริง) ไม่เขียนทับด้วยค่าอัตโนมัติ
        existing_appr = row.get('ot_approved', 0)

        late_min = 0
        if row.get('status') == 'มา' and ci:
            # หักสายเฉพาะวันที่ไม่ได้อนุมัติ OT
            if not existing_appr:
                late_min = calc_late_minutes(ci)

        run(
            # ไม่อัปเดต ot_approved — รักษาค่าที่ HR อนุมัติไว้
            'UPDATE attendance SET hours_worked=?, ot_hours=?, late_minutes=? WHERE id=?',
            (hw, ot, late_min, row['id']),
        )
        updated += 1
    return jsonify({'ok': True, 'updated': updated})


@app.route('/api/attendance/bulk', methods=['POST'])
@hr_required
def bulk_attendance():
    d = request.json or {}
    records = d.get('records', [])
    if not records:
        return jsonify({'error': 'ไม่มีข้อมูลบันทึก'}), 400
        
    try:
        db = get_db()
        cursor = db.cursor()
        success_count = 0
        for r in records:
            emp_id = r.get('employee_id')
            year = r.get('year')
            month = r.get('month')
            day = r.get('day')
            status = r.get('status', 'มา')
            check_in = r.get('check_in')
            check_out = r.get('check_out')
            hours_worked = r.get('hours_worked')
            ot_hours = r.get('ot_hours', 0.0)
            ot_approved = r.get('ot_approved', 0)
            
            if not emp_id or not year or not month or not day:
                continue

            if check_in and check_out:
                rest = is_rest_day(int(year), int(month), int(day))
                hw, ot, appr = calc_work_and_ot(check_in, check_out, rest)
                hours_worked = hw
                ot_hours = ot
                ot_approved = appr
                
            # คำนวณนาทีมาสาย
            late_min = 0
            if status == 'มา' and check_in:
                late_min = calc_late_minutes(check_in)

            cursor.execute(
                'SELECT id FROM attendance WHERE employee_id=? AND year=? AND month=? AND day=?',
                (emp_id, year, month, day)
            )
            ex = cursor.fetchone()
            
            if ex:
                cursor.execute(
                    '''UPDATE attendance 
                       SET check_in=?, check_out=?, status=?, hours_worked=?, ot_hours=?, ot_approved=?, late_minutes=? 
                       WHERE id=?''',
                    (check_in, check_out, status, hours_worked, ot_hours, ot_approved, late_min, ex[0])
                )
            else:
                cursor.execute(
                    '''INSERT INTO attendance 
                       (employee_id, year, month, day, status, check_in, check_out, hours_worked, ot_hours, ot_approved, late_minutes)
                       VALUES (?,?,?,?,?,?,?,?,?,?,?)''',
                    (emp_id, year, month, day, status, check_in, check_out, hours_worked, ot_hours, ot_approved, late_min)
                )
            success_count += 1
            
        db.commit()
        db.close()
        return jsonify({'success': True, 'count': success_count})
    except Exception as e:
        return jsonify({'error': f'เกิดข้อผิดพลาดในการบันทึกข้อมูล: {str(e)}'}), 500

@app.route('/api/advances/<int:aid>/approve', methods=['POST'])
@admin_required          # อนุมัติเบิกเงิน — admin เท่านั้น
def approve_advance(aid):
    status = 'approved' if (request.json or {}).get('action') == 'approve' else 'rejected'
    run('UPDATE advance_requests SET status=? WHERE id=?', (status, aid))
    return jsonify({'ok': True, 'status': status})

# ── Dashboard ───────────────────────────────────────────────────
@app.route('/api/dashboard')
@login_required
def dashboard():
    now = datetime.now()
    m, y, day = now.month, now.year, now.day
    return jsonify({
        'emp_count':        q('SELECT COUNT(*) c FROM employees', one=True)['c'],
        'today_present':    q('SELECT COUNT(DISTINCT employee_id) c FROM attendance WHERE month=? AND year=? AND day=? AND status="มา"', (m,y,day), one=True)['c'],
        'today_leave':      q('SELECT COUNT(DISTINCT employee_id) c FROM attendance WHERE month=? AND year=? AND day=? AND status LIKE "%ลา%"', (m,y,day), one=True)['c'],
        'pending_leaves':   q('SELECT COUNT(*) c FROM leave_requests WHERE status="pending"', one=True)['c'],
        'pending_advances': q('SELECT COUNT(*) c FROM advance_requests WHERE status="pending"', one=True)['c'],
    })

@app.route('/api/dashboard/details')
@hr_required
def dashboard_details():
    now = datetime.now()
    m, y = now.month, now.year

    # 1) เบิก 5 รายการล่าสุด
    latest_advances = q('''
        SELECT ar.id, ar.amount, ar.status, ar.reason, ar.created_at,
               e.full_name, e.nickname, e.position
        FROM advance_requests ar
        JOIN employees e ON ar.employee_id = e.id
        ORDER BY ar.created_at DESC LIMIT 5
    ''')

    # 2) สถิติมาสาย Top 5 (check_in > 08:30) ในเดือนนี้
    top_late = q('''
        SELECT e.full_name, e.nickname, e.position,
               COUNT(*) as late_count,
               MAX(a.check_in) as latest_checkin
        FROM attendance a
        JOIN employees e ON a.employee_id = e.id
        WHERE a.month = ? AND a.year = ?
          AND a.check_in IS NOT NULL AND a.check_in > '08:30'
          AND a.status = 'มา'
        GROUP BY a.employee_id
        ORDER BY late_count DESC, latest_checkin DESC
        LIMIT 5
    ''', (m, y))

    # 3) มาทำงานเร็ว Top 5 (เฉลี่ยเวลา check_in ต่ำสุด) ในเดือนนี้
    top_early = q('''
        SELECT e.full_name, e.nickname, e.position,
               MIN(a.check_in) as earliest_checkin,
               COUNT(*) as days_count,
               a.check_in as avg_checkin
        FROM attendance a
        JOIN employees e ON a.employee_id = e.id
        WHERE a.month = ? AND a.year = ?
          AND a.check_in IS NOT NULL AND a.check_in != ''
          AND a.status = 'มา'
        GROUP BY a.employee_id
        ORDER BY MIN(a.check_in) ASC
        LIMIT 5
    ''', (m, y))

    return jsonify({
        'month': m, 'year': y,
        'latest_advances': latest_advances,
        'top_late': top_late,
        'top_early': top_early,
    })

# ── Backup ──────────────────────────────────────────────────────
@app.route('/api/backup')
@admin_required          # backup — admin เท่านั้น
def backup():
    from flask import send_file
    name = f"hr_backup_{datetime.now().strftime('%Y%m%d_%H%M%S')}.db"
    return send_file(DB_PATH, as_attachment=True, download_name=name)

# ── Serve frontend ───────────────────────────────────────────────
@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def serve(path):
    f = os.path.join(STATIC, path)
    if path and os.path.isfile(f):
        return send_from_directory(STATIC, path)
    return send_from_directory(STATIC, 'index.html')

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=False)

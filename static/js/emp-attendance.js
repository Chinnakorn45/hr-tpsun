// ── Employee Attendance ────────────────────────────────────────

let _attM = new Date().getMonth() + 1;
let _attY = new Date().getFullYear();
let _notes = [];
let _activeDate = '';

async function loadAtt() {
  document.getElementById('att-ml').textContent = TH[_attM] + ' ' + (_attY + 543);
  const rows = await api(`/attendance/${me.id}?month=${_attM}&year=${_attY}`) || [];
  _notes = await api(`/calendar-notes?month=${_attM}&year=${_attY}`) || [];

  renderCal('att-cal', rows, _attM, _attY, _notes);

  const daysInMonth = new Date(_attY, _attM, 0).getDate();
  const today = new Date();
  const maxDay = (_attY === today.getFullYear() && _attM === today.getMonth() + 1) ? today.getDate() : daysInMonth;
  const detail = [];
  for (let d = maxDay; d >= 1; d--) {
    let r = rows.find(x => x.day === d);
    if (!r) r = { day: d, status: getExpectedStatus(_attY, _attM, d) };
    detail.push(r);
  }

  document.getElementById('att-detail').innerHTML = detail.length
    ? detail.map(r => {
      const h = (r.hours_worked != null)
        ? `<span class="${r.hours_worked < 0 ? 'tr' : 'tc'}">${fmt(r.hours_worked)}</span>` : '—';
      const ot = (r.ot_hours && r.ot_approved) ? `<span style="color:#10b981;font-weight:600;">+${fmt(r.ot_hours)}</span>` : '—';
      return `<tr><td>${r.day} ${TH[_attM]}</td><td>${sbdg(r.status)}</td><td>${r.check_in || '—'}</td><td>${r.check_out || '—'}</td><td>${h}</td><td class="tc">${ot}</td></tr>`;
    }).join('')
    : '<tr><td colspan="6" class="empty">ไม่มีข้อมูลเวลา</td></tr>';
}

function renderCal(id, rows, m, y, notes = []) {
  const map = {}; rows.forEach(r => map[r.day] = r.status);

  const notesMap = {};
  notes.forEach(n => {
    const parts = n.note_date.split('-');
    if (parts.length === 3) {
      const day = parseInt(parts[2], 10);
      notesMap[day] = n.note_text;
    }
  });

  const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const today = new Date();
  let h = '<div class="cal-hdr">อา</div><div class="cal-hdr">จ</div><div class="cal-hdr">อ</div><div class="cal-hdr">พ</div><div class="cal-hdr">พฤ</div><div class="cal-hdr">ศ</div><div class="cal-hdr">ส</div>';
  for (let i = 0; i < first; i++) h += '<div class="cal-day empty"></div>';
  for (let d = 1; d <= days; d++) {
    let s = map[d];
    if (!s) s = getExpectedStatus(y, m, d);
    const cls = s === 'มา' ? 'work' : s.includes('ลา') ? 'leave' : s === 'ขาดงาน' ? 'absent' : s.includes('หยุด') ? 'off' : '';
    const isToday = d === today.getDate() && m === today.getMonth() + 1 && y === today.getFullYear();
    const statusText = (s && s !== 'มา') ? `<div class="cal-day-status" style="font-size:10.5px;color:#ef4444;margin-top:2px;font-weight:600;line-height:1;" title="${s}"><span class="cal-day-status-text">${s}</span></div>` : '';

    const dateStr = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const hasNote = notesMap[d];
    const noteTextHtml = hasNote ? `<div class="cal-day-note" style="font-size:10px;color:#0284c7;margin-top:4px;font-weight:600;line-height:1.2;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%;padding:0 2px;" title="${hasNote}"><span class="cal-note-pin">📌</span><span class="note-text"> ${hasNote}</span></div>` : '';

    h += `<div class="cal-day ${cls}${isToday ? ' today' : ''}" onclick="openNoteModal('${dateStr}')" title="${(hasNote ? '[บันทึกโน๊ต: ' + hasNote + '] ' : '') + (s || '—')}"><span style="display:block;font-size:14px;">${d}</span>${statusText}${noteTextHtml}</div>`;
  }
  document.getElementById(id).innerHTML = h;
}

function attM(dir) {
  _attM += dir;
  if (_attM < 1) { _attM = 12; _attY--; }
  if (_attM > 12) { _attM = 1; _attY++; }
  loadAtt();
}

function openNoteModal(dateStr) {
  _activeDate = dateStr;
  document.getElementById('note-day').textContent = fmtD(dateStr);

  const existingNote = _notes.find(n => n.note_date === dateStr);
  const noteText = existingNote ? existingNote.note_text : '';
  document.getElementById('note-text').value = noteText;

  const deleteBtn = document.getElementById('btn-delete-note');
  if (existingNote) {
    deleteBtn.style.display = 'block';
  } else {
    deleteBtn.style.display = 'none';
  }

  document.getElementById('noteModal').classList.add('open');
}

async function saveNote() {
  const text = document.getElementById('note-text').value.trim();
  const res = await api('/calendar-notes', 'POST', {
    note_date: _activeDate,
    note_text: text
  });

  if (res && res.ok) {
    closeModal('noteModal');
    loadAtt();
    loadNotifCount();
  } else {
    SAlert(res.error || 'เกิดข้อผิดพลาดในการบันทึกโน๊ต', 'error');
  }
}

async function deleteNote() {
  const confirm = await SConfirm('คุณต้องการลบโน๊ตความจำนี้ใช่หรือไม่?');
  if (!confirm) return;

  const res = await api('/calendar-notes', 'POST', {
    note_date: _activeDate,
    note_text: ''
  });

  if (res && res.ok) {
    closeModal('noteModal');
    loadAtt();
    loadNotifCount();
  } else {
    SAlert(res.error || 'เกิดข้อผิดพลาดในการลบโน๊ต', 'error');
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('attendance');
  renderTopbar();
  initModals();
  loadAtt();
});

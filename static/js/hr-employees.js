// ── HR Employees ──────────────────────────────────────────────

function toggleEndDate() {
  const status = document.getElementById('em-status').value;
  const row = document.getElementById('em-enddate-row');
  if (row) row.style.display = status === 'ลาออก' ? '' : 'none';
}

async function loadHREmp() {
  const rows = await api('/employees');
  if (rows && rows.length) {
    allEmps = rows;
    sessionStorage.setItem('hr_emps', JSON.stringify(rows));
  }
  const cnt = document.getElementById('emp-count-sub');
  if (cnt) cnt.textContent = `พนักงานทั้งหมด ${allEmps.length} คน`;
  const addBtn = document.querySelector('[onclick="openAddEmpModal()"]');
  if (addBtn) addBtn.style.display = (me.role === 'admin' || me.role === 'hr') ? '' : 'none';
  renderEmpTable();
}

function renderEmpTable() {
  const q = (document.getElementById('emp-search')?.value || '').toLowerCase();
  const rf = document.getElementById('emp-filter-role')?.value || '';
  const rows = allEmps.filter(e => {
    const matchQ = !q || [e.full_name, e.position, e.username, e.nickname].some(v => v && v.toLowerCase().includes(q));
    const matchRF = !rf || (e.role || 'employee') === rf;
    return matchQ && matchRF;
  });
  const roleTag = r => {
    if (r === 'admin') return '<span class="bdg" style="background:#E1F5EE;color:#0F6E56;">🔑 Admin</span>';
    if (r === 'hr') return '<span class="bdg" style="background:#E6F1FB;color:#185FA5;">📋 HR</span>';
    return '<span class="bdg bdg-off">👤 Employee</span>';
  };
  const tbody = document.getElementById('hr-emp-tbl');
  if (!rows.length) { tbody.innerHTML = '<tr><td colspan="8" class="empty">ไม่พบพนักงาน</td></tr>'; return; }
  tbody.innerHTML = rows.map(e => {
    const isResigned = e.status === 'ลาออก';
    const rowClass = isResigned ? ' class="row-resigned"' : '';
    const nameBadge = isResigned ? ' <span class="bdg" style="background:var(--red);color:#fff;font-size:10px;padding:2px 6px;margin-left:4px;">ลาออก</span>' : '';
    let dispName = e.full_name;
    if (e.first_name || e.last_name) dispName = `${e.first_name || ''} ${e.last_name || ''}`.trim();
    return `
    <tr${rowClass}>
      <td style="color:var(--t3);font-size:12px;">${e.emp_no ? String(e.emp_no).padStart(4, '0') : '—'}</td>
      <td>
        <strong>${dispName}</strong>${nameBadge}
        <div style="font-size:11px;color:var(--t3);">${e.position || '—'}</div>
      </td>
      <td>${fmt(e.salary)} ฿</td>
      <td style="font-size:12px;color:var(--t2);">
        ${isResigned ? `<span style="color:var(--red);font-weight:600;display:block;">วันที่ลาออก:</span><span>${fmtD(e.end_date)}</span>` : fmtD(e.start_date)}
      </td>
      <td><code style="font-size:12px;">${e.username || '<span style=color:var(--t3)>ไม่มี</span>'}</code></td>
      <td>${roleTag(e.role)}</td>
      <td style="font-size:12px;">
        <span title="ลาป่วย" style="color:var(--gm);">🤒${e.leave_sick}</span>
        <span title="ลากิจ"  style="color:var(--blue);margin:0 4px;">📋${e.leave_personal}</span>
        <span title="พักร้อน" style="color:#7F77DD;">🏖${e.leave_vacation}</span>
      </td>
      <td style="white-space:nowrap;">
        <button class="btn btn-sm" onclick="openEditEmpModal(${e.id})" title="แก้ไขข้อมูล">✏️ แก้ไข</button>
        ${(me.role === 'admin' || (me.role === 'hr' && e.role !== 'admin')) ? `<button class="btn btn-sm btn-outline" style="border-color:#ef4444; color:#ef4444; margin-left:4px;" onclick="deleteEmp(${e.id}, '${e.full_name}')" title="ลบพนักงาน">🗑️ ลบ</button>` : ''}
      </td>
    </tr>`;
  }).join('');
}

function openAddEmpModal() {
  document.getElementById('empModalTitle').textContent = 'เพิ่มพนักงานใหม่';
  document.getElementById('em-id').value = '';
  document.getElementById('em-no').value = '';
  document.getElementById('em-nick').value = '';
  document.getElementById('em-fname').value = '';
  document.getElementById('em-lname').value = '';
  document.getElementById('em-fullname').value = '';
  document.getElementById('em-pos').value = '';
  document.getElementById('em-status').value = 'พนักงานประจำ';
  document.getElementById('em-sal').disabled = false;
  document.getElementById('em-start').value = new Date().toISOString().slice(0, 10);
  document.getElementById('em-enddate').value = '';
  toggleEndDate();
  
  // Clear profile fields
  document.getElementById('em-idcard').value = '';
  document.getElementById('em-dob').value = '';
  document.getElementById('em-phone').value = '';
  document.getElementById('em-email').value = '';
  document.getElementById('em-address').value = '';
  document.getElementById('em-welfare').value = '';
  document.getElementById('em-bank-name').value = '';
  document.getElementById('em-bank').value = '';
  document.getElementById('em-emg-name').value = '';
  document.getElementById('em-emg-rel').value = 'พ่อ/แม่';
  document.getElementById('em-emg-phone').value = '';

  document.getElementById('em-sal').value = '';
  document.getElementById('em-daily').value = '';
  document.getElementById('em-soc').value = '750';
  document.getElementById('em-lsick').value = '30';
  document.getElementById('em-lpersonal').value = '3';
  document.getElementById('em-lvac').value = '6';
  document.getElementById('em-user').value = '';
  document.getElementById('em-role').value = 'employee';
  document.getElementById('em-pw').value = '';
  document.getElementById('em-pw2').value = '';
  document.getElementById('em-pw-label').innerHTML = 'รหัสผ่าน <span style="color:var(--red);">*</span>';
  document.getElementById('em-err').classList.add('hidden');
  document.getElementById('empModal').classList.add('open');
}

function openEditEmpModal(eid) {
  const e = allEmps.find(x => x.id == eid);
  if (!e) return;
  document.getElementById('empModalTitle').textContent = `แก้ไขข้อมูล — ${e.full_name}`;
  document.getElementById('em-id').value = e.id;
  document.getElementById('em-no').value = e.emp_no || '';
  document.getElementById('em-nick').value = e.nickname || '';
  document.getElementById('em-fname').value = e.first_name || '';
  document.getElementById('em-lname').value = e.last_name || '';
  document.getElementById('em-fullname').value = e.full_name || '';
  document.getElementById('em-pos').value = e.position || '';
  document.getElementById('em-status').value = e.status || 'พนักงานประจำ';
  document.getElementById('em-sal').disabled = ['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(e.status);
  document.getElementById('em-start').value = e.start_date ? e.start_date.slice(0, 10) : '';
  document.getElementById('em-enddate').value = e.end_date ? e.end_date.slice(0, 10) : '';
  toggleEndDate();

  // Populate profile fields
  document.getElementById('em-idcard').value = e.id_card || '';
  document.getElementById('em-dob').value = e.dob ? e.dob.slice(0, 10) : '';
  document.getElementById('em-phone').value = e.phone || '';
  document.getElementById('em-email').value = e.email || '';
  document.getElementById('em-address').value = e.address || '';
  document.getElementById('em-welfare').value = e.welfare || '';
  document.getElementById('em-bank-name').value = e.bank_name || '';
  document.getElementById('em-bank').value = e.bank_account || '';
  document.getElementById('em-emg-name').value = e.emergency_name || '';
  document.getElementById('em-emg-rel').value = e.emergency_relation || 'พ่อ/แม่';
  document.getElementById('em-emg-phone').value = e.emergency_phone || '';

  document.getElementById('em-sal').value = e.salary || 0;
  document.getElementById('em-daily').value = e.daily_rate || 0;
  document.getElementById('em-soc').value = e.social_security || 0;
  document.getElementById('em-lsick').value = e.leave_sick ?? 30;
  document.getElementById('em-lpersonal').value = e.leave_personal ?? 3;
  document.getElementById('em-lvac').value = e.leave_vacation ?? 6;
  document.getElementById('em-user').value = e.username || '';
  document.getElementById('em-role').value = e.role || 'employee';
  document.getElementById('em-pw').value = '';
  document.getElementById('em-pw2').value = '';
  document.getElementById('em-pw-label').innerHTML = 'รหัสผ่านใหม่ <span style="color:var(--t3);font-weight:400;">(เว้นว่างถ้าไม่เปลี่ยน)</span>';
  document.getElementById('em-err').classList.add('hidden');

  const isAdminUser = me.role === 'admin' || me.role === 'hr';
  const isHRUser = false;
  const targetIsAdmin = e.role === 'admin';
  const hrBlocked = isHRUser && targetIsAdmin;

  ['em-user', 'em-role', 'em-pw', 'em-pw2'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.disabled = !isAdminUser;
    el.style.opacity = isAdminUser ? '1' : '0.45';
    el.style.cursor = isAdminUser ? '' : 'not-allowed';
    el.title = isAdminUser ? '' : 'ต้องการสิทธิ์ Admin';
  });

  if (hrBlocked) {
    document.querySelectorAll('#empModal input, #empModal select, #empModal textarea').forEach(el => {
      el.disabled = true;
      el.style.opacity = '0.4';
      el.style.cursor = 'not-allowed';
    });
    document.getElementById('em-err').textContent = '⚠️ HR ไม่มีสิทธิ์แก้ไขข้อมูลของ Admin';
    document.getElementById('em-err').classList.remove('hidden');
  }

  const addBtn = document.querySelector('[onclick="openAddEmpModal()"]');
  if (addBtn) addBtn.style.display = isAdminUser ? '' : 'none';

  document.getElementById('empModal').classList.add('open');
}

// auto-fill full_name จาก nickname + fname
function initAutoFillName() {
  ['em-nick', 'em-fname'].forEach(id => {
    document.getElementById(id)?.addEventListener('input', () => {
      const nick = document.getElementById('em-nick').value.trim();
      const fname = document.getElementById('em-fname').value.trim();
      const fn = document.getElementById('em-fullname');
      if (fn && (!fn.value || fn.value === fn.dataset.last)) {
        fn.value = nick && fname ? `${nick}-${fname}` : nick || fname;
        fn.dataset.last = fn.value;
      }
    });
  });
}

// auto-fill daily_rate จาก salary และสลับเมื่อเป็นพนักงานชั่วคราว
function initAutoFillDaily() {
  const salInput = document.getElementById('em-sal');
  const dailyInput = document.getElementById('em-daily');
  const statusSelect = document.getElementById('em-status');

  salInput?.addEventListener('input', () => {
    if (['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(statusSelect?.value)) return;
    const salVal = parseFloat(salInput.value) || 0;
    if (dailyInput && (!dailyInput.value || parseFloat(dailyInput.value) === 0 || dailyInput.value === dailyInput.dataset.last)) {
      if (salVal > 0) {
        dailyInput.value = (salVal / 30).toFixed(2);
        dailyInput.dataset.last = dailyInput.value;
      } else {
        dailyInput.value = '';
        dailyInput.dataset.last = '';
      }
    }
  });

  dailyInput?.addEventListener('input', () => {
    if (['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(statusSelect?.value)) {
      const d = parseFloat(dailyInput.value) || 0;
      if (salInput) salInput.value = (d * 30).toFixed(2);
    }
  });

  statusSelect?.addEventListener('change', (e) => {
    const isTemp = ['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(e.target.value);
    if (salInput) salInput.disabled = isTemp;
    if (isTemp) {
      const d = parseFloat(dailyInput.value) || 0;
      if (salInput) salInput.value = (d * 30).toFixed(2);
    }
  });
}

async function saveEmp() {
  const eid = document.getElementById('em-id').value;
  const pw = document.getElementById('em-pw').value;
  const pw2 = document.getElementById('em-pw2').value;
  const err = document.getElementById('em-err');
  err.classList.add('hidden');

  if (pw && pw !== pw2) {
    err.textContent = 'รหัสผ่านใหม่ไม่ตรงกัน'; err.classList.remove('hidden'); return;
  }
  if (!eid && !pw) {
    err.textContent = 'กรุณาตั้งรหัสผ่านสำหรับพนักงานใหม่'; err.classList.remove('hidden'); return;
  }

  const empNoStr = document.getElementById('em-no').value.trim();
  const body = {
    emp_no: empNoStr ? parseInt(empNoStr) : null,
    nickname: document.getElementById('em-nick').value.trim(),
    first_name: document.getElementById('em-fname').value.trim(),
    last_name: document.getElementById('em-lname').value.trim(),
    full_name: document.getElementById('em-fullname').value.trim(),
    position: document.getElementById('em-pos').value.trim(),
    status: document.getElementById('em-status').value,
    start_date: document.getElementById('em-start').value,
    end_date: document.getElementById('em-status').value === 'ลาออก' ? document.getElementById('em-enddate').value : null,
    
    // Profile Fields
    id_card: document.getElementById('em-idcard').value.trim(),
    dob: document.getElementById('em-dob').value,
    phone: document.getElementById('em-phone').value.trim(),
    email: document.getElementById('em-email').value.trim(),
    address: document.getElementById('em-address').value.trim(),
    welfare: document.getElementById('em-welfare').value.trim(),
    bank_name: document.getElementById('em-bank-name').value,
    bank_account: document.getElementById('em-bank').value.trim(),
    emergency_name: document.getElementById('em-emg-name').value.trim(),
    emergency_relation: document.getElementById('em-emg-rel').value,
    emergency_phone: document.getElementById('em-emg-phone').value.trim(),

    salary: parseFloat(document.getElementById('em-sal').value) || 0,
    daily_rate: parseFloat(document.getElementById('em-daily').value) || 0,
    social_security: parseFloat(document.getElementById('em-soc').value) || 0,
    leave_sick: document.getElementById('em-lsick').value !== '' ? parseInt(document.getElementById('em-lsick').value) : 30,
    leave_personal: document.getElementById('em-lpersonal').value !== '' ? parseInt(document.getElementById('em-lpersonal').value) : 3,
    leave_vacation: document.getElementById('em-lvac').value !== '' ? parseInt(document.getElementById('em-lvac').value) : 6,
    username: document.getElementById('em-user').value.trim() || null,
    role: document.getElementById('em-role').value,
  };
  if (pw) body.new_password = pw;

  let r;
  if (eid) {
    r = await api(`/employees/${eid}`, 'PUT', body);
  } else {
    if (pw) body.password = pw;
    r = await api('/employees', 'POST', body);
  }

  if (r.error) {
    err.textContent = r.error; err.classList.remove('hidden'); return;
  }

  closeModal('empModal');
  allEmps = await api('/employees') || [];
  sessionStorage.setItem('hr_emps', JSON.stringify(allEmps));
  loadHREmp();
}

async function deleteEmp(eid, name) {
  if (await SConfirm(`คุณแน่ใจหรือไม่ว่าต้องการลบพนักงาน "${name}" ออกจากระบบ? ข้อมูลที่เกี่ยวข้องทั้งหมดจะถูกลบด้วย`)) {
    const r = await api(`/employees/${eid}`, 'DELETE');
    if (r.error) {
      await SAlert(r.error);
    } else {
      allEmps = await api('/employees') || [];
      sessionStorage.setItem('hr_emps', JSON.stringify(allEmps));
      loadHREmp();
    }
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('hr-employees');
  renderTopbar();
  initModals();
  initAutoFillName();
  initAutoFillDaily();
  loadHREmp();
});

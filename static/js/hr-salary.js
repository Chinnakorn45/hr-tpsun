// ── HR Salary Summary ─────────────────────────────────────────

let _salM = new Date().getMonth() + 1;
let _salY = new Date().getFullYear();

async function loadHRSalary() {
  document.getElementById('sal-ml').textContent = TH[_salM] + ' ' + (_salY + 543);
  const d = await api(`/salary/summary?month=${_salM}&year=${_salY}`);
  if (!d) return;
  document.getElementById('sal-base').textContent = fmt(d.total_base) + ' ฿';
  document.getElementById('sal-net').textContent = fmt(d.total_net) + ' ฿';
  document.getElementById('sal-tbl').innerHTML = d.records.map(r => {
    // ใช้ r.base_salary (ที่ app.py คำนวณรายวันมาให้แล้วถ้ายังไม่เคยบันทึก) หรือ r.default_base_salary
    const base = r.base_salary != null ? r.base_salary : r.default_base_salary;
    let baseDisplay = fmt(base);
    if (['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(r.status)) {
      baseDisplay += `<br><span style="font-size:10.5px;color:#64748b;">(รายวัน: ${fmt(r.daily_rate || 0)}฿ × ${r.worked_days || 0} วัน)</span>`;
    }

    const unpaidD = r.unpaid_leave_deduction || 0;
    const lateD = r.late_deduction || 0;
    const unpaidCell = unpaidD > 0
      ? `<span style="color:#dc2626;font-weight:600;">-${fmt(unpaidD)}</span>`
      : `<span style="color:#94a3b8;">—</span>`;
    const lateCell = lateD > 0
      ? `<span style="color:#d97706;font-weight:600;">-${fmt(lateD)}</span>`
      : `<span style="color:#94a3b8;">—</span>`;
    return `<tr><td><strong>${r.full_name}</strong></td><td>${r.position || '—'}</td>
    <td>${baseDisplay}</td>
    <td class="${(r.ot_amount || 0) < 0 ? 'tr' : 'tc'}">${fmt(r.ot_amount || 0)}</td>
    <td style="color:#10b981;">${r.bonus ? '+' + fmt(r.bonus) : '—'}</td>
    <td style="color:#10b981;">${r.special_allowance ? '+' + fmt(r.special_allowance) : '—'}</td>
    <td>${unpaidCell}</td>
    <td>${lateCell}</td>
    <td style="color:#ef4444;">${r.social_security ? '-' + fmt(r.social_security) : '—'}</td>
    <td style="color:#ef4444;">${r.advance ? '-' + fmt(r.advance) : '—'}</td>
    <td style="color:#ef4444;">${r.other_deductions ? '-' + fmt(r.other_deductions) : '—'}</td>
    <td><strong class="tc">${fmt(r.net_salary || 0)}</strong></td>
    <td>
      <div style="display:flex; gap:4px;">
        <button class="btn btn-sm" onclick="openEditSal(${r.employee_id},'${r.full_name}',${base || 0},${r.ot_amount || 0},${r.bonus || 0},${r.special_allowance || 0},${r.social_security || 0},${r.advance || 0},${r.other_deductions || 0}, ${r.daily_rate || 0}, ${r.approved_ot_hours || 0},${unpaidD},${lateD})">แก้ไข</button>
        ${ r.salary_record_id ? `<button class="btn btn-sm btn-outline" style="border-color:#ef4444; color:#ef4444;" onclick="resetSal(${r.employee_id})">รีเซ็ต</button>` : '' }
        ${ r.salary_record_id ? `<button class="btn btn-sm" style="background:#10b981;" onclick="openUploadSlip(${r.salary_record_id}, 'salary')">แนบสลิป</button>` : '' }
        ${ r.transfer_slip ? `<button class="btn btn-sm btn-outline" onclick="window.open('/${r.transfer_slip}', '_blank')">ดูสลิป</button>` : '' }
      </div>
    </td></tr>`;
  }).join('');
}

function salM(dir) {
  _salM += dir;
  if (_salM < 1) { _salM = 12; _salY--; }
  if (_salM > 12) { _salM = 1; _salY++; }
  loadHRSalary();
}

function openEditSal(id, name, base, ot, bonus, special, soc, adv, other, daily_rate, approved_ot_hours, unpaid_leave, late_ded) {
  document.getElementById('es-name').textContent = name;
  document.getElementById('es-eid').value = id;
  document.getElementById('es-base').value = base;
  
  let effectiveDailyRate = daily_rate || 0;
  if (effectiveDailyRate <= 0 && base > 0) {
    effectiveDailyRate = base / 30.0;
  }
  
  if (!ot && approved_ot_hours > 0 && effectiveDailyRate > 0) {
    const calcOt = (effectiveDailyRate / 8) * 1.5 * approved_ot_hours;
    document.getElementById('es-ot').value = calcOt.toFixed(2);
  } else {
    document.getElementById('es-ot').value = ot;
  }
  
  document.getElementById('es-bonus').value = bonus;
  document.getElementById('es-special').value = special;
  document.getElementById('es-soc').value = soc;
  document.getElementById('es-adv').value = adv;
  document.getElementById('es-other').value = other;
  document.getElementById('es-unpaid').value = unpaid_leave || 0;
  document.getElementById('es-late').value = late_ded || 0;
  document.getElementById('editSalModal').classList.add('open');
}

async function saveEditSal() {
  const id = document.getElementById('es-eid').value;
  await api(`/salary/${id}`, 'PUT', {
    month: _salM, year: _salY,
    base_salary: +document.getElementById('es-base').value,
    ot_amount: +document.getElementById('es-ot').value,
    bonus: +document.getElementById('es-bonus').value,
    special_allowance: +document.getElementById('es-special').value,
    social_security: +document.getElementById('es-soc').value,
    advance: +document.getElementById('es-adv').value,
    other_deductions: +document.getElementById('es-other').value,
    unpaid_leave_deduction: +document.getElementById('es-unpaid').value,
    late_deduction: +document.getElementById('es-late').value,
  });
  closeModal('editSalModal');
  loadHRSalary();
}

async function resetSal(eid) {
  if (await SConfirm('ยืนยันการรีเซ็ต? ข้อมูลเงินเดือนที่บันทึกไว้และสลิปที่แนบของเดือนนี้จะถูกลบ และคำนวณใหม่จากข้อมูลล่าสุด')) {
    await api(`/salary/${eid}?month=${_salM}&year=${_salY}`, 'DELETE');
    loadHRSalary();
  }
}

function openUploadSlip(id, type) {
  document.getElementById('us-id').value = id;
  document.getElementById('us-type').value = type;
  document.getElementById('us-file').value = '';
  document.getElementById('uploadSlipModal').classList.add('open');
}

async function submitUploadSlip() {
  const fileInput = document.getElementById('us-file');
  if (!fileInput.files[0]) {
    await SAlert('กรุณาเลือกไฟล์สลิป');
    return;
  }
  
  const fd = new FormData();
  fd.append('file', fileInput.files[0]);
  fd.append('id', document.getElementById('us-id').value);
  fd.append('type', document.getElementById('us-type').value);

  try {
    const res = await fetch('/api/upload-slip', {
      method: 'POST',
      headers: { 'Authorization': localStorage.getItem('token') },
      body: fd
    });
    const d = await res.json();
    if (d.ok) {
      closeModal('uploadSlipModal');
      loadHRSalary();
    } else {
      await SAlert(d.error || 'เกิดข้อผิดพลาด');
    }
  } catch (err) {
    await SAlert('Failed to upload file');
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('hr-salary');
  renderTopbar();
  initModals();
  loadHRSalary();
});

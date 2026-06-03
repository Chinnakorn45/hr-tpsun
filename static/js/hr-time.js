// ── HR Time Management ────────────────────────────────────────

let _hrTM = new Date().getMonth() + 1;
let _hrTY = new Date().getFullYear();
let _hrTE = null;
let _etDay = null;

async function loadHRTime() {
  document.getElementById('hr-time-ml').textContent = TH[_hrTM] + ' ' + (_hrTY + 543);
  const eid = document.getElementById('hr-time-emp').value;
  const btnClear = document.getElementById('btn-clear-att');
  if (!eid) {
    document.getElementById('hr-time-tbl').innerHTML = '<tr><td colspan="6" class="empty">เลือกพนักงาน</td></tr>';
    if (btnClear) btnClear.style.display = 'none';
    return;
  }
  if (btnClear) btnClear.style.display = 'inline-block';
  _hrTE = parseInt(eid);
  const rows = await api(`/attendance/${eid}?month=${_hrTM}&year=${_hrTY}`) || [];
  const map = {}; rows.forEach(r => map[r.day] = r);
  const days = new Date(_hrTY, _hrTM, 0).getDate();
  let html = '';
  for (let d = 1; d <= days; d++) {
    const r = map[d] || { day: d, status: getExpectedStatus(_hrTY, _hrTM, d), check_in: null, check_out: null, hours_worked: null, ot_hours: null, ot_approved: 0, late_minutes: 0 };
    let hrsHtml = r.hours_worked != null ? fmt(r.hours_worked) : '—';
    if (r.ot_hours != null && Number(r.ot_hours) > 0) {
      const otClass = r.ot_approved ? 'bdg-ot-approved' : 'bdg-ot-pending';
      hrsHtml += `<br><span class="bdg ${otClass}" style="font-size:10px; margin-top:4px;">OT: ${fmt(r.ot_hours)}ชม.</span>`;
    }
    // แสดง badge มาสาย
    let checkInHtml = r.check_in || '—';
    if (r.late_minutes && Number(r.late_minutes) > 0) {
      checkInHtml = `<span style="color:#d97706;font-weight:600;">${r.check_in}</span><br><span class="bdg" style="background:#fef3c7;color:#92400e;font-size:10px;margin-top:2px;">⏰ สาย ${r.late_minutes} นาที</span>`;
    }
    html += `<tr><td>${d}</td><td>${sbdg(r.status || '—')}</td><td>${checkInHtml}</td><td>${r.check_out || '—'}</td>
      <td>${hrsHtml}</td>
      <td><button class="btn btn-sm" onclick="openEditTime(${d},'${r.status || ''}','${r.check_in || ''}','${r.check_out || ''}','${r.ot_hours}','${r.ot_approved}')">แก้ไข</button></td></tr>`;
  }
  document.getElementById('hr-time-tbl').innerHTML = html || '<tr><td colspan="6" class="empty">ไม่มีข้อมูล</td></tr>';
}

async function recalcMonthOT() {
  const eid = document.getElementById('hr-time-emp').value;
  if (!eid) {
    await SAlert('กรุณาเลือกพนักงาน');
    return;
  }
  const res = await api('/attendance/recalc-ot', 'POST', {
    employee_id: parseInt(eid, 10),
    month: _hrTM,
    year: _hrTY
  });
  if (res?.ok) {
    await SAlert(`คำนวณ OT ใหม่แล้ว ${res.updated} วัน`);
    loadHRTime();
  } else {
    await SAlert(res?.error || 'เกิดข้อผิดพลาด');
  }
}

async function clearMonthAttendance() {
  const eid = document.getElementById('hr-time-emp').value;
  if (!eid) {
    await SAlert('กรุณาเลือกพนักงาน');
    return;
  }
  if (!await SConfirm(`คุณต้องการล้างข้อมูลเวลาทำงานทั้งหมดของเดือนนี้ (${TH[_hrTM]}) สำหรับพนักงานรายนี้ใช่หรือไม่?\n\nสิทธิ์การลาที่ถูกหักไปในเดือนนี้จะถูกคืนกลับให้พนักงาน\n*ข้อมูลที่ล้างแล้วจะไม่สามารถเรียกคืนได้*`)) return;
  
  const res = await api('/attendance/clear', 'POST', {
    employee_id: parseInt(eid, 10),
    month: _hrTM,
    year: _hrTY
  });
  if (res?.ok) {
    await SAlert('ล้างข้อมูลเรียบร้อยแล้ว');
    loadHRTime();
  } else {
    await SAlert(res?.error || 'เกิดข้อผิดพลาดในการล้างข้อมูล');
  }
}

function hrTimeM(dir) {
  _hrTM += dir;
  if (_hrTM < 1) { _hrTM = 12; _hrTY--; }
  if (_hrTM > 12) { _hrTM = 1; _hrTY++; }
  loadHRTime();
}

function openEditTime(day, status, ci, co, ot_hours, ot_approved) {
  _etDay = day;
  document.getElementById('et-day').textContent = `${day} ${TH[_hrTM]}`;
  document.getElementById('et-status').value = status || 'มา';
  document.getElementById('et-in').value = ci || '';
  document.getElementById('et-out').value = co || '';
  
  const hol = getHoliday(_hrTY, _hrTM, day);
  const isSunday = new Date(_hrTY, _hrTM - 1, day).getDay() === 0;
  document.getElementById('et-is-holiday').checked = isSunday || !!hol;
  
  if (ot_hours && ot_hours !== 'null' && parseFloat(ot_hours) > 0) {
    document.getElementById('et-ot').value = ot_hours;
  } else {
    calcOT();
  }
  
  document.getElementById('et-approve-ot').checked = ot_approved == '1';
  onStatusChange();
  document.getElementById('editTimeModal').classList.add('open');
}

// ประเภทการลาที่หักสิทธิ์
const LEAVE_DEDUCT_TYPES = ['ลาป่วย','ลากิจ','ลาพักร้อน','ลาบวช','ลาแต่งงาน','ลาบวชชี'];
// ประเภทที่หักเงินเดือน
const SALARY_DEDUCT_STATUS = 'ลางานไม่รับเงิน';

function onStatusChange() {
  const status = document.getElementById('et-status').value;
  let notice = document.getElementById('et-leave-notice');
  if (LEAVE_DEDUCT_TYPES.includes(status)) {
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'et-leave-notice';
      notice.style.cssText = 'margin-top:8px;padding:8px 12px;background:#fef3c7;border:1px solid #f59e0b;border-radius:6px;font-size:13px;color:#92400e;';
      const statusSel = document.getElementById('et-status').closest('.fg');
      statusSel.appendChild(notice);
    }
    notice.textContent = `⚠️ การบันทึก "${status}" จะหักสิทธิ์การลาของพนักงาน 1 วัน`;
    notice.style.display = 'block';
  } else if (status === SALARY_DEDUCT_STATUS) {
    if (!notice) {
      notice = document.createElement('div');
      notice.id = 'et-leave-notice';
      notice.style.cssText = 'margin-top:8px;padding:8px 12px;background:#fee2e2;border:1px solid #ef4444;border-radius:6px;font-size:13px;color:#991b1b;';
      const statusSel = document.getElementById('et-status').closest('.fg');
      statusSel.appendChild(notice);
    }
    notice.style.cssText = 'margin-top:8px;padding:8px 12px;background:#fee2e2;border:1px solid #ef4444;border-radius:6px;font-size:13px;color:#991b1b;display:block;';
    notice.textContent = '💸 ลางานไม่รับเงิน: จะหักเงินเดือน 1 วัน (เงินเดือน ÷ 30) อัตโนมัติ';
  } else {
    if (notice) notice.style.display = 'none';
  }
}

function computeWorkAndOT(ci, co, isHoliday) {
  if (!ci || !co) return { hours_worked: null, ot_hours: 0, ot_approved: 0 };
  const [ih, im] = ci.split(':').map(Number);
  const [oh, om] = co.split(':').map(Number);
  let mi = ih * 60 + im, mo = oh * 60 + om;
  if (mo < mi) mo += 24 * 60;
  
  // ปรับเวลาเข้างานเริ่มต้น: หากเข้างานก่อน 08:00 น. ให้คิดเริ่มต้นที่ 08:00 น.
  const startM = 8 * 60;
  const miAdjusted = Math.max(mi, startM);
  
  let gross = (mo - miAdjusted) / 60;
  let work = gross >= 5 ? gross - 1 : gross;
  work = Math.max(0, Math.round(work * 100) / 100);
  if (isHoliday) {
    return { hours_worked: work, ot_hours: work, ot_approved: work > 0 ? 1 : 0 };
  }
  
  // วันทำงานปกติ: ต้องทำงานครบ 8 ชั่วโมงก่อน จึงจะเริ่มคิด OT
  let ot = 0;
  if (work > 8) {
    ot = Math.max(0, Math.round((work - 8) * 100) / 100);
  }
  return { hours_worked: work, ot_hours: ot, ot_approved: ot > 0 ? 1 : 0 };
}

function calcOT() {
  const ci = document.getElementById('et-in').value;
  const co = document.getElementById('et-out').value;
  const isHoliday = document.getElementById('et-is-holiday').checked;
  const r = computeWorkAndOT(ci, co, isHoliday);
  document.getElementById('et-ot').value = r.ot_hours > 0 ? r.ot_hours : '';
  document.getElementById('et-approve-ot').checked = r.ot_approved === 1;
}

async function saveEditTime() {
  const ci = document.getElementById('et-in').value;
  const co = document.getElementById('et-out').value;
  const isHoliday = document.getElementById('et-is-holiday').checked;
  const calc = computeWorkAndOT(ci, co, isHoliday);
  await api('/attendance/edit', 'POST', {
    employee_id: _hrTE, month: _hrTM, year: _hrTY, day: _etDay,
    status: document.getElementById('et-status').value,
    check_in: ci || null, check_out: co || null,
    hours_worked: calc.hours_worked,
    ot_hours: parseFloat(document.getElementById('et-ot').value) || calc.ot_hours,
    ot_approved: document.getElementById('et-approve-ot').checked ? 1 : 0
  });
  closeModal('editTimeModal');
  loadHRTime();
}

// ── Excel Import ───────────────────────────────────────────────
let _importedRecords = [];

async function openImportExcelModal() {
  const eid = document.getElementById('hr-time-emp').value;
  if (!eid) {
    await SAlert('กรุณาเลือกพนักงานที่ต้องการนำเข้าข้อมูลก่อน');
    return;
  }
  
  const empSelect = document.getElementById('hr-time-emp');
  const empName = empSelect.options[empSelect.selectedIndex].text;
  
  _importedRecords = [];
  document.getElementById('excel-file-input').value = '';
  document.getElementById('excel-preview-container').style.display = 'none';
  document.getElementById('excel-upload-zone').style.display = 'flex';
  document.getElementById('excel-save-btn').disabled = true;
  document.getElementById('excel-select-all').checked = true;
  document.getElementById('excel-filter-punches').checked = false;
  
  // Set modal title with selected employee name
  document.querySelector('#importExcelModal .modal-title').innerHTML = `นำเข้าข้อมูลเวลาทำงานสำหรับ: <span style="color:var(--gm);">${empName}</span>`;
  
  document.getElementById('importExcelModal').classList.add('open');
}

function closeImportExcelModal() {
  closeModal('importExcelModal');
}

async function handleExcelSelect(e) {
  const files = e.target.files;
  if (!files || !files.length) return;
  const file = files[0];
  
  const formData = new FormData();
  formData.append('file', file);
  
  const eid = document.getElementById('hr-time-emp').value;
  const zone = document.getElementById('excel-upload-zone');
  const originalHtml = zone.innerHTML;
  zone.innerHTML = `<div class="spinner" style="margin: 20px auto;"></div><div style="font-weight:500; color:var(--p);">กำลังประมวลผลไฟล์...</div>`;
  
  try {
    const baseUrl = (window.location.port && window.location.port !== '5000' && window.location.port !== '5050')
      ? 'http://localhost:5000'
      : '';
    const res = await fetch(`${baseUrl}/api/attendance/parse-excel?employee_id=${eid}`, {
      method: 'POST',
      credentials: 'include',
      body: formData
    });
    
    const data = await res.json();
    if (!data.parser_version || data.parser_version < 3) {
      await SAlert('เซิร์ฟเวอร์ยังเป็นเวอร์ชันเก่า กรุณารีสตาร์ท Flask แล้วรีเฟรชหน้า (Ctrl+F5)');
      zone.innerHTML = originalHtml;
      return;
    }
    if (!res.ok || !data.success) {
      await SAlert(data.error || 'เกิดข้อผิดพลาดในการอ่านไฟล์');
      zone.innerHTML = originalHtml;
      return;
    }
    
    _importedRecords = data.records.map(r => {
      const hol = getHoliday(r.year, r.month, r.day);
      const isSun = new Date(r.year, r.month - 1, r.day).getDay() === 0;
      const isHoliday = isSun || !!hol;
      let status = r.status || '';
      if (!status && (r.check_in || r.check_out)) status = 'มา';
      if (!r.check_in && !r.check_out) {
        if (hol) status = `หยุด (${hol})`;
        else if (isSun) status = 'หยุด (วันอาทิตย์)';
      }
      let hours_worked = r.hours_worked ?? null;
      let ot_hours = r.ot_hours ?? 0;
      let ot_approved = r.ot_approved ?? 0;
      if (r.check_in && r.check_out) {
        const calc = computeWorkAndOT(r.check_in, r.check_out, isHoliday);
        hours_worked = calc.hours_worked;
        ot_hours = calc.ot_hours;
        ot_approved = calc.ot_approved;
      }
      return {
        ...r,
        hours_worked,
        ot_hours,
        ot_approved,
        status,
        matched_employee_id: r.matched_employee ? r.matched_employee.id : '',
        selected: !!(r.check_in || r.check_out)
      };
    });
    
    zone.innerHTML = originalHtml;
    zone.style.display = 'none';
    document.getElementById('excel-preview-container').style.display = 'block';
    document.getElementById('excel-save-btn').disabled = false;
    
    renderExcelPreview();
  } catch (err) {
    console.error(err);
    await SAlert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
    zone.innerHTML = originalHtml;
  }
}

function renderExcelPreview() {
  const showOnlyPunches = document.getElementById('excel-filter-punches').checked;
  const tbl = document.getElementById('excel-preview-tbl');
  let html = '';
  
  let visibleCount = 0;
  
  const sorted = [..._importedRecords].sort((a, b) => {
    if (a.date_str !== b.date_str) return a.date_str.localeCompare(b.date_str);
    return a.excel_name.localeCompare(b.excel_name);
  });
  
  sorted.forEach((r, idx) => {
    const hasPunch = !!(r.check_in || r.check_out);
    if (showOnlyPunches && !hasPunch) return;
    
    visibleCount++;
    const originalIdx = _importedRecords.findIndex(x => x === r);
    const dateFormatted = `${r.day}/${r.month}/${r.year}`;
    
    const rowBg = !r.check_in || !r.check_out ? '#fef2f2' : '';
    const borderStyle = "padding: 8px; border-bottom: 1px solid #e2e8f0; vertical-align: middle;";
    
    const empNameDisplay = r.matched_employee ? `${r.matched_employee.full_name} (${String(r.matched_employee.emp_no).padStart(4, '0')})` : '—';
    
    html += `
      <tr style="background: ${rowBg};">
        <td style="${borderStyle} text-align: center;">
          <input type="checkbox" ${r.selected ? 'checked' : ''} onchange="updateExcelSelected(${originalIdx}, this.checked)" style="width:15px; height:15px; cursor:pointer;">
        </td>
        <td style="${borderStyle} white-space:nowrap; font-weight:500;">${dateFormatted}</td>
        <td style="${borderStyle} line-height: 1.3;">
          <div style="font-weight: 600; color: #334155;">${r.excel_name}</div>
          <div style="font-size: 11px; color: #64748b;">ID: ${r.excel_id} | ${r.dept} | ${r.pos}</div>
        </td>
        <td style="${borderStyle} min-width: 180px; font-weight: 500; color: #334155;">${empNameDisplay}</td>
        <td style="${borderStyle} text-align: center; font-weight: 600; color: #1e293b;">${r.check_in || '—'}</td>
        <td style="${borderStyle} text-align: center; font-weight: 600; color: #1e293b;">${r.check_out || '—'}</td>
        <td style="${borderStyle} text-align: center; font-weight: 500; color: #475569;">${r.hours_worked !== null ? r.hours_worked : '—'}</td>
        <td style="${borderStyle} text-align: center;">
          <input type="number" step="0.5" min="0" value="${r.ot_hours}" onchange="updateExcelOT(${originalIdx}, this.value)" style="width:55px; text-align:center; padding:4px; border-radius:4px; border:1px solid #cbd5e1; font-size:12px;">
        </td>
        <td style="${borderStyle} text-align: center;">
          <input type="checkbox" ${r.ot_approved ? 'checked' : ''} onchange="updateExcelOTApproved(${originalIdx}, this.checked)" style="width:15px; height:15px; cursor:pointer;">
        </td>
      </tr>
    `;
  });
  
  tbl.innerHTML = html || '<tr><td colspan="9" style="text-align:center; padding:40px; color:#64748b; font-weight:500;">ไม่พบข้อมูลตามเงื่อนไขที่เลือก</td></tr>';
  document.getElementById('excel-row-count').textContent = visibleCount;
}

function updateExcelEmployee(idx, val) {
  _importedRecords[idx].matched_employee_id = val ? parseInt(val) : '';
  renderExcelPreview();
}

function updateExcelSelected(idx, checked) {
  _importedRecords[idx].selected = checked;
}

function updateExcelOT(idx, val) {
  _importedRecords[idx].ot_hours = parseFloat(val) || 0;
}

function updateExcelOTApproved(idx, checked) {
  _importedRecords[idx].ot_approved = checked ? 1 : 0;
}

function filterExcelPreview() {
  renderExcelPreview();
}

function toggleSelectAllExcel(checked) {
  const showOnlyPunches = document.getElementById('excel-filter-punches').checked;
  _importedRecords.forEach(r => {
    const hasPunch = !!(r.check_in || r.check_out);
    if (!showOnlyPunches || hasPunch) {
      r.selected = checked;
    }
  });
  renderExcelPreview();
}

async function saveImportedExcel() {
  const toSave = _importedRecords.filter(r => r.selected);
  if (!toSave.length) {
    await SAlert('กรุณาเลือกอย่างน้อย 1 รายการเพื่อบันทึก');
    return;
  }
  
  const payload = {
    records: toSave.map(r => ({
      employee_id: r.matched_employee_id,
      year: r.year,
      month: r.month,
      day: r.day,
      status: r.status,
      check_in: r.check_in || null,
      check_out: r.check_out || null,
      hours_worked: r.hours_worked,
      ot_hours: r.ot_hours,
      ot_approved: r.ot_approved
    }))
  };
  
  try {
    const btn = document.getElementById('excel-save-btn');
    btn.disabled = true;
    btn.textContent = 'กำลังบันทึก...';
    
    const res = await api('/attendance/bulk', 'POST', payload);
    if (res && res.success) {
      await SAlert(`บันทึกข้อมูลเวลาทำงานเสร็จสิ้น จำนวน ${res.count} รายการ`);
      closeImportExcelModal();
      loadHRTime();
    } else {
      await SAlert(res?.error || 'เกิดข้อผิดพลาดในการบันทึกข้อมูล');
    }
  } catch (err) {
    console.error(err);
    await SAlert('เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์');
  } finally {
    const btn = document.getElementById('excel-save-btn');
    btn.disabled = false;
    btn.textContent = 'บันทึกข้อมูล';
  }
}

function initExcelUploadDragAndDrop() {
  const zone = document.getElementById('excel-upload-zone');
  if (!zone) return;
  
  ['dragenter', 'dragover'].forEach(name => {
    zone.addEventListener(name, (e) => {
      e.preventDefault();
      zone.classList.add('dragover');
    }, false);
  });
  
  ['dragleave', 'drop'].forEach(name => {
    zone.addEventListener(name, (e) => {
      e.preventDefault();
      zone.classList.remove('dragover');
    }, false);
  });
  
  zone.addEventListener('drop', (e) => {
    const dt = e.dataTransfer;
    const files = dt.files;
    if (files.length) {
      const input = document.getElementById('excel-file-input');
      input.files = files;
      handleExcelSelect({ target: { files: files } });
    }
  }, false);
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('hr-time');
  renderTopbar();
  initModals();

  // populate employee selector
  const sel = document.getElementById('hr-time-emp');
  sel.innerHTML = '<option value="">— เลือกพนักงาน —</option>' +
    allEmps.map(e => `<option value="${e.id}">${e.full_name}</option>`).join('');

  loadHRTime();
  initExcelUploadDragAndDrop();
});

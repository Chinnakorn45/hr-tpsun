// ── Employee Leave Balance + Submit Leave ──────────────────────

async function loadLeaveBalance() {
  const rs = await api('/employees');
  const emp = rs && rs.length ? rs.find(e => e.id == me.id) : null;
  const balEl = document.getElementById('rq-balance-items');
  if (emp && balEl) {
    const items = [
      { label: 'ลาป่วย', used: 30 - (emp.leave_sick || 0), total: 30, remain: emp.leave_sick, color: '#ef4444', icon: '🤒' },
      { label: 'ลากิจ', used: 3 - (emp.leave_personal || 0), total: 3, remain: emp.leave_personal, color: '#3b82f6', icon: '📝' },
      { label: 'ลาพักร้อน', used: 6 - (emp.leave_vacation || 0), total: 6, remain: emp.leave_vacation, color: '#8b5cf6', icon: '🏖️' },
    ];
    balEl.innerHTML = items.map(i => {
      const pct = Math.min(100, ((i.total - i.remain) / i.total) * 100);
      return `
        <div class="rq-bal-item">
          <div class="rq-bal-top">
            <span class="rq-bal-icon">${i.icon}</span>
            <span class="rq-bal-name">${i.label}</span>
            <span class="rq-bal-num">${i.remain}/${i.total} วัน</span>
          </div>
          <div class="rq-bal-bar">
            <div class="rq-bal-fill" style="width:${pct}%;background:${i.color}"></div>
          </div>
        </div>`;
    }).join('');
  }
}

async function loadLeaveHistory() {
  const histEl = document.getElementById('rq-history');
  if (!histEl) return;
  const leaves = await api(`/leaves?employee_id=${me.id}`);
  if (leaves && leaves.length) {
    histEl.innerHTML = leaves.slice(0, 5).map(l => {
      const attachHtml = l.attachment
        ? `<button class="rq-attach-btn" onclick="window.open('/${l.attachment}', '_blank')">📎 ดูหลักฐาน</button>`
        : '';
      return `
      <div class="rq-hist-item">
        <div class="rq-hist-left">
          <div class="rq-hist-type">${l.leave_type}</div>
          <div class="rq-hist-date">${fmtD(l.start_date)} — ${fmtD(l.end_date)} (${l.days} วัน)</div>
          ${attachHtml}
        </div>
        <div class="rq-hist-right">${lbdg(l.status)}</div>
      </div>`;
    }).join('');
  } else {
    histEl.innerHTML = '<div class="rq-empty">ยังไม่มีประวัติการลา</div>';
  }
}

async function loadLeaveBal() {
  // For leave-balance.html page
  const rs = await api('/employees');
  const emp = rs && rs.length ? rs.find(e => e.id == me.id) : null;
  const grid = document.getElementById('leave-stat-grid');
  if (emp && grid) {
    grid.className = 'hr-stats-grid'; // Use premium dashboard design
    grid.innerHTML = `
      <div class="hr-sc hr-sc-blue anim-fade d-1">
        <div class="hr-sc-icon" style="font-size:20px;">🤒</div>
        <div class="hr-sc-info">
          <div class="hr-sc-label">ลาป่วยคงเหลือ</div>
          <div class="hr-sc-val">${emp.leave_sick} <span class="hr-sc-unit" style="margin-left:4px;">จาก 30 วัน</span></div>
        </div>
      </div>
      <div class="hr-sc hr-sc-orange anim-fade d-2">
        <div class="hr-sc-icon" style="font-size:20px;">📋</div>
        <div class="hr-sc-info">
          <div class="hr-sc-label">ลากิจคงเหลือ</div>
          <div class="hr-sc-val">${emp.leave_personal} <span class="hr-sc-unit" style="margin-left:4px;">จาก 3 วัน</span></div>
        </div>
      </div>
      <div class="hr-sc hr-sc-purple anim-fade d-3">
        <div class="hr-sc-icon" style="font-size:20px;">🏖️</div>
        <div class="hr-sc-info">
          <div class="hr-sc-label">ลาพักร้อน</div>
          <div class="hr-sc-val">${emp.leave_vacation} <span class="hr-sc-unit" style="margin-left:4px;">วัน</span></div>
        </div>
      </div>`;
  }
  const leaves = await api(`/leaves?employee_id=${me.id}`);
  const hist = document.getElementById('leave-hist');
  if (hist) {
    hist.innerHTML = (leaves && leaves.length)
      ? leaves.map(l => {
          const attachBtn = l.attachment
            ? `<button class="rq-attach-btn" onclick="window.open('/${l.attachment}', '_blank')">📎</button>`
            : '';
          return `<tr><td>${fmtD(l.created_at)}</td><td>${l.leave_type}</td><td>${fmtD(l.start_date)}</td><td>${fmtD(l.end_date)}</td><td>${l.days}</td><td>${l.reason || '—'}</td><td>${lbdg(l.status)} ${attachBtn}</td></tr>`;
        }).join('')
      : '<tr><td colspan="7" class="empty">ไม่มีประวัติ</td></tr>';
  }
}

function setupDayCalc() {
  const startEl = document.getElementById('req-start');
  const endEl = document.getElementById('req-end');
  if (!startEl || !endEl) return;

  function calcDays() {
    const infoEl = document.getElementById('rq-days-info');
    if (!infoEl) return;
    if (startEl.value && endEl.value) {
      const s = new Date(startEl.value);
      const e = new Date(endEl.value);
      const days = Math.ceil((e - s) / (1000 * 60 * 60 * 24)) + 1;
      if (days > 0) {
        infoEl.classList.remove('hidden');
        infoEl.querySelector('.rq-days-badge').textContent = `📅 จำนวน ${days} วัน`;
      } else {
        infoEl.classList.add('hidden');
      }
    } else {
      infoEl.classList.add('hidden');
    }
  }
  startEl.addEventListener('change', calcDays);
  endEl.addEventListener('change', calcDays);
}

// ── File Preview ───────────────────────────────────────────────
function previewAttachment(input) {
  const preview = document.getElementById('rq-file-preview');
  const placeholder = document.getElementById('rq-file-placeholder');
  const previewImg = document.getElementById('rq-preview-img');
  const previewName = document.getElementById('rq-preview-name');

  if (input.files && input.files[0]) {
    const file = input.files[0];
    previewName.textContent = file.name;
    placeholder.classList.add('hidden');
    preview.classList.remove('hidden');

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = e => { previewImg.src = e.target.result; previewImg.classList.remove('hidden'); };
      reader.readAsDataURL(file);
    } else {
      // PDF
      previewImg.classList.add('hidden');
      previewName.textContent = `📄 ${file.name}`;
    }
  }
}

function clearAttachment(e) {
  e.stopPropagation();
  const fileInput = document.getElementById('req-file');
  fileInput.value = '';
  document.getElementById('rq-file-preview').classList.add('hidden');
  document.getElementById('rq-file-placeholder').classList.remove('hidden');
  const previewImg = document.getElementById('rq-preview-img');
  previewImg.src = '';
  previewImg.classList.add('hidden');
}

// ── Submit ─────────────────────────────────────────────────────
async function submitLeave() {
  const leave_type = document.getElementById('req-type').value;
  const start_date = document.getElementById('req-start').value;
  let end_date = document.getElementById('req-end').value;
  let reason = document.getElementById('req-reason').value;
  const supervisor = document.getElementById('req-supervisor')?.value;
  const fileInput = document.getElementById('req-file');

  if (leave_type === 'ลาออก') {
    end_date = start_date;
    if (supervisor) reason = `เหตุผล: ${reason} | ถึงหัวหน้า: ${supervisor}`;
  }

  if (!start_date || !end_date) { await SAlert('กรุณาระบุวันที่'); return; }

  // Use FormData to support file upload
  const fd = new FormData();
  fd.append('employee_id', me.id);
  fd.append('leave_type', leave_type);
  fd.append('start_date', start_date);
  fd.append('end_date', end_date);
  fd.append('reason', reason);
  if (fileInput && fileInput.files[0]) {
    fd.append('attachment', fileInput.files[0]);
  }

  const baseUrl = (window.location.port && window.location.port !== '5000' && window.location.port !== '5050')
    ? 'http://localhost:5000' : '';
  const res = await fetch(baseUrl + '/api/leaves', {
    method: 'POST',
    credentials: 'include',
    body: fd
  });
  const r = await res.json();

  if (r.id) {
    const msg = document.getElementById('req-msg');
    msg.querySelector('.rq-alert-text').textContent = `ส่งคำขอ ${leave_type} จำนวน ${r.days} วัน เรียบร้อย รอ Admin อนุมัติ`;
    msg.classList.remove('hidden');
    msg.classList.add('rq-alert-show');
    // Reset form
    document.getElementById('req-start').value = '';
    document.getElementById('req-end').value = '';
    document.getElementById('req-reason').value = '';
    const sv = document.getElementById('req-supervisor');
    if (sv) sv.value = '';
    clearAttachment(new Event('click'));
    const info = document.getElementById('rq-days-info');
    if (info) info.classList.add('hidden');
    // Reload history
    loadLeaveHistory();
    setTimeout(() => { msg.classList.add('hidden'); msg.classList.remove('rq-alert-show'); }, 5000);
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  const page = window.location.pathname.includes('request-leave') ? 'request-leave' : 'leave-balance';
  renderSidebar(page);
  renderTopbar();
  if (page === 'leave-balance') {
    loadLeaveBal();
  } else {
    loadLeaveBalance();
    loadLeaveHistory();
    setupDayCalc();
    
    // UI logic for Resignation
    const reqType = document.getElementById('req-type');
    if (reqType) {
      reqType.addEventListener('change', (e) => {
        const isResign = e.target.value === 'ลาออก';
        document.getElementById('lbl-start').innerHTML = isResign ? '<span class="rq-label-icon">📅</span> วันสุดท้ายของการทำงาน' : '<span class="rq-label-icon">📅</span> วันที่เริ่ม';
        document.getElementById('wrap-end').style.display = isResign ? 'none' : '';
        document.getElementById('wrap-supervisor').classList.toggle('hidden', !isResign);
        document.getElementById('lbl-reason').innerHTML = isResign ? '<span class="rq-label-icon">💬</span> เหตุผลที่ลาออก' : '<span class="rq-label-icon">💬</span> เหตุผล';
      });
    }
  }
});

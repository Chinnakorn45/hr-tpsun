// ── HR Leave Approval ─────────────────────────────────────────

let _lvFilter = 'pending';
let _allLeaves = [];

async function loadHRLeave(status) {
  if (status !== undefined) _lvFilter = status;
  const url = _lvFilter ? `/leaves?status=${_lvFilter}` : '/leaves';
  const rows = await api(url) || [];
  _allLeaves = rows;

  // Update pending count
  if (_lvFilter === '' || _lvFilter === 'pending') {
    const pending = _lvFilter === 'pending' ? rows.length : rows.filter(r => r.status === 'pending').length;
    const countEl = document.getElementById('tab-pending-count');
    if (countEl) countEl.textContent = pending > 0 ? pending : '';
  }

  renderLeaveList(rows);
}

function renderLeaveList(rows) {
  // Apply date filter when on "ทั้งหมด" tab
  let filtered = rows;
  if (_lvFilter === '') {
    const dateVal = document.getElementById('leave-filter-date')?.value;
    if (dateVal) {
      filtered = rows.filter(l => {
        return dateVal >= l.start_date && dateVal <= l.end_date;
      });
    }
  }

  const listEl = document.getElementById('hr-leave-list');
  if (!listEl) return;

  if (filtered.length) {
    listEl.innerHTML = filtered.map(l => {
      const typeIcon = {
        'ลาป่วย': '🤒', 'ลากิจ': '📝', 'ลาพักร้อน': '🏖️', 'ลาคลอด': '👶'
      }[l.leave_type] || '📋';

      const actions = l.status === 'pending'
        ? `<div class="rq-card-actions">
             <button class="rq-btn-approve" onclick="actLeave(${l.id},'approve')">✅ อนุมัติ</button>
             <button class="rq-btn-reject" onclick="actLeave(${l.id},'reject')">❌ ปฏิเสธ</button>
             <button class="rq-btn-reject" style="background:#dc2626;color:white;" onclick="delLeave(${l.id})">🗑️ ลบ</button>
           </div>`
        : `<div class="rq-card-actions">
             ${l.approved_by ? `<span class="rq-approved-by">โดย ${l.approved_by}</span>` : ''}
             <button class="rq-btn-reject" style="background:#dc2626;color:white;margin-left:10px;" onclick="delLeave(${l.id})">🗑️ ลบ</button>
           </div>`;

      // Attachment section
      let attachHtml = '';
      if (l.attachment) {
        const isImage = /\.(jpg|jpeg|png|webp)$/i.test(l.attachment);
        if (isImage) {
          attachHtml = `
            <div class="rq-card-attach">
              <img src="/${l.attachment}" class="rq-card-thumb" onclick="window.open('/${l.attachment}', '_blank')" alt="หลักฐาน">
              <span class="rq-card-attach-label">📎 หลักฐานแนบ</span>
            </div>`;
        } else {
          attachHtml = `
            <div class="rq-card-attach">
              <button class="rq-attach-btn" onclick="window.open('/${l.attachment}', '_blank')">📄 ดูเอกสารแนบ</button>
            </div>`;
        }
      }

      return `
        <div class="rq-card ${l.status === 'pending' ? 'rq-card-pending' : ''}">
          <div class="rq-card-main">
            <div class="rq-card-left">
              <div class="rq-card-avatar">${typeIcon}</div>
              <div class="rq-card-info">
                <div class="rq-card-name">${l.full_name}</div>
                <div class="rq-card-pos">${l.position || ''}</div>
              </div>
            </div>
            <div class="rq-card-center">
              <div class="rq-card-type">${l.leave_type}</div>
              <div class="rq-card-dates">
                <span class="rq-card-date-range">${fmtD(l.start_date)} — ${fmtD(l.end_date)}</span>
                <span class="rq-card-days">${l.days} วัน</span>
              </div>
              ${l.reason ? `<div class="rq-card-reason">${l.reason}</div>` : ''}
              ${attachHtml}
            </div>
            <div class="rq-card-right">
              ${lbdg(l.status)}
              ${actions}
            </div>
          </div>
        </div>`;
    }).join('');
  } else {
    const isDateFiltered = _lvFilter === '' && document.getElementById('leave-filter-date')?.value;
    listEl.innerHTML = `
      <div class="rq-empty-state">
        <div class="rq-empty-icon">${_lvFilter === 'pending' ? '🎉' : (isDateFiltered ? '🔍' : '📋')}</div>
        <div class="rq-empty-text">${_lvFilter === 'pending' ? 'ไม่มีคำขอลารออนุมัติ' : (isDateFiltered ? 'ไม่มีใครลาในวันที่เลือก' : 'ไม่มีรายการ')}</div>
      </div>`;
  }
}

async function actLeave(id, action) {
  await api(`/leaves/${id}/approve`, 'POST', { action });
  allEmps = await api('/employees') || [];
  sessionStorage.setItem('hr_emps', JSON.stringify(allEmps));
  loadHRLeave();
  loadLeaveStats();
}

async function delLeave(id) {
  if (!await SConfirm('ยืนยันการลบข้อมูลการลานี้? (หากอนุมัติแล้วจะคืนสิทธิ์การลาให้พนักงาน)')) return;
  await api(`/leaves/${id}`, 'DELETE');
  allEmps = await api('/employees') || [];
  sessionStorage.setItem('hr_emps', JSON.stringify(allEmps));
  loadHRLeave();
  loadLeaveStats();
}

function filterLeave(s, el) {
  document.querySelectorAll('.rq-tabs .rq-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');

  // Show/hide date filter
  const dateFilter = document.getElementById('hr-leave-date-filter');
  if (dateFilter) {
    dateFilter.style.display = s === '' ? 'block' : 'none';
  }

  loadHRLeave(s);
}

async function loadLeaveStats() {
  const statsEl = document.getElementById('hr-leave-stats');
  if (!statsEl) return;
  const all = await api('/leaves') || [];
  const pending = all.filter(r => r.status === 'pending').length;
  const approved = all.filter(r => r.status === 'approved').length;
  const rejected = all.filter(r => r.status === 'rejected').length;
  statsEl.innerHTML = `
    <div class="hr-sc hr-sc-yellow">
      <div class="hr-sc-icon">⏳</div>
      <div class="hr-sc-info">
        <div class="hr-sc-label">รออนุมัติ</div>
        <div class="hr-sc-val"><span>${pending}</span><span class="hr-sc-unit">รายการ</span></div>
      </div>
    </div>
    <div class="hr-sc hr-sc-green">
      <div class="hr-sc-icon">✅</div>
      <div class="hr-sc-info">
        <div class="hr-sc-label">อนุมัติแล้ว</div>
        <div class="hr-sc-val"><span>${approved}</span><span class="hr-sc-unit">รายการ</span></div>
      </div>
    </div>
    <div class="hr-sc hr-sc-orange">
      <div class="hr-sc-icon">❌</div>
      <div class="hr-sc-info">
        <div class="hr-sc-label">ปฏิเสธ</div>
        <div class="hr-sc-val"><span>${rejected}</span><span class="hr-sc-unit">รายการ</span></div>
      </div>
    </div>
    <div class="hr-sc hr-sc-blue">
      <div class="hr-sc-icon">📊</div>
      <div class="hr-sc-info">
        <div class="hr-sc-label">ทั้งหมด</div>
        <div class="hr-sc-val"><span>${all.length}</span><span class="hr-sc-unit">รายการ</span></div>
      </div>
    </div>`;
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('hr-leave');
  renderTopbar();
  loadLeaveStats();
  loadHRLeave('pending');

  // Wire up date filter input
  const dateInput = document.getElementById('leave-filter-date');
  const clearBtn = document.getElementById('leave-filter-clear');

  if (dateInput) dateInput.addEventListener('change', () => renderLeaveList(_allLeaves));
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      if (dateInput) dateInput.value = '';
      renderLeaveList(_allLeaves);
    });
  }
});


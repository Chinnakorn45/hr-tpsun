// ── HR Advance Approval ───────────────────────────────────────

let _advFilter = 'pending';
let _allAdvances = [];

async function loadHRAdv(status) {
  if (status !== undefined) _advFilter = status;

  const rows = await api('/advances') || [];
  _allAdvances = rows;

  // Filter based on status
  const filtered = _advFilter ? rows.filter(r => r.status === _advFilter) : rows;

  // Update pending count
  const pending = rows.filter(r => r.status === 'pending').length;
  const countEl = document.getElementById('tab-adv-pending-count');
  if (countEl) countEl.textContent = pending > 0 ? pending : '';

  const listEl = document.getElementById('hr-adv-list');
  if (!listEl) return;

  if (filtered.length) {
    listEl.innerHTML = filtered.map(r => {
      let actions = '';
      if (r.status === 'pending' && (me.role === 'admin' || me.role === 'hr')) {
        actions = `
          <div class="rq-card-actions">
            <button class="rq-btn-approve" onclick="actAdv(${r.id},'approve')">✅ อนุมัติ</button>
            <button class="rq-btn-reject" onclick="actAdv(${r.id},'reject')">❌ ปฏิเสธ</button>
            <button class="rq-btn-reject" style="background:#dc2626;color:white;" onclick="delAdv(${r.id})">🗑️ ลบ</button>
          </div>`;
      } else if (r.status === 'approved' && (me.role === 'admin' || me.role === 'hr')) {
        actions = `
          <div class="rq-card-actions">
            <button class="rq-btn-slip" onclick="openUploadSlip(${r.id}, 'advance')">📎 แนบสลิป</button>
            ${r.transfer_slip ? `<button class="rq-btn-view" onclick="window.open('/${r.transfer_slip}', '_blank')">🧾 ดูสลิป</button>` : ''}
            <button class="rq-btn-reject" style="background:#dc2626;color:white;margin-left:10px;" onclick="delAdv(${r.id})">🗑️ ลบ</button>
          </div>`;
      } else {
        actions = r.transfer_slip
          ? `<div class="rq-card-actions"><button class="rq-btn-view" onclick="window.open('/${r.transfer_slip}', '_blank')">🧾 ดูสลิป</button><button class="rq-btn-reject" style="background:#dc2626;color:white;margin-left:10px;" onclick="delAdv(${r.id})">🗑️ ลบ</button></div>`
          : `<div class="rq-card-actions"><button class="rq-btn-reject" style="background:#dc2626;color:white;" onclick="delAdv(${r.id})">🗑️ ลบ</button></div>`;
      }

      return `
        <div class="rq-card ${r.status === 'pending' ? 'rq-card-pending' : ''}">
          <div class="rq-card-main">
            <div class="rq-card-left">
              <div class="rq-card-avatar">💰</div>
              <div class="rq-card-info">
                <div class="rq-card-name">${r.full_name}</div>
                <div class="rq-card-pos">${fmtD(r.created_at)}</div>
              </div>
            </div>
            <div class="rq-card-center">
              <div class="rq-adv-amount-display">฿${fmt(r.amount)}</div>
              ${r.reason ? `<div class="rq-card-reason">${r.reason}</div>` : ''}
            </div>
            <div class="rq-card-right">
              ${lbdg(r.status)}
              ${actions}
            </div>
          </div>
        </div>`;
    }).join('');
  } else {
    listEl.innerHTML = `
      <div class="rq-empty-state">
        <div class="rq-empty-icon">${_advFilter === 'pending' ? '🎉' : '📋'}</div>
        <div class="rq-empty-text">${_advFilter === 'pending' ? 'ไม่มีคำขอเบิกรออนุมัติ' : 'ไม่มีรายการ'}</div>
      </div>`;
  }
}

async function actAdv(id, action) {
  await api(`/advances/${id}/approve`, 'POST', { action });
  loadHRAdv();
  loadAdvStats();
}

async function delAdv(id) {
  if (!await SConfirm('ยืนยันการลบข้อมูลการเบิกนี้?')) return;
  await api(`/advances/${id}`, 'DELETE');
  loadHRAdv();
  loadAdvStats();
}

function filterAdv(s, el) {
  document.querySelectorAll('.rq-tabs .rq-tab').forEach(t => t.classList.remove('active'));
  el.classList.add('active');
  loadHRAdv(s);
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
      credentials: 'include',
      body: fd
    });
    const d = await res.json();
    if (d.ok) {
      closeModal('uploadSlipModal');
      loadHRAdv();
    } else {
      await SAlert(d.error || 'เกิดข้อผิดพลาด');
    }
  } catch (err) {
    await SAlert('Failed to upload file');
  }
}

async function loadAdvStats() {
  const statsEl = document.getElementById('hr-adv-stats');
  if (!statsEl) return;
  const all = await api('/advances') || [];
  const pending = all.filter(r => r.status === 'pending').length;
  const approved = all.filter(r => r.status === 'approved').length;
  const rejected = all.filter(r => r.status === 'rejected').length;
  const totalAmt = all.filter(r => r.status === 'approved').reduce((s, r) => s + (r.amount || 0), 0);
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
    <div class="hr-sc hr-sc-purple">
      <div class="hr-sc-icon">💰</div>
      <div class="hr-sc-info">
        <div class="hr-sc-label">ยอดอนุมัติรวม</div>
        <div class="hr-sc-val"><span>฿${fmt(totalAmt)}</span></div>
      </div>
    </div>`;
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('hr-advance');
  renderTopbar();
  initModals();
  loadAdvStats();
  loadHRAdv('pending');
});

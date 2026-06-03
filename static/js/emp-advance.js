// ── Employee Advance Request ──────────────────────────────────

async function submitAdv() {
  const body = {
    employee_id: me.id,
    amount: parseFloat(document.getElementById('adv-amount').value),
    reason: document.getElementById('adv-reason').value
  };
  if (!body.amount) { await SAlert('กรุณาระบุจำนวนเงิน'); return; }
  const r = await api('/advances', 'POST', body);
  if (r.id) {
    const msg = document.getElementById('adv-msg');
    msg.querySelector('.rq-alert-text').textContent = `ส่งคำขอเบิก ${fmt(body.amount)} บาท เรียบร้อย`;
    msg.classList.remove('hidden');
    msg.classList.add('rq-alert-show');
    // Reset form
    document.getElementById('adv-amount').value = '';
    document.getElementById('adv-reason').value = '';
    loadAdvHist();
    setTimeout(() => { msg.classList.add('hidden'); msg.classList.remove('rq-alert-show'); }, 5000);
  }
}

async function loadAdvHist() {
  const rows = await api(`/advances?employee_id=${me.id}`);
  const el = document.getElementById('adv-hist');
  if (!el) return;

  if (rows && rows.length) {
    el.innerHTML = rows.map(r => {
      const slipBtn = r.transfer_slip
        ? `<button class="rq-slip-btn" onclick="window.open('/${r.transfer_slip}', '_blank')">🧾 ดูสลิป</button>`
        : '';
      return `
        <div class="rq-hist-item rq-adv-item">
          <div class="rq-hist-left">
            <div class="rq-adv-amount">฿${fmt(r.amount)}</div>
            <div class="rq-hist-date">${fmtD(r.created_at)}</div>
            ${r.reason ? `<div class="rq-adv-reason">${r.reason}</div>` : ''}
          </div>
          <div class="rq-hist-right">
            ${lbdg(r.status)}
            ${slipBtn}
          </div>
        </div>`;
    }).join('');
  } else {
    el.innerHTML = '<div class="rq-empty">ยังไม่มีประวัติการเบิก</div>';
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('advance');
  renderTopbar();
  loadAdvHist();
});

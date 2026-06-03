// ── Employee Dashboard ─────────────────────────────────────────

async function loadDash() {
  const now = new Date();
  document.getElementById('dash-period').textContent = TH[now.getMonth() + 1] + ' ' + (now.getFullYear() + 543);
  const rs = await api('/employees');
  const emp = rs && rs.length ? rs.find(e => e.id == me.id) : null;
  if (emp) {
    document.getElementById('ds-sal').textContent = fmt(emp.salary);
    document.getElementById('ds-sick').textContent = emp.leave_sick;
    setBar('sick', emp.leave_sick, 30);
    setBar('personal', emp.leave_personal, 3);
    setBar('vac', emp.leave_vacation, 6);
    document.getElementById('num-sick').textContent = `${emp.leave_sick}/30 วัน`;
    document.getElementById('num-personal').textContent = `${emp.leave_personal}/3 วัน`;
    document.getElementById('num-vac').textContent = `${emp.leave_vacation} วัน`;
  }
  const sum = await api(`/attendance/summary/${me.id}?month=${now.getMonth() + 1}&year=${now.getFullYear()}`);
  if (sum) {
    document.getElementById('ds-work').textContent = sum['มา'] || 0;
    document.getElementById('ds-off').textContent = (sum['หยุด'] || 0) + (sum['ลา'] || 0) + (sum['ลาป่วย'] || 0);
  }
  const leaves = await api(`/leaves?employee_id=${me.id}`);
  const tb = document.getElementById('recent-leaves');
  tb.innerHTML = (leaves && leaves.length)
    ? leaves.slice(0, 5).map(l =>
      `<tr><td>${fmtD(l.created_at)}</td><td>${l.leave_type}</td><td>${fmtD(l.start_date)}</td><td>${l.days} วัน</td><td>${lbdg(l.status)}</td></tr>`
    ).join('')
    : '<tr><td colspan="5" class="empty">ไม่มีประวัติ</td></tr>';
}

function setBar(id, v, max) {
  document.getElementById('bar-' + id).style.width = Math.min(100, Math.round(v / max * 100)) + '%';
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('dashboard');
  renderTopbar();
  loadDash();
});

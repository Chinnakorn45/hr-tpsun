// ── Change Password ────────────────────────────────────────────

async function changePw() {
  const old = document.getElementById('pw-old').value;
  const nw = document.getElementById('pw-new').value;
  const cf = document.getElementById('pw-cf').value;
  const msg = document.getElementById('pw-msg');
  if (nw !== cf) {
    msg.textContent = 'รหัสผ่านใหม่ไม่ตรงกัน';
    msg.className = 'alert alert-err';
    msg.classList.remove('hidden');
    return;
  }
  const r = await api('/change-password', 'POST', { old_password: old, new_password: nw });
  msg.textContent = r.ok ? 'เปลี่ยนรหัสผ่านเรียบร้อย' : (r.error || 'เกิดข้อผิดพลาด');
  msg.className = 'alert ' + (r.ok ? 'alert-ok' : 'alert-err');
  msg.classList.remove('hidden');
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('change-password');
  renderTopbar();
});

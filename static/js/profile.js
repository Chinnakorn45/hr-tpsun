// ── Profile Controller ──────────────────────────────────────────

let myProfileData = null;
let showBankAccount = false;

function getAge(dobString) {
  if (!dobString) return '';
  try {
    const today = new Date();
    const birthDate = new Date(dobString);
    let age = today.getFullYear() - birthDate.getFullYear();
    const m = today.getMonth() - birthDate.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < birthDate.getDate())) {
      age--;
    }
    return ` (${age} ปี)`;
  } catch (e) {
    return '';
  }
}

function maskBankAccount(acc) {
  if (!acc) return '—';
  const clean = acc.trim();
  if (clean.length <= 4) return clean;
  return '•'.repeat(clean.length - 4) + ' ' + clean.slice(-4);
}

async function loadProfile() {
  const r = await api(`/employees/${me.id}`);
  if (!r || r.error) {
    await SAlert('ไม่สามารถโหลดข้อมูลส่วนตัวได้');
    return;
  }
  myProfileData = r;
  renderProfile();
}

function renderProfile() {
  const r = myProfileData;
  if (!r) return;

  // Left card info
  const initial = (r.nickname || r.first_name || r.full_name || 'U')[0].toUpperCase();
  document.getElementById('prof-avatar').textContent = initial;
  
  let displayName = r.full_name;
  if (r.first_name || r.last_name) {
    displayName = `${r.first_name || ''} ${r.last_name || ''}`.trim();
  }
  document.getElementById('prof-name').textContent = displayName;
  document.getElementById('prof-position').textContent = r.position || 'พนักงาน';
  document.getElementById('prof-status').textContent = r.status || 'พนักงานประจำ';
  document.getElementById('prof-no').textContent = r.emp_no ? String(r.emp_no).padStart(4, '0') : '—';
  document.getElementById('prof-start').textContent = fmtD(r.start_date);
  
  const roleLabels = { admin: 'ผู้ดูแลระบบ (Admin) 🔑', hr: 'บุคคล (HR) 📋', employee: 'พนักงาน (Employee) 👤' };
  document.getElementById('prof-role').textContent = roleLabels[r.role] || r.role || '—';

  // Section 1: ข้อมูลทั่วไป
  document.getElementById('det-fullname').textContent = displayName || '—';
  document.getElementById('det-nickname').textContent = r.nickname || '—';
  document.getElementById('det-idcard').textContent = r.id_card || '—';
  document.getElementById('det-dob').textContent = r.dob ? `${fmtD(r.dob)}${getAge(r.dob)}` : '—';

  // Section 2: ข้อมูลติดต่อ
  document.getElementById('det-phone').textContent = r.phone || '—';
  document.getElementById('det-email').textContent = r.email || '—';
  document.getElementById('det-address').textContent = r.address || '—';

  // Section 3: ข้อมูลการเงิน
  const salaryText = ['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(r.status)
    ? `ค่าจ้างรายวัน: ${fmt(r.daily_rate || 0)} ฿`
    : `เงินเดือน: ${fmt(r.salary || 0)} ฿`;
  document.getElementById('det-salary').textContent = salaryText;
  
  // Bank account masking
  const bankAccSpan = document.getElementById('det-bank');
  const toggleBtn = document.querySelector('.toggle-bank-btn');
  const bankNameDisplay = r.bank_name ? r.bank_name + ' ' : '';
  if (showBankAccount) {
    bankAccSpan.textContent = bankNameDisplay + (r.bank_account || '—');
    toggleBtn.textContent = '🙈 ซ่อน';
  } else {
    bankAccSpan.textContent = bankNameDisplay + maskBankAccount(r.bank_account);
    toggleBtn.textContent = '👁️ แสดง';
  }

  // Welfare badges
  const welfareWrap = document.getElementById('det-welfare');
  if (r.welfare) {
    const list = r.welfare.split(',').map(w => w.trim()).filter(Boolean);
    if (list.length) {
      welfareWrap.innerHTML = list.map(w => `<span class="welfare-badge">🎁 ${w}</span>`).join('');
    } else {
      welfareWrap.innerHTML = '<span style="color:var(--t3);font-size:13px;">ไม่มีสวัสดิการพิเศษ</span>';
    }
  } else {
    welfareWrap.innerHTML = '<span style="color:var(--t3);font-size:13px;">—</span>';
  }

  // Section 4: บุคคลติดต่อฉุกเฉิน
  document.getElementById('det-emg-name').textContent = r.emergency_name || '—';
  document.getElementById('det-emg-rel').textContent = r.emergency_relation || '—';
  document.getElementById('det-emg-phone').textContent = r.emergency_phone || '—';
}

function toggleBankDisplay() {
  if (!myProfileData) return;
  showBankAccount = !showBankAccount;
  const bankAccSpan = document.getElementById('det-bank');
  const toggleBtn = document.querySelector('.toggle-bank-btn');
  const bankNameDisplay = myProfileData.bank_name ? myProfileData.bank_name + ' ' : '';
  
  if (showBankAccount) {
    bankAccSpan.textContent = bankNameDisplay + (myProfileData.bank_account || '—');
    toggleBtn.textContent = '🙈 ซ่อน';
  } else {
    bankAccSpan.textContent = bankNameDisplay + maskBankAccount(myProfileData.bank_account);
    toggleBtn.textContent = '👁️ แสดง';
  }
}

function openEditProfileModal() {
  const r = myProfileData;
  if (!r) return;

  document.getElementById('ip-fname').value = r.first_name || '';
  document.getElementById('ip-lname').value = r.last_name || '';
  document.getElementById('ip-nick').value = r.nickname || '';
  document.getElementById('ip-idcard').value = r.id_card || '';
  document.getElementById('ip-dob').value = r.dob ? r.dob.slice(0, 10) : '';
  document.getElementById('ip-phone').value = r.phone || '';
  document.getElementById('ip-email').value = r.email || '';
  document.getElementById('ip-bank-name').value = r.bank_name || '';
  document.getElementById('ip-bank').value = r.bank_account || '';
  document.getElementById('ip-address').value = r.address || '';
  document.getElementById('ip-emg-name').value = r.emergency_name || '';
  document.getElementById('ip-emg-rel').value = r.emergency_relation || 'พ่อ/แม่';
  document.getElementById('ip-emg-phone').value = r.emergency_phone || '';

  document.getElementById('prof-err').classList.add('hidden');
  document.getElementById('editProfileModal').classList.add('open');
}

async function saveProfileInfo() {
  const err = document.getElementById('prof-err');
  err.classList.add('hidden');

  const fname = document.getElementById('ip-fname').value.trim();
  const lname = document.getElementById('ip-lname').value.trim();

  const body = {
    first_name: fname,
    last_name: lname,
    full_name: fname && lname ? `${fname} ${lname}` : fname || lname,
    nickname: document.getElementById('ip-nick').value.trim(),
    id_card: document.getElementById('ip-idcard').value.trim(),
    dob: document.getElementById('ip-dob').value,
    phone: document.getElementById('ip-phone').value.trim(),
    email: document.getElementById('ip-email').value.trim(),
    bank_name: document.getElementById('ip-bank-name').value,
    bank_account: document.getElementById('ip-bank').value.trim(),
    address: document.getElementById('ip-address').value.trim(),
    emergency_name: document.getElementById('ip-emg-name').value.trim(),
    emergency_relation: document.getElementById('ip-emg-rel').value,
    emergency_phone: document.getElementById('ip-emg-phone').value.trim(),
  };

  const r = await api('/my-profile', 'PUT', body);
  if (r.error) {
    err.textContent = r.error;
    err.classList.remove('hidden');
    return;
  }

  // อัปเดต cached me ใน sessionStorage ด้วยเผื่อชื่อมีการเปลี่ยนแปลง
  me.first_name = r.first_name;
  me.last_name = r.last_name;
  me.name = r.full_name;
  sessionStorage.setItem('hr_me', JSON.stringify(me));

  closeModal('editProfileModal');
  
  // โหลดใหม่
  await loadProfile();
  renderTopbar(); // รีเฟรช topbar เผื่อชื่อเล่นหรือชื่อจริงเปลี่ยน
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('profile');
  renderTopbar();
  initModals();
  await loadProfile();
});

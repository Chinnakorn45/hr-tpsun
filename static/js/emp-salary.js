// ── Employee Salary Slip ───────────────────────────────────────

let _slipM = new Date().getMonth() + 1;
let _slipY = new Date().getFullYear();

function slipM(dir) {
  _slipM += dir;
  if (_slipM < 1)  { _slipM = 12; _slipY--; }
  if (_slipM > 12) { _slipM = 1;  _slipY++; }
  loadSalary();
}

async function loadSalary() {
  // Update month label
  document.getElementById('slip-month-label').textContent = TH[_slipM] + ' ' + (_slipY + 543);

  const emp = allEmps.find(e => e.id == me.id);
  const sal = await api(`/salary/${me.id}?month=${_slipM}&year=${_slipY}`);
  
  if (!emp) return;

  const displayName = (emp.first_name && emp.last_name) 
    ? `${emp.first_name} ${emp.last_name}` 
    : emp.full_name;
    
  document.getElementById('slip-name').textContent = displayName;
  document.getElementById('slip-pos').textContent = emp.position || '—';

  // Format dates
  const lastDay = new Date(_slipY, _slipM, 0).getDate();
  const monthNamesShort = ['', 'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
  const monthStr = monthNamesShort[_slipM];
  const yearStr = (_slipY + 543).toString().slice(-2);
  const payMonth = _slipM === 12 ? 1 : _slipM + 1;
  const payYearFull = _slipM === 12 ? _slipY + 1 : _slipY;
  const payYearStr = (payYearFull + 543).toString().slice(-2);
  
  document.getElementById('slip-period').textContent = `1 ${monthStr} ${yearStr} – ${lastDay} ${monthStr} ${yearStr}`;
  document.getElementById('slip-paydate').textContent = `5 ${monthNamesShort[payMonth]} ${payYearStr}`;

  if (!sal || sal.error) {
    document.getElementById('slip-inc-list').innerHTML = '<div style="padding:24px;text-align:center;color:#b0b0ac;font-size:13px;">ไม่พบข้อมูลเงินเดือนสำหรับเดือนนี้</div>';
    document.getElementById('slip-ded-list').innerHTML = '';
    document.getElementById('slip-tot-inc').textContent = '—';
    document.getElementById('slip-tot-ded').textContent = '—';
    document.getElementById('slip-net').textContent = '—';
    document.getElementById('slip-net-preview').textContent = '—';
    return;
  }

  // ── Earnings ──
  let baseName = 'เงินเดือน/ค่าจ้าง';
  if (['พาร์ทไทม์', 'นักศึกษาฝึกงาน'].includes(sal.status)) {
    const dRate = sal.daily_rate || 0;
    baseName += ` (รายวัน: ${dRate.toLocaleString('en-US', {minimumFractionDigits: 0, maximumFractionDigits: 2})}฿ × ${sal.worked_days || 0} วัน)`;
  }
  
  const earnings = [
    { name: baseName, sub: 'Salary/Wage', amount: sal.base_salary },
    { name: 'ค่าล่วงเวลา', sub: 'Overtime', amount: sal.ot_amount || 0 },
    { name: 'ค่านายหน้า', sub: 'Commission', amount: 0 },
    { name: 'โบนัส', sub: 'Bonus', amount: sal.bonus || 0 },
    { name: 'เงินพิเศษ', sub: 'Special Allowance', amount: sal.special_allowance || 0 }
  ];

  let incHtml = '';
  let totalInc = 0;
  for (const e of earnings) {
    const show = e.amount > 0 || e.name === 'เงินเดือน/ค่าจ้าง' || e.name === 'ค่าล่วงเวลา';
    if (show) {
      const zeroClass = (e.amount || 0) === 0 ? ' zero' : '';
      incHtml += `<div class="ps-item">
        <div>
          <div class="ps-item-name">${e.name}</div>
          <div class="ps-item-sub">${e.sub}</div>
        </div>
        <div class="ps-item-amt${zeroClass}">${fmt(e.amount || 0)}</div>
      </div>`;
      totalInc += e.amount || 0;
    }
  }
  document.getElementById('slip-inc-list').innerHTML = incHtml;
  document.getElementById('slip-tot-inc').textContent = fmt(totalInc);

  // ── Deductions ──
  const unpaidLeave = sal.unpaid_leave_deduction || 0;
  const lateDeduct  = sal.late_deduction || 0;

  const deductions = [
    { name: 'ลางานไม่รับเงิน', sub: 'Unpaid Leave', amount: unpaidLeave, highlight: 'red' },
    { name: 'หักมาสาย', sub: 'Late Deduction', amount: lateDeduct, highlight: 'orange' },
    { name: 'ประกันสังคม', sub: 'Social Security', amount: sal.social_security || 0 },
    { name: 'เบิกล่วงหน้า', sub: 'Advance Payment', amount: sal.advance || 0 },
    { name: 'รายการหักอื่นๆ', sub: 'Others', amount: sal.other_deductions || 0 }
  ];

  let dedHtml = '';
  let totalDed = 0;
  for (const d of deductions) {
    const show = d.amount > 0 || d.name === 'ลางานไม่รับเงิน' || d.name === 'หักมาสาย' || d.name === 'รายการหักอื่นๆ';
    if (show) {
      const zeroClass = (d.amount || 0) === 0 ? ' zero' : '';
      let amtStyle = '';
      if (d.amount > 0 && d.highlight === 'red') amtStyle = 'style="color:#dc2626;font-weight:700;"';
      if (d.amount > 0 && d.highlight === 'orange') amtStyle = 'style="color:#d97706;font-weight:700;"';
      const nameExtra = d.highlight === 'red' && d.amount > 0 ? ' 💸' : d.highlight === 'orange' && d.amount > 0 ? ' ⏰' : '';
      dedHtml += `<div class="ps-item">
        <div>
          <div class="ps-item-name">${d.name}${nameExtra}</div>
          <div class="ps-item-sub">${d.sub}</div>
        </div>
        <div class="ps-item-amt${zeroClass}" ${amtStyle}>${fmt(d.amount || 0)}</div>
      </div>`;
      totalDed += d.amount || 0;
    }
  }

  document.getElementById('slip-ded-list').innerHTML = dedHtml;
  document.getElementById('slip-tot-ded').textContent = fmt(totalDed);
  document.getElementById('slip-net').textContent = fmt(sal.net_salary);
  document.getElementById('slip-net-preview').textContent = fmt(sal.net_salary);

  const viewSlipBtn = document.getElementById('view-slip-container');
  if (sal.transfer_slip) {
    viewSlipBtn.innerHTML = `<button class="btn btn-primary btn-sm" onclick="window.open('/${sal.transfer_slip}', '_blank')" style="background:#10b981;">🖼️ ดูสลิปโอนเงิน</button>`;
  } else {
    viewSlipBtn.innerHTML = '';
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('salary');
  renderTopbar();
  loadSalary();
});

// ── Constants ──────────────────────────────────────────────────
const TH = ['', 'มกราคม', 'กุมภาพันธ์', 'มีนาคม', 'เมษายน', 'พฤษภาคม', 'มิถุนายน',
  'กรกฎาคม', 'สิงหาคม', 'กันยายน', 'ตุลาคม', 'พฤศจิกายน', 'ธันวาคม'];

// ── Global State ───────────────────────────────────────────────
let me = null;
let allEmps = [];

// ── API ────────────────────────────────────────────────────────
const api = async (path, method = 'GET', body = null) => {
  const baseUrl = (window.location.port && window.location.port !== '5000' && window.location.port !== '5050')
    ? 'http://localhost:5000'
    : '';
  const r = await fetch(baseUrl + '/api' + path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : null
  });
  return r.json().catch(() => ({}));
};

// ── Formatters ─────────────────────────────────────────────────
const fmt = n => n == null ? '—' : Number(n).toLocaleString('th-TH', { maximumFractionDigits: 2 });
const fmtD = s => {
  if (!s) return '—';
  try { return new Date(s).toLocaleDateString('th-TH', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch (e) { return s; }
};
const sbdg = s => {
  if (!s) return '—';
  if (s === 'มา') return '<span class="bdg bdg-work">มา</span>';
  if (s.includes('หยุด')) return `<span class="bdg bdg-off">${s}</span>`;
  if (s === 'ลางานไม่รับเงิน') return '<span class="bdg bdg-absent">ลางานไม่รับเงิน</span>';
  if (s.includes('ลาป่วย')) return `<span class="bdg bdg-sick">${s}</span>`;
  if (s.includes('ลากิจ')) return `<span class="bdg bdg-personal">${s}</span>`;
  if (s.includes('ลาพักร้อน')) return `<span class="bdg bdg-vacation">${s}</span>`;
  if (s.includes('ลา')) return `<span class="bdg bdg-leave">${s}</span>`;
  return s;
};
const lbdg = s => ({
  pending: '<span class="bdg bdg-pending">รออนุมัติ</span>',
  approved: '<span class="bdg bdg-approved">อนุมัติแล้ว</span>',
  rejected: '<span class="bdg bdg-rejected">ปฏิเสธ</span>'
}[s] || s);

// ── Modal Utilities ────────────────────────────────────────────
const closeModal = id => document.getElementById(id).classList.remove('open');

window.CustomAlert = {
  createOverlay: function() {
    let overlay = document.getElementById('custom-alert-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'custom-alert-overlay';
      overlay.style.cssText = `
        position: fixed; top: 0; left: 0; width: 100vw; height: 100vh;
        background: rgba(15, 23, 42, 0.6); backdrop-filter: blur(4px);
        z-index: 9999; display: flex; align-items: center; justify-content: center;
        opacity: 0; transition: opacity 0.2s ease; pointer-events: none;
      `;
      
      const modal = document.createElement('div');
      modal.id = 'custom-alert-modal';
      modal.style.cssText = `
        background: #fff; border-radius: 16px; padding: 32px 24px 24px; max-width: 360px; width: 90%;
        box-shadow: 0 20px 25px -5px rgba(0,0,0,0.1), 0 10px 10px -5px rgba(0,0,0,0.04);
        transform: scale(0.95); transition: transform 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275);
        text-align: center; display: flex; flex-direction: column; align-items: center;
      `;
      
      const iconWrap = document.createElement('div');
      iconWrap.id = 'custom-alert-icon';
      iconWrap.style.cssText = `
        width: 64px; height: 64px; border-radius: 50%; margin: 0 auto 16px;
        display: flex; align-items: center; justify-content: center; font-size: 32px; font-weight: bold;
      `;
      
      const title = document.createElement('h3');
      title.id = 'custom-alert-title';
      title.style.cssText = `margin: 0 0 12px; font-size: 20px; font-weight: 600; color: #0f172a;`;
      
      const message = document.createElement('p');
      message.id = 'custom-alert-message';
      message.style.cssText = `margin: 0 0 24px; font-size: 15px; color: #475569; line-height: 1.5; white-space: pre-wrap;`;
      
      const btnGroup = document.createElement('div');
      btnGroup.id = 'custom-alert-btns';
      btnGroup.style.cssText = `display: flex; gap: 12px; justify-content: center; width: 100%;`;
      
      modal.appendChild(iconWrap);
      modal.appendChild(title);
      modal.appendChild(message);
      modal.appendChild(btnGroup);
      overlay.appendChild(modal);
      document.body.appendChild(overlay);
    }
    return overlay;
  },
  
  show: function(msg, options = {}) {
    return new Promise(resolve => {
      const overlay = this.createOverlay();
      const modal = document.getElementById('custom-alert-modal');
      const iconWrap = document.getElementById('custom-alert-icon');
      const title = document.getElementById('custom-alert-title');
      const message = document.getElementById('custom-alert-message');
      const btnGroup = document.getElementById('custom-alert-btns');
      
      const isConfirm = options.type === 'confirm';
      const isError = options.type === 'error';
      const isSuccess = options.type === 'success';
      const isWarning = options.type === 'warning';
      
      if (isError) {
        iconWrap.style.background = '#fef2f2'; iconWrap.style.color = '#ef4444'; iconWrap.innerHTML = '✕';
        title.textContent = options.title || 'เกิดข้อผิดพลาด';
      } else if (isSuccess) {
        iconWrap.style.background = '#f0fdf4'; iconWrap.style.color = '#10b981'; iconWrap.innerHTML = '✓';
        title.textContent = options.title || 'สำเร็จ';
      } else if (isWarning || isConfirm) {
        iconWrap.style.background = '#fffbeb'; iconWrap.style.color = '#f59e0b'; iconWrap.innerHTML = '!';
        title.textContent = options.title || 'ยืนยันการดำเนินการ';
      } else {
        iconWrap.style.background = '#eff6ff'; iconWrap.style.color = '#3b82f6'; iconWrap.innerHTML = 'i';
        title.textContent = options.title || 'แจ้งเตือน';
      }
      
      message.textContent = msg;
      btnGroup.innerHTML = '';
      
      const close = (val) => {
        overlay.style.opacity = '0';
        overlay.style.pointerEvents = 'none';
        modal.style.transform = 'scale(0.95)';
        setTimeout(() => resolve(val), 200);
      };
      
      const createBtn = (text, type, clickFn) => {
        const btn = document.createElement('button');
        btn.className = type === 'primary' ? 'btn btn-primary' : 'btn';
        if (type === 'danger') {
            btn.className = 'btn btn-primary';
            btn.style.background = '#ef4444';
            btn.style.borderColor = '#ef4444';
        }
        btn.style.flex = '1';
        btn.textContent = text;
        btn.onclick = clickFn;
        return btn;
      };

      if (isConfirm) {
        btnGroup.appendChild(createBtn('ยกเลิก', 'secondary', () => close(false)));
        btnGroup.appendChild(createBtn('ตกลง', isError ? 'danger' : 'primary', () => close(true)));
      } else {
        btnGroup.appendChild(createBtn('ตกลง', 'primary', () => close(true)));
      }
      
      overlay.style.pointerEvents = 'auto';
      overlay.style.opacity = '1';
      modal.style.transform = 'scale(1)';
    });
  }
};

window.SAlert = (msg, type='info', title=null) => CustomAlert.show(msg, {type, title});
window.SConfirm = (msg, title=null) => CustomAlert.show(msg, {type: 'confirm', title});

function initModals() {
  document.querySelectorAll('.modal-bg').forEach(m => m.addEventListener('click', e => {
    if (e.target === m) m.classList.remove('open');
  }));
}

// ── Holidays ───────────────────────────────────────────────────
const HOLIDAYS = {
  // Fixed dates (MM-DD)
  '01-01': 'วันขึ้นปีใหม่',
  '04-13': 'วันสงกรานต์',
  '04-14': 'วันสงกรานต์',
  '04-15': 'วันสงกรานต์',
  '05-01': 'วันแรงงานแห่งชาติ',
  '06-01': 'วันหยุดชดเชยวันวิสาขบูชา',
  '10-13': 'วันนวมินทรมหาราช',
  '10-23': 'วันปิยมหาราช',
  '12-05': 'วันพ่อแห่งชาติ',
  '12-10': 'วันรัฐธรรมนูญ',
  '12-31': 'วันสิ้นปี',
  // Specific dates (YYYY-MM-DD) can be added here
  '2026-03-03': 'วันมาฆบูชา',
  '2026-05-31': 'วันวิสาขบูชา',
  '2026-07-29': 'วันอาสาฬหบูชา',
  '2026-07-30': 'วันเข้าพรรษา'
};

function getHoliday(y, m, d) {
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  const dateStr = `${y}-${mm}-${dd}`;
  const fixedStr = `${mm}-${dd}`;
  return HOLIDAYS[dateStr] || HOLIDAYS[fixedStr] || null;
}

function getExpectedStatus(y, m, d) {
  const isSun = new Date(y, m - 1, d).getDay() === 0;
  const hol = getHoliday(y, m, d);
  if (hol) return `หยุด (${hol})`;
  if (isSun) return 'หยุด (วันอาทิตย์)';
  return '';
}

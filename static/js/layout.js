// ── Layout: Sidebar + Topbar ───────────────────────────────────

function renderSidebar(activePage) {
  const isStaff = me.role === 'admin' || me.role === 'hr';

  let navItems;
  if (isStaff) {
    navItems = [
      { label: 'เมนู Admin', section: true },
      { icon: '⊞', label: 'ภาพรวม HR', page: 'hr-dashboard', href: '/hr-dashboard.html' },
      { icon: '👥', label: 'ข้อมูลพนักงาน', page: 'hr-employees', href: '/hr-employees.html' },
      { icon: '◷', label: 'ลงเวลา/แก้ไข', page: 'hr-time', href: '/hr-time.html' },
      { icon: '✓', label: 'อนุมัติการลา', page: 'hr-leave', href: '/hr-leave.html' },
      { icon: '฿', label: 'เงินเดือนรวม', page: 'hr-salary', href: '/hr-salary.html' },
      { icon: '💳', label: 'อนุมัติเบิก', page: 'hr-advance', href: '/hr-advance.html' },
      { divider: true },
      { label: 'ส่วนของฉัน (พนักงาน)', section: true },
      { icon: '⊞', label: 'ภาพรวม', page: 'dashboard', href: '/dashboard.html' },
      { icon: '◷', label: 'เวลาทำงาน', page: 'attendance', href: '/attendance.html' },
      { icon: '📋', label: 'สิทธิ์การลา', page: 'leave-balance', href: '/leave-balance.html' },
      { icon: '฿', label: 'สลิปเงินเดือน', page: 'salary', href: '/salary.html' },
      { icon: '✉', label: 'ยื่นขอลา', page: 'request-leave', href: '/request-leave.html' },
      { icon: '💳', label: 'เบิกเงิน', page: 'advance', href: '/advance.html' },
      { icon: '👤', label: 'ข้อมูลส่วนตัว', page: 'profile', href: '/profile.html' },
      { divider: true },
      { icon: '💾', label: 'สำรองข้อมูล', href: '/api/backup', external: true },
      { icon: '🔑', label: 'เปลี่ยนรหัสผ่าน', page: 'change-password', href: '/change-password.html' },
      { icon: '→', label: 'ออกจากระบบ', action: 'logout', className: 'btn-ghost' },
    ];
  } else {
    navItems = [
      { label: 'เมนูพนักงาน', section: true },
      { icon: '⊞', label: 'ภาพรวม', page: 'dashboard', href: '/dashboard.html' },
      { icon: '◷', label: 'เวลาทำงาน', page: 'attendance', href: '/attendance.html' },
      { icon: '📋', label: 'สิทธิ์การลา', page: 'leave-balance', href: '/leave-balance.html' },
      { icon: '฿', label: 'สลิปเงินเดือน', page: 'salary', href: '/salary.html' },
      { icon: '✉', label: 'ยื่นขอลา', page: 'request-leave', href: '/request-leave.html' },
      { icon: '💳', label: 'เบิกเงิน', page: 'advance', href: '/advance.html' },
      { icon: '👤', label: 'ข้อมูลส่วนตัว', page: 'profile', href: '/profile.html' },
      { divider: true },
      { icon: '🔑', label: 'เปลี่ยนรหัสผ่าน', page: 'change-password', href: '/change-password.html' },
      { icon: '→', label: 'ออกจากระบบ', action: 'logout', className: 'btn-ghost' },
    ];
  }

  let html = `
    <div class="brand">
      <div class="brand-name">TP <span>SunSolar</span> HR</div>
      <div class="brand-sub">ระบบจัดการพนักงาน</div>
    </div>`;

  for (const item of navItems) {
    if (item.section) {
      html += `<div class="nav-sec">${item.label}</div>`;
    } else if (item.divider) {
      html += '<div class="divider"></div>';
    } else if (item.action === 'logout') {
      html += `<a class="nav-item btn-ghost" href="javascript:void(0)" onclick="doLogout()"><span class="ic">${item.icon}</span>${item.label}</a>`;
    } else if (item.external) {
      html += `<a class="nav-item" href="${item.href}"><span class="ic">${item.icon}</span>${item.label}</a>`;
    } else {
      const active = item.page === activePage ? ' active' : '';
      html += `<a class="nav-item${active}" href="${item.href}"><span class="ic">${item.icon}</span>${item.label}</a>`;
    }
  }

  document.getElementById('sidebar').innerHTML = html;
}

function renderTopbar() {
  const badgeMap = { admin: 'Admin 🔑', hr: 'HR 📋', employee: 'พนักงาน' };
  const clsMap = { admin: 'rb-admin', hr: 'rb-hr', employee: 'rb-emp' };
  const dateStr = new Date().toLocaleDateString('th-TH', {
    weekday: 'short', year: 'numeric', month: 'long', day: 'numeric'
  });

  let displayName = me.name;
  if (me.first_name || me.last_name) {
    displayName = `${me.first_name || ''} ${me.last_name || ''}`.trim();
  }

  document.getElementById('topbar').innerHTML = `
    <div style="display:flex;align-items:center;gap:10px;">
      <button class="hamburger-btn" onclick="toggleSidebar()">☰</button>
      <span class="topbar-date" style="font-size:13px;color:var(--t2);font-weight:500;">${dateStr}</span>
    </div>
    <div style="display:flex;align-items:center;gap:15px;">
      <div id="topbar-bell" class="notif-bell" onclick="toggleNotifPopup(event)" title="การแจ้งเตือน">
         🔔
         <span id="topbar-bell-dot" class="notif-badge" style="display:none;"></span>
      </div>
      <div id="notif-popup" class="notif-popup" style="display:none;">
        <div class="notif-popup-header">
          <span>🔔 การแจ้งเตือน</span>
          <span id="notif-popup-count" class="notif-popup-count"></span>
        </div>
        <div id="notif-popup-body" class="notif-popup-body">
          <div class="notif-empty">กำลังโหลด...</div>
        </div>
      </div>
      <div style="text-align:right;">
        <div style="font-size:13px;font-weight:600;color:var(--t1);">${displayName}</div>
        <div style="font-size:11px;color:var(--t2);margin-top:2px;">${me.position || 'พนักงาน'}</div>
      </div>
      <span class="rbadge ${clsMap[me.role] || 'rb-emp'}">${badgeMap[me.role] || me.role}</span>
    </div>`;

  // โหลดจำนวนแจ้งเตือน
  loadNotifCount();
}

// ── Notification System ────────────────────────────────────────

let lastNotifCount = null;

function playNotifSound() {
  try {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    const ctx = new AudioContext();
    
    // Standard notification sound (ascending clean chime, loud)
    const playTone = (freq, startTime, duration) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      // Triangle wave sounds richer and louder like a physical bell chime
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, startTime);
      
      // Fade-in very fast to give a crisp "strike", then decay naturally
      gain.gain.setValueAtTime(0.001, startTime);
      gain.gain.exponentialRampToValueAtTime(0.8, startTime + 0.02); // Louder peak
      gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
      
      // Filter out high-frequency harshness for a clean bell-like sound
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1500, startTime);
      
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      
      osc.start(startTime);
      osc.stop(startTime + duration);
    };
    
    const now = ctx.currentTime;
    // Classic 3-note ascending notification chime (C5 - E5 - G5)
    playTone(523.25, now, 0.15);        // C5
    playTone(659.25, now + 0.08, 0.15); // E5
    playTone(783.99, now + 0.16, 0.45); // G5
  } catch (e) {
    console.error('AudioContext notification sound failed:', e);
  }
}

function loadNotifCount(playSoundIfIncreased = false) {
  api('/pending-requests').then(r => {
    const dot = document.getElementById('topbar-bell-dot');
    const newCount = (r && r.count) || 0;
    
    if (dot) {
      if (newCount > 0) {
        dot.textContent = newCount;
        dot.style.display = 'flex';
      } else {
        dot.style.display = 'none';
      }
    }
    
    if (playSoundIfIncreased && lastNotifCount !== null && newCount > lastNotifCount) {
      playNotifSound();
    }
    
    lastNotifCount = newCount;
  });
}

// Poll for notifications count every 15 seconds to keep it fresh and trigger sound if new ones arrive
setInterval(() => {
  loadNotifCount(true);
}, 15000);

function timeAgo(dateStr) {
  if (!dateStr) return '';
  const now = new Date();
  const date = new Date(dateStr);
  const diff = Math.floor((now - date) / 1000);
  if (diff < 60) return 'เมื่อสักครู่';
  if (diff < 3600) return `${Math.floor(diff / 60)} นาทีที่แล้ว`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} ชม.ที่แล้ว`;
  if (diff < 604800) return `${Math.floor(diff / 86400)} วันที่แล้ว`;
  return fmtD(dateStr);
}

let notifLoaded = false;

function toggleNotifPopup(e) {
  e.stopPropagation();
  const popup = document.getElementById('notif-popup');
  if (!popup) return;

  const isOpen = popup.style.display !== 'none';
  if (isOpen) {
    popup.style.display = 'none';
    return;
  }

  popup.style.display = 'block';
  // โหลดข้อมูลทุกครั้งที่เปิด
  loadNotifItems();
}

async function handleNotifClick(event, key, href) {
  event.preventDefault();
  try {
    await api('/notifications/read', 'POST', { key });
  } catch (err) {
    console.error('Failed to mark notification as read:', err);
  }
  window.location.href = href;
}

async function loadNotifItems() {
  const body = document.getElementById('notif-popup-body');
  const countEl = document.getElementById('notif-popup-count');
  if (!body) return;

  body.innerHTML = '<div class="notif-empty">กำลังโหลด...</div>';

  const r = await api('/notifications');
  if (!r || !r.items || r.items.length === 0) {
    body.innerHTML = '<div class="notif-empty">🎉 ไม่มีการแจ้งเตือน</div>';
    if (countEl) countEl.textContent = '';
    return;
  }

  if (countEl) countEl.textContent = `${r.count} รายการ`;

  body.innerHTML = r.items.map(item => {
    const colorClass = item.type.includes('pending') ? 'notif-item-pending' :
                       item.title.includes('อนุมัติ') ? 'notif-item-approved' : 'notif-item-rejected';
    return `
    <a href="${item.href}" onclick="handleNotifClick(event, '${item.key}', '${item.href}')" class="notif-item ${colorClass}">
      <div class="notif-item-icon">${item.icon}</div>
      <div class="notif-item-content">
        <div class="notif-item-title">${item.title}</div>
        ${item.detail ? `<div class="notif-item-detail">${item.detail}</div>` : ''}
        <div class="notif-item-time">${timeAgo(item.time)}</div>
      </div>
      <div class="notif-item-arrow">›</div>
    </a>`;
  }).join('');

  notifLoaded = true;
}

// ปิด popup เมื่อคลิกข้างนอก
document.addEventListener('click', (e) => {
  const popup = document.getElementById('notif-popup');
  const bell = document.getElementById('topbar-bell');
  if (popup && popup.style.display !== 'none') {
    if (!popup.contains(e.target) && (!bell || !bell.contains(e.target))) {
      popup.style.display = 'none';
    }
  }

  // Close sidebar on mobile when clicking outside
  const sidebar = document.getElementById('sidebar');
  const hamburger = document.querySelector('.hamburger-btn');
  if (sidebar && sidebar.classList.contains('mobile-open')) {
    if (!sidebar.contains(e.target) && (!hamburger || !hamburger.contains(e.target))) {
      sidebar.classList.remove('mobile-open');
    }
  }
});

function toggleSidebar() {
  const sidebar = document.getElementById('sidebar');
  if (sidebar) {
    sidebar.classList.toggle('mobile-open');
  }
}

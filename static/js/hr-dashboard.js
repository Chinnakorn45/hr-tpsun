// ── HR Dashboard ──────────────────────────────────────────────

async function loadHRDash() {
  const d = await api('/dashboard');
  if (!d) return;
  document.getElementById('hr-date').textContent = new Date().toLocaleDateString('th-TH', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  document.getElementById('hd-total').textContent = d.emp_count;
  document.getElementById('hd-present').textContent = d.today_present;
  document.getElementById('hd-leave').textContent = d.today_leave;
  document.getElementById('hd-pleave').textContent = d.pending_leaves;
  document.getElementById('hd-padv').textContent = d.pending_advances;
}

// ── Detail Cards ──────────────────────────────────────────────

const rankIcons = ['🥇', '🥈', '🥉', '4', '5'];

async function loadDashDetails() {
  const d = await api('/dashboard/details');
  if (!d) return;

  const period = TH[d.month] + ' ' + (d.year + 543);

  // ── เบิก 5 รายการล่าสุด ──
  const advEl = document.getElementById('hd-advances');
  if (d.latest_advances && d.latest_advances.length) {
    advEl.innerHTML = d.latest_advances.map((r, i) => {
      const dt = r.created_at ? fmtD(r.created_at) : '—';
      return `<tr class="hd-row">
        <td><span class="hd-rank">${i + 1}</span></td>
        <td>
          <div class="hd-name">${r.full_name || '—'}</div>
          <div class="hd-pos">${r.position || ''}</div>
        </td>
        <td><span class="hd-amount">฿${fmt(r.amount)}</span></td>
        <td>${lbdg(r.status)}</td>
        <td class="hd-date">${dt}</td>
      </tr>`;
    }).join('');
  } else {
    advEl.innerHTML = '<tr><td colspan="5" class="empty">ไม่มีรายการเบิก</td></tr>';
  }

  // ── สถิติมาสาย Top 5 ──
  const lateEl = document.getElementById('hd-late');
  const latePeriod = document.getElementById('hd-late-period');
  if (latePeriod) latePeriod.textContent = period;

  if (d.top_late && d.top_late.length) {
    lateEl.innerHTML = d.top_late.map((r, i) => {
      const icon = i < 3 ? rankIcons[i] : (i + 1);
      return `<tr class="hd-row">
        <td><span class="hd-rank hd-rank-late">${icon}</span></td>
        <td>
          <div class="hd-name">${r.full_name || '—'}</div>
        </td>
        <td class="hd-pos-cell">${r.position || '—'}</td>
        <td><span class="hd-late-count">${r.late_count} ครั้ง</span></td>
        <td class="hd-time">${r.latest_checkin || '—'}</td>
      </tr>`;
    }).join('');
  } else {
    lateEl.innerHTML = '<tr><td colspan="5" class="empty">ไม่มีข้อมูลมาสาย 🎉</td></tr>';
  }

  // ── มาเร็ว Top 5 ──
  const earlyEl = document.getElementById('hd-early');
  const earlyPeriod = document.getElementById('hd-early-period');
  if (earlyPeriod) earlyPeriod.textContent = period;

  if (d.top_early && d.top_early.length) {
    earlyEl.innerHTML = d.top_early.map((r, i) => {
      const icon = i < 3 ? rankIcons[i] : (i + 1);
      return `<tr class="hd-row">
        <td><span class="hd-rank hd-rank-early">${icon}</span></td>
        <td>
          <div class="hd-name">${r.full_name || '—'}</div>
        </td>
        <td class="hd-pos-cell">${r.position || '—'}</td>
        <td><span class="hd-early-time">${r.earliest_checkin || '—'}</span></td>
        <td>${r.days_count} วัน</td>
      </tr>`;
    }).join('');
  } else {
    earlyEl.innerHTML = '<tr><td colspan="5" class="empty">ไม่มีข้อมูล</td></tr>';
  }
}

// ── Init ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
  if (!await checkAuth()) return;
  renderSidebar('hr-dashboard');
  renderTopbar();
  loadHRDash();
  loadDashDetails();
});

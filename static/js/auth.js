// ── Auth ───────────────────────────────────────────────────────
// เช็คว่า login แล้วหรือยัง ถ้ายังให้ redirect ไปหน้า login
async function checkAuth() {
  const cachedMe = sessionStorage.getItem('hr_me');
  const cachedEmps = sessionStorage.getItem('hr_emps');
  
  if (cachedMe && cachedEmps) {
    me = JSON.parse(cachedMe);
    allEmps = JSON.parse(cachedEmps);
    // Refresh background
    api('/me').then(r => { 
      if (!r.logged_in) doLogout(); 
      else {
        me = r;
        sessionStorage.setItem('hr_me', JSON.stringify(me));
        if (typeof renderTopbar === 'function') renderTopbar();
      }
    });
    return true;
  }

  const r = await api('/me');
  if (!r.logged_in) {
    window.location.href = '/';
    return false;
  }
  me = r;
  allEmps = await api('/employees') || [];
  
  sessionStorage.setItem('hr_me', JSON.stringify(me));
  sessionStorage.setItem('hr_emps', JSON.stringify(allEmps));
  
  return true;
}

function doLogout() {
  sessionStorage.removeItem('hr_me');
  sessionStorage.removeItem('hr_emps');
  api('/logout', 'POST').then(() => {
    window.location.href = '/';
  });
}

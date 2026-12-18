export const formatIDR = (amount) =>
  'Rp' + Number(amount || 0).toLocaleString('id-ID', { maximumFractionDigits: 0 });

export const formatDateID = (isoDate) => {
  if (!isoDate) return '-';
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  }).format(new Date(isoDate));
};

export async function apiFetch(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(method)) {
    headers['X-Requested-With'] = 'XMLHttpRequest';
    if (!headers['Idempotency-Key']) headers['Idempotency-Key'] = crypto.randomUUID();
  }

  const res = await fetch(path, { ...options, method, credentials: 'include', headers });
  if (res.status === 401 && !window.location.pathname.endsWith('/login.html')) {
    window.location.href = '/login.html';
    return null;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Permintaan gagal (${res.status})`);
  return data;
}

export function renderShell(activeKey, title) {
  const nav = [
    ['dashboard', 'Dashboard / Home', '/index.html'],
    ['record', 'Catat Transaksi', '/record-transaction.html'],
    ['transactions', 'Daftar Transaksi', '/transactions.html'],
    ['summary', 'Ringkasan Keuangan', '/financial-summary.html'],
    ['settlement', 'Pelunasan (Settlement)', '/settlement.html'],
    ['accounting', 'Kontrol Akuntansi', '/accounting-control.html']
  ];

  const shell = document.getElementById('app');
  shell.innerHTML = `
    <aside class="sidebar" id="sidebar">
      <div class="brand">KasGrup IDR</div>
      ${nav.map(([k, label, href]) => `<a class="nav-link ${k === activeKey ? 'active' : ''}" href="${href}">${label}</a>`).join('')}
      <button class="btn" id="logoutBtn" style="margin-top:auto">Keluar</button>
    </aside>
    <main class="main-content">
      <div class="topbar">
        <div style="display:flex;align-items:center;gap:10px">
          <button class="btn mobile-toggle" id="menuBtn">Menu</button>
          <h1 style="margin:0;font-size:1.35rem">${title}</h1>
        </div>
        <div id="userBadge" class="muted">Memuat sesi...</div>
      </div>
      <div id="notice"></div>
      <div id="pageBody"></div>
    </main>
  `;

  document.getElementById('menuBtn').addEventListener('click', () => {
    document.getElementById('sidebar').classList.toggle('open');
  });

  document.getElementById('logoutBtn').addEventListener('click', async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    window.location.href = '/login.html';
  });
}

export function showNotice(msg, isError = false) {
  const el = document.getElementById('notice');
  if (!el) return;
  el.innerHTML = `<div class="toast ${isError ? 'toast-err' : 'toast-ok'}">${msg}</div>`;
}
import { apiFetch, formatDateID, formatIDR, renderShell, showNotice } from './api.js';
import { guardSession } from './auth.js';

renderShell('dashboard', 'Dashboard / Home');
await guardSession();

try {
  const d = await apiFetch('/api/finance/dashboard');
  if (!d) throw new Error('Gagal memuat dashboard.');
  const m = d.member;
  const netClass = m.netBalance > 0 ? 'pos' : m.netBalance < 0 ? 'neg' : '';

  document.getElementById('pageBody').innerHTML = `
    <div class="priority-row">
      <div class="card"><div class="kpi-label">Total Harus Anda Bayar</div><div class="kpi-value neg">${formatIDR(d.totalOwe)}</div></div>
      <div class="card"><div class="kpi-label">Total Akan Anda Terima</div><div class="kpi-value pos">${formatIDR(d.totalReceive)}</div></div>
      <div class="card"><div class="kpi-label">Saldo Bersih Saat Ini</div><div class="kpi-value ${netClass}">${formatIDR(m.netBalance)}</div></div>
    </div>

    <div class="grid-3">
      <div class="card"><div class="kpi-label">Total Dibayar</div><div class="kpi-value">${formatIDR(m.totalPaid)}</div></div>
      <div class="card"><div class="kpi-label">Total Beban Dialokasikan</div><div class="kpi-value">${formatIDR(m.totalExpenseAlloc)}</div></div>
      <div class="card"><div class="kpi-label">Total Sudah Dilunasi</div><div class="kpi-value">${formatIDR(m.settledSent + m.settledReceived)}</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h3 style="margin-top:0">ANDA BERHUTANG</h3>
        ${d.youOweList.length ? d.youOweList.map((x) => `<div class="split-row"><span>${x.toMemberName}</span><span class="neg">${formatIDR(x.amount)}</span></div>`).join('') : '<p class="muted">Tidak ada kewajiban tertunda.</p>'}
      </div>
      <div class="card">
        <h3 style="margin-top:0">ANDA AKAN MENERIMA</h3>
        ${d.youReceiveList.length ? d.youReceiveList.map((x) => `<div class="split-row"><span>${x.fromMemberName}</span><span class="pos">${formatIDR(x.amount)}</span></div>`).join('') : '<p class="muted">Tidak ada piutang tertunda.</p>'}
      </div>
    </div>

    <div class="card">
      <h3 style="margin-top:0">Transaksi Terbaru</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Tanggal</th><th>Deskripsi</th><th>Tipe</th><th>Dicatat Oleh</th><th>Nominal</th><th>Status</th></tr></thead>
          <tbody>
            ${d.recentTransactions.map((t) => `
              <tr>
                <td>${formatDateID(t.transaction_date)}</td>
                <td>${t.description}</td>
                <td>${t.transaction_type}</td>
                <td>${t.recorded_by_name}</td>
                <td>${formatIDR(t.total_amount)}</td>
                <td><span class="badge">${t.status}</span></td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;
} catch (err) {
  showNotice(err.message, true);
}
import { apiFetch, formatIDR, renderShell, showNotice } from './api.js';
import { guardSession } from './auth.js';

renderShell('summary', 'Ringkasan Keuangan');
await guardSession();

try {
  const data = await apiFetch('/api/finance/members');
  const m = data.metrics;
  document.getElementById('pageBody').innerHTML = `
    <div class="grid-3">
      <div class="card"><div class="kpi-label">Total Pengeluaran Grup</div><div class="kpi-value">${formatIDR(m.totalGroupExpenses)}</div></div>
      <div class="card"><div class="kpi-label">Total Piutang</div><div class="kpi-value pos">${formatIDR(m.totalReceivables)}</div></div>
      <div class="card"><div class="kpi-label">Total Hutang</div><div class="kpi-value neg">${formatIDR(m.totalPayables)}</div></div>
    </div>
    <div class="card">
      <div class="table-wrap">
        <table>
          <thead><tr><th>Anggota</th><th>Total Dibayar</th><th>Beban Dialokasikan</th><th>Pendapatan</th><th>Pelunasan Dikirim</th><th>Pelunasan Diterima</th><th>Saldo Bersih</th></tr></thead>
          <tbody>
            ${data.members.map((x) => `
              <tr>
                <td>${x.memberName}</td>
                <td>${formatIDR(x.totalPaid)}</td>
                <td>${formatIDR(x.totalExpenseAlloc)}</td>
                <td>${formatIDR(x.totalIncomeAlloc)}</td>
                <td>${formatIDR(x.settledSent)}</td>
                <td>${formatIDR(x.settledReceived)}</td>
                <td class="${x.netBalance > 0 ? 'pos' : x.netBalance < 0 ? 'neg' : ''}">${formatIDR(x.netBalance)}</td>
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
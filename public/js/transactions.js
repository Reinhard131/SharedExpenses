import { apiFetch, formatDateID, formatIDR, renderShell, showNotice } from './api.js';
import { guardSession } from './auth.js';

renderShell('transactions', 'Daftar Transaksi');
const me = await guardSession();

document.getElementById('pageBody').innerHTML = `
  <div class="card" style="display:flex;gap:10px;flex-wrap:wrap">
    <input id="qInput" placeholder="Cari deskripsi..." style="max-width:240px" />
    <select id="typeFilter" style="max-width:180px">
      <option value="">Semua Tipe</option>
      <option value="expense">Expense</option>
      <option value="income">Income</option>
    </select>
    <button class="btn btn-primary" id="filterBtn">Filter</button>
  </div>
  <div class="card"><div class="table-wrap" id="txTable"></div></div>
`;

async function load() {
  const q = encodeURIComponent(document.getElementById('qInput').value.trim());
  const type = encodeURIComponent(document.getElementById('typeFilter').value);
  const { transactions } = await apiFetch(`/api/transactions?q=${q}&type=${type}`);

  document.getElementById('txTable').innerHTML = `
    <table>
      <thead><tr><th>Tanggal</th><th>Deskripsi</th><th>Tipe</th><th>Dicatat Oleh</th><th>Pembayar</th><th>Total</th><th>Status</th><th>Aksi</th></tr></thead>
      <tbody>
        ${transactions.map((t) => {
          const isOwner = t.recorded_by === me.memberId && t.status === 'posted';
          const payers = (t.payments || []).map((p) => `${p.memberName} (${formatIDR(p.paidAmount)})`).join(', ') || '-';
          return `
            <tr>
              <td>${formatDateID(t.transaction_date)}</td>
              <td>${t.description}</td>
              <td>${t.transaction_type}</td>
              <td>${t.recorded_by_name}</td>
              <td>${payers}</td>
              <td>${formatIDR(t.total_amount)}</td>
              <td><span class="badge">${t.status}</span></td>
              <td>${isOwner ? `<button class="btn void-btn" data-id="${t.transaction_id}">Void</button>` : '<span class="muted">Baca saja</span>'}</td>
            </tr>
          `;
        }).join('')}
      </tbody>
    </table>
  `;

  document.querySelectorAll('.void-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!confirm('Batalkan transaksi ini dengan entri pembalik (reversal)?')) return;
      try {
        await apiFetch(`/api/transactions/${btn.dataset.id}/void`, { method: 'POST' });
        showNotice('Transaksi berhasil dibatalkan (voided).');
        await load();
      } catch (err) {
        showNotice(err.message, true);
      }
    });
  });
}

document.getElementById('filterBtn').addEventListener('click', load);
await load();
import { apiFetch, formatDateID, formatIDR, renderShell, showNotice } from './api.js';
import { guardSession } from './auth.js';

renderShell('settlement', 'Pelunasan (Settlement)');
const me = await guardSession();

async function load() {
  const [sugData, listData] = await Promise.all([
    apiFetch('/api/finance/settlement-suggestions'),
    apiFetch('/api/settlements')
  ]);

  document.getElementById('pageBody').innerHTML = `
    <div class="grid-2">
      <div class="card">
        <h3 style="margin-top:0">Rekomendasi Transfer</h3>
        ${sugData.suggestions.length ? sugData.suggestions.map((s) => `
          <div class="split-row">
            <span>${s.fromMemberName} → ${s.toMemberName}</span>
            <strong>${formatIDR(s.amount)}</strong>
          </div>
        `).join('') : '<p class="muted">Semua saldo sudah seimbang.</p>'}
      </div>

      <form class="card" id="settleForm">
        <h3 style="margin-top:0">Catat Pembayaran Pelunasan</h3>
        <label>Penerima</label>
        <select id="receiverId">
          ${sugData.balances.filter((b) => b.memberId !== me.memberId).map((b) => `<option value="${b.memberId}">${b.memberName}</option>`).join('')}
        </select>
        <label style="margin-top:10px;display:block">Nominal (IDR)</label>
        <input type="number" id="settleAmt" min="1" step="1" required />
        <label style="margin-top:10px;display:block">Tanggal</label>
        <input type="date" id="settleDate" value="${new Date().toISOString().slice(0, 10)}" required />
        <label style="margin-top:10px;display:block">Catatan</label>
        <input type="text" id="settleNotes" placeholder="Transfer BCA / GoPay" />
        <button class="btn btn-primary" style="margin-top:12px" type="submit">Kirim Pelunasan (Pending)</button>
      </form>
    </div>

    <div class="card">
      <h3 style="margin-top:0">Riwayat Pelunasan</h3>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Tanggal</th><th>Pembayar</th><th>Penerima</th><th>Nominal</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            ${listData.settlements.map((s) => {
              const canConfirm = s.receiver_member_id === me.memberId && s.status === 'pending';
              return `
                <tr>
                  <td>${formatDateID(s.settlement_date)}</td>
                  <td>${s.payer_name}</td>
                  <td>${s.receiver_name}</td>
                  <td>${formatIDR(s.amount)}</td>
                  <td><span class="badge">${s.status}</span></td>
                  <td>
                    ${canConfirm ? `
                      <button class="btn btn-primary act-s" data-id="${s.settlement_id}" data-act="confirm">Konfirmasi</button>
                      <button class="btn act-s" data-id="${s.settlement_id}" data-act="reject">Tolak</button>
                    ` : '<span class="muted">-</span>'}
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  `;

  document.getElementById('settleForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await apiFetch('/api/settlements', {
        method: 'POST',
        body: JSON.stringify({
          receiverMemberId: document.getElementById('receiverId').value,
          amount: Number(document.getElementById('settleAmt').value),
          settlementDate: document.getElementById('settleDate').value,
          notes: document.getElementById('settleNotes').value.trim()
        })
      });
      showNotice('Pelunasan dicatat sebagai pending. Menunggu konfirmasi penerima.');
      await load();
    } catch (err) {
      showNotice(err.message, true);
    }
  });

  document.querySelectorAll('.act-s').forEach((btn) => {
    btn.addEventListener('click', async () => {
      try {
        await apiFetch(`/api/settlements/${btn.dataset.id}/${btn.dataset.act}`, { method: 'POST' });
        showNotice('Status pelunasan diperbarui.');
        await load();
      } catch (err) {
        showNotice(err.message, true);
      }
    });
  });
}

await load();
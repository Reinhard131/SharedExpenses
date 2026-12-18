import { apiFetch, formatIDR, renderShell, showNotice } from './api.js';
import { guardSession } from './auth.js';

renderShell('record', 'Catat Transaksi');
const me = await guardSession();

const meta = await apiFetch('/api/members');
const members = meta.members.filter((m) => m.is_active);
const categories = meta.categories;

document.getElementById('pageBody').innerHTML = `
  <form class="card" id="txForm">
    <div class="grid-3">
      <div><label>Tanggal</label><input type="date" id="txDate" required value="${new Date().toISOString().slice(0, 10)}" /></div>
      <div><label>Tipe Transaksi</label>
        <select id="txType">
          <option value="expense">Pengeluaran (Expense)</option>
          <option value="income">Pendapatan / Cashback (Income)</option>
        </select>
      </div>
      <div><label>Kategori</label>
        <select id="txCategory">${categories.map((c) => `<option value="${c.category_id}">${c.name}</option>`).join('')}</select>
      </div>
    </div>
    <div class="grid-2" style="margin-top:12px">
      <div><label>Deskripsi</label><input type="text" id="txDesc" required placeholder="Contoh: Makan malam bersama" /></div>
      <div><label>Total Nominal (IDR)</label><input type="number" id="txAmount" min="1" step="1" required placeholder="1000000" /></div>
    </div>

    <div id="paymentsSection" style="margin-top:16px">
      <h3>Pembayar (Multiple Payers)</h3>
      <div id="payersList"></div>
    </div>

    <div style="margin-top:16px">
      <div style="display:flex;justify-content:space-between;align-items:center">
        <h3 style="margin:0">Peserta & Alokasi</h3>
        <button type="button" class="btn" id="selectAllBtn">Pilih Semua</button>
      </div>
      <div id="participantsList" style="margin-top:8px"></div>
    </div>

    <div class="card" id="previewBox" style="margin-top:16px;background:#f8fafc"></div>
    <button class="btn btn-primary" type="submit">Simpan Transaksi</button>
  </form>
`;

const payersList = document.getElementById('payersList');
payersList.innerHTML = members.map((m) => `
  <div class="split-row">
    <label style="display:flex;align-items:center;gap:8px;margin:0">
      <input type="checkbox" class="payer-check" data-id="${m.member_id}" ${m.member_id === me.memberId ? 'checked' : ''} style="width:auto" />
      ${m.member_name}
    </label>
    <input type="number" class="payer-amt" data-id="${m.member_id}" min="0" step="1" placeholder="Nominal IDR" style="max-width:180px" />
  </div>
`).join('');

const participantsList = document.getElementById('participantsList');
participantsList.innerHTML = members.map((m) => `
  <div class="split-row" style="gap:10px;flex-wrap:wrap">
    <label style="display:flex;align-items:center;gap:8px;min-width:130px">
      <input type="checkbox" class="part-check" data-id="${m.member_id}" checked style="width:auto" />
      ${m.member_name}
    </label>
    <select class="part-method" data-id="${m.member_id}" style="max-width:150px">
      <option value="equal">Equal Split</option>
      <option value="custom">Custom IDR</option>
      <option value="percentage">Persentase %</option>
    </select>
    <input type="number" class="part-val" data-id="${m.member_id}" min="0" step="any" placeholder="Nilai" style="max-width:150px" />
  </div>
`).join('');

document.getElementById('selectAllBtn').addEventListener('click', () => {
  document.querySelectorAll('.part-check').forEach((c) => { c.checked = true; });
  updatePreview();
});

function updatePreview() {
  const total = Number(document.getElementById('txAmount').value || 0);
  const type = document.getElementById('txType').value;
  let paySum = 0;
  document.querySelectorAll('.payer-check:checked').forEach((c) => {
    paySum += Number(document.querySelector(`.payer-amt[data-id="${c.dataset.id}"]`).value || 0);
  });
  const partCount = document.querySelectorAll('.part-check:checked').length;
  document.getElementById('previewBox').innerHTML = `
    <strong>Pratinjau Validasi:</strong> Total ${formatIDR(total)} |
    ${type === 'expense' ? `Pembayaran ${formatIDR(paySum)} (${paySum === total ? '<span class="pos">SESUAI</span>' : '<span class="neg">BELUM SESUAI</span>'}) | ` : ''}
    Peserta terpilih: ${partCount}
  `;
}

document.getElementById('txForm').addEventListener('input', updatePreview);
updatePreview();

document.getElementById('txForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const transactionType = document.getElementById('txType').value;
  const totalAmount = Number(document.getElementById('txAmount').value);

  const payments = [];
  document.querySelectorAll('.payer-check:checked').forEach((c) => {
    const amt = Number(document.querySelector(`.payer-amt[data-id="${c.dataset.id}"]`).value || 0);
    if (amt > 0) payments.push({ payerMemberId: c.dataset.id, paidAmount: amt });
  });

  const participants = [];
  document.querySelectorAll('.part-check:checked').forEach((c) => {
    const id = c.dataset.id;
    const method = document.querySelector(`.part-method[data-id="${id}"]`).value;
    const val = Number(document.querySelector(`.part-val[data-id="${id}"]`).value || 0);
    const item = { memberId: id, method };
    if (method === 'custom') item.amount = val;
    if (method === 'percentage') item.percentage = val;
    participants.push(item);
  });

  try {
    await apiFetch('/api/transactions', {
      method: 'POST',
      body: JSON.stringify({
        transactionDate: document.getElementById('txDate').value,
        description: document.getElementById('txDesc').value.trim(),
        categoryId: document.getElementById('txCategory').value,
        transactionType,
        totalAmount,
        payments,
        participants
      })
    });
    showNotice('Transaksi berhasil disimpan ke buku besar.');
    setTimeout(() => { window.location.href = '/transactions.html'; }, 700);
  } catch (err) {
    showNotice(err.message, true);
  }
});
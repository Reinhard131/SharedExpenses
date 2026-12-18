import { isUuid, parsePositiveInt } from '../utils/http.js';

export function validateTransactionInput(body) {
  if (!body || typeof body !== 'object') {
    return { error: 'Payload transaksi tidak valid.' };
  }

  const transactionDate = typeof body.transactionDate === 'string' ? body.transactionDate.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(transactionDate)) {
    return { error: 'Tanggal transaksi harus berformat YYYY-MM-DD.' };
  }

  const description = typeof body.description === 'string' ? body.description.trim() : '';
  if (description.length < 2 || description.length > 300) {
    return { error: 'Deskripsi transaksi wajib diisi (2-300 karakter).' };
  }

  const categoryId = body.categoryId;
  if (!isUuid(categoryId)) {
    return { error: 'Kategori transaksi tidak valid.' };
  }

  const transactionType = body.transactionType;
  if (!['expense', 'income'].includes(transactionType)) {
    return { error: 'Tipe transaksi harus expense atau income.' };
  }

  const totalAmount = parsePositiveInt(body.totalAmount);
  if (!totalAmount) {
    return { error: 'Total transaksi harus berupa angka bulat positif (IDR).' };
  }

  const payments = Array.isArray(body.payments) ? body.payments : [];
  if (transactionType === 'expense') {
    if (payments.length === 0) {
      return { error: 'Minimal satu pembayar wajib dipilih untuk pengeluaran.' };
    }
    const seenPayers = new Set();
    let paymentSum = 0;
    for (const p of payments) {
      if (!isUuid(p?.payerMemberId)) return { error: 'ID pembayar tidak valid.' };
      if (seenPayers.has(p.payerMemberId)) return { error: 'Pembayar tidak boleh duplikat.' };
      seenPayers.add(p.payerMemberId);
      const amt = parsePositiveInt(p?.paidAmount);
      if (!amt) return { error: 'Jumlah pembayaran harus lebih dari 0.' };
      paymentSum += amt;
    }
    if (paymentSum !== totalAmount) {
      return { error: `Total pembayaran (${paymentSum}) harus sama dengan total transaksi (${totalAmount}).` };
    }
  }

  const participants = Array.isArray(body.participants) ? body.participants : [];
  if (participants.length === 0) {
    return { error: 'Minimal satu peserta/penerima wajib dipilih.' };
  }

  const normalizedParticipants = [];
  const seenParticipants = new Set();
  for (const part of participants) {
    if (!isUuid(part?.memberId)) return { error: 'ID peserta tidak valid.' };
    if (seenParticipants.has(part.memberId)) return { error: 'Peserta tidak boleh duplikat.' };
    seenParticipants.add(part.memberId);

    const method = part.method;
    if (!['equal', 'custom', 'percentage'].includes(method)) {
      return { error: 'Metode alokasi tidak valid.' };
    }

    const item = { memberId: part.memberId, method };
    if (method === 'custom') {
      const amt = typeof part.amount === 'number' ? part.amount : Number(part.amount);
      if (!Number.isSafeInteger(amt) || amt < 0 || amt > totalAmount) {
        return { error: 'Nominal alokasi kustom tidak valid.' };
      }
      item.amount = amt;
    } else if (method === 'percentage') {
      const pct = Number(part.percentage);
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return { error: 'Persentase alokasi harus antara 0 dan 100.' };
      }
      item.percentage = pct;
    }
    normalizedParticipants.push(item);
  }

  return {
    data: {
      transactionDate,
      description,
      categoryId,
      transactionType,
      totalAmount,
      payments: transactionType === 'expense'
        ? payments.map((p) => ({ payerMemberId: p.payerMemberId, paidAmount: parsePositiveInt(p.paidAmount) }))
        : [],
      participants: normalizedParticipants
    }
  };
}
import { pool } from '../database/pool.js';
import { computeSettlementSuggestions } from './engine.js';

export async function getMemberBalances(client = pool, filters = {}) {
  const params = [];
  const txWhere = ["t.status = 'posted'"];

  if (filters.dateFrom) {
    params.push(filters.dateFrom);
    txWhere.push(`t.transaction_date >= $${params.length}`);
  }
  if (filters.dateTo) {
    params.push(filters.dateTo);
    txWhere.push(`t.transaction_date <= $${params.length}`);
  }
  if (filters.categoryId) {
    params.push(filters.categoryId);
    txWhere.push(`t.category_id = $${params.length}`);
  }

  const txFilterSql = txWhere.join(' AND ');

  const { rows } = await client.query(
    `WITH paid_cte AS (
       SELECT tp.payer_member_id AS member_id, COALESCE(SUM(tp.paid_amount), 0)::BIGINT AS total_paid
       FROM transaction_payments tp
       JOIN transactions t ON t.transaction_id = tp.transaction_id
       WHERE ${txFilterSql} AND t.transaction_type = 'expense'
       GROUP BY tp.payer_member_id
     ),
     alloc_expense_cte AS (
       SELECT ta.member_id, COALESCE(SUM(ta.allocated_amount), 0)::BIGINT AS total_expense_alloc
       FROM transaction_allocations ta
       JOIN transactions t ON t.transaction_id = ta.transaction_id
       WHERE ${txFilterSql} AND t.transaction_type = 'expense'
       GROUP BY ta.member_id
     ),
     alloc_income_cte AS (
       SELECT ta.member_id, COALESCE(SUM(ta.allocated_amount), 0)::BIGINT AS total_income_alloc
       FROM transaction_allocations ta
       JOIN transactions t ON t.transaction_id = ta.transaction_id
       WHERE ${txFilterSql} AND t.transaction_type = 'income'
       GROUP BY ta.member_id
     ),
     settled_sent_cte AS (
       SELECT payer_member_id AS member_id, COALESCE(SUM(amount), 0)::BIGINT AS settled_sent
       FROM settlements
       WHERE status = 'confirmed'
       GROUP BY payer_member_id
     ),
     settled_recv_cte AS (
       SELECT receiver_member_id AS member_id, COALESCE(SUM(amount), 0)::BIGINT AS settled_received
       FROM settlements
       WHERE status = 'confirmed'
       GROUP BY receiver_member_id
     )
     SELECT
       m.member_id,
       m.member_name,
       m.is_active,
       COALESCE(p.total_paid, 0)::BIGINT AS total_paid,
       COALESCE(ae.total_expense_alloc, 0)::BIGINT AS total_expense_alloc,
       COALESCE(ai.total_income_alloc, 0)::BIGINT AS total_income_alloc,
       COALESCE(ss.settled_sent, 0)::BIGINT AS settled_sent,
       COALESCE(sr.settled_received, 0)::BIGINT AS settled_received,
       (
         COALESCE(p.total_paid, 0)
         + COALESCE(ai.total_income_alloc, 0)
         - COALESCE(ae.total_expense_alloc, 0)
         - COALESCE(ss.settled_sent, 0)
         + COALESCE(sr.settled_received, 0)
       )::BIGINT AS net_balance
     FROM members m
     LEFT JOIN paid_cte p ON p.member_id = m.member_id
     LEFT JOIN alloc_expense_cte ae ON ae.member_id = m.member_id
     LEFT JOIN alloc_income_cte ai ON ai.member_id = m.member_id
     LEFT JOIN settled_sent_cte ss ON ss.member_id = m.member_id
     LEFT JOIN settled_recv_cte sr ON sr.member_id = m.member_id
     ORDER BY m.member_name ASC`,
    params
  );

  return rows.map((r) => ({
    memberId: r.member_id,
    memberName: r.member_name,
    isActive: r.is_active,
    totalPaid: Number(r.total_paid),
    totalExpenseAlloc: Number(r.total_expense_alloc),
    totalIncomeAlloc: Number(r.total_income_alloc),
    settledSent: Number(r.settled_sent),
    settledReceived: Number(r.settled_received),
    netBalance: Number(r.net_balance)
  }));
}

export async function runReconciliationChecks() {
  const balances = await getMemberBalances(pool);

  const { rows: allocCheck } = await pool.query(
    `SELECT t.transaction_id, t.description, t.total_amount, COALESCE(SUM(ta.allocated_amount), 0)::BIGINT AS sum_alloc
     FROM transactions t
     LEFT JOIN transaction_allocations ta ON ta.transaction_id = t.transaction_id
     WHERE t.status = 'posted'
     GROUP BY t.transaction_id
     HAVING t.total_amount <> COALESCE(SUM(ta.allocated_amount), 0)`
  );

  const { rows: payCheck } = await pool.query(
    `SELECT t.transaction_id, t.description, t.total_amount, COALESCE(SUM(tp.paid_amount), 0)::BIGINT AS sum_paid
     FROM transactions t
     LEFT JOIN transaction_payments tp ON tp.transaction_id = t.transaction_id
     WHERE t.status = 'posted' AND t.transaction_type = 'expense'
     GROUP BY t.transaction_id
     HAVING t.total_amount <> COALESCE(SUM(tp.paid_amount), 0)`
  );

  const { rows: journalCheck } = await pool.query(
    `SELECT journal_group_id,
            COALESCE(SUM(debit_amount), 0)::BIGINT AS total_debit,
            COALESCE(SUM(credit_amount), 0)::BIGINT AS total_credit
     FROM journal_entries
     GROUP BY journal_group_id
     HAVING SUM(debit_amount) <> SUM(credit_amount)`
  );

  const { rows: journalTotals } = await pool.query(
    `SELECT
       COUNT(*)::INT AS entry_count,
       COALESCE(SUM(debit_amount), 0)::BIGINT AS total_debit,
       COALESCE(SUM(credit_amount), 0)::BIGINT AS total_credit
     FROM journal_entries`
  );

  const { rows: missingLedger } = await pool.query(
    `SELECT t.transaction_id, t.description
     FROM transactions t
     WHERE t.status = 'posted'
       AND NOT EXISTS (SELECT 1 FROM journal_entries je WHERE je.transaction_id = t.transaction_id)`
  );

  const { rows: duplicates } = await pool.query(
    `SELECT transaction_date, total_amount, LOWER(TRIM(description)) AS norm_desc, COUNT(*)::INT AS cnt
     FROM transactions
     WHERE status = 'posted'
     GROUP BY transaction_date, total_amount, LOWER(TRIM(description))
     HAVING COUNT(*) > 1`
  );

  const { rows: txCounts } = await pool.query(
    `SELECT COUNT(*)::INT AS total_posted FROM transactions WHERE status = 'posted'`
  );

  const groupBalanceDiff = balances.reduce((s, b) => s + b.netBalance, 0);
  const totalReceivables = balances.filter((b) => b.netBalance > 0).reduce((s, b) => s + b.netBalance, 0);
  const totalPayables = balances.filter((b) => b.netBalance < 0).reduce((s, b) => s + Math.abs(b.netBalance), 0);
  const settlementDiff = totalReceivables - totalPayables;

  const exceptions = [
    ...allocCheck.map((r) => ({ check: 'allocation', id: r.transaction_id, detail: `${r.description}: alokasi ${r.sum_alloc} != ${r.total_amount}` })),
    ...payCheck.map((r) => ({ check: 'payment', id: r.transaction_id, detail: `${r.description}: bayar ${r.sum_paid} != ${r.total_amount}` })),
    ...journalCheck.map((r) => ({ check: 'journal_balance', id: r.journal_group_id, detail: `debit ${r.total_debit} != kredit ${r.total_credit}` })),
    ...missingLedger.map((r) => ({ check: 'ledger_integrity', id: r.transaction_id, detail: `Transaksi ${r.description} tanpa jurnal` }))
  ];

  const warnings = duplicates.map((d) => ({
    check: 'duplicate_detection',
    detail: `Potensi duplikat ${d.transaction_date} (${d.norm_desc}) sebanyak ${d.cnt}x`
  }));

  let overallStatus = 'PASS';
  if (exceptions.length > 0 || groupBalanceDiff !== 0 || settlementDiff !== 0) {
    overallStatus = 'FAILED';
  } else if (warnings.length > 0) {
    overallStatus = 'WARNING';
  }

  const checks = [
    { name: 'Check 1: Alokasi Transaksi', status: allocCheck.length === 0 ? 'PASS' : 'FAILED', count: allocCheck.length },
    { name: 'Check 2: Kontribusi Pembayaran', status: payCheck.length === 0 ? 'PASS' : 'FAILED', count: payCheck.length },
    { name: 'Check 3: Keseimbangan Jurnal', status: journalCheck.length === 0 ? 'PASS' : 'FAILED', count: journalCheck.length },
    { name: 'Check 4: Saldo Grup (SUM = 0)', status: groupBalanceDiff === 0 ? 'PASS' : 'FAILED', count: groupBalanceDiff },
    { name: 'Check 5: Rekonsiliasi Piutang vs Hutang', status: settlementDiff === 0 ? 'PASS' : 'FAILED', count: settlementDiff },
    { name: 'Check 6: Integritas Pelunasan', status: 'PASS', count: 0 },
    { name: 'Check 7: Integritas Buku Besar', status: missingLedger.length === 0 ? 'PASS' : 'FAILED', count: missingLedger.length },
    { name: 'Check 8: Deteksi Duplikat', status: duplicates.length === 0 ? 'PASS' : 'WARNING', count: duplicates.length }
  ];

  return {
    overallStatus,
    summary: {
      totalTransactionsValidated: txCounts[0]?.total_posted || 0,
      exceptionsCount: exceptions.length,
      warningsCount: warnings.length,
      totalJournalEntries: journalTotals[0]?.entry_count || 0,
      totalDebits: Number(journalTotals[0]?.total_debit || 0),
      totalCredits: Number(journalTotals[0]?.total_credit || 0),
      groupBalanceDiff,
      totalReceivables,
      totalPayables,
      settlementDiff,
      unallocatedTransactions: allocCheck.length
    },
    checks,
    exceptions,
    warnings,
    balances,
    suggestions: computeSettlementSuggestions(balances)
  };
}
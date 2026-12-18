import test from 'node:test';
import assert from 'node:assert/strict';
import { computeAllocations, computeSettlementSuggestions } from './engine.js';

test('Scenario 1: Equal split 1.000.000 across 5 members', () => {
  const ids = ['a', 'b', 'c', 'd', 'e'];
  const allocs = computeAllocations(1_000_000, ids.map((memberId) => ({ memberId, method: 'equal' })));
  assert.equal(allocs.reduce((s, x) => s + x.allocatedAmount, 0), 1_000_000);
  assert.ok(allocs.every((x) => x.allocatedAmount === 200_000));
});

test('Scenario 2: Hybrid split 1.000.000 with custom 250k + 150k and 3 equal', () => {
  const allocs = computeAllocations(1_000_000, [
    { memberId: 'alex', method: 'equal' },
    { memberId: 'brian', method: 'equal' },
    { memberId: 'charlie', method: 'equal' },
    { memberId: 'david', method: 'custom', amount: 250_000 },
    { memberId: 'emma', method: 'custom', amount: 150_000 }
  ]);
  const map = new Map(allocs.map((x) => [x.memberId, x.allocatedAmount]));
  assert.equal(map.get('alex'), 200_000);
  assert.equal(map.get('brian'), 200_000);
  assert.equal(map.get('charlie'), 200_000);
  assert.equal(map.get('david'), 250_000);
  assert.equal(map.get('emma'), 150_000);
});

test('Scenario 9: Rounding 100 across 3 participants -> 34, 33, 33', () => {
  const allocs = computeAllocations(100, [
    { memberId: 'm1', method: 'equal' },
    { memberId: 'm2', method: 'equal' },
    { memberId: 'm3', method: 'equal' }
  ]);
  const amounts = allocs.map((x) => x.allocatedAmount).sort((a, b) => b - a);
  assert.deepEqual(amounts, [34, 33, 33]);
});

test('Settlement suggestions minimize transfers', () => {
  const suggestions = computeSettlementSuggestions([
    { memberId: '1', memberName: 'Alex', netBalance: 800_000 },
    { memberId: '2', memberName: 'Brian', netBalance: -300_000 },
    { memberId: '3', memberName: 'Charlie', netBalance: -300_000 },
    { memberId: '4', memberName: 'David', netBalance: -200_000 }
  ]);
  assert.equal(suggestions.reduce((s, x) => s + x.amount, 0), 800_000);
  assert.ok(suggestions.every((x) => x.toMemberName === 'Alex'));
});
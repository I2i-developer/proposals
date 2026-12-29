const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const context = { window: {} };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/mf-immediate-swp.js'), 'utf8'), context);
const project = overrides => context.window.MfImmediateSwp.project({
    initialCorpus: 100000, startAge: 30, durationYears: 2, annualReturnRate: 0,
    withdrawalRate: 0.12, stepUpRate: 0, stepIntervalYears: 1,
    monthlySip: 0, sipDurationYears: 0, additions: [],
    sipStepUp: { enabled: false, hasValue: false, frequency: 12 },
    ...overrides
});
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

test('first withdrawal follows one month of growth, with no accumulation years', () => {
    const result = project({ annualReturnRate: 0.12 });
    assert.equal(result.months[0].index, 1);
    assert.equal(result.months[0].age, 30);
    assert.equal(result.startingMonthlyIncome, 1000);
    close(result.months[0].corpus, 100000 * Math.pow(1.12, 1 / 12) - 1000);
    close(result.years[0].annualWithdrawal, 12000);
    assert.equal(result.months.length, 24);
});

test('zero withdrawals reproduce the selected annual growth', () => {
    close(project({ annualReturnRate: 0.12, withdrawalRate: 0, durationYears: 1 }).finalLegacyCorpus, 112000);
});

test('SIPs stop at their duration and do not disappear during SWP', () => {
    const result = project({ monthlySip: 500, sipDurationYears: 1 });
    assert.equal(result.totalSip, 6000);
    assert.equal(result.years[0].annualSip, 6000);
    assert.equal(result.years[1].annualSip, 0);
    close(result.finalLegacyCorpus, 100000 + 6000 - 24000);
});

test('SIP step-ups support percentage and fixed amounts at monthly boundaries', () => {
    for (const type of ['amount', 'percent']) {
        const result = project({ monthlySip: 100, sipDurationYears: 1,
            sipStepUp: { enabled: true, hasValue: true, frequency: 3, type, amount: 10, percent: 10 }
        });
        assert.equal(result.months[2].contribution, 100);
        close(result.months[3].contribution, 110);
        close(result.months[6].contribution, type === 'amount' ? 120 : 121);
        assert.equal(result.months[12].contribution, 0);
    }
});

test('later lump sums increase income from that year without retroactive step-up', () => {
    const result = project({ stepUpRate: 0.1, additions: [{age: 31, amount: 5000}, {age: 31, amount: 5000}] });
    close(result.months[11].withdrawal, 1000);
    close(result.months[12].withdrawal, 1200);
    close(result.totalPaidOut, 12000 + 14400);
    close(result.finalLegacyCorpus, 110000 - result.totalPaidOut);
});

test('withdrawals are capped, and later contributions can fund payments again', () => {
    const result = project({ initialCorpus: 100, withdrawalRate: 12, additions: [{age: 31, amount: 500}] });
    close(result.totalPaidOut, 600);
    assert.equal(result.months[1].withdrawal, 0);
    assert.ok(result.months[12].withdrawal > 0);
    assert.equal(result.finalLegacyCorpus, 0);
    assert.ok(result.months.every(month => month.corpus >= 0));
});

test('initial lump sum is counted once and fractional SWP rates are retained', () => {
    const result = project({ withdrawalRate: 0.085 });
    close(result.startingMonthlyIncome, 100000 * 0.085 / 12);
    close(result.finalLegacyCorpus + result.totalPaidOut, 100000);
});

test('a missing initial investment does not invent withdrawal income', () => {
    const result = project({ initialCorpus: 0, monthlySip: 100, sipDurationYears: 1 });
    assert.equal(result.startingMonthlyIncome, 0);
    assert.equal(result.totalPaidOut, 0);
    assert.equal(result.finalLegacyCorpus, 1200);
});

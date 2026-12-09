const { toPaise } = require('./currency');

const DEFAULT_MONTHLY_INTEREST_RATE = 2;
const LEGACY_MONTHLY_INTEREST_RATE = 2;

function ledgerToday() {
  // Ledger dates are stored as UTC calendar days for the India-based business.
  return new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
}

function monthlyAnniversary(date, monthOffset) {
  const anniversary = new Date(date);
  anniversary.setUTCHours(0, 0, 0, 0);
  anniversary.setUTCDate(1);
  anniversary.setUTCMonth(anniversary.getUTCMonth() + monthOffset + 1, 0);
  anniversary.setUTCDate(Math.min(date.getUTCDate(), anniversary.getUTCDate()));
  return anniversary;
}

function buildLedger(transactions, throughDay = ledgerToday(), { includeFuture = true, interestThrough = throughDay } = {}) {
  const loans = [];
  const entries = [];
  let principalLent = 0;
  let repaid = 0;
  let interestCharged = 0;
  let unpaidInterest = 0;
  let credit = 0;
  let firstOpenLoan = 0;
  let balance = 0;
  let transactionCount = 0;
  const lastInterestDay = throughDay < interestThrough ? throughDay : interestThrough;

  function addEntry(transaction, paise) {
    balance += paise;
    entries.push({ ...transaction, runningBalance: balance / 100 });
  }

  function accrueThrough(day) {
    const due = [];
    for (let index = firstOpenLoan; index < loans.length; index += 1) {
      const loan = loans[index];
      if (!loan.principal || !loan.rate) continue;
      while (loan.nextDate.toISOString().slice(0, 10) <= day) {
        const paise = Math.round(loan.principal * loan.rate / 100);
        if (paise > 0) {
          due.push({
            _id: `${loan.id}-interest-${loan.month}`,
            transactionType: 'INTEREST',
            monthlyInterestRate: loan.rate,
            date: loan.nextDate,
            amount: paise / 100,
          });
        }
        loan.month += 1;
        loan.nextDate = monthlyAnniversary(loan.date, loan.month);
      }
    }
    due.sort((a, b) => a.date - b.date);
    for (const entry of due) {
      const paise = toPaise(entry.amount);
      interestCharged += paise;
      unpaidInterest += paise;
      addEntry(entry, paise);
    }
  }

  for (const transaction of transactions) {
    const day = transaction.date.toISOString().slice(0, 10);
    if (!includeFuture && day > throughDay) break;
    accrueThrough(day < lastInterestDay ? day : lastInterestDay);
    transactionCount += 1;
    const amount = toPaise(transaction.amount);
    if (transaction.transactionType === 'LENDING') {
      principalLent += amount;
      const appliedCredit = Math.min(credit, amount);
      credit -= appliedCredit;
      loans.push({
        id: transaction._id,
        principal: amount - appliedCredit,
        rate: transaction.monthlyInterestRate ?? LEGACY_MONTHLY_INTEREST_RATE,
        date: transaction.date,
        month: 1,
        nextDate: monthlyAnniversary(transaction.date, 1),
      });
      addEntry(transaction, amount);
    } else {
      repaid += amount;
      const interestPayment = Math.min(unpaidInterest, amount);
      unpaidInterest -= interestPayment;
      let remaining = amount - interestPayment;
      while (remaining > 0 && firstOpenLoan < loans.length) {
        const loan = loans[firstOpenLoan];
        const payment = Math.min(remaining, loan.principal);
        loan.principal -= payment;
        remaining -= payment;
        if (!loan.principal) firstOpenLoan += 1;
      }
      credit += remaining;
      addEntry(transaction, -amount);
    }
  }
  accrueThrough(lastInterestDay);

  const openLoanInterestRates = [...new Set(loans
    .filter((loan) => loan.principal > 0)
    .map((loan) => loan.rate))].sort((a, b) => a - b);

  return {
    entries,
    summary: {
      totalLent: principalLent / 100,
      totalRepaid: repaid / 100,
      totalInterest: interestCharged / 100,
      openLoanInterestRates,
      outstandingBalance: balance / 100,
      transactionCount,
      lastTransactionDate: entries.at(-1)?.date ?? null,
    },
  };
}

module.exports = { buildLedger, DEFAULT_MONTHLY_INTEREST_RATE, ledgerToday };

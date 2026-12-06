const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { asyncHandler } = require('../middleware/errorHandler');
const { roundCurrency } = require('../utils/currency');
const { getCustomerSummariesMap } = require('./customerController');

const getDashboardSummary = asyncHandler(async (req, res) => {
  const [totalCustomers, txTotalsAgg, recentTransactionsRaw, allCustomers] = await Promise.all([
    Customer.countDocuments(),
    Transaction.aggregate([
      {
        $group: {
          _id: null,
          totalLent: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'LENDING'] }, '$amount', 0] },
          },
          totalCollected: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'REPAYMENT'] }, '$amount', 0] },
          },
          totalTransactions: { $sum: 1 },
        },
      },
    ]),
    Transaction.find()
      .sort({ date: -1, createdAt: -1, _id: -1 })
      .limit(8)
      .populate('customerId', 'customerId name phone')
      .lean(),
    Customer.find().lean(),
  ]);

  const totals = txTotalsAgg[0] || {
    totalLent: 0,
    totalCollected: 0,
    totalTransactions: 0,
  };

  const totalLent = roundCurrency(totals.totalLent);
  const totalCollected = roundCurrency(totals.totalCollected);
  const totalOutstanding = roundCurrency(totalLent - totalCollected);

  const summaryMap = allCustomers.length
    ? await getCustomerSummariesMap(allCustomers.map((c) => c._id))
    : new Map();

  const pendingBalances = allCustomers
    .map((c) => {
      const s = summaryMap.get(String(c._id)) || {
        totalLent: 0,
        totalRepaid: 0,
        outstandingBalance: 0,
        transactionCount: 0,
        lastTransactionDate: null,
      };
      return {
        _id: c._id,
        customerId: c.customerId,
        name: c.name,
        phone: c.phone,
        ...s,
      };
    })
    .filter((c) => c.outstandingBalance > 0)
    .sort((a, b) => b.outstandingBalance - a.outstandingBalance);

  const recentTransactions = recentTransactionsRaw
    .filter((tx) => tx.customerId)
    .map((tx) => ({
      _id: tx._id,
      transactionType: tx.transactionType,
      amount: tx.amount,
      date: tx.date,
      description: tx.description,
      createdAt: tx.createdAt,
      customer: tx.customerId,
    }));

  res.status(200).json({
    success: true,
    summary: {
      totalLent,
      totalCollected,
      totalOutstanding,
      totalCustomers,
      totalTransactions: totals.totalTransactions,
      customersWithPending: pendingBalances.length,
    },
    recentTransactions,
    pendingBalances,
  });
});

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const CSV_LABELS = {
  en: {
    headers: [
      'Customer ID',
      'Customer Name',
      'Phone Number',
      'Address',
      'Total Lent (INR)',
      'Total Repaid (INR)',
      'Outstanding Balance (INR)',
      'Status',
      'Transactions Count',
      'Last Transaction Date',
    ],
    pending: 'Pending',
    settled: 'Settled',
    total: 'TOTAL',
  },
  ta: {
    headers: [
      'வாடிக்கையாளர் எண்',
      'வாடிக்கையாளர் பெயர்',
      'தொலைபேசி எண்',
      'முகவரி',
      'மொத்தம் வழங்கிய கடன் (₹)',
      'மொத்த வசூல் தொகை (₹)',
      'நிலுவைத் தொகை (₹)',
      'நிலை',
      'பரிவர்த்தனைகள்',
      'கடைசி பரிவர்த்தனை தேதி',
    ],
    pending: 'நிலுவை',
    settled: 'முடிந்தது',
    total: 'மொத்தம்',
  },
};

const getReports = asyncHandler(async (req, res) => {
  const { export: exportFormat, lang = 'en' } = req.query;
  const locale = String(lang).toLowerCase().startsWith('ta') ? 'ta' : 'en';

  const [customers, txTotalsAgg] = await Promise.all([
    Customer.find().sort({ name: 1 }).lean(),
    Transaction.aggregate([
      {
        $group: {
          _id: null,
          totalLent: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'LENDING'] }, '$amount', 0] },
          },
          totalRepaid: {
            $sum: { $cond: [{ $eq: ['$transactionType', 'REPAYMENT'] }, '$amount', 0] },
          },
          totalTransactions: { $sum: 1 },
        },
      },
    ]),
  ]);

  const totals = txTotalsAgg[0] || {
    totalLent: 0,
    totalRepaid: 0,
    totalTransactions: 0,
  };

  const totalLent = roundCurrency(totals.totalLent);
  const totalRepaid = roundCurrency(totals.totalRepaid);
  const totalOutstanding = roundCurrency(totalLent - totalRepaid);

  const summaryMap = customers.length
    ? await getCustomerSummariesMap(customers.map((c) => c._id))
    : new Map();

  const customerBreakdown = customers
    .map((c) => {
      const s = summaryMap.get(String(c._id)) || {
        totalLent: 0,
        totalRepaid: 0,
        outstandingBalance: 0,
        transactionCount: 0,
        lastTransactionDate: null,
      };
      return {
        _id: c._id,
        customerId: c.customerId,
        name: c.name,
        phone: c.phone,
        address: c.address,
        createdAt: c.createdAt,
        ...s,
      };
    })
    .sort((a, b) => b.outstandingBalance - a.outstandingBalance);

  if (exportFormat === 'csv') {
    const labels = CSV_LABELS[locale];
    const lines = [labels.headers.map(escapeCsvCell).join(',')];

    for (const row of customerBreakdown) {
      lines.push(
        [
          row.customerId,
          row.name,
          row.phone,
          row.address,
          row.totalLent.toFixed(2),
          row.totalRepaid.toFixed(2),
          row.outstandingBalance.toFixed(2),
          row.outstandingBalance > 0 ? labels.pending : labels.settled,
          row.transactionCount,
          row.lastTransactionDate ? new Date(row.lastTransactionDate).toISOString().slice(0, 10) : '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }

    lines.push('');
    lines.push(
      [
        labels.total,
        '',
        '',
        '',
        totalLent.toFixed(2),
        totalRepaid.toFixed(2),
        totalOutstanding.toFixed(2),
        '',
        totals.totalTransactions,
        '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );

    // Prepend UTF-8 BOM for Excel compatibility with Tamil Unicode characters
    const csvContent = `\uFEFF${lines.join('\n')}`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="ledger-outstanding-report.csv"');
    return res.status(200).send(csvContent);
  }

  res.status(200).json({
    success: true,
    summary: {
      totalLent,
      totalRepaid,
      totalOutstanding,
      totalCustomers: customers.length,
      customersWithPending: customerBreakdown.filter((c) => c.outstandingBalance > 0).length,
      totalTransactions: totals.totalTransactions,
    },
    customerBreakdown,
  });
});

module.exports = {
  getDashboardSummary,
  getReports,
};

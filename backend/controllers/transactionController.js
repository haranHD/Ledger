const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Transaction = require('../models/Transaction');
const { isTransactionsSupported } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { roundCurrency, toPaise, formatINR } = require('../utils/currency');
const { requireVehicle } = require('../utils/vehicle');
const { withCustomerLock } = require('../utils/customerMutex');
const { getCustomerSummariesMap } = require('./customerController');

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseDateBound(value, endOfDay = false) {
  if (!value) return null;
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
}

function parseTransactionDate(value) {
  if (!value) {
    return new Date();
  }
  const raw = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return new Date(`${raw}T00:00:00.000Z`);
  }
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) {
    throw new AppError('Please provide a valid transaction date.', 400, 'INVALID_DATE');
  }
  return parsed;
}

async function executeCustomerTransaction({ customerId, vehicleId, transactionType, amount, date, description }) {
  return withCustomerLock(customerId, async () => {
    const runOperation = async (session = null) => {
      const customer = await Customer.findOneAndUpdate(
        { _id: customerId, ...(vehicleId && { vehicleId }) },
        { $inc: { version: 1 } },
        { new: true, session }
      );

      if (!customer) {
        throw new AppError('Selected customer was not found.', 404, 'CUSTOMER_NOT_FOUND');
      }

      const summaryMap = await getCustomerSummariesMap([customer._id], session);
      const current = summaryMap.get(String(customer._id)) || {
        totalLent: 0,
        totalRepaid: 0,
        outstandingBalance: 0,
        transactionCount: 0,
      };

      if (transactionType === 'REPAYMENT') {
        if (toPaise(current.outstandingBalance) <= 0) {
          throw new AppError(
            `${customer.name} currently has no outstanding balance to repay.`,
            400,
            'NO_OUTSTANDING_BALANCE',
            { name: customer.name }
          );
        }
        if (toPaise(amount) > toPaise(current.outstandingBalance)) {
          throw new AppError(
            `Repayment amount (${formatINR(amount)}) cannot exceed the customer's outstanding balance of ${formatINR(
              current.outstandingBalance
            )}.`,
            400,
            'INSUFFICIENT_OUTSTANDING_BALANCE',
            {
              amount,
              outstandingBalance: current.outstandingBalance,
              name: customer.name,
            }
          );
        }
      }

      const [createdTx] = await Transaction.create(
        [
          {
            customerId: customer._id,
            transactionType,
            amount,
            date,
            description,
          },
        ],
        session ? { session } : {}
      );

      const totalLent =
        transactionType === 'LENDING'
          ? roundCurrency(current.totalLent + amount)
          : current.totalLent;
      const totalRepaid =
        transactionType === 'REPAYMENT'
          ? roundCurrency(current.totalRepaid + amount)
          : current.totalRepaid;
      const outstandingBalance = roundCurrency(totalLent - totalRepaid);

      return {
        transaction: {
          ...createdTx.toObject(),
          customer: {
            _id: customer._id,
            customerId: customer.customerId,
            name: customer.name,
            phone: customer.phone,
          },
        },
        customerSummary: {
          _id: customer._id,
          customerId: customer.customerId,
          name: customer.name,
          totalLent,
          totalRepaid,
          outstandingBalance,
          transactionCount: current.transactionCount + 1,
        },
      };
    };

    if (isTransactionsSupported()) {
      const session = await mongoose.startSession();
      try {
        let result;
        await session.withTransaction(async () => {
          result = await runOperation(session);
        });
        return result;
      } finally {
        await session.endSession();
      }
    }

    return runOperation(null);
  });
}

const createTransaction = asyncHandler(async (req, res) => {
  const { customerId, vehicleId, transactionType, amount, date, description = '' } = req.body;

  if (!customerId || !mongoose.Types.ObjectId.isValid(customerId)) {
    throw new AppError('Please select a valid customer.', 400, 'INVALID_CUSTOMER_ID');
  }

  const normalizedType = String(transactionType || '').toUpperCase().trim();
  if (!['LENDING', 'REPAYMENT'].includes(normalizedType)) {
    throw new AppError(
      'Transaction type must be LENDING or REPAYMENT.',
      400,
      'INVALID_TRANSACTION_TYPE'
    );
  }

  const parsedAmount = Number(amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
    throw new AppError('Transaction amount must be greater than zero.', 400, 'INVALID_AMOUNT');
  }
  const roundedAmount = roundCurrency(parsedAmount);
  if (toPaise(roundedAmount) <= 0) {
    throw new AppError('Transaction amount must be at least ₹0.01.', 400, 'INVALID_AMOUNT');
  }

  if (!date) {
    throw new AppError('Transaction date is required.', 400, 'REQUIRED_FIELD_MISSING');
  }
  const parsedDate = parseTransactionDate(date);

  const result = await executeCustomerTransaction({
    customerId,
    vehicleId: vehicleId ? (await requireVehicle(vehicleId))._id : null,
    transactionType: normalizedType,
    amount: roundedAmount,
    date: parsedDate,
    description: String(description || '').trim(),
  });

  res.status(201).json({
    success: true,
    messageCode: normalizedType === 'LENDING' ? 'LENDING_RECORDED' : 'REPAYMENT_RECORDED',
    message:
      normalizedType === 'LENDING'
        ? `Recorded lending of ${formatINR(roundedAmount)} to ${result.customerSummary.name}.`
        : `Recorded repayment of ${formatINR(roundedAmount)} from ${result.customerSummary.name}.`,
    ...result,
  });
});

const getTransactions = asyncHandler(async (req, res) => {
  const {
    search = '',
    type = 'ALL',
    customerId = '',
    vehicleId = '',
    startDate = '',
    endDate = '',
    sort = 'newest',
    page = '1',
    limit = '50',
  } = req.query;

  const match = {};

  if (type && ['LENDING', 'REPAYMENT'].includes(String(type).toUpperCase())) {
    match.transactionType = String(type).toUpperCase();
  }

  if (customerId) {
    if (!mongoose.Types.ObjectId.isValid(customerId)) {
      throw new AppError('Invalid customer ID filter.', 400, 'INVALID_CUSTOMER_ID');
    }
    match.customerId = new mongoose.Types.ObjectId(customerId);
  }

  const start = parseDateBound(startDate, false);
  const end = parseDateBound(endDate, true);
  if (start || end) {
    match.date = {};
    if (start) match.date.$gte = start;
    if (end) match.date.$lte = end;
  }

  const sortOrder = sort === 'oldest' ? 1 : -1;
  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(200, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (pageNum - 1) * limitNum;

  const pipeline = [
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    {
      $lookup: {
        from: 'customers',
        localField: 'customerId',
        foreignField: '_id',
        as: 'customerDoc',
      },
    },
    { $unwind: '$customerDoc' },
  ];

  if (vehicleId) {
    const vehicle = await requireVehicle(vehicleId);
    pipeline.push({ $match: { 'customerDoc.vehicleId': vehicle._id } });
  }

  if (search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    pipeline.push({
      $match: {
        $or: [
          { 'customerDoc.name': regex },
          { 'customerDoc.phone': regex },
          { 'customerDoc.customerId': regex },
          { description: regex },
        ],
      },
    });
  }

  pipeline.push({
    $facet: {
      items: [
        { $sort: { date: sortOrder, createdAt: sortOrder, _id: sortOrder } },
        { $skip: skip },
        { $limit: limitNum },
        {
          $project: {
            _id: 1,
            transactionType: 1,
            amount: 1,
            date: 1,
            description: 1,
            createdAt: 1,
            customer: {
              _id: '$customerDoc._id',
              customerId: '$customerDoc.customerId',
              name: '$customerDoc.name',
              phone: '$customerDoc.phone',
            },
          },
        },
      ],
      stats: [
        {
          $group: {
            _id: null,
            totalCount: { $sum: 1 },
            totalLent: {
              $sum: { $cond: [{ $eq: ['$transactionType', 'LENDING'] }, '$amount', 0] },
            },
            totalRepaid: {
              $sum: { $cond: [{ $eq: ['$transactionType', 'REPAYMENT'] }, '$amount', 0] },
            },
          },
        },
      ],
    },
  });

  const [aggResult] = await Transaction.aggregate(pipeline);
  const stats = aggResult.stats[0] || { totalCount: 0, totalLent: 0, totalRepaid: 0 };

  res.status(200).json({
    success: true,
    transactions: aggResult.items,
    pagination: {
      page: pageNum,
      limit: limitNum,
      totalCount: stats.totalCount,
      totalPages: Math.max(1, Math.ceil(stats.totalCount / limitNum)),
    },
    summary: {
      totalLent: roundCurrency(stats.totalLent),
      totalRepaid: roundCurrency(stats.totalRepaid),
    },
  });
});

const getCustomerLedger = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { startDate = '', endDate = '' } = req.query;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid customer ID.', 400, 'INVALID_CUSTOMER_ID');
  }

  const customer = await Customer.findById(id).populate('vehicleId', 'name').lean();
  if (!customer) {
    throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  const allTransactions = await Transaction.find({ customerId: customer._id })
    .sort({ date: 1, createdAt: 1, _id: 1 })
    .lean();

  let runningBalance = 0;
  let totalLent = 0;
  let totalRepaid = 0;

  const fullLedger = allTransactions.map((tx) => {
    if (tx.transactionType === 'LENDING') {
      totalLent = roundCurrency(totalLent + tx.amount);
      runningBalance = roundCurrency(runningBalance + tx.amount);
    } else {
      totalRepaid = roundCurrency(totalRepaid + tx.amount);
      runningBalance = roundCurrency(runningBalance - tx.amount);
    }

    return {
      ...tx,
      runningBalance,
    };
  });

  const start = parseDateBound(startDate, false);
  const end = parseDateBound(endDate, true);

  let openingBalance = 0;
  let filteredLent = 0;
  let filteredRepaid = 0;

  const ledgerEntries = fullLedger.filter((entry) => {
    const entryDate = new Date(entry.date);
    if (start && entryDate < start) {
      openingBalance = entry.runningBalance;
      return false;
    }
    if (end && entryDate > end) {
      return false;
    }
    if (entry.transactionType === 'LENDING') {
      filteredLent = roundCurrency(filteredLent + entry.amount);
    } else {
      filteredRepaid = roundCurrency(filteredRepaid + entry.amount);
    }
    return true;
  });

  res.status(200).json({
    success: true,
    customer: {
      ...customer,
      totalLent,
      totalRepaid,
      outstandingBalance: roundCurrency(totalLent - totalRepaid),
      transactionCount: fullLedger.length,
    },
    ledger: ledgerEntries,
    filterSummary: {
      isFiltered: Boolean(start || end),
      openingBalance: roundCurrency(openingBalance),
      filteredLent,
      filteredRepaid,
      totalEntriesInRange: ledgerEntries.length,
    },
  });
});

module.exports = {
  createTransaction,
  getTransactions,
  getCustomerLedger,
};

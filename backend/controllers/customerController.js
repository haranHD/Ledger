const mongoose = require('mongoose');
const Customer = require('../models/Customer');
const Counter = require('../models/Counter');
const Transaction = require('../models/Transaction');
const { isTransactionsSupported } = require('../config/db');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { requireVehicle, withVehicleWrite } = require('../utils/vehicle');
const { buildLedger, ledgerToday } = require('../utils/interest');
const { withCustomerLock } = require('../utils/customerMutex');

async function generateCustomerId(session = null) {
  const counter = await Counter.findOneAndUpdate(
    { _id: 'customerId' },
    { $inc: { seq: 1 } },
    { new: true, upsert: true, session }
  );
  return `CUST-${String(counter.seq).padStart(4, '0')}`;
}

function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function getCustomerSummariesMap(customerIds, session = null, asOf) {
  const transactions = await Transaction.find({ customerId: { $in: customerIds } })
    .sort({ date: 1, createdAt: 1, _id: 1 })
    .session(session)
    .lean();

  const grouped = new Map();
  for (const transaction of transactions) {
    const id = String(transaction.customerId);
    if (!grouped.has(id)) grouped.set(id, []);
    grouped.get(id).push(transaction);
  }

  const today = ledgerToday();
  return new Map([...grouped].map(([id, rows]) => [
    id,
    buildLedger(rows, asOf ?? today, { includeFuture: !asOf, interestThrough: today }).summary,
  ]));
}

function getAsOf(req) {
  const { asOf } = req.query;
  if (asOf === undefined) return undefined;
  if (typeof asOf !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(asOf) ||
      !Number.isFinite(Date.parse(asOf)) || new Date(asOf).toISOString().slice(0, 10) !== asOf) {
    throw new AppError('Please provide a valid transaction date.', 400, 'INVALID_DATE');
  }
  return asOf;
}

const getCustomers = asyncHandler(async (req, res) => {
  const { search = '', pendingOnly = 'false', sort = 'newest', vehicleId = '' } = req.query;

  const filter = vehicleId ? { vehicleId: (await requireVehicle(vehicleId))._id } : {};
  if (search.trim()) {
    const regex = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: regex }, { phone: regex }, { customerId: regex }];
  }

  const customers = await Customer.find(filter).sort({ createdAt: -1 }).populate('vehicleId', 'name').lean();
  const ids = customers.map((c) => c._id);
  const summaryMap = ids.length ? await getCustomerSummariesMap(ids, null, getAsOf(req)) : new Map();

  let enriched = customers.map((customer) => {
    const summary = summaryMap.get(String(customer._id)) || {
      totalLent: 0,
      totalRepaid: 0,
      outstandingBalance: 0,
      transactionCount: 0,
      lastTransactionDate: null,
    };
    return {
      ...customer,
      ...summary,
    };
  });

  if (pendingOnly === 'true') {
    enriched = enriched.filter((c) => c.outstandingBalance > 0);
  }

  if (sort === 'name') {
    enriched.sort((a, b) => a.name.localeCompare(b.name));
  } else if (sort === 'balance_desc') {
    enriched.sort((a, b) => b.outstandingBalance - a.outstandingBalance);
  } else if (sort === 'balance_asc') {
    enriched.sort((a, b) => a.outstandingBalance - b.outstandingBalance);
  } else if (sort === 'oldest') {
    enriched.sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));
  }

  res.status(200).json({
    success: true,
    count: enriched.length,
    customers: enriched,
  });
});

const getCustomerById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid customer ID.', 400, 'INVALID_CUSTOMER_ID');
  }

  const customer = await Customer.findById(id).lean();
  if (!customer) {
    throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  const summaryMap = await getCustomerSummariesMap([customer._id], null, getAsOf(req));
  const summary = summaryMap.get(String(customer._id)) || {
    totalLent: 0,
    totalRepaid: 0,
    outstandingBalance: 0,
    transactionCount: 0,
    lastTransactionDate: null,
  };

  res.status(200).json({
    success: true,
    customer: {
      ...customer,
      ...summary,
    },
  });
});

function parseMobileNumber(phone) {
  if (phone == null || (typeof phone === 'string' && !phone.trim())) {
    throw new AppError('Mobile number is required.', 400, 'REQUIRED_FIELD_MISSING');
  }
  if (typeof phone !== 'string' || !/^[0-9]{10}$/.test(phone.trim())) {
    throw new AppError('Enter a 10-digit mobile number.', 400, 'INVALID_PHONE_NUMBER');
  }
  return phone.trim();
}

const createCustomer = asyncHandler(async (req, res) => {
  const { name, phone, address = '', customerId: customId, vehicleId } = req.body;

  if (!name || !String(name).trim()) {
    throw new AppError('Customer name is required.', 400, 'REQUIRED_FIELD_MISSING');
  }
  if (String(name).trim().length < 2) {
    throw new AppError('Customer name must be at least 2 characters.', 400, 'INVALID_CUSTOMER_NAME');
  }
  const cleanPhone = parseMobileNumber(phone);
  const existingPhone = await Customer.findOne({ phone: cleanPhone });
  if (existingPhone) {
    throw new AppError(
      'A customer with this phone number already exists.',
      409,
      'DUPLICATE_PHONE'
    );
  }

  const customer = await withVehicleWrite(vehicleId, async (assignedVehicleId, session) => {
    const customerId = customId && String(customId).trim()
      ? String(customId).trim().toUpperCase()
      : await generateCustomerId(session);

    const [created] = await Customer.create([{
      vehicleId: assignedVehicleId,
      customerId,
      name: String(name).trim(),
      phone: cleanPhone,
      address: String(address || '').trim(),
    }], session ? { session } : {});
    return created;
  });

  res.status(201).json({
    success: true,
    messageCode: 'CUSTOMER_CREATED',
    message: 'Customer registered successfully.',
    customer: {
      ...customer.toObject(),
      totalLent: 0,
      totalRepaid: 0,
      outstandingBalance: 0,
      transactionCount: 0,
      lastTransactionDate: null,
    },
  });
});

const updateCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid customer ID.', 400, 'INVALID_CUSTOMER_ID');
  }

  const { name, phone, address, vehicleId } = req.body;
  const customer = await Customer.findById(id);
  if (!customer) {
    throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
  }

  if (name !== undefined) {
    if (!String(name).trim()) {
      throw new AppError('Customer name cannot be empty.', 400, 'REQUIRED_FIELD_MISSING');
    }
    if (String(name).trim().length < 2) {
      throw new AppError(
        'Customer name must be at least 2 characters.',
        400,
        'INVALID_CUSTOMER_NAME'
      );
    }
    customer.name = String(name).trim();
  }

  if (phone !== undefined) {
    const cleanPhone = parseMobileNumber(phone);
    const duplicate = await Customer.findOne({ phone: cleanPhone, _id: { $ne: customer._id } });
    if (duplicate) {
      throw new AppError(
        'Another customer is already registered with this phone number.',
        409,
        'DUPLICATE_PHONE'
      );
    }
    customer.phone = cleanPhone;
  }

  if (address !== undefined) {
    customer.address = String(address).trim();
  }

  if (vehicleId !== undefined) {
    await withVehicleWrite(vehicleId, (assignedVehicleId, session) => {
      customer.vehicleId = assignedVehicleId;
      // Use a targeted update so a transaction retry does not depend on Mongoose's dirty state.
      return Customer.updateOne(
        { _id: customer._id },
        { $set: {
          vehicleId: assignedVehicleId,
          ...(name !== undefined && { name: customer.name }),
          ...(phone !== undefined && { phone: customer.phone }),
          ...(address !== undefined && { address: customer.address }),
        } },
        { session, runValidators: true }
      ).then(({ matchedCount }) => {
        if (!matchedCount) throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
      });
    });
  } else {
    await customer.save();
  }

  const summaryMap = await getCustomerSummariesMap([customer._id]);
  const summary = summaryMap.get(String(customer._id)) || {
    totalLent: 0,
    totalRepaid: 0,
    outstandingBalance: 0,
    transactionCount: 0,
    lastTransactionDate: null,
  };

  res.status(200).json({
    success: true,
    messageCode: 'CUSTOMER_UPDATED',
    message: 'Customer details updated successfully.',
    customer: {
      ...customer.toObject(),
      ...summary,
    },
  });
});

const deleteCustomer = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid customer ID.', 400, 'INVALID_CUSTOMER_ID');
  }

  const result = await withCustomerLock(id, async () => {
    if (isTransactionsSupported()) {
      const session = await mongoose.startSession();
      try {
        let deletedData;
        await session.withTransaction(async () => {
          const customer = await Customer.findById(id).session(session);
          if (!customer) {
            throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
          }
          const txRes = await Transaction.deleteMany({ customerId: customer._id }).session(session);
          await Customer.deleteOne({ _id: customer._id }).session(session);
          deletedData = {
            customerName: customer.name,
            customerId: customer.customerId,
            deletedTransactions: txRes.deletedCount || 0,
          };
        });
        return deletedData;
      } finally {
        await session.endSession();
      }
    }

    const customer = await Customer.findById(id);
    if (!customer) {
      throw new AppError('Customer not found.', 404, 'CUSTOMER_NOT_FOUND');
    }
    const txRes = await Transaction.deleteMany({ customerId: customer._id });
    await Customer.deleteOne({ _id: customer._id });
    return {
      customerName: customer.name,
      customerId: customer.customerId,
      deletedTransactions: txRes.deletedCount || 0,
    };
  });

  res.status(200).json({
    success: true,
    messageCode: 'CUSTOMER_DELETED',
    message: `Customer ${result.customerName} (${result.customerId}) deleted successfully.`,
    ...result,
  });
});

module.exports = {
  getCustomers,
  getCustomerById,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerSummariesMap,
};

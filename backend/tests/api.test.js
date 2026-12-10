const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');

const { connectDB, resetConnectionCache } = require('../config/db');
const { ensureDefaultAdmin, resetSeedCache } = require('../config/seed');
const createApp = require('../app');
const Admin = require('../models/Admin');
const Customer = require('../models/Customer');
const Counter = require('../models/Counter');
const Transaction = require('../models/Transaction');
const Vehicle = require('../models/Vehicle');
const migrateVehicles = require('../config/migrateVehicles');

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/ledger_test_db';

let server;
let baseUrl;
let authToken;
let firstVehicleId;
let secondVehicleId;

async function request(method, path, body = null, token = authToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const buffer = new Uint8Array(await response.arrayBuffer());
  const text = new TextDecoder('utf-8', { ignoreBOM: true }).decode(buffer);
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.status, data: json, rawBytes: buffer };
}

test.before(async () => {
  await connectDB(TEST_MONGO_URI);
  await Promise.all([
    Admin.deleteMany({}),
    Customer.deleteMany({}),
    Counter.deleteMany({}),
    Transaction.deleteMany({}),
    Vehicle.deleteMany({}),
  ]);
  await ensureDefaultAdmin();

  const app = createApp();
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  resetConnectionCache();
  resetSeedCache();
});

test('1. Auth: protects dashboard routes with standardized error codes and allows admin login', async () => {
  const unauth = await request('GET', '/api/dashboard/summary', null, null);
  assert.equal(unauth.status, 401);
  assert.equal(unauth.data.errorCode, 'UNAUTHORIZED');

  const badLogin = await request('POST', '/api/auth/login', {
    email: 'admin@ledger.local',
    password: 'WrongPassword',
  }, null);
  assert.equal(badLogin.status, 401);
  assert.equal(badLogin.data.errorCode, 'INVALID_CREDENTIALS');

  const login = await request('POST', '/api/auth/login', {
    email: process.env.ADMIN_EMAIL || 'admin@ledger.local',
    password: process.env.ADMIN_PASSWORD || 'Admin@1234',
  }, null);
  assert.equal(login.status, 200);
  assert.equal(login.data.success, true);
  assert.ok(login.data.token);
  authToken = login.data.token;

  const me = await request('GET', '/api/auth/me');
  assert.equal(me.status, 200);
  assert.equal(me.data.admin.email, 'admin@ledger.local');
});

test('2. Customers: register EN & Tamil Unicode names, duplicate prevention, search, update', async () => {
  const noVehicle = await request('POST', '/api/customers', { name: 'Missing Vehicle', phone: '9000000000' });
  assert.equal(noVehicle.status, 400);
  assert.equal(noVehicle.data.errorCode, 'VEHICLE_REQUIRED');

  const firstVehicle = await request('POST', '/api/vehicles', { name: 'TN 01 AB 1234' });
  const secondVehicle = await request('POST', '/api/vehicles', { name: 'TN 02 CD 5678' });
  assert.equal(firstVehicle.status, 201);
  assert.equal(secondVehicle.status, 201);
  firstVehicleId = firstVehicle.data.vehicle._id;
  secondVehicleId = secondVehicle.data.vehicle._id;

  const duplicateVehicle = await request('POST', '/api/vehicles', { name: 'tn 01 ab 1234' });
  assert.equal(duplicateVehicle.status, 409);

  const createA = await request('POST', '/api/customers', {
    vehicleId: firstVehicleId,
    name: 'Customer A',
    phone: '9876543210',
    address: '12 MG Road, Bengaluru',
  });
  assert.equal(createA.status, 201);
  assert.equal(createA.data.customer.customerId, 'CUST-0001');
  assert.equal(createA.data.customer.outstandingBalance, 0);

  const duplicatePhone = await request('POST', '/api/customers', {
    vehicleId: firstVehicleId,
    name: 'Another Person',
    phone: '9876543210',
  });
  assert.equal(duplicatePhone.status, 409);
  assert.equal(duplicatePhone.data.errorCode, 'DUPLICATE_PHONE');

  // Tamil Unicode customer registration
  const createTamil = await request('POST', '/api/customers', {
    vehicleId: secondVehicleId,
    name: 'குமார்',
    phone: '9123456780',
    address: 'பவானி, ஈரோடு',
  });
  assert.equal(createTamil.status, 201);
  assert.equal(createTamil.data.customer.customerId, 'CUST-0002');
  assert.equal(createTamil.data.customer.name, 'குமார்');
  assert.equal(createTamil.data.customer.address, 'பவானி, ஈரோடு');

  // Search by Tamil Unicode text
  const searchTamil = await request(
    'GET',
    `/api/customers?search=${encodeURIComponent('குமார்')}`
  );
  assert.equal(searchTamil.status, 200);
  assert.equal(searchTamil.data.customers.length, 1);
  assert.equal(searchTamil.data.customers[0].name, 'குமார்');

  const updateRes = await request('PUT', `/api/customers/${createTamil.data.customer._id}`, {
    address: '99 கோபிச்செட்டிபாளையம், ஈரோடு',
  });
  assert.equal(updateRes.status, 200);
  assert.equal(updateRes.data.customer.address, '99 கோபிச்செட்டிபாளையம், ஈரோடு');
});

test('3. Lending & Repayment business logic, running balance, Tamil notes, and error codes', async () => {
  const listRes = await request('GET', '/api/customers?search=Customer%20A');
  const customerA = listRes.data.customers[0];

  const zeroTx = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'LENDING',
    monthlyInterestRate: 0,
    amount: 0,
    date: '2026-12-06',
  });
  assert.equal(zeroTx.status, 400);
  assert.equal(zeroTx.data.errorCode, 'INVALID_AMOUNT');

  const negTx = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'REPAYMENT',
    amount: -500,
    date: '2026-12-06',
  });
  assert.equal(negTx.status, 400);
  assert.equal(negTx.data.errorCode, 'INVALID_AMOUNT');

  // First lending: ₹5,000
  const l1 = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'LENDING',
    monthlyInterestRate: 0,
    amount: 5000,
    date: '2026-12-06',
    description: 'First lending',
  });
  assert.equal(l1.status, 201);
  assert.equal(l1.data.customerSummary.outstandingBalance, 5000);

  // Second lending: ₹2,000 with Tamil notes
  const l2 = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'LENDING',
    monthlyInterestRate: 0,
    amount: 2000,
    date: '2026-12-07',
    description: 'மாதாந்திர கடன்',
  });
  assert.equal(l2.status, 201);
  assert.equal(l2.data.customerSummary.outstandingBalance, 7000);
  assert.equal(l2.data.transaction.description, 'மாதாந்திர கடன்');

  // Repayment exceeding outstanding balance must fail with INSUFFICIENT_OUTSTANDING_BALANCE
  const overRepay = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'REPAYMENT',
    amount: 7500,
    date: '2026-12-08',
  });
  assert.equal(overRepay.status, 400);
  assert.equal(overRepay.data.errorCode, 'INSUFFICIENT_OUTSTANDING_BALANCE');
  assert.equal(overRepay.data.params.outstandingBalance, 7000);

  // First repayment: ₹3,000
  const r1 = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'REPAYMENT',
    amount: 3000,
    date: '2026-12-08',
    description: 'மாதாந்திர கடன் வசூல்',
  });
  assert.equal(r1.status, 201);
  assert.equal(r1.data.customerSummary.outstandingBalance, 4000);

  // Second repayment: ₹1,000 -> Final Outstanding = ₹3,000
  const r2 = await request('POST', '/api/transactions', {
    customerId: customerA._id,
    transactionType: 'REPAYMENT',
    amount: 1000,
    date: '2026-12-09',
    description: 'Second repayment',
  });
  assert.equal(r2.status, 201);
  assert.equal(r2.data.customerSummary.outstandingBalance, 3000);

  const ledgerRes = await request('GET', `/api/customers/${customerA._id}/ledger`);
  assert.equal(ledgerRes.status, 200);
  assert.equal(ledgerRes.data.customer.totalLent, 7000);
  assert.equal(ledgerRes.data.customer.totalRepaid, 4000);
  assert.equal(ledgerRes.data.customer.outstandingBalance, 3000);
  assert.deepEqual(
    ledgerRes.data.ledger.map((e) => e.runningBalance),
    [5000, 7000, 4000, 3000]
  );

  const filteredLedger = await request(
    'GET',
    `/api/customers/${customerA._id}/ledger?startDate=2026-12-08&endDate=2026-12-09`
  );
  assert.equal(filteredLedger.status, 200);
  assert.equal(filteredLedger.data.filterSummary.openingBalance, 7000);
  assert.equal(filteredLedger.data.ledger.length, 2);
  assert.deepEqual(
    filteredLedger.data.ledger.map((e) => e.runningBalance),
    [4000, 3000]
  );
});

test('4. Concurrency safety: simultaneous repayments cannot exceed outstanding balance', async () => {
  const listRes = await request('GET', '/api/customers?search=Customer%20A');
  const customerA = listRes.data.customers[0];

  const [res1, res2] = await Promise.all([
    request('POST', '/api/transactions', {
      customerId: customerA._id,
      transactionType: 'REPAYMENT',
      amount: 2000,
      date: '2026-12-10',
      description: 'Concurrent 1',
    }),
    request('POST', '/api/transactions', {
      customerId: customerA._id,
      transactionType: 'REPAYMENT',
      amount: 2000,
      date: '2026-12-10',
      description: 'Concurrent 2',
    }),
  ]);

  const statuses = [res1.status, res2.status].sort();
  assert.deepEqual(statuses, [201, 400]);

  const customerCheck = await request('GET', `/api/customers/${customerA._id}`);
  assert.equal(customerCheck.data.customer.outstandingBalance, 1000);
});

test('5. Dashboard, Transaction History, Localized Tamil CSV export with UTF-8 BOM, and Delete', async () => {
  const dash = await request('GET', '/api/dashboard/summary');
  assert.equal(dash.status, 200);
  assert.equal(dash.data.summary.totalLent, 7000);
  assert.equal(dash.data.summary.totalCollected, 6000);
  assert.equal(dash.data.summary.totalOutstanding, 1000);
  assert.equal(dash.data.summary.totalCustomers, 2);
  assert.equal(dash.data.summary.customersWithPending, 1);
  assert.deepEqual(dash.data.vehicles.map(({ name, customerCount }) => [name, customerCount]), [
    ['TN 01 AB 1234', 1],
    ['TN 02 CD 5678', 1],
  ]);

  const txHistory = await request('GET', '/api/transactions?type=REPAYMENT&sort=oldest');
  assert.equal(txHistory.status, 200);
  assert.equal(txHistory.data.transactions.length, 3);
  assert.equal(txHistory.data.summary.totalRepaid, 6000);

  const csvTamilRes = await request('GET', '/api/dashboard/reports?export=csv&lang=ta');
  assert.equal(csvTamilRes.status, 200);
  assert.ok(csvTamilRes.data.startsWith('\uFEFF'));
  assert.ok(csvTamilRes.data.includes('வாடிக்கையாளர் எண்'));
  assert.ok(csvTamilRes.data.includes('குமார்'));

  const listTamil = await request(
    'GET',
    `/api/customers?search=${encodeURIComponent('குமார்')}`
  );
  const tamilCustomer = listTamil.data.customers[0];
  const delRes = await request('DELETE', `/api/customers/${tamilCustomer._id}`);
  assert.equal(delRes.status, 200);
  assert.equal(delRes.data.messageCode, 'CUSTOMER_DELETED');

  const dashAfter = await request('GET', '/api/dashboard/summary');
  assert.equal(dashAfter.data.summary.totalCustomers, 1);
  assert.equal(dashAfter.data.vehicles.find((vehicle) => vehicle._id === secondVehicleId).customerCount, 0);
});

test('Vehicle filters isolate customers, transactions, and exports while preserving overall totals', async () => {
  const list = await request('GET', `/api/customers?vehicleId=${firstVehicleId}`);
  assert.deepEqual(list.data.customers.map((customer) => customer.name), ['Customer A']);
  const customer = list.data.customers[0];

  const wrongVehicle = await request('POST', '/api/transactions', {
    customerId: customer._id,
    vehicleId: secondVehicleId,
    transactionType: 'LENDING',
    monthlyInterestRate: 0,
    amount: 100,
    date: '2026-12-10',
  });
  assert.equal(wrongVehicle.status, 404);

  const otherCustomer = await request('POST', '/api/customers', {
    vehicleId: secondVehicleId,
    name: 'Vehicle Two Customer',
    phone: '9111111111',
  });
  const transaction = await request('POST', '/api/transactions', {
    customerId: otherCustomer.data.customer._id,
    vehicleId: secondVehicleId,
    transactionType: 'LENDING',
    monthlyInterestRate: 0,
    amount: 200,
    date: '2026-12-10',
  });
  assert.equal(transaction.status, 201);

  const scopedHistory = await request('GET', `/api/transactions?vehicleId=${secondVehicleId}`);
  assert.equal(scopedHistory.data.transactions.length, 1);
  assert.equal(scopedHistory.data.summary.totalLent, 200);

  const scopedReport = await request('GET', `/api/dashboard/reports?vehicleId=${secondVehicleId}`);
  assert.equal(scopedReport.data.vehicle._id, secondVehicleId);
  assert.equal(scopedReport.data.summary.totalOutstanding, 200);
  assert.equal(scopedReport.data.customerBreakdown.length, 1);

  const overallReport = await request('GET', '/api/dashboard/reports');
  assert.equal(overallReport.data.summary.totalLent, 7200);
  assert.equal(overallReport.data.summary.totalRepaid, 6000);
  assert.equal(overallReport.data.summary.totalOutstanding, 1200);

  const csv = await request('GET', `/api/dashboard/reports?export=csv&vehicleId=${secondVehicleId}`);
  assert.ok(csv.data.includes('Vehicle Two Customer'));
  assert.ok(csv.data.includes('TN 02 CD 5678'));
  assert.ok(!csv.data.includes('Customer A'));
});

test('Migration assigns existing customers to a default vehicle and preserves their ledger', async () => {
  const { insertedId } = await Customer.collection.insertOne({
    customerId: 'LEGACY-001',
    name: 'Legacy Customer',
    phone: '9222222222',
  });
  await Transaction.create({
    customerId: insertedId,
    transactionType: 'LENDING',
    monthlyInterestRate: 0,
    amount: 150,
    date: new Date('2025-01-01'),
  });

  await Promise.all([migrateVehicles(), migrateVehicles()]);
  const migrated = await request('GET', `/api/customers/${insertedId}/ledger`);
  assert.equal(migrated.status, 200);
  assert.equal(migrated.data.customer.vehicleId.name, 'Existing Customers');
  assert.equal(migrated.data.customer.outstandingBalance, 150);
  assert.equal(migrated.data.ledger.length, 1);
});

test('Existing customers can be reassigned with their original ledger and reporting totals', async () => {
  const list = await request('GET', '/api/customers?search=LEGACY-001');
  const customer = list.data.customers[0];
  const previousVehicleId = customer.vehicleId._id;

  const invalid = await request('PUT', `/api/customers/${customer._id}`, {
    vehicleId: new mongoose.Types.ObjectId().toString(),
  });
  assert.equal(invalid.status, 404);

  const updated = await request('PUT', `/api/customers/${customer._id}`, { vehicleId: firstVehicleId });
  assert.equal(updated.status, 200);
  assert.equal(updated.data.customer.customerId, 'LEGACY-001');
  assert.equal(updated.data.customer.vehicleId, firstVehicleId);
  assert.equal(updated.data.customer.outstandingBalance, 150);

  const ledger = await request('GET', `/api/customers/${customer._id}/ledger`);
  assert.equal(ledger.data.customer.vehicleId._id, firstVehicleId);
  assert.equal(ledger.data.ledger.length, 1);
  assert.equal(ledger.data.ledger[0].runningBalance, 150);

  const previousReport = await request('GET', `/api/dashboard/reports?vehicleId=${previousVehicleId}`);
  assert.equal(previousReport.data.summary.totalOutstanding, 0);
  const report = await request('GET', `/api/dashboard/reports?vehicleId=${firstVehicleId}`);
  assert.equal(report.data.customerBreakdown.find((row) => row._id === customer._id).outstandingBalance, 150);

  const csv = await request('GET', `/api/dashboard/reports?export=csv&vehicleId=${firstVehicleId}`);
  assert.ok(csv.data.includes('LEGACY-001'));
});

test('Vehicle editing preserves customer assignments and deletion requires an empty vehicle', async () => {
  const duplicate = await request('PUT', `/api/vehicles/${firstVehicleId}`, { name: 'tn 02 cd 5678' });
  assert.equal(duplicate.status, 409);

  const renamed = await request('PUT', `/api/vehicles/${firstVehicleId}`, { name: 'TN 01 AB 4321' });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.data.vehicle._id, firstVehicleId);

  const report = await request('GET', `/api/dashboard/reports?vehicleId=${firstVehicleId}`);
  assert.equal(report.data.vehicle.name, 'TN 01 AB 4321');
  assert.equal(report.data.summary.totalCustomers, 2);

  const assigned = await request('DELETE', `/api/vehicles/${firstVehicleId}`);
  assert.equal(assigned.status, 409);
  assert.equal(assigned.data.errorCode, 'VEHICLE_HAS_CUSTOMERS');

  const emptyVehicle = await request('POST', '/api/vehicles', { name: 'Empty vehicle' });
  const id = emptyVehicle.data.vehicle._id;
  assert.equal((await request('DELETE', `/api/vehicles/${id}`)).status, 200);
  assert.equal((await request('GET', `/api/customers?vehicleId=${id}`)).status, 404);
});

test('A vehicle cannot be deleted concurrently with a successful customer assignment', async () => {
  const { data } = await request('POST', '/api/vehicles', { name: 'Concurrent vehicle' });
  const id = data.vehicle._id;
  const [customerResult, deleteResult] = await Promise.all([
    request('POST', '/api/customers', { vehicleId: id, name: 'Concurrent customer', phone: '9333333333' }),
    request('DELETE', `/api/vehicles/${id}`),
  ]);
  assert.ok(
    (customerResult.status === 201 && deleteResult.status === 409) ||
    (customerResult.status === 404 && deleteResult.status === 200)
  );
});

test('Monthly interest follows each loan anniversary and uses the remaining principal', async () => {
  const registration = await request('POST', '/api/customers', {
    vehicleId: firstVehicleId,
    name: 'Interest Customer',
    phone: '9876555555',
  });
  assert.equal(registration.status, 201);
  const id = registration.data.customer._id;
  const loan = { customerId: id, transactionType: 'LENDING', amount: 1000, date: '2024-01-31' };

  const invalid = await request('POST', '/api/transactions', { ...loan, monthlyInterestRate: -1 });
  assert.equal(invalid.status, 400);
  assert.equal(invalid.data.errorCode, 'INVALID_INTEREST_RATE');

  const lending = await request('POST', '/api/transactions', loan);
  assert.equal(lending.status, 201);
  assert.equal(lending.data.transaction.monthlyInterestRate, 2);
  assert.equal(lending.data.transaction.customer.name, 'Interest Customer');
  assert.equal(lending.data.transaction.customer.phone, '9876555555');
  assert.ok(lending.data.transaction.customer.vehicleName);

  const secondLoan = await request('POST', '/api/transactions', {
    ...loan, amount: 100, date: '2024-02-05', monthlyInterestRate: 5,
  });
  assert.equal(secondLoan.status, 201);
  assert.equal(secondLoan.data.transaction.monthlyInterestRate, 5);

  const before = await request('GET', `/api/customers/${id}?asOf=2024-02-28`);
  assert.equal(before.data.customer.outstandingBalance, 1100);
  const firstCharge = await request('GET', `/api/customers/${id}?asOf=2024-02-29`);
  assert.equal(firstCharge.data.customer.outstandingBalance, 1120);

  const customers = await request('GET', '/api/customers?search=Interest%20Customer&asOf=2024-02-29');
  assert.equal(customers.status, 200);
  assert.equal(customers.data.customers[0].totalInterest, 20);
  assert.deepEqual(customers.data.customers[0].openLoanInterestRates, [2, 5]);

  const repayment = await request('POST', '/api/transactions', {
    customerId: id, transactionType: 'REPAYMENT', amount: 520, date: '2024-03-01',
  });
  assert.equal(repayment.status, 201);
  assert.deepEqual(repayment.data.transaction.customer, lending.data.transaction.customer);
  assert.equal(repayment.data.transaction.amount, 520);

  const ledger = await request('GET', `/api/customers/${id}/ledger?endDate=2024-03-31`);
  assert.equal(ledger.status, 200);
  assert.deepEqual(
    ledger.data.ledger.filter(({ transactionType }) => transactionType === 'INTEREST')
      .map(({ date, amount }) => [date.slice(0, 10), amount]),
    [['2024-02-29', 20], ['2024-03-05', 5], ['2024-03-31', 10]]
  );
  assert.equal(ledger.data.filterSummary.filteredInterest, 35);
  assert.equal(ledger.data.ledger.at(-1).runningBalance, 615);
});

test('Customer mobile numbers are required and accept exactly ten digits', async () => {
  const customer = { name: 'Mobile Validation', vehicleId: firstVehicleId };
  const missing = await request('POST', '/api/customers', customer);
  assert.equal(missing.status, 400);
  assert.equal(missing.data.errorCode, 'REQUIRED_FIELD_MISSING');

  for (const phone of ['987654321', '98765432100', '+919876543210', '98765abc10']) {
    const invalid = await request('POST', '/api/customers', { ...customer, phone });
    assert.equal(invalid.status, 400);
    assert.equal(invalid.data.errorCode, 'INVALID_PHONE_NUMBER');
  }

  const created = await request('POST', '/api/customers', { ...customer, phone: '9765432100' });
  assert.equal(created.status, 201);
  const target = `/api/customers/${created.data.customer._id}`;
  const invalidEdit = await request('PUT', target, { phone: '123' });
  assert.equal(invalidEdit.status, 400);
  assert.equal(invalidEdit.data.errorCode, 'INVALID_PHONE_NUMBER');
});

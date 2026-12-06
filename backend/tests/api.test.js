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

const TEST_MONGO_URI = process.env.TEST_MONGO_URI || 'mongodb://127.0.0.1:27017/ledger_test_db';

let server;
let baseUrl;
let authToken;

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
  const createA = await request('POST', '/api/customers', {
    name: 'Customer A',
    phone: '9876543210',
    address: '12 MG Road, Bengaluru',
  });
  assert.equal(createA.status, 201);
  assert.equal(createA.data.customer.customerId, 'CUST-0001');
  assert.equal(createA.data.customer.outstandingBalance, 0);

  const duplicatePhone = await request('POST', '/api/customers', {
    name: 'Another Person',
    phone: '9876543210',
  });
  assert.equal(duplicatePhone.status, 409);
  assert.equal(duplicatePhone.data.errorCode, 'DUPLICATE_PHONE');

  // Tamil Unicode customer registration
  const createTamil = await request('POST', '/api/customers', {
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
});

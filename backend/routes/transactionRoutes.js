const express = require('express');
const { createTransaction, getTransactions } = require('../controllers/transactionController');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.use(protect);

router.route('/').get(getTransactions).post(createTransaction);

module.exports = router;

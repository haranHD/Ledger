const mongoose = require('mongoose');

const TRANSACTION_TYPES = ['LENDING', 'REPAYMENT'];

const transactionSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Customer',
      required: [true, 'Customer is required'],
      index: true,
    },
    transactionType: {
      type: String,
      enum: {
        values: TRANSACTION_TYPES,
        message: 'Transaction type must be LENDING or REPAYMENT',
      },
      required: [true, 'Transaction type is required'],
      index: true,
    },
    amount: {
      type: Number,
      required: [true, 'Transaction amount is required'],
      validate: {
        validator: (value) => typeof value === 'number' && Number.isFinite(value) && value > 0,
        message: 'Amount must be greater than zero',
      },
    },
    monthlyInterestRate: { type: Number, min: 0, max: 100 },
    date: {
      type: Date,
      required: [true, 'Transaction date is required'],
      index: true,
    },
    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: [500, 'Description cannot exceed 500 characters'],
    },
  },
  {
    timestamps: true,
  }
);

transactionSchema.index({ customerId: 1, date: 1, createdAt: 1 });
transactionSchema.index({ date: -1, createdAt: -1 });

module.exports = mongoose.model('Transaction', transactionSchema);
module.exports.TRANSACTION_TYPES = TRANSACTION_TYPES;

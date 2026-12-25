import mongoose from 'mongoose';
import crypto from 'crypto';

const id = { type: String, default: () => crypto.randomUUID(), unique: true };
// Owner of the record. Records without it are not visible to anyone.
const userId = { type: String, index: true };

export const User = mongoose.model('User', new mongoose.Schema({
  id,
  username: { type: String, required: true, unique: true, lowercase: true, trim: true },
  displayName: { type: String, required: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['admin', 'user'], default: 'user' },
  status: { type: String, enum: ['pending', 'active', 'locked'], default: 'pending' },
  lastLoginAt: { type: Date }
}, { timestamps: true }));

// Only a hash of the token is stored, so a database leak does not hand out live sessions
export const Session = mongoose.model('Session', new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: { type: String, required: true, index: true },
  expiresAt: { type: Date, required: true, expires: 0 }
}));

// Kept in the database because serverless instances do not share memory
export const RateLimit = mongoose.model('RateLimit', new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  count: { type: Number, default: 0 },
  expiresAt: { type: Date, required: true, expires: 0 }
}));

export const Wallet = mongoose.model('Wallet', new mongoose.Schema({
  id,
  userId,
  name: { type: String, required: true },
  type: { type: String, required: true },
  balance: { type: Number, required: true },
  color: { type: String, required: true },
  order: { type: Number, default: 0 },
  group: { type: String, trim: true, maxlength: 40 } // no default: see src/utils/walletGroups.ts
}, { timestamps: true }));

export const Transaction = mongoose.model('Transaction', new mongoose.Schema({
  id,
  userId,
  type: { type: String, required: true },
  amount: { type: Number, required: true },
  category: { type: String, required: true },
  walletId: { type: String, required: true },
  destinationWalletId: { type: String },
  date: { type: String, required: true },
  description: { type: String }
}, { timestamps: true }));

export const Debt = mongoose.model('Debt', new mongoose.Schema({
  id,
  userId,
  borrower: { type: String, required: true },
  groupName: { type: String },
  amount: { type: Number, required: true },
  originalAmount: { type: Number },
  walletId: { type: String, required: true },
  date: { type: String, required: true },
  description: { type: String },
  status: { type: String, default: 'pending' },
  type: { type: String, required: true, default: 'loan' },
  repayments: [{
    id: String,
    amount: Number,
    date: String,
    walletId: String
  }]
}, { timestamps: true }));

export const Asset = mongoose.model('Asset', new mongoose.Schema({
  id,
  userId,
  name: { type: String, required: true },
  unit: { type: String, required: true },
  quantity: { type: Number, required: true },
  valuePerUnit: { type: Number, required: true },
  purchasePricePerUnit: { type: Number, required: true },
  date: { type: String, required: true },
  description: { type: String },
  color: { type: String, required: true }
}, { timestamps: true }));

// A bank deposit. termMonths 0 means no fixed term; walletId 'none' means no wallet was charged for it.
export const Saving = mongoose.model('Saving', new mongoose.Schema({
  id,
  userId,
  name: { type: String, required: true },
  principal: { type: Number, required: true, min: 1 },
  annualRate: { type: Number, required: true, min: 0, max: 100 },
  termMonths: { type: Number, required: true, min: 0 },
  startDate: { type: String, required: true },
  walletId: { type: String, required: true },
  description: { type: String },
  status: { type: String, enum: ['active', 'closed'], default: 'active' },
  closedDate: { type: String },
  closedWalletId: { type: String },
  receivedAmount: { type: Number, min: 0 }
}, { timestamps: true }));

export const Category = mongoose.model('Category', new mongoose.Schema({
  id,
  userId,
  name: { type: String, required: true },
  type: { type: String, required: true },
  icon: { type: String }
}, { timestamps: true }));

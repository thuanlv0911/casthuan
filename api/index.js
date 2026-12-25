import express from 'express';
import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { User, Wallet, Transaction, Debt, Asset, Category } from '../server/models.js';
import {
  HttpError, assertRateLimit, burnPasswordCheck, clearRateLimit, endAllSessions, endSession, hashPassword,
  publicUser, readDisplayName, readNewPassword, readUsername, requireAdmin, requireUser, resolveOwner,
  startSession, verifyPassword
} from '../server/auth.js';

dotenv.config({ quiet: true });

const app = express();
// Vercel puts the real client address in X-Forwarded-For; needed for rate limiting
if (process.env.VERCEL) app.set('trust proxy', 1);
app.use(express.json());

// The frontend is always served from the same origin (Vite proxies /api in development), so no CORS
const router = express.Router();
app.use('/api', router);
router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

// MongoDB connection
const MONGODB_URI = process.env.MONGODB_URI;
if (!MONGODB_URI) {
  console.log('WARNING: MONGODB_URI is not set. Server will start but database operations will fail.');
} else {
  mongoose.connect(MONGODB_URI)
    .then(() => console.log('Connected to MongoDB'))
    .catch(err => console.error('MongoDB connection error:', err));
}

const MINUTE = 60 * 1000;

const DEFAULT_CATEGORIES = [
  ...['Ăn uống', 'Mua sắm', 'Tiền nhà', 'Xăng xe', 'Sức khỏe', 'Giải trí', 'Học tập', 'Nợ', 'Khác'].map(name => ({ name, type: 'expense' })),
  ...['Lương', 'Freelance', 'Được tặng', 'Đầu tư', 'Nợ', 'Khác'].map(name => ({ name, type: 'income' }))
];

// --- Accounts ---

router.post('/auth/register', async (req, res) => {
  const { username, displayName, password } = req.body ?? {};
  const account = {
    username: readUsername(username),
    displayName: readDisplayName(displayName),
    password: readNewPassword(password)
  };
  await assertRateLimit(`register:${req.ip}`, 5, 60 * MINUTE);

  if (await User.exists({ username: account.username })) throw new HttpError(409, 'Tên đăng nhập đã có người dùng.');
  try {
    // Role and status are never taken from the request
    await User.create({
      username: account.username,
      displayName: account.displayName,
      passwordHash: await hashPassword(account.password),
      role: 'user',
      status: 'pending'
    });
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'Tên đăng nhập đã có người dùng.');
    throw err;
  }
  res.status(201).json({ message: 'Đăng ký thành công. Bạn có thể đăng nhập sau khi quản trị viên duyệt.' });
});

router.post('/auth/login', async (req, res) => {
  const { username: rawUsername, password } = req.body ?? {};
  const username = typeof rawUsername === 'string' ? rawUsername.trim().toLowerCase().slice(0, 100) : '';
  if (!username || typeof password !== 'string' || !password || password.length > 128) {
    throw new HttpError(400, 'Vui lòng nhập tên đăng nhập và mật khẩu.');
  }
  const limitKey = `login:${req.ip}:${username}`;
  await assertRateLimit(`login:${req.ip}`, 50, 15 * MINUTE);
  await assertRateLimit(limitKey, 10, 15 * MINUTE);

  const user = await User.findOne({ username });
  if (!user) await burnPasswordCheck(password);
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    throw new HttpError(401, 'Sai tên đăng nhập hoặc mật khẩu.');
  }
  if (user.status === 'pending') throw new HttpError(403, 'Tài khoản đang chờ quản trị viên duyệt.');
  if (user.status !== 'active') throw new HttpError(403, 'Tài khoản đã bị khóa.');

  await clearRateLimit(limitKey);
  user.lastLoginAt = new Date();
  await user.save();
  await startSession(res, user);
  res.json({ user: publicUser(user) });
});

router.post('/auth/logout', async (req, res) => {
  await endSession(req, res);
  res.sendStatus(204);
});

router.get('/auth/me', requireUser, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.post('/auth/password', requireUser, async (req, res) => {
  const { currentPassword, newPassword } = req.body ?? {};
  await assertRateLimit(`password:${req.user.id}`, 10, 15 * MINUTE);
  if (typeof currentPassword !== 'string' || !(await verifyPassword(currentPassword.slice(0, 128), req.user.passwordHash))) {
    throw new HttpError(400, 'Mật khẩu hiện tại không đúng.');
  }
  req.user.passwordHash = await hashPassword(readNewPassword(newPassword));
  await req.user.save();
  // Sign out everywhere, then keep this device signed in
  await endAllSessions(req.user.id);
  await startSession(res, req.user);
  res.sendStatus(204);
});

// --- Admin ---

const admin = express.Router();
router.use('/admin', requireUser, requireAdmin, admin);

admin.get('/users', async (req, res) => {
  const perUser = (Model, extra = {}) => Model.aggregate([
    { $match: { userId: { $type: 'string' } } },
    { $group: { _id: '$userId', count: { $sum: 1 }, ...extra } }
  ]).then(rows => new Map(rows.map(r => [r._id, r])));
  const [users, wallets, transactions, debts] = await Promise.all([
    User.find().sort({ createdAt: 1 }),
    perUser(Wallet, { balance: { $sum: '$balance' } }),
    perUser(Transaction),
    perUser(Debt)
  ]);
  res.json(users.map(u => ({
    ...publicUser(u),
    stats: {
      wallets: wallets.get(u.id)?.count ?? 0,
      balance: wallets.get(u.id)?.balance ?? 0,
      transactions: transactions.get(u.id)?.count ?? 0,
      debts: debts.get(u.id)?.count ?? 0
    }
  })));
});

// Admin accounts are managed only with scripts/create-admin.js
async function findManagedUser(id) {
  const user = await User.findOne({ id });
  if (!user) throw new HttpError(404, 'Không tìm thấy tài khoản.');
  if (user.role === 'admin') throw new HttpError(403, 'Không thể thay đổi tài khoản quản trị viên ở đây.');
  return user;
}

admin.patch('/users/:id', async (req, res) => {
  const status = req.body?.status;
  if (status !== 'active' && status !== 'locked') throw new HttpError(400, 'Trạng thái không hợp lệ.');
  const user = await findManagedUser(req.params.id);
  if (status === 'active' && !(await Category.exists({ userId: user.id }))) {
    await Category.insertMany(DEFAULT_CATEGORIES.map(c => ({ ...c, userId: user.id })));
  }
  user.status = status;
  await user.save();
  if (status === 'locked') await endAllSessions(user.id);
  res.json(publicUser(user));
});

// There is no email recovery, so a forgotten password is reset here
admin.post('/users/:id/password', async (req, res) => {
  const user = await findManagedUser(req.params.id);
  user.passwordHash = await hashPassword(readNewPassword(req.body?.password));
  await user.save();
  await endAllSessions(user.id);
  res.sendStatus(204);
});

// Only sign-ups that were never approved can be removed, so no financial data is ever deleted here
admin.delete('/users/:id', async (req, res) => {
  const user = await findManagedUser(req.params.id);
  if (user.status !== 'pending') throw new HttpError(400, 'Chỉ có thể từ chối tài khoản đang chờ duyệt.');
  await User.deleteOne({ id: user.id, status: 'pending' });
  res.sendStatus(204);
});

// --- Financial data: every query is limited to req.ownerId ---

const data = express.Router();
router.use(requireUser, resolveOwner, data);

const PROTECTED_FIELDS = new Set(['_id', '__v', 'id', 'userId', 'createdAt', 'updatedAt']);

function addCrudRoutes(path, Model) {
  const fields = Object.keys(Model.schema.paths).filter(f => !PROTECTED_FIELDS.has(f));
  // Copies known fields only, which also drops Mongo operators such as $set
  const pick = body => Object.fromEntries(fields.filter(f => Object.hasOwn(body ?? {}, f)).map(f => [f, body[f]]));

  data.get(path, async (req, res) => {
    res.json(await Model.find({ userId: req.ownerId }));
  });
  data.post(path, async (req, res) => {
    res.status(201).json(await Model.create({ ...pick(req.body), userId: req.ownerId }));
  });
  const update = async (req, res) => {
    const doc = await Model.findOneAndUpdate(
      { id: req.params.id, userId: req.ownerId }, { $set: pick(req.body) }, { returnDocument: 'after', runValidators: true }
    );
    if (!doc) throw new HttpError(404, 'Không tìm thấy dữ liệu.');
    res.json(doc);
  };
  data.route(`${path}/:id`).patch(update).put(update).delete(async (req, res) => {
    const { deletedCount } = await Model.deleteOne({ id: req.params.id, userId: req.ownerId });
    if (!deletedCount) throw new HttpError(404, 'Không tìm thấy dữ liệu.');
    res.sendStatus(204);
  });
}

addCrudRoutes('/wallets', Wallet);
addCrudRoutes('/transactions', Transaction);
addCrudRoutes('/debts', Debt);
addCrudRoutes('/assets', Asset);
addCrudRoutes('/categories', Category);

// Auto-update Gold Prices Scraper Endpoint
data.post('/update-gold-prices', async (req, res) => {
  try {
    console.log('Fetching gold prices from Bao Tin Manh Hai...');
    const fetchRes = await fetch('https://baotinmanhhai.vn/vi/bang-gia-vang');
    if (!fetchRes.ok) throw new Error(`HTTP error! status: ${fetchRes.status}`);
    const html = await fetchRes.text();
    
    const rows = html.split('grid items-center gap-1.5 lg:gap-4 odd:bg-white even:bg-soft-almond');
    const scrapedPrices = [];
    
    for (let i = 1; i < rows.length; i++) {
      const block = rows[i];
      const nameMatch = block.match(/<h3[^>]*>[\s\S]*?<span[^>]*>([^<]+)<\/span>/);
      if (!nameMatch) continue;
      const name = nameMatch[1].trim();
      const cellRegex = /<div class="flex items-center justify-center lg:justify-end">[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/g;
      const cells = [];
      let cellMatch;
      while ((cellMatch = cellRegex.exec(block)) !== null) {
        cells.push(cellMatch[1].trim());
      }
      const sellVal = cells[0] ? cells[0].replace(/&nbsp;|\s/g, '') : '';
      const buyVal = cells[1] ? cells[1].replace(/&nbsp;|\s/g, '') : '';
      scrapedPrices.push({ name, sell: sellVal, buy: buyVal });
    }
    
    console.log(`Parsed ${scrapedPrices.length} gold prices.`);

    const assets = await Asset.find({ userId: req.ownerId });
    let updatedCount = 0;
    const details = [];

    for (let asset of assets) {
      let matchedPrice = null;
      const nameUpper = asset.name.toUpperCase();
      
      if (nameUpper.includes('SJC')) {
        matchedPrice = scrapedPrices.find(p => p.name.toUpperCase().includes('SJC'));
      } else if (nameUpper.includes('NHẪN TRÒN') || nameUpper.includes('NHAN TRON') || nameUpper.includes('9999') || nameUpper.includes('24K')) {
        matchedPrice = scrapedPrices.find(p => p.name.toUpperCase().includes('NHẪN TRÒN') || p.name.toUpperCase().includes('9999') || p.name.toUpperCase().includes('24K'));
      } else if (nameUpper.includes('TRANG SỨC') || nameUpper.includes('TRANG SUC')) {
        matchedPrice = scrapedPrices.find(p => p.name.toUpperCase().includes('TRANG SỨC'));
      } else if (nameUpper.includes('BẠC') || nameUpper.includes('BAC')) {
        matchedPrice = scrapedPrices.find(p => p.name.toUpperCase().includes('BẠC TỨ QUÝ') || p.name.toUpperCase().includes('BẠC'));
      }

      if (matchedPrice) {
        const rawPriceStr = matchedPrice.buy || matchedPrice.sell;
        if (rawPriceStr) {
          const val = parseInt(rawPriceStr.replace(/\./g, ''), 10);
          if (!isNaN(val) && val > 0) {
            const oldVal = asset.valuePerUnit;
            asset.valuePerUnit = val;
            await asset.save();
            updatedCount++;
            details.push(`${asset.name}: ${oldVal.toLocaleString('vi-VN')}đ -> ${val.toLocaleString('vi-VN')}đ (theo ${matchedPrice.name})`);
          }
        }
      }
    }
    
    const updatedAssets = await Asset.find({ userId: req.ownerId });
    res.json({ success: true, assets: updatedAssets, updatedCount, details });
  } catch (err) {
    console.error('Error updating gold prices:', err);
    res.status(500).json({ error: err.message });
  }
});

router.use((req, res) => {
  res.status(404).json({ error: 'Không tìm thấy.' });
});

// Express recognises an error handler by its four parameters
app.use((err, req, res, next) => {
  if (err.name === 'ValidationError' || err.name === 'CastError') {
    return res.status(400).json({ error: 'Dữ liệu không hợp lệ.' });
  }
  const status = err.status ?? 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ error: err instanceof HttpError ? err.message : 'Có lỗi xảy ra, vui lòng thử lại.' });
});

const PORT = process.env.PORT || 3001;

// Only listen on port if not running in production Vercel serverless environment
if (process.env.NODE_ENV !== 'production' || process.env.LOCAL_DEV === 'true') {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Express MongoDB Server is running on port ${PORT}`);
  });
}

export default app;

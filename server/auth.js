import crypto from 'crypto';
import { promisify } from 'util';
import { User, Session, RateLimit } from './models.js';

const scrypt = promisify(crypto.scrypt);
const SCRYPT = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const SESSION_COOKIE = 'casthuan_session';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// --- Passwords ---

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 32, SCRYPT);
  return ['scrypt', SCRYPT.N, SCRYPT.r, SCRYPT.p, salt.toString('base64'), key.toString('base64')].join('$');
}

export async function verifyPassword(password, stored) {
  const [, N, r, p, salt, key] = stored.split('$');
  const expected = Buffer.from(key, 'base64');
  const actual = await scrypt(password, Buffer.from(salt, 'base64'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p), maxmem: SCRYPT.maxmem
  });
  return crypto.timingSafeEqual(actual, expected);
}

// Checked when the username does not exist, so response time does not reveal which names are taken
let dummyHash;
export async function burnPasswordCheck(password) {
  dummyHash ??= hashPassword(crypto.randomUUID());
  await verifyPassword(password, await dummyHash);
}

// --- Input checks (typeof matters: a JSON object here could otherwise become a Mongo operator) ---

export function readUsername(value) {
  const username = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    throw new HttpError(400, 'Tên đăng nhập gồm 3-30 ký tự: chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới.');
  }
  return username;
}

export function readNewPassword(value) {
  if (typeof value !== 'string' || value.length < 8 || value.length > 128) {
    throw new HttpError(400, 'Mật khẩu phải có từ 8 đến 128 ký tự.');
  }
  return value;
}

export function readDisplayName(value) {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.length > 50) throw new HttpError(400, 'Tên hiển thị phải có từ 1 đến 50 ký tự.');
  return name;
}

// --- Rate limiting ---

export async function assertRateLimit(key, max, windowMs) {
  const now = new Date();
  const current = await RateLimit.findOneAndUpdate(
    { key, expiresAt: { $gt: now } }, { $inc: { count: 1 } }, { returnDocument: 'after' }
  );
  if (!current) {
    await RateLimit.updateOne(
      { key }, { $set: { count: 1, expiresAt: new Date(now.getTime() + windowMs) } }, { upsert: true }
    );
    return;
  }
  if (current.count > max) {
    throw new HttpError(429, 'Bạn thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.');
  }
}

export const clearRateLimit = key => RateLimit.deleteOne({ key });

// --- Sessions ---

const hashToken = token => crypto.createHash('sha256').update(token).digest('hex');

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax',
  secure: process.env.NODE_ENV === 'production',
  path: '/'
});

function readToken(req) {
  for (const part of (req.headers.cookie || '').split(';')) {
    const [name, ...value] = part.trim().split('=');
    if (name === SESSION_COOKIE) return value.join('=');
  }
  return null;
}

export async function startSession(res, user) {
  const token = crypto.randomBytes(32).toString('base64url');
  await Session.create({ tokenHash: hashToken(token), userId: user.id, expiresAt: new Date(Date.now() + SESSION_MS) });
  res.cookie(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MS });
}

export async function endSession(req, res) {
  const token = readToken(req);
  if (token) await Session.deleteOne({ tokenHash: hashToken(token) });
  res.clearCookie(SESSION_COOKIE, cookieOptions());
}

export const endAllSessions = userId => Session.deleteMany({ userId });

// --- Middleware ---

export async function requireUser(req, res, next) {
  const token = readToken(req);
  const session = token && await Session.findOne({ tokenHash: hashToken(token), expiresAt: { $gt: new Date() } });
  // Status is read on every request, so locking an account takes effect at once
  const user = session && await User.findOne({ id: session.userId, status: 'active' });
  if (!user) throw new HttpError(401, 'Vui lòng đăng nhập.');
  req.user = user;
  next();
}

export function requireAdmin(req, res, next) {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Bạn không có quyền thực hiện thao tác này.');
  next();
}

// Decides whose data a request touches. Admins may read another account with ?as=<userId>, never write to it.
export function resolveOwner(req, res, next) {
  const as = req.query.as;
  if (as === undefined || as === req.user.id) {
    req.ownerId = req.user.id;
    return next();
  }
  if (req.user.role !== 'admin' || typeof as !== 'string') {
    throw new HttpError(403, 'Bạn không có quyền xem dữ liệu này.');
  }
  if (req.method !== 'GET') {
    throw new HttpError(403, 'Bạn đang xem dữ liệu của người khác nên không thể chỉnh sửa.');
  }
  req.ownerId = as;
  next();
}

export const publicUser = user => ({
  id: user.id,
  username: user.username,
  displayName: user.displayName,
  role: user.role,
  status: user.status,
  createdAt: user.createdAt,
  lastLoginAt: user.lastLoginAt
});

// Creates the admin account and assigns every record without an owner to it.
// Run it yourself in a terminal: npm run create-admin
// Safe to run again: it can reset the admin password and picks up records that still have no owner.
import readline from 'readline';
import { Writable } from 'stream';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { User, DATA_MODELS } from '../server/models.js';
import { endAllSessions, hashPassword, readDisplayName, readNewPassword, readUsername } from '../server/auth.js';

dotenv.config({ quiet: true });

const LABELS = { Wallet: 'ví', Transaction: 'giao dịch', Debt: 'khoản nợ', Asset: 'tài sản', Category: 'hạng mục' };
const NO_OWNER = { userId: { $exists: false } };

let hideTyping = false;
const output = new Writable({
  write(chunk, encoding, done) {
    if (!hideTyping) process.stdout.write(chunk, encoding);
    done();
  }
});
const rl = readline.createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = rl[Symbol.asyncIterator]();

async function ask(question, { hidden = false } = {}) {
  process.stdout.write(question);
  hideTyping = hidden;
  const { value, done } = await lines.next();
  hideTyping = false;
  if (hidden) process.stdout.write('\n');
  if (done) throw new Error('Đã hủy.');
  return value;
}

// Asks again until the value is valid
async function askValid(question, read, options) {
  for (;;) {
    try {
      return read(await ask(question, options));
    } catch (err) {
      if (!err.status) throw err;
      console.log(`  ${err.message}`);
    }
  }
}

async function askNewPassword() {
  for (;;) {
    const password = await askValid('Mật khẩu (ít nhất 8 ký tự, không hiện khi gõ): ', readNewPassword, { hidden: true });
    if (await ask('Nhập lại mật khẩu: ', { hidden: true }) === password) return password;
    console.log('  Hai lần nhập không giống nhau.');
  }
}

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('Chưa có MONGODB_URI trong file .env.');
  await mongoose.connect(process.env.MONGODB_URI);
  console.log(`Đã kết nối database "${mongoose.connection.name}".`);
  await User.init();

  let admin = await User.findOne({ role: 'admin' });
  if (admin) {
    console.log(`Đã có tài khoản admin: ${admin.username} (${admin.displayName}).`);
    if (/^(y|c)/i.test(await ask('Đặt lại mật khẩu admin? (y/N): '))) {
      admin.passwordHash = await hashPassword(await askNewPassword());
      await admin.save();
      await endAllSessions(admin.id);
      console.log('Đã đổi mật khẩu.');
    }
  } else {
    const username = await askValid('Tên đăng nhập: ', readUsername);
    if (await User.exists({ username })) throw new Error('Tên đăng nhập này đã có người dùng.');
    const displayName = await askValid('Tên hiển thị (ví dụ: Thuận): ', readDisplayName);
    const passwordHash = await hashPassword(await askNewPassword());
    admin = await User.create({ username, displayName, passwordHash, role: 'admin', status: 'active' });
    console.log(`Đã tạo admin "${admin.username}".`);
  }

  const counts = [];
  for (const [name, Model] of Object.entries(DATA_MODELS)) {
    counts.push({ name, Model, count: await Model.countDocuments(NO_OWNER) });
  }
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  if (total === 0) {
    console.log('Không có dữ liệu nào chưa có chủ.');
    return;
  }
  console.log(`Dữ liệu chưa có chủ: ${counts.map(c => `${c.count} ${LABELS[c.name]}`).join(', ')}.`);
  if (/^n/i.test(await ask(`Gán tất cả cho "${admin.username}"? (Y/n): `))) {
    console.log('Chưa gán. Dữ liệu này sẽ không hiện trong app cho đến khi bạn chạy lại lệnh và đồng ý.');
    return;
  }
  for (const { Model } of counts) {
    // timestamps: false keeps the original updatedAt
    await Model.updateMany(NO_OWNER, { $set: { userId: admin.id } }, { timestamps: false });
  }
  console.log('Đã gán xong. Bạn có thể đăng nhập.');
}

try {
  await main();
} catch (err) {
  console.error(`Lỗi: ${err.message}`);
  process.exitCode = 1;
} finally {
  rl.close();
  await mongoose.disconnect();
}

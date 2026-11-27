import fs from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import mongoose from 'mongoose';

function loadEnvFiles() {
  for (const file of ['.env.local', '.env']) {
    const fullPath = path.join(process.cwd(), file);
    if (!fs.existsSync(fullPath)) continue;
    for (const line of fs.readFileSync(fullPath, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
      if (!match) continue;
      const key = match[1];
      let value = match[2].trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = value;
    }
  }
}

async function promoteAdmin() {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Usage: npm run admin:promote -- <verified-user-email>');
  }

  loadEnvFiles();
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required in the backend operator environment.');
  }

  const prompt = createInterface({ input: stdin, output: stdout });
  let confirmation;
  try {
    confirmation = await prompt.question(`Type ${email} to confirm admin promotion: `);
  } finally {
    prompt.close();
  }
  if (confirmation.trim().toLowerCase() !== email) {
    throw new Error('Confirmation did not match; no changes were made.');
  }

  try {
    await mongoose.connect(mongoUri);
    const users = mongoose.connection.collection('users');
    const user = await users.findOne({ email });
    if (!user) throw new Error('No existing account was found for that email.');
    if (user.isEmailVerified !== true) {
      throw new Error('The account must verify its email before it can be promoted.');
    }
    if (user.role === 'admin') {
      console.log(`${email} is already an administrator.`);
      return;
    }

    const result = await users.updateOne(
      { _id: user._id, email, role: 'customer', isEmailVerified: true },
      { $set: { role: 'admin' } }
    );
    if (result.modifiedCount !== 1) {
      throw new Error('The account changed during promotion; no role update was confirmed.');
    }

    console.log(`Promoted verified account ${email} to administrator.`);
    console.log('The user must sign out and sign in again to refresh their session.');
  } finally {
    await mongoose.disconnect();
  }
}

promoteAdmin().catch((error) => {
  console.error('Admin promotion failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
});



//cmnd-->npm run admin:promote -- user@gmail.com

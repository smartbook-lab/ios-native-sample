import { SmarteePay } from '@smartbook/smarteepay';
// Operator-only CLI. Never expose unrestricted wallet reporting to customers.
const client = new SmarteePay({
  baseUrl: process.env.SMARTBOOK_API_URL,
  appId: process.env.SMARTEEPAY_APP_ID,
  secret: process.env.SMARTEEPAY_APP_SECRET,
  mode: process.env.SMARTBOOK_MODE || 'sandbox',
  allowInsecureLocalhost:
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_INSECURE_LOCALHOST === 'true',
});
const source = process.argv[2] || 'smarteepay';
const balance = await client.getBalance({ currency: 'LKR' });
const transactions = await client.getTransactions({ source, limit: 25 });
console.log(JSON.stringify({ balance, transactions }, null, 2));

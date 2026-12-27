import sql from "../../database/client";

/**
 * Test helpers that talk to a REAL Postgres database.
 *
 * Unlike the unit tests in src/__tests__, nothing here is mocked. Transactions,
 * row locks, CHECK constraints and NUMERIC rounding all behave exactly as they
 * do in production, which is the point: bugs that live in the gap between
 * "the code ran" and "the database committed" are invisible to a mocked client.
 */

/** Tables wiped between tests, ordered so that CASCADE has nothing to complain about. */
const TABLES = [
  "group_settlements",
  "group_activity",
  "group_expense_splits",
  "group_expenses",
  "group_members",
  "groups",
  "soft_deductions",
  "bill_payments",
  "cashback_deals",
  "payment_requests",
  "transactions",
  "saved_contacts",
  "wallets",
  "account_identities",
  "accounts",
];

/**
 * Guard against ever pointing the destructive helpers at a real database.
 * Called by resetDb() before it truncates anything.
 */
function assertTestDatabase() {
  const db = process.env.PGDATABASE;
  if (!db || !db.endsWith("_test")) {
    throw new Error(
      `Refusing to truncate: PGDATABASE is "${db}", which does not end in "_test". ` +
        `Integration tests must run against a dedicated test database.`
    );
  }
}

/** Truncate every table and restore the currency reference data. */
export async function resetDb() {
  assertTestDatabase();

  await sql.unsafe(
    `TRUNCATE TABLE ${TABLES.join(", ")} RESTART IDENTITY CASCADE`
  );

  await sql`
    INSERT INTO currencies (code, symbol) VALUES
      ('AUD', 'A$'), ('USD', '$'), ('JPY', '¥')
    ON CONFLICT (code) DO NOTHING
  `;
}

/** Close the pool so Jest can exit cleanly. Call in afterAll(). */
export async function closeDb() {
  await sql.end();
}

export interface TestAccount {
  account_id: number;
  username: string;
  firebase_id: string;
}

/** Insert an account. Only `username` is required; the rest get sane defaults. */
export async function createAccount(overrides: {
  username: string;
  firebaseId?: string;
  email?: string;
  phone?: string;
  isVerified?: boolean;
}): Promise<TestAccount> {
  const {
    username,
    firebaseId = `firebase-${username}`,
    email = `${username}@example.com`,
    phone = `04${Math.floor(10000000 + Math.random() * 89999999)}`,
    isVerified = true,
  } = overrides;

  const [account] = await sql<TestAccount[]>`
    INSERT INTO accounts (firebase_id, username, email, phone, date_of_birth, is_verified, first_name, last_name)
    VALUES (${firebaseId}, ${username}, ${email}, ${phone}, '1995-01-01', ${isVerified}, ${username}, 'Test')
    RETURNING account_id, username, firebase_id
  `;
  return account;
}

/** Give an account a wallet with a starting balance. Returns the wallet_id. */
export async function createWallet(
  accountId: number,
  currencyCode: string,
  balance: number
): Promise<number> {
  const [wallet] = await sql<{ wallet_id: number }[]>`
    INSERT INTO wallets (account_id, currency_id, balance)
    VALUES (
      ${accountId},
      (SELECT currency_id FROM currencies WHERE code = ${currencyCode}),
      ${balance}
    )
    RETURNING wallet_id
  `;
  return wallet.wallet_id;
}

/** Read a wallet balance back as a number. */
export async function getBalance(walletId: number): Promise<number> {
  const [wallet] = await sql<{ balance: string }[]>`
    SELECT balance FROM wallets WHERE wallet_id = ${walletId}
  `;
  return parseFloat(wallet.balance);
}

/** Create a pending payment request from one account to another. Returns its id. */
export async function createPaymentRequest(args: {
  from: TestAccount;
  to: TestAccount;
  amount: number;
  currencyCode: string;
  description?: string;
}): Promise<number> {
  const { from, to, amount, currencyCode, description = "test request" } = args;
  const [request] = await sql<{ id: number }[]>`
    INSERT INTO payment_requests (
      account_id_from, username_from, account_id_to, username_to,
      amount, currency_id, description, status
    ) VALUES (
      ${from.account_id}, ${from.username}, ${to.account_id}, ${to.username},
      ${amount},
      (SELECT currency_id FROM currencies WHERE code = ${currencyCode}),
      ${description},
      'pending'
    )
    RETURNING id
  `;
  return request.id;
}

/** Read a payment request's current status straight from the database. */
export async function getRequestStatus(id: number): Promise<string> {
  const [request] = await sql<{ status: string }[]>`
    SELECT status FROM payment_requests WHERE id = ${id}
  `;
  return request.status;
}

/** Count rows in the ledger, optionally scoped to one sending wallet. */
export async function countTransactions(senderWalletId?: number): Promise<number> {
  const rows = senderWalletId
    ? await sql`SELECT count(*) FROM transactions WHERE sender_wallet_id = ${senderWalletId}`
    : await sql`SELECT count(*) FROM transactions`;
  return Number(rows[0].count);
}

/** Build the (req, res) pair an Express handler expects, with res.status/json spied. */
export function createHandlerContext(firebaseId: string, body: any = {}, params: any = {}) {
  const res: any = {};
  res.statusCode = undefined;
  res.body = undefined;
  res.status = jest.fn((code: number) => {
    res.statusCode = code;
    return res;
  });
  res.json = jest.fn((payload: any) => {
    res.body = payload;
    return res;
  });
  res.send = jest.fn((payload: any) => {
    res.body = payload;
    return res;
  });

  const req: any = { user: { uid: firebaseId }, body, params };
  return { req, res };
}

import {
  resetDb,
  closeDb,
  createAccount,
  createWallet,
  getBalance,
  createPaymentRequest,
  getRequestStatus,
} from "./helpers/testDb";

/**
 * Smoke test for the integration harness itself.
 *
 * If this fails, the problem is the test setup (database missing, schema not
 * applied, wrong connection), not the application code.
 */
describe("integration harness", () => {
  beforeEach(async () => {
    await resetDb();
  });

  afterAll(async () => {
    await closeDb();
  });

  it("is pointed at the test database, not the development one", () => {
    expect(process.env.PGDATABASE).toBe("mydb_test");
  });

  it("can seed accounts, wallets and payment requests", async () => {
    const alice = await createAccount({ username: "alice" });
    const bob = await createAccount({ username: "bob" });

    const bobWallet = await createWallet(bob.account_id, "AUD", 500);
    await createWallet(alice.account_id, "AUD", 0);

    const requestId = await createPaymentRequest({
      from: alice,
      to: bob,
      amount: 200,
      currencyCode: "AUD",
    });

    expect(await getBalance(bobWallet)).toBe(500);
    expect(await getRequestStatus(requestId)).toBe("pending");
  });

  it("truncates between tests", async () => {
    const accounts = await createAccount({ username: "solo" });
    expect(accounts.account_id).toBe(1);
  });
});

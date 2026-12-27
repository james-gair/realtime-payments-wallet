// Runs before any test module is imported (jest `setupFiles`).
//
// database/client.ts reads process.env at import time and calls dotenv.config(),
// which does NOT overwrite variables that are already set. So setting the
// database name here is enough to point the real SQL client at the test
// database instead of the development one.
process.env.PGDATABASE = process.env.PGDATABASE_TEST || "mydb_test";

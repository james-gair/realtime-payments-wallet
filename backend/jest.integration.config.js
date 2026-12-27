const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset().transform;

/**
 * Integration tests: real Postgres, no mocked database client.
 *
 * Run with:  npm run test:integration
 * Requires the compose stack to be up and the mydb_test database to exist.
 */
/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  // Point database/client.ts at the test database before anything imports it.
  setupFiles: ["<rootDir>/src/integration-tests/setupEnv.ts"],
  testMatch: ["<rootDir>/src/integration-tests/**/*.test.ts"],
  // Tests share one database; running them in parallel would let them stomp
  // on each other's TRUNCATE.
  maxWorkers: 1,
  testTimeout: 20000,
};

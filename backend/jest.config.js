const { createDefaultPreset } = require("ts-jest");

const tsJestTransformCfg = createDefaultPreset().transform;

/** @type {import("jest").Config} **/
module.exports = {
  testEnvironment: "node",
  transform: {
    ...tsJestTransformCfg,
  },
  // Integration tests talk to a real database and have their own config
  // (jest.integration.config.js). Running them here would point them at the
  // development database.
  testPathIgnorePatterns: ["/node_modules/", "<rootDir>/src/integration-tests/"],
};
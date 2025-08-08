/** @type {import('jest').Config} */
module.exports = {
  displayName: 'Integration Tests',
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: [
    '<rootDir>/tests/backend/integration/**/*.test.ts',
    '<rootDir>/tests/frontend/integration/**/*.test.tsx',
    '<rootDir>/tests/backend/e2e/**/*.test.ts'
  ],
  setupFilesAfterEnv: [
    '<rootDir>/tests/shared/setup/jest.integration.setup.ts'
  ],
  moduleNameMapping: {
    '^@backend/(.*)$': '<rootDir>/backend/src/$1',
    '^@frontend/(.*)$': '<rootDir>/frontend/src/$1',
    '^@shared/(.*)$': '<rootDir>/tests/shared/$1',
    '^@fixtures/(.*)$': '<rootDir>/tests/shared/fixtures/$1',
    '^@helpers/(.*)$': '<rootDir>/tests/shared/helpers/$1',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy'
  },
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      useESM: true,
      tsconfig: {
        jsx: 'react-jsx'
      }
    }]
  },
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  globals: {
    'ts-jest': {
      useESM: true
    }
  },
  coverageDirectory: '<rootDir>/coverage/integration',
  collectCoverageFrom: [
    'backend/src/**/*.{ts,tsx}',
    'frontend/src/**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/*.config.{js,ts}',
    '!**/node_modules/**'
  ],
  coverageReporters: ['text', 'lcov', 'html'],
  testTimeout: 30000,
  maxWorkers: 1, // Run integration tests sequentially to avoid conflicts
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
  verbose: true,
  forceExit: true,
  detectOpenHandles: true,
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: '<rootDir>/coverage/integration',
      outputName: 'junit.xml'
    }],
    ['jest-html-reporter', {
      pageTitle: 'UDO Assistant Integration Test Report',
      outputPath: '<rootDir>/coverage/integration/test-report.html',
      includeFailureMsg: true,
      includeSuiteFailure: true
    }]
  ]
};
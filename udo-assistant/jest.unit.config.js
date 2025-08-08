/** @type {import('jest').Config} */
module.exports = {
  displayName: 'Unit Tests',
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: [
    '<rootDir>/tests/backend/unit/**/*.test.ts',
    '<rootDir>/tests/frontend/components/**/*.test.tsx',
    '<rootDir>/tests/shared/**/*.test.ts'
  ],
  setupFilesAfterEnv: [
    '<rootDir>/tests/shared/setup/jest.unit.setup.ts'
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
    }],
    '^.+\\.jsx?$': 'babel-jest'
  },
  extensionsToTreatAsEsm: ['.ts', '.tsx'],
  globals: {
    'ts-jest': {
      useESM: true
    }
  },
  coverageDirectory: '<rootDir>/coverage/unit',
  collectCoverageFrom: [
    'backend/src/**/*.{ts,tsx}',
    'frontend/src/**/*.{ts,tsx}',
    '!**/*.d.ts',
    '!**/*.config.{js,ts}',
    '!**/node_modules/**',
    '!**/coverage/**',
    '!**/dist/**',
    '!**/build/**'
  ],
  coverageReporters: ['text', 'lcov', 'html', 'json-summary'],
  coverageThreshold: {
    global: {
      branches: 75,
      functions: 80,
      lines: 80,
      statements: 80
    }
  },
  testTimeout: 10000,
  maxWorkers: '50%',
  clearMocks: true,
  resetMocks: true,
  restoreMocks: true,
  verbose: true,
  errorOnDeprecated: true,
  reporters: [
    'default',
    ['jest-junit', {
      outputDirectory: '<rootDir>/coverage/unit',
      outputName: 'junit.xml'
    }],
    ['jest-html-reporter', {
      pageTitle: 'UDO Assistant Unit Test Report',
      outputPath: '<rootDir>/coverage/unit/test-report.html',
      includeFailureMsg: true,
      includeSuiteFailure: true
    }]
  ]
};
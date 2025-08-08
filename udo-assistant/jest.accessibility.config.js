/** @type {import('jest').Config} */
module.exports = {
  displayName: 'Accessibility Tests',
  preset: 'ts-jest',
  testEnvironment: 'jsdom',
  rootDir: '.',
  testMatch: [
    '<rootDir>/tests/frontend/accessibility/**/*.test.tsx'
  ],
  setupFilesAfterEnv: [
    '<rootDir>/tests/shared/setup/jest.accessibility.setup.ts'
  ],
  moduleNameMapping: {
    '^@frontend/(.*)$': '<rootDir>/frontend/src/$1',
    '^@shared/(.*)$': '<rootDir>/tests/shared/$1',
    '^@fixtures/(.*)$': '<rootDir>/tests/shared/fixtures/$1',
    '^@helpers/(.*)$': '<rootDir>/tests/shared/helpers/$1',
    '\\.(css|less|scss|sass)$': 'identity-obj-proxy',
    '\\.(png|jpg|jpeg|gif|svg)$': '<rootDir>/tests/shared/mocks/fileMock.js'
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
  coverageDirectory: '<rootDir>/coverage/accessibility',
  testTimeout: 15000,
  verbose: true,
  reporters: [
    'default',
    ['jest-html-reporter', {
      pageTitle: 'UDO Assistant Accessibility Test Report',
      outputPath: '<rootDir>/coverage/accessibility/test-report.html',
      includeFailureMsg: true,
      includeSuiteFailure: true
    }]
  ]
};
# UDO Assistant - Testing Guide

This document provides comprehensive information about the testing strategy, setup, and execution for the UDO and Design Manual Assistant webapp.

## 📋 Table of Contents

- [Testing Overview](#testing-overview)
- [Test Types](#test-types)
- [Setup and Installation](#setup-and-installation)
- [Running Tests](#running-tests)
- [Test Structure](#test-structure)
- [Writing Tests](#writing-tests)
- [Continuous Integration](#continuous-integration)
- [Performance Testing](#performance-testing)
- [Security Testing](#security-testing)
- [Accessibility Testing](#accessibility-testing)
- [Troubleshooting](#troubleshooting)

## 🎯 Testing Overview

Our testing suite follows a comprehensive approach ensuring reliability, security, and performance of the entire system:

- **84.8% Code Coverage Target**: Maintaining high coverage across all components
- **Multi-layer Testing**: Unit, integration, and end-to-end testing
- **Security First**: Automated vulnerability scanning and security testing
- **Performance Monitoring**: Load testing and performance regression detection
- **Accessibility Compliance**: WCAG 2.1 AA compliance testing

### Test Pyramid

```
         /\
        /E2E\      <- Few, high-value (Cypress)
       /------\
      /Integr. \   <- Moderate coverage (Azure services)
     /----------\
    /   Unit     \ <- Many, fast, focused (Jest)
   /--------------\
```

## 🧪 Test Types

### 1. Unit Tests
- **Framework**: Jest with TypeScript support
- **Location**: `tests/backend/unit/`, `tests/frontend/components/`
- **Coverage**: Individual functions, classes, and components
- **Run Time**: < 30 seconds

### 2. Integration Tests
- **Framework**: Jest with testcontainers
- **Location**: `tests/backend/integration/`, `tests/frontend/integration/`
- **Coverage**: Azure services, API endpoints, database operations
- **Run Time**: 2-5 minutes

### 3. End-to-End Tests
- **Framework**: Cypress
- **Location**: `tests/frontend/e2e/`
- **Coverage**: Complete user workflows and critical paths
- **Run Time**: 5-15 minutes

### 4. Accessibility Tests
- **Framework**: Jest with jest-axe
- **Location**: `tests/frontend/accessibility/`
- **Coverage**: WCAG 2.1 AA compliance
- **Run Time**: 1-2 minutes

### 5. Performance Tests
- **Framework**: Artillery + Custom benchmarks
- **Location**: `tests/performance/`
- **Coverage**: Load testing, memory usage, response times
- **Run Time**: 5-10 minutes

### 6. Security Tests
- **Framework**: OWASP ZAP + Custom security tests
- **Location**: `tests/security/`
- **Coverage**: Vulnerability scanning, penetration testing
- **Run Time**: 10-20 minutes

## ⚙️ Setup and Installation

### Prerequisites

```bash
# Node.js 18+ and npm
node --version  # Should be 18.x or higher
npm --version   # Should be 8.x or higher

# Docker for integration tests
docker --version
docker-compose --version
```

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd udo-assistant

# Install dependencies
npm install

# Setup test environment variables
cp .env.test.example .env.test
# Edit .env.test with your test configuration

# Initialize test databases
npm run test:setup
```

### Test Dependencies

The testing suite uses the following key dependencies:

```json
{
  "jest": "^29.7.0",
  "cypress": "^13.6.1",
  "artillery": "^2.0.3",
  "@testing-library/react": "^14.1.2",
  "jest-axe": "^8.0.0",
  "supertest": "^6.3.3",
  "testcontainers": "^10.4.0",
  "msw": "^2.0.11"
}
```

## 🚀 Running Tests

### Quick Commands

```bash
# Run all tests
npm test

# Run specific test types
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:accessibility
npm run test:performance
npm run test:security

# Run tests with coverage
npm run test:coverage

# Run tests in watch mode (development)
npm run test:watch

# Run tests for CI/CD
npm run test:ci
```

### Detailed Test Execution

#### Unit Tests

```bash
# Run all unit tests
npm run test:unit

# Run specific test file
npx jest tests/backend/unit/services/OpenAIAssistantManager.test.ts

# Run tests matching pattern
npx jest --testNamePattern="should create assistant"

# Run with coverage
npx jest --coverage
```

#### Integration Tests

```bash
# Start test services
docker-compose -f docker-compose.test.yml up -d

# Run integration tests
npm run test:integration

# Clean up
docker-compose -f docker-compose.test.yml down
```

#### End-to-End Tests

```bash
# Run in headless mode
npm run test:e2e

# Run in interactive mode
npm run test:e2e:open

# Run specific test file
npx cypress run --spec "tests/frontend/e2e/document-upload-workflow.cy.ts"

# Run with different browser
npx cypress run --browser firefox
```

### Docker-based Testing

```bash
# Run all tests in Docker
npm run docker:test

# Run specific test suite
docker-compose -f docker-compose.test.yml --profile testing run unit-tests
docker-compose -f docker-compose.test.yml --profile testing run integration-tests
docker-compose -f docker-compose.test.yml --profile testing run e2e-tests

# Performance testing
docker-compose -f docker-compose.test.yml --profile performance run performance-tests

# Security testing
docker-compose -f docker-compose.test.yml --profile security run security-tests
```

## 📁 Test Structure

```
tests/
├── backend/
│   ├── unit/                    # Backend unit tests
│   │   ├── services/           # Service layer tests
│   │   ├── controllers/        # API controller tests
│   │   ├── middleware/         # Middleware tests
│   │   └── utils/              # Utility function tests
│   ├── integration/            # Backend integration tests
│   │   ├── azure/              # Azure service tests
│   │   ├── api/                # API endpoint tests
│   │   └── database/           # Database integration tests
│   └── e2e/                    # Backend E2E tests
├── frontend/
│   ├── components/             # React component tests
│   ├── integration/            # Frontend integration tests
│   ├── e2e/                    # Cypress E2E tests
│   └── accessibility/          # Accessibility tests
├── shared/
│   ├── fixtures/               # Test data and fixtures
│   ├── helpers/                # Test utilities
│   ├── mocks/                  # Mock implementations
│   └── setup/                  # Test setup files
├── performance/                # Performance test suite
└── security/                   # Security test suite
```

## ✍️ Writing Tests

### Unit Test Example

```typescript
// tests/backend/unit/services/DocumentManagerService.test.ts
import { describe, it, expect, jest, beforeEach } from '@jest/globals';
import { DocumentManagerService } from '@backend/services/DocumentManagerService';
import { mockBlobStorageManager } from '@shared/mocks/azure';

describe('DocumentManagerService', () => {
  let service: DocumentManagerService;

  beforeEach(() => {
    service = new DocumentManagerService(mockBlobStorageManager, mockLogger);
  });

  it('should upload document successfully', async () => {
    const file = createMockFile('test.pdf', 1024);
    const result = await service.uploadDocument(file, 'municipality-1', 'ZONING', []);

    expect(result).toMatchObject({
      originalFilename: 'test.pdf',
      fileSize: 1024,
      processingStatus: 'PENDING'
    });
  });
});
```

### Component Test Example

```typescript
// tests/frontend/components/DocumentUploader.test.tsx
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { DocumentUploader } from '@frontend/components/documents/DocumentUploader';

describe('DocumentUploader', () => {
  it('should handle file selection', async () => {
    const user = userEvent.setup();
    render(<DocumentUploader municipalityId="test" />);

    const fileInput = screen.getByLabelText(/upload documents/i);
    const testFile = new File(['content'], 'test.pdf', { type: 'application/pdf' });

    await user.upload(fileInput, testFile);

    expect(screen.getByText('test.pdf')).toBeInTheDocument();
  });
});
```

### E2E Test Example

```typescript
// tests/frontend/e2e/document-upload.cy.ts
describe('Document Upload Workflow', () => {
  it('should upload document successfully', () => {
    cy.visit('/admin/documents');
    cy.get('[data-cy="upload-button"]').click();
    cy.get('[data-cy="file-input"]').selectFile('test-document.pdf');
    cy.get('[data-cy="category-select"]').select('ZONING');
    cy.get('[data-cy="start-upload"]').click();
    cy.get('[data-cy="upload-success"]').should('be.visible');
  });
});
```

### Test Best Practices

1. **AAA Pattern**: Arrange, Act, Assert
2. **Descriptive Names**: Test names should explain what and why
3. **Single Responsibility**: One assertion per test when possible
4. **Isolation**: Tests should not depend on each other
5. **Mocking**: Mock external dependencies appropriately
6. **Data Builders**: Use factories for test data

## 🔄 Continuous Integration

Our CI/CD pipeline runs tests automatically on:

- **Pull Requests**: Full test suite
- **Push to develop**: All tests + deployment to test environment
- **Push to main**: All tests + performance regression check
- **Scheduled**: Daily security scans and dependency updates

### Test Stages

1. **Lint & TypeCheck** (30s)
2. **Unit Tests** (2min) - Parallel execution by test group
3. **Integration Tests** (5min) - With test containers
4. **E2E Tests** (10min) - Against deployed application
5. **Accessibility Tests** (2min) - WCAG compliance
6. **Security Tests** (15min) - Vulnerability scanning
7. **Performance Tests** (10min) - Load testing and benchmarks

### Quality Gates

- **Code Coverage**: Minimum 80% overall, 75% per file
- **Security**: No high-severity vulnerabilities
- **Performance**: Response time < 2s (95th percentile)
- **Accessibility**: Zero WCAG violations
- **E2E**: All critical user journeys pass

## 📊 Performance Testing

### Load Testing

```bash
# Run load tests
npm run test:performance

# Custom load test configuration
artillery run tests/performance/load-test.yml --output report.json
artillery report report.json
```

### Performance Benchmarks

```bash
# Run performance benchmarks
npm run benchmark

# View benchmark results
cat tests/performance/benchmark-report.json
```

### Performance Metrics

- **Response Time**: 95th percentile < 2 seconds
- **Throughput**: > 100 requests/second
- **Error Rate**: < 1%
- **Memory Usage**: < 512MB under normal load

## 🔒 Security Testing

### OWASP ZAP Baseline Scan

```bash
# Run security scan
npm run test:security:zap

# View results
open tests/security/zap-report.html
```

### Custom Security Tests

```bash
# Run custom security tests
node tests/security/zap-baseline.js

# Specific vulnerability tests
npm run test:security:sql-injection
npm run test:security:xss
```

### Security Checklist

- [ ] SQL Injection protection
- [ ] XSS prevention
- [ ] CSRF protection
- [ ] Authentication bypass testing
- [ ] Authorization flaw detection
- [ ] Input validation testing
- [ ] Security headers verification
- [ ] File upload security

## ♿ Accessibility Testing

### Running Accessibility Tests

```bash
# Run accessibility tests
npm run test:accessibility

# Run specific accessibility test
npx jest tests/frontend/accessibility/components.accessibility.test.tsx
```

### WCAG 2.1 AA Compliance

- **Keyboard Navigation**: All interactive elements accessible via keyboard
- **Screen Reader Support**: Proper ARIA labels and semantic markup
- **Color Contrast**: Minimum 4.5:1 ratio for normal text
- **Focus Management**: Logical focus order and visible focus indicators
- **Alternative Text**: Images and media have appropriate alt text

### Accessibility Testing Tools

- **jest-axe**: Automated accessibility testing
- **Cypress Axe**: E2E accessibility testing
- **Manual Testing**: Keyboard navigation and screen reader testing

## 🐛 Troubleshooting

### Common Issues

#### Tests Timing Out

```bash
# Increase timeout for specific tests
jest --testTimeout=30000

# For integration tests
npm run test:integration -- --testTimeout=60000
```

#### Docker Services Not Starting

```bash
# Check service health
docker-compose -f docker-compose.test.yml ps

# View service logs
docker-compose -f docker-compose.test.yml logs cosmos-emulator

# Restart services
docker-compose -f docker-compose.test.yml restart
```

#### Cypress Tests Failing

```bash
# Run in debug mode
DEBUG=cypress:* npx cypress run

# Clear Cypress cache
npx cypress cache clear
npx cypress install
```

### Test Environment Variables

Ensure all required environment variables are set:

```bash
# Required for integration tests
AZURE_COSMOS_CONNECTION_STRING=...
AZURE_STORAGE_CONNECTION_STRING=...
AZURE_SEARCH_ENDPOINT=...
AZURE_SEARCH_API_KEY=...
OPENAI_API_KEY=...

# Required for E2E tests
CYPRESS_baseUrl=http://localhost:3001
TEST_MUNICIPALITY_ID=test-municipality-123
```

### Debugging Tests

```bash
# Run tests with verbose output
npm run test:unit -- --verbose

# Run single test file in debug mode
node --inspect-brk node_modules/.bin/jest tests/backend/unit/services/OpenAIAssistantManager.test.ts --runInBand

# Debug Cypress tests
npx cypress run --headed --no-exit
```

## 📈 Test Metrics and Reporting

### Coverage Reports

- **HTML Report**: `coverage/unit/test-report.html`
- **LCOV**: `coverage/unit/lcov.info`
- **JSON**: `coverage/unit/coverage-summary.json`

### Test Results

- **JUnit XML**: `coverage/unit/junit.xml` (for CI/CD integration)
- **Test Report**: `coverage/unit/test-report.html`

### Performance Reports

- **Load Test**: `tests/performance/artillery-report.html`
- **Benchmarks**: `tests/performance/benchmark-report.json`

### Security Reports

- **ZAP Report**: `tests/security/zap-report.html`
- **Security Summary**: `tests/security/security-report.json`

## 🤝 Contributing to Tests

### Adding New Tests

1. Follow the existing test structure and naming conventions
2. Use appropriate test fixtures from `tests/shared/fixtures/`
3. Mock external dependencies properly
4. Ensure tests are isolated and repeatable
5. Add appropriate documentation and comments

### Test Review Checklist

- [ ] Tests follow naming conventions
- [ ] Appropriate test type (unit/integration/e2e)
- [ ] Proper mocking of external dependencies
- [ ] Tests are isolated and don't depend on order
- [ ] Edge cases and error scenarios covered
- [ ] Performance impact considered
- [ ] Accessibility considerations included

## 📚 Additional Resources

- [Jest Documentation](https://jestjs.io/docs/getting-started)
- [Cypress Documentation](https://docs.cypress.io/)
- [Testing Library Documentation](https://testing-library.com/docs/)
- [Artillery Documentation](https://www.artillery.io/docs)
- [OWASP Testing Guide](https://owasp.org/www-project-web-security-testing-guide/)
- [WCAG 2.1 Guidelines](https://www.w3.org/WAI/WCAG21/quickref/)

---

For questions or issues with testing, please:
1. Check this documentation first
2. Search existing GitHub issues
3. Create a new issue with the `testing` label
4. Reach out to the development team

**Happy Testing! 🧪**
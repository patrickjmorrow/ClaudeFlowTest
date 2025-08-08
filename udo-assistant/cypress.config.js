import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:3000',
    supportFile: 'tests/frontend/e2e/support/e2e.ts',
    specPattern: 'tests/frontend/e2e/**/*.cy.ts',
    fixturesFolder: 'tests/shared/fixtures',
    screenshotsFolder: 'tests/frontend/e2e/screenshots',
    videosFolder: 'tests/frontend/e2e/videos',
    downloadsFolder: 'tests/frontend/e2e/downloads',
    viewportWidth: 1280,
    viewportHeight: 720,
    video: true,
    screenshotOnRunFailure: true,
    chromeWebSecurity: false,
    requestTimeout: 10000,
    responseTimeout: 30000,
    pageLoadTimeout: 30000,
    defaultCommandTimeout: 10000,
    taskTimeout: 60000,
    experimentalStudio: true,
    experimentalWebKitSupport: true,
    retries: {
      runMode: 2,
      openMode: 0
    },
    env: {
      coverage: true,
      codeCoverage: {
        url: 'http://localhost:3001/__coverage__'
      },
      TEST_API_URL: 'http://localhost:3001/api',
      TEST_MUNICIPALITY_ID: 'test-municipality-123',
      TEST_USER_EMAIL: 'test@example.com',
      TEST_ADMIN_EMAIL: 'admin@example.com'
    },
    setupNodeEvents(on, config) {
      // Code coverage plugin
      require('@cypress/code-coverage/task')(on, config);
      
      // Custom tasks
      on('task', {
        log(message) {
          console.log(message);
          return null;
        },
        clearDatabase() {
          // Implement database cleanup for tests
          return null;
        },
        seedDatabase() {
          // Implement database seeding for tests
          return null;
        },
        resetApplicationState() {
          // Reset application to clean state
          return null;
        }
      });

      return config;
    }
  },
  component: {
    devServer: {
      framework: 'react',
      bundler: 'vite'
    },
    supportFile: 'tests/frontend/e2e/support/component.ts',
    specPattern: 'tests/frontend/components/**/*.cy.tsx',
    indexHtmlFile: 'tests/frontend/e2e/support/component-index.html'
  }
});
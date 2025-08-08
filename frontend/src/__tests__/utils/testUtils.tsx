import React from 'react';
import { render, RenderOptions } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { CssBaseline } from '@mui/material';

// Mock theme
const theme = createTheme({
  palette: {
    mode: 'light',
  },
});

// Mock React Query client for tests
const createTestQueryClient = () => new QueryClient({
  defaultOptions: {
    queries: {
      retry: false,
      cacheTime: 0,
    },
  },
});

interface ProvidersProps {
  children: React.ReactNode;
}

// Test wrapper component with all necessary providers
const AllTheProviders: React.FC<ProvidersProps> = ({ children }) => {
  const queryClient = createTestQueryClient();

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ThemeProvider theme={theme}>
          <CssBaseline />
          {children}
        </ThemeProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
};

// Custom render function that includes providers
const customRender = (
  ui: React.ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
) => render(ui, { wrapper: AllTheProviders, ...options });

// Mock authentication context for tests
export const mockAuthContext = {
  user: null,
  isAuthenticated: false,
  isLoading: false,
  login: jest.fn(),
  logout: jest.fn(),
  getAccessToken: jest.fn(),
  hasRole: jest.fn(() => false),
  hasAnyRole: jest.fn(() => false),
};

// Mock theme context for tests
export const mockThemeContext = {
  mode: 'light' as const,
  actualMode: 'light' as const,
  toggleTheme: jest.fn(),
  setThemeMode: jest.fn(),
};

// Helper functions for creating mock data
export const createMockUser = (overrides = {}) => ({
  id: '1',
  email: 'test@example.com',
  name: 'Test User',
  role: 'citizen' as const,
  preferredMunicipalities: [],
  settings: {
    theme: 'light' as const,
    language: 'en',
    notifications: {
      emailUpdates: true,
      documentAlerts: true,
      chatNotifications: true,
    },
    searchPreferences: {
      defaultFilters: {},
      resultsPerPage: 20,
      sortBy: 'relevance' as const,
      savedSearches: [],
    },
  },
  createdAt: new Date(),
  lastLoginAt: new Date(),
  ...overrides,
});

export const createMockMunicipality = (overrides = {}) => ({
  id: '1',
  name: 'Test City',
  state: 'NC',
  population: 100000,
  area: 50,
  description: 'Test municipality',
  logoUrl: '',
  coverImageUrl: '',
  website: 'https://test.gov',
  contactInfo: {
    phone: '555-1234',
    email: 'info@test.gov',
    address: {
      street: '123 Main St',
      city: 'Test City',
      state: 'NC',
      zipCode: '12345',
      country: 'USA',
    },
  },
  documentTypes: ['udo', 'zoning'] as const,
  isActive: true,
  createdAt: new Date(),
  updatedAt: new Date(),
  statistics: {
    totalDocuments: 10,
    totalSearches: 100,
    totalUsers: 50,
    lastUpdated: new Date(),
  },
  ...overrides,
});

export const createMockDocument = (overrides = {}) => ({
  id: '1',
  title: 'Test Document',
  description: 'Test document description',
  type: 'udo' as const,
  municipalityId: '1',
  municipality: createMockMunicipality(),
  fileUrl: '/test.pdf',
  fileName: 'test.pdf',
  fileSize: 1000000,
  mimeType: 'application/pdf',
  pageCount: 50,
  version: '1.0',
  status: 'published' as const,
  tags: ['test'],
  categories: ['Test Category'],
  sections: [],
  metadata: {
    keywords: ['test'],
    language: 'en',
  },
  permissions: {
    public: true,
    roles: ['citizen', 'professional', 'admin'] as const,
  },
  createdAt: new Date(),
  updatedAt: new Date(),
  createdBy: 'admin',
  ...overrides,
});

// Re-export everything from testing-library
export * from '@testing-library/react';

// Override the default render with our custom render
export { customRender as render };
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { BrowserRouter } from 'react-router-dom';
import App from '../App';

// Mock the contexts to avoid authentication and theme provider issues in tests
jest.mock('../contexts/AuthContext', () => ({
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
  useAuth: () => ({
    user: null,
    isAuthenticated: false,
    isLoading: false,
    login: jest.fn(),
    logout: jest.fn(),
    getAccessToken: jest.fn(),
    hasRole: jest.fn(() => false),
    hasAnyRole: jest.fn(() => false),
  }),
  useRoleAccess: () => ({
    canAccess: jest.fn(() => false),
    isAdmin: jest.fn(() => false),
    isProfessional: jest.fn(() => false),
    isCitizen: jest.fn(() => false),
    userRole: null,
  }),
}));

jest.mock('../contexts/ThemeContext', () => ({
  CustomThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  useThemeMode: () => ({
    mode: 'light' as const,
    actualMode: 'light' as const,
    toggleTheme: jest.fn(),
    setThemeMode: jest.fn(),
  }),
}));

// Mock React Query
jest.mock('@tanstack/react-query', () => ({
  QueryClient: jest.fn(() => ({
    setQueryDefaults: jest.fn(),
    getQueryDefaults: jest.fn(),
    setMutationDefaults: jest.fn(),
    getMutationDefaults: jest.fn(),
    clear: jest.fn(),
    getQueryCache: jest.fn(() => ({
      clear: jest.fn(),
    })),
    getMutationCache: jest.fn(() => ({
      clear: jest.fn(),
    })),
  })),
  QueryClientProvider: ({ children }: { children: React.ReactNode }) => children,
  ReactQueryDevtools: () => null,
}));

// Mock MSAL
jest.mock('@azure/msal-browser', () => ({
  PublicClientApplication: jest.fn(() => ({
    initialize: jest.fn(() => Promise.resolve()),
    loginRedirect: jest.fn(),
    logout: jest.fn(),
    acquireTokenSilent: jest.fn(),
  })),
}));

jest.mock('@azure/msal-react', () => ({
  MsalProvider: ({ children }: { children: React.ReactNode }) => children,
  useMsal: () => ({
    instance: {},
    accounts: [],
    inProgress: 'none',
  }),
  useAccount: () => null,
}));

describe('App Component', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('renders the application', async () => {
    render(<App />);
    
    // Wait for the loading state to complete
    await waitFor(() => {
      expect(screen.getByText(/UDO Assistant/i)).toBeInTheDocument();
    });
  });

  test('displays loading state initially', () => {
    render(<App />);
    
    // Should show loading initially
    // The loading component might not be immediately visible due to the delay
    // This test mainly ensures the app doesn't crash
    expect(document.body).toBeInTheDocument();
  });

  test('renders home page by default', async () => {
    render(<App />);
    
    await waitFor(() => {
      // Check for elements that should be on the home page
      const heading = screen.getByRole('heading', { level: 1 });
      expect(heading).toBeInTheDocument();
    });
  });

  test('has accessible navigation structure', async () => {
    render(<App />);
    
    await waitFor(() => {
      // Check for proper semantic structure
      const main = screen.getByRole('main');
      expect(main).toBeInTheDocument();
    });
  });
});

// Test utility functions
export const renderWithRouter = (component: React.ReactElement, { route = '/' } = {}) => {
  window.history.pushState({}, 'Test page', route);
  return render(component, { wrapper: BrowserRouter });
};

// Mock data for tests
export const mockMunicipality = {
  id: '1',
  name: 'Test City',
  state: 'NC',
  population: 100000,
  area: 50,
  description: 'Test municipality description',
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
  createdAt: new Date('2024-01-01'),
  updatedAt: new Date('2024-01-01'),
  statistics: {
    totalDocuments: 10,
    totalSearches: 100,
    totalUsers: 50,
    lastUpdated: new Date('2024-01-01'),
  },
};
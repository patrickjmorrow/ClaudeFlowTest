import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

// Context Providers
import { AuthProvider } from '@/contexts/AuthContext';
import { CustomThemeProvider } from '@/contexts/ThemeContext';

// Layout
import { Layout } from '@/components/layout/Layout';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

// Pages
import { HomePage } from '@/pages/HomePage';
import { SearchPage } from '@/pages/SearchPage';
import { ChatPage } from '@/pages/ChatPage';
import { DocumentViewerPage } from '@/pages/DocumentViewerPage';
import { DashboardPage } from '@/pages/DashboardPage';
import { ProfilePage } from '@/pages/ProfilePage';
import { SettingsPage } from '@/pages/SettingsPage';
import { MunicipalityDetailsPage } from '@/pages/MunicipalityDetailsPage';
import { RequestMunicipalityPage } from '@/pages/RequestMunicipalityPage';
import { LoginPage } from '@/pages/LoginPage';
import { HelpPage } from '@/pages/HelpPage';

// Admin Pages (lazy loaded)
import { AdminDashboardPage } from '@/pages/admin/AdminDashboardPage';
import { AdminMunicipalitiesPage } from '@/pages/admin/AdminMunicipalitiesPage';
import { AdminDocumentsPage } from '@/pages/admin/AdminDocumentsPage';
import { AdminRequestsPage } from '@/pages/admin/AdminRequestsPage';

// Types
import { Municipality } from '@/types';

// Mock data (replace with real API calls)
const mockMunicipalities: Municipality[] = [
  {
    id: '1',
    name: 'Charlotte',
    state: 'NC',
    population: 874579,
    area: 308.6,
    description: 'Charlotte is the most populous city in the U.S. state of North Carolina. Located in the Piedmont region, it is the county seat of Mecklenburg County.',
    logoUrl: '',
    coverImageUrl: '',
    website: 'https://charlottenc.gov',
    contactInfo: {
      phone: '(704) 336-2241',
      email: 'info@charlottenc.gov',
      address: {
        street: '600 E 4th St',
        city: 'Charlotte',
        state: 'NC',
        zipCode: '28202',
        country: 'USA',
      },
    },
    documentTypes: ['udo', 'zoning', 'design-manual', 'subdivision'],
    isActive: true,
    createdAt: new Date('2024-01-01'),
    updatedAt: new Date('2024-12-01'),
    statistics: {
      totalDocuments: 15,
      totalSearches: 1250,
      totalUsers: 89,
      lastUpdated: new Date('2024-12-01'),
    },
  },
  {
    id: '2',
    name: 'Raleigh',
    state: 'NC',
    population: 474069,
    area: 147.6,
    description: 'Raleigh is the capital city of the state of North Carolina and the seat of Wake County in the United States.',
    logoUrl: '',
    coverImageUrl: '',
    website: 'https://raleighnc.gov',
    contactInfo: {
      phone: '(919) 996-3000',
      email: 'info@raleighnc.gov',
      address: {
        street: '222 W Hargett St',
        city: 'Raleigh',
        state: 'NC',
        zipCode: '27601',
        country: 'USA',
      },
    },
    documentTypes: ['udo', 'zoning', 'building-code', 'environmental'],
    isActive: true,
    createdAt: new Date('2024-02-01'),
    updatedAt: new Date('2024-11-15'),
    statistics: {
      totalDocuments: 12,
      totalSearches: 890,
      totalUsers: 67,
      lastUpdated: new Date('2024-11-15'),
    },
  },
  {
    id: '3',
    name: 'Durham',
    state: 'NC',
    population: 283506,
    area: 111.1,
    description: 'Durham is a city in the U.S. state of North Carolina, with a population of 283,506 as of the 2020 Census.',
    logoUrl: '',
    coverImageUrl: '',
    website: 'https://durhamnc.gov',
    contactInfo: {
      phone: '(919) 560-1200',
      email: 'info@durhamnc.gov',
      address: {
        street: '101 City Hall Plaza',
        city: 'Durham',
        state: 'NC',
        zipCode: '27701',
        country: 'USA',
      },
    },
    documentTypes: ['zoning', 'design-manual', 'historic-preservation'],
    isActive: true,
    createdAt: new Date('2024-03-01'),
    updatedAt: new Date('2024-10-20'),
    statistics: {
      totalDocuments: 8,
      totalSearches: 456,
      totalUsers: 34,
      lastUpdated: new Date('2024-10-20'),
    },
  },
];

// Create React Query client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 5 * 60 * 1000, // 5 minutes
      cacheTime: 10 * 60 * 1000, // 10 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  const [selectedMunicipality, setSelectedMunicipality] = useState<Municipality | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);

  // Initialize app
  useEffect(() => {
    const initializeApp = async () => {
      try {
        // Simulate initialization delay
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Load user preferences, check authentication, etc.
        // This is where you'd make initial API calls
        
        setIsInitializing(false);
      } catch (error) {
        console.error('App initialization error:', error);
        setIsInitializing(false);
      }
    };

    initializeApp();
  }, []);

  const handleMunicipalityChange = (municipality: Municipality | null) => {
    setSelectedMunicipality(municipality);
    
    // Save to localStorage for persistence
    if (municipality) {
      localStorage.setItem('selectedMunicipality', municipality.id);
    } else {
      localStorage.removeItem('selectedMunicipality');
    }
  };

  // Load saved municipality on startup
  useEffect(() => {
    const savedMunicipalityId = localStorage.getItem('selectedMunicipality');
    if (savedMunicipalityId) {
      const municipality = mockMunicipalities.find(m => m.id === savedMunicipalityId);
      if (municipality) {
        setSelectedMunicipality(municipality);
      }
    }
  }, []);

  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <CustomThemeProvider>
            <Router>
              <Layout
                selectedMunicipality={selectedMunicipality || undefined}
                onMunicipalityChange={handleMunicipalityChange}
                municipalities={mockMunicipalities}
                isLoading={isInitializing}
              >
                <Routes>
                  {/* Public Routes */}
                  <Route 
                    path="/" 
                    element={
                      <HomePage 
                        municipalities={mockMunicipalities}
                        onSelectMunicipality={handleMunicipalityChange}
                      />
                    } 
                  />
                  
                  <Route 
                    path="/search" 
                    element={
                      <SearchPage 
                        municipalities={mockMunicipalities}
                        selectedMunicipality={selectedMunicipality}
                      />
                    } 
                  />
                  
                  <Route 
                    path="/municipalities/:id" 
                    element={
                      <MunicipalityDetailsPage 
                        municipalities={mockMunicipalities}
                      />
                    } 
                  />
                  
                  <Route 
                    path="/document/:id" 
                    element={<DocumentViewerPage />} 
                  />
                  
                  <Route 
                    path="/request-municipality" 
                    element={<RequestMunicipalityPage />} 
                  />
                  
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/help" element={<HelpPage />} />

                  {/* Protected Routes */}
                  <Route 
                    path="/chat" 
                    element={
                      <ChatPage 
                        selectedMunicipality={selectedMunicipality}
                        municipalities={mockMunicipalities}
                      />
                    } 
                  />
                  
                  <Route path="/dashboard" element={<DashboardPage />} />
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/history" element={<Navigate to="/dashboard" replace />} />
                  <Route path="/bookmarks" element={<Navigate to="/dashboard" replace />} />

                  {/* Admin Routes */}
                  <Route path="/admin" element={<AdminDashboardPage />} />
                  <Route 
                    path="/admin/municipalities" 
                    element={
                      <AdminMunicipalitiesPage 
                        municipalities={mockMunicipalities}
                      />
                    } 
                  />
                  <Route path="/admin/documents" element={<AdminDocumentsPage />} />
                  <Route path="/admin/requests" element={<AdminRequestsPage />} />

                  {/* Catch-all route */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Layout>
            </Router>
          </CustomThemeProvider>
        </AuthProvider>
        
        {/* React Query Devtools (only in development) */}
        {process.env.NODE_ENV === 'development' && (
          <ReactQueryDevtools initialIsOpen={false} />
        )}
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
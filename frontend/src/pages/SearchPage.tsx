import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Container, Alert } from '@mui/material';
import { SearchInterface } from '@/components/search/SearchInterface';
import { Municipality, SearchQuery, SearchResponse } from '@/types';

interface SearchPageProps {
  municipalities: Municipality[];
  selectedMunicipality: Municipality | null;
}

export const SearchPage: React.FC<SearchPageProps> = ({
  municipalities,
  selectedMunicipality,
}) => {
  const [searchParams] = useSearchParams();
  const [searchResults, setSearchResults] = useState<SearchResponse | undefined>();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Get initial search parameters from URL
  const initialQuery = searchParams.get('q') || '';
  const municipalityId = searchParams.get('municipality') || selectedMunicipality?.id;

  const initialFilters = {
    ...(municipalityId && { municipalityIds: [municipalityId] }),
  };

  useEffect(() => {
    // If there's an initial query, perform search immediately
    if (initialQuery) {
      handleSearch({
        query: initialQuery,
        filters: initialFilters,
        sortBy: 'relevance',
        page: 1,
        pageSize: 20,
      });
    }
  }, [initialQuery]);

  const handleSearch = async (query: SearchQuery) => {
    setIsLoading(true);
    setError(null);

    try {
      // Mock API call - replace with real API
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Mock search results
      const mockResults: SearchResponse = {
        results: [
          {
            document: {
              id: '1',
              title: 'Charlotte Unified Development Ordinance',
              description: 'The comprehensive zoning and development regulations for the City of Charlotte, North Carolina.',
              type: 'udo',
              municipalityId: '1',
              municipality: municipalities.find(m => m.id === '1')!,
              fileUrl: '/documents/charlotte-udo.pdf',
              fileName: 'charlotte-udo.pdf',
              fileSize: 2457600,
              mimeType: 'application/pdf',
              pageCount: 156,
              version: '2024.1',
              status: 'published',
              tags: ['zoning', 'development', 'parking', 'setbacks'],
              categories: ['Zoning', 'Development Standards'],
              sections: [],
              metadata: {
                keywords: ['zoning', 'development', 'ordinance'],
                language: 'en',
                adoptionDate: new Date('2024-01-15'),
              },
              permissions: {
                public: true,
                roles: ['citizen', 'professional', 'admin'],
              },
              createdAt: new Date('2024-01-15'),
              updatedAt: new Date('2024-11-01'),
              createdBy: 'admin',
            },
            highlights: [
              {
                field: 'content',
                fragments: [
                  'Parking requirements for residential developments shall be determined based on the number of dwelling units and the applicable zoning district regulations.'
                ],
                pageNumbers: [23, 24],
              },
            ],
            score: 0.95,
          },
          {
            document: {
              id: '2',
              title: 'Raleigh Zoning Ordinance',
              description: 'Zoning regulations for the City of Raleigh, North Carolina.',
              type: 'zoning',
              municipalityId: '2',
              municipality: municipalities.find(m => m.id === '2')!,
              fileUrl: '/documents/raleigh-zoning.pdf',
              fileName: 'raleigh-zoning.pdf',
              fileSize: 1843200,
              mimeType: 'application/pdf',
              pageCount: 89,
              version: '2024.2',
              status: 'published',
              tags: ['zoning', 'residential', 'commercial'],
              categories: ['Zoning'],
              sections: [],
              metadata: {
                keywords: ['zoning', 'residential', 'commercial'],
                language: 'en',
                adoptionDate: new Date('2024-03-01'),
              },
              permissions: {
                public: true,
                roles: ['citizen', 'professional', 'admin'],
              },
              createdAt: new Date('2024-03-01'),
              updatedAt: new Date('2024-10-15'),
              createdBy: 'admin',
            },
            highlights: [
              {
                field: 'content',
                fragments: [
                  'Residential zoning districts are established to provide for various types of housing while maintaining neighborhood character.'
                ],
                pageNumbers: [12],
              },
            ],
            score: 0.78,
          },
        ],
        total: query.query ? 2 : 0,
        page: query.page,
        pageSize: query.pageSize,
        facets: {
          municipalities: [
            { value: 'Charlotte, NC', count: 1, selected: false },
            { value: 'Raleigh, NC', count: 1, selected: false },
          ],
          documentTypes: [
            { value: 'udo', count: 1, selected: false },
            { value: 'zoning', count: 1, selected: false },
          ],
          categories: [
            { value: 'Zoning', count: 2, selected: false },
            { value: 'Development Standards', count: 1, selected: false },
          ],
          tags: [
            { value: 'zoning', count: 2, selected: false },
            { value: 'development', count: 1, selected: false },
            { value: 'residential', count: 1, selected: false },
          ],
          years: [
            { value: '2024', count: 2, selected: false },
          ],
        },
        processingTime: 245,
      };

      setSearchResults(mockResults);
    } catch (err) {
      setError('Failed to perform search. Please try again.');
      console.error('Search error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSaveSearch = async (name: string, query: SearchQuery) => {
    try {
      // Mock save search API call
      console.log('Saving search:', { name, query });
      // You would typically make an API call here
    } catch (err) {
      console.error('Failed to save search:', err);
    }
  };

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}
      
      <SearchInterface
        municipalities={municipalities}
        onSearch={handleSearch}
        onSaveSearch={handleSaveSearch}
        searchResults={searchResults}
        isLoading={isLoading}
        initialQuery={initialQuery}
        initialFilters={initialFilters}
      />
    </Container>
  );
};
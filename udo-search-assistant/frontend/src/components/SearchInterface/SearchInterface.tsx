import React, { useState, useRef, useCallback } from 'react';
import { MagnifyingGlassIcon, AdjustmentsHorizontalIcon, ClockIcon } from '@heroicons/react/24/outline';
import { useQuery, useMutation, useQueryClient } from 'react-query';
import clsx from 'clsx';
import { searchService } from '@/services/searchService';
import { SearchQuery, SearchResponse, Municipality, SearchFilters } from '@/types';
import { useDebounce } from '@/hooks/useDebounce';
import SearchFiltersPanel from './SearchFiltersPanel';
import SearchResults from './SearchResults';
import SearchSuggestions from './SearchSuggestions';
import SearchHistory from './SearchHistory';
import Button from '@/components/ui/Button';
import LoadingSpinner from '@/components/ui/LoadingSpinner';

interface SearchInterfaceProps {
  selectedMunicipality?: Municipality | null;
  className?: string;
}

export default function SearchInterface({
  selectedMunicipality,
  className,
}: SearchInterfaceProps) {
  const [query, setQuery] = useState('');
  const [isFiltersOpen, setIsFiltersOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [filters, setFilters] = useState<SearchFilters>({
    documentTypes: [],
    sections: [],
    dateRange: undefined,
    tags: [],
    entities: [],
  });

  const searchInputRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const debouncedQuery = useDebounce(query.trim(), 300);

  // Search suggestions
  const { data: suggestions = [] } = useQuery(
    ['search-suggestions', debouncedQuery, selectedMunicipality?.id],
    () => searchService.getSuggestions(debouncedQuery, selectedMunicipality?.id),
    {
      enabled: debouncedQuery.length >= 2 && showSuggestions,
      staleTime: 5 * 60 * 1000,
    }
  );

  // Main search
  const searchQuery: SearchQuery = {
    query: debouncedQuery,
    municipalityId: selectedMunicipality?.id,
    filters,
    pagination: {
      page: currentPage,
      limit: 20,
    },
    sortBy: 'relevance',
    sortOrder: 'desc',
  };

  const {
    data: searchResults,
    isLoading: isSearching,
    error: searchError,
  } = useQuery(
    ['search', searchQuery],
    () => searchService.search(searchQuery),
    {
      enabled: debouncedQuery.length >= 2 && !!selectedMunicipality,
      keepPreviousData: true,
      staleTime: 2 * 60 * 1000,
    }
  );

  // Search history
  const { data: searchHistory = [] } = useQuery(
    ['search-history'],
    () => searchService.getSearchHistory(10),
    {
      staleTime: 5 * 60 * 1000,
    }
  );

  // Save search to history
  const saveToHistoryMutation = useMutation(searchService.saveToHistory, {
    onSuccess: () => {
      queryClient.invalidateQueries(['search-history']);
    },
  });

  const handleSearch = useCallback(
    (searchQuery: string) => {
      if (!searchQuery.trim() || !selectedMunicipality) return;

      setQuery(searchQuery);
      setCurrentPage(1);
      setShowSuggestions(false);

      // Save to search history
      saveToHistoryMutation.mutate({
        query: searchQuery,
        municipalityId: selectedMunicipality.id,
        municipalityName: selectedMunicipality.name,
        filters,
        resultCount: 0, // Will be updated after results are fetched
      });
    },
    [selectedMunicipality, filters, saveToHistoryMutation]
  );

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setQuery(newQuery);
    setShowSuggestions(newQuery.length >= 2);
    setCurrentPage(1);
  };

  const handleSuggestionSelect = (suggestion: string) => {
    setQuery(suggestion);
    setShowSuggestions(false);
    handleSearch(suggestion);
  };

  const handleHistorySelect = (historyItem: any) => {
    setQuery(historyItem.query);
    setFilters(historyItem.filters);
    setIsHistoryOpen(false);
    handleSearch(historyItem.query);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleSearch(query);
    } else if (e.key === 'Escape') {
      setShowSuggestions(false);
    }
  };

  const handleFiltersChange = (newFilters: SearchFilters) => {
    setFilters(newFilters);
    setCurrentPage(1);
    if (query.trim()) {
      handleSearch(query);
    }
  };

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  const clearSearch = () => {
    setQuery('');
    setShowSuggestions(false);
    setCurrentPage(1);
    searchInputRef.current?.focus();
  };

  const hasActiveFilters = 
    filters.documentTypes.length > 0 ||
    filters.sections.length > 0 ||
    filters.tags.length > 0 ||
    filters.entities.length > 0 ||
    !!filters.dateRange;

  return (
    <div className={clsx('flex flex-col space-y-6', className)}>
      {/* Search Input */}
      <div className="relative">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
            <MagnifyingGlassIcon className="h-5 w-5 text-gray-400" />
          </div>
          
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={handleQueryChange}
            onKeyDown={handleKeyDown}
            onFocus={() => setShowSuggestions(query.length >= 2)}
            className={clsx(
              'block w-full pl-12 pr-32 py-4 text-lg border border-gray-300 rounded-xl',
              'shadow-lg focus:border-primary-500 focus:ring-1 focus:ring-primary-500',
              'placeholder:text-gray-400 transition-all',
              !selectedMunicipality && 'cursor-not-allowed bg-gray-50'
            )}
            placeholder={
              selectedMunicipality
                ? `Search ${selectedMunicipality.name} UDO...`
                : 'Please select a municipality first'
            }
            disabled={!selectedMunicipality}
          />

          <div className="absolute inset-y-0 right-0 pr-4 flex items-center space-x-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsHistoryOpen(!isHistoryOpen)}
              className="text-gray-500 hover:text-gray-700"
              title="Search History"
            >
              <ClockIcon className="h-5 w-5" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => setIsFiltersOpen(!isFiltersOpen)}
              className={clsx(
                'text-gray-500 hover:text-gray-700',
                hasActiveFilters && 'text-primary-600 bg-primary-50'
              )}
              title="Search Filters"
            >
              <AdjustmentsHorizontalIcon className="h-5 w-5" />
              {hasActiveFilters && (
                <span className="ml-1 text-xs bg-primary-600 text-white rounded-full px-1.5 py-0.5">
                  {[
                    ...filters.documentTypes,
                    ...filters.sections,
                    ...filters.tags,
                    ...filters.entities,
                    ...(filters.dateRange ? ['date'] : [])
                  ].length}
                </span>
              )}
            </Button>

            {query && (
              <Button
                variant="ghost"
                size="sm"
                onClick={clearSearch}
                className="text-gray-500 hover:text-gray-700"
              >
                Clear
              </Button>
            )}
          </div>
        </div>

        {/* Search Suggestions */}
        {showSuggestions && suggestions.length > 0 && (
          <SearchSuggestions
            suggestions={suggestions}
            onSelect={handleSuggestionSelect}
            onClose={() => setShowSuggestions(false)}
          />
        )}

        {/* Search History */}
        {isHistoryOpen && (
          <SearchHistory
            history={searchHistory}
            onSelect={handleHistorySelect}
            onClose={() => setIsHistoryOpen(false)}
          />
        )}
      </div>

      {/* Search Filters Panel */}
      {isFiltersOpen && (
        <SearchFiltersPanel
          filters={filters}
          onFiltersChange={handleFiltersChange}
          municipalityId={selectedMunicipality?.id}
          onClose={() => setIsFiltersOpen(false)}
        />
      )}

      {/* Search Status */}
      {!selectedMunicipality && (
        <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-300">
          <MagnifyingGlassIcon className="mx-auto h-12 w-12 text-gray-400" />
          <h3 className="mt-4 text-lg font-medium text-gray-900">Start Searching</h3>
          <p className="mt-2 text-gray-500">
            Select a municipality above to begin searching their UDO documents
          </p>
        </div>
      )}

      {selectedMunicipality && !selectedMunicipality.searchEnabled && (
        <div className="text-center py-12 bg-yellow-50 rounded-lg border-2 border-dashed border-yellow-300">
          <MagnifyingGlassIcon className="mx-auto h-12 w-12 text-yellow-400" />
          <h3 className="mt-4 text-lg font-medium text-gray-900">Search Not Available</h3>
          <p className="mt-2 text-gray-600">
            Search is not yet available for {selectedMunicipality.name}. 
            The UDO document is still being processed.
          </p>
        </div>
      )}

      {/* Loading State */}
      {isSearching && (
        <div className="flex items-center justify-center py-12">
          <LoadingSpinner size="lg" />
          <span className="ml-3 text-lg text-gray-600">Searching...</span>
        </div>
      )}

      {/* Search Error */}
      {searchError && (
        <div className="text-center py-12 bg-red-50 rounded-lg border-2 border-dashed border-red-300">
          <MagnifyingGlassIcon className="mx-auto h-12 w-12 text-red-400" />
          <h3 className="mt-4 text-lg font-medium text-gray-900">Search Error</h3>
          <p className="mt-2 text-red-600">
            {(searchError as any)?.message || 'An error occurred while searching'}
          </p>
          <Button
            variant="outline"
            onClick={() => handleSearch(query)}
            className="mt-4"
          >
            Try Again
          </Button>
        </div>
      )}

      {/* Search Results */}
      {searchResults && !isSearching && (
        <SearchResults
          results={searchResults}
          currentPage={currentPage}
          onPageChange={handlePageChange}
          municipality={selectedMunicipality}
          query={query}
        />
      )}
    </div>
  );
}
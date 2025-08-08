import React, { useState, useEffect, useCallback } from 'react';
import {
  Box,
  Paper,
  TextField,
  InputAdornment,
  Button,
  Grid,
  Typography,
  Divider,
  Chip,
  Stack,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Checkbox,
  FormControlLabel,
  FormGroup,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
  Tooltip,
  Badge,
} from '@mui/material';
import {
  Search as SearchIcon,
  FilterList as FilterIcon,
  Clear as ClearIcon,
  ExpandMore as ExpandMoreIcon,
  Tune as TuneIcon,
  BookmarkAdd as SaveIcon,
  History as HistoryIcon,
} from '@mui/icons-material';
import { SearchQuery, SearchFilters, Municipality, DocumentType, SearchSortBy } from '@/types';
import { SearchResults } from './SearchResults';
import { SavedSearches } from './SavedSearches';
import { useDebounce } from '@/hooks/useDebounce';

interface SearchInterfaceProps {
  municipalities: Municipality[];
  onSearch: (query: SearchQuery) => void;
  onSaveSearch?: (name: string, query: SearchQuery) => void;
  searchResults?: any;
  isLoading?: boolean;
  initialQuery?: string;
  initialFilters?: SearchFilters;
}

const documentTypeOptions: { value: DocumentType; label: string }[] = [
  { value: 'udo', label: 'Unified Development Ordinance' },
  { value: 'zoning', label: 'Zoning Ordinance' },
  { value: 'design-manual', label: 'Design Manual' },
  { value: 'subdivision', label: 'Subdivision Ordinance' },
  { value: 'building-code', label: 'Building Code' },
  { value: 'environmental', label: 'Environmental Standards' },
  { value: 'transportation', label: 'Transportation Standards' },
  { value: 'utilities', label: 'Utilities Standards' },
  { value: 'historic-preservation', label: 'Historic Preservation' },
  { value: 'other', label: 'Other Documents' },
];

const sortByOptions: { value: SearchSortBy; label: string }[] = [
  { value: 'relevance', label: 'Relevance' },
  { value: 'date-desc', label: 'Newest First' },
  { value: 'date-asc', label: 'Oldest First' },
  { value: 'title-asc', label: 'Title A-Z' },
  { value: 'title-desc', label: 'Title Z-A' },
  { value: 'size-desc', label: 'Largest Files' },
  { value: 'size-asc', label: 'Smallest Files' },
];

export const SearchInterface: React.FC<SearchInterfaceProps> = ({
  municipalities,
  onSearch,
  onSaveSearch,
  searchResults,
  isLoading = false,
  initialQuery = '',
  initialFilters = {},
}) => {
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<SearchFilters>(initialFilters);
  const [sortBy, setSortBy] = useState<SearchSortBy>('relevance');
  const [pageSize, setPageSize] = useState(20);
  const [showFilters, setShowFilters] = useState(false);
  const [showSavedSearches, setShowSavedSearches] = useState(false);
  const [searchHistory, setSearchHistory] = useState<string[]>([]);

  const debouncedQuery = useDebounce(query, 300);

  // Load search history from localStorage
  useEffect(() => {
    const history = localStorage.getItem('searchHistory');
    if (history) {
      setSearchHistory(JSON.parse(history));
    }
  }, []);

  // Save search to history
  const saveToHistory = useCallback((searchQuery: string) => {
    if (!searchQuery.trim()) return;
    
    setSearchHistory(prev => {
      const updated = [searchQuery, ...prev.filter(q => q !== searchQuery)].slice(0, 10);
      localStorage.setItem('searchHistory', JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Perform search
  const performSearch = useCallback((searchQuery: string = debouncedQuery) => {
    if (!searchQuery.trim() && Object.keys(filters).length === 0) return;

    const searchParams: SearchQuery = {
      query: searchQuery,
      filters,
      sortBy,
      page: 1,
      pageSize,
    };

    onSearch(searchParams);
    if (searchQuery.trim()) {
      saveToHistory(searchQuery);
    }
  }, [debouncedQuery, filters, sortBy, pageSize, onSearch, saveToHistory]);

  // Auto-search when debounced query changes
  useEffect(() => {
    performSearch();
  }, [debouncedQuery, filters, sortBy]);

  const handleFilterChange = (key: keyof SearchFilters, value: any) => {
    setFilters(prev => ({
      ...prev,
      [key]: value,
    }));
  };

  const handleClearFilters = () => {
    setFilters({});
    setQuery('');
    setSortBy('relevance');
  };

  const handleSaveSearch = () => {
    if (!query.trim()) return;
    
    const name = `Search: ${query.slice(0, 30)}${query.length > 30 ? '...' : ''}`;
    onSaveSearch?.(name, {
      query,
      filters,
      sortBy,
      page: 1,
      pageSize,
    });
  };

  const handleHistoryClick = (historicalQuery: string) => {
    setQuery(historicalQuery);
    performSearch(historicalQuery);
  };

  const activeFilterCount = Object.values(filters).filter(value => {
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === 'object' && value !== null) return Object.keys(value).length > 0;
    return value !== undefined && value !== null && value !== '';
  }).length;

  return (
    <Box>
      {/* Search Header */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h4" component="h1" gutterBottom sx={{ fontWeight: 600 }}>
          Search Documents
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
          Find municipal development ordinances, zoning codes, and design standards
        </Typography>

        {/* Main Search Bar */}
        <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
          <TextField
            fullWidth
            placeholder="Search for ordinances, zoning codes, design standards..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && performSearch(query)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
              endAdornment: query && (
                <InputAdornment position="end">
                  <IconButton
                    size="small"
                    onClick={() => setQuery('')}
                    aria-label="clear search"
                  >
                    <ClearIcon />
                  </IconButton>
                </InputAdornment>
              ),
            }}
          />
          <Button
            variant="contained"
            onClick={() => performSearch(query)}
            sx={{ minWidth: 120 }}
            disabled={!query.trim() && activeFilterCount === 0}
          >
            Search
          </Button>
        </Box>

        {/* Quick Actions */}
        <Stack direction="row" spacing={2} alignItems="center" flexWrap="wrap">
          <Button
            variant="outlined"
            startIcon={<Badge badgeContent={activeFilterCount} color="primary"><FilterIcon /></Badge>}
            onClick={() => setShowFilters(!showFilters)}
            size="small"
          >
            Filters
          </Button>

          <Button
            variant="text"
            startIcon={<SaveIcon />}
            onClick={handleSaveSearch}
            size="small"
            disabled={!query.trim()}
          >
            Save Search
          </Button>

          <Button
            variant="text"
            startIcon={<HistoryIcon />}
            onClick={() => setShowSavedSearches(!showSavedSearches)}
            size="small"
          >
            History & Saved
          </Button>

          {(query || activeFilterCount > 0) && (
            <Button
              variant="text"
              startIcon={<ClearIcon />}
              onClick={handleClearFilters}
              size="small"
              color="secondary"
            >
              Clear All
            </Button>
          )}

          <Box sx={{ flexGrow: 1 }} />

          <FormControl size="small" sx={{ minWidth: 120 }}>
            <InputLabel>Sort by</InputLabel>
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SearchSortBy)}
              label="Sort by"
            >
              {sortByOptions.map((option) => (
                <MenuItem key={option.value} value={option.value}>
                  {option.label}
                </MenuItem>
              ))}
            </Select>
          </FormControl>
        </Stack>
      </Paper>

      {/* Advanced Filters Panel */}
      {showFilters && (
        <Paper sx={{ p: 3, mb: 3 }}>
          <Typography variant="h6" gutterBottom>
            Advanced Filters
          </Typography>

          <Grid container spacing={3}>
            {/* Municipality Filter */}
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Municipalities</InputLabel>
                <Select
                  multiple
                  value={filters.municipalityIds || []}
                  onChange={(e) => handleFilterChange('municipalityIds', e.target.value)}
                  label="Municipalities"
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {(selected as string[]).map((value) => {
                        const municipality = municipalities.find(m => m.id === value);
                        return (
                          <Chip
                            key={value}
                            label={municipality ? `${municipality.name}, ${municipality.state}` : value}
                            size="small"
                          />
                        );
                      })}
                    </Box>
                  )}
                >
                  {municipalities.map((municipality) => (
                    <MenuItem key={municipality.id} value={municipality.id}>
                      <Checkbox
                        checked={(filters.municipalityIds || []).includes(municipality.id)}
                      />
                      {municipality.name}, {municipality.state}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Document Types Filter */}
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>Document Types</InputLabel>
                <Select
                  multiple
                  value={filters.documentTypes || []}
                  onChange={(e) => handleFilterChange('documentTypes', e.target.value)}
                  label="Document Types"
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {(selected as DocumentType[]).map((value) => {
                        const option = documentTypeOptions.find(opt => opt.value === value);
                        return (
                          <Chip
                            key={value}
                            label={option?.label || value}
                            size="small"
                          />
                        );
                      })}
                    </Box>
                  )}
                >
                  {documentTypeOptions.map((option) => (
                    <MenuItem key={option.value} value={option.value}>
                      <Checkbox
                        checked={(filters.documentTypes || []).includes(option.value)}
                      />
                      {option.label}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* File Types Filter */}
            <Grid item xs={12} md={4}>
              <FormControl fullWidth>
                <InputLabel>File Types</InputLabel>
                <Select
                  multiple
                  value={filters.fileTypes || []}
                  onChange={(e) => handleFilterChange('fileTypes', e.target.value)}
                  label="File Types"
                  renderValue={(selected) => (
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                      {(selected as string[]).map((value) => (
                        <Chip key={value} label={value.toUpperCase()} size="small" />
                      ))}
                    </Box>
                  )}
                >
                  {['pdf', 'doc', 'docx', 'txt'].map((type) => (
                    <MenuItem key={type} value={type}>
                      <Checkbox
                        checked={(filters.fileTypes || []).includes(type)}
                      />
                      {type.toUpperCase()}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
          </Grid>

          {/* Advanced Search Tips */}
          <Accordion sx={{ mt: 3 }}>
            <AccordionSummary expandIcon={<ExpandMoreIcon />}>
              <Typography variant="subtitle2">Search Tips</Typography>
            </AccordionSummary>
            <AccordionDetails>
              <Box sx={{ '& ul': { pl: 2 } }}>
                <Typography variant="body2" component="div">
                  <ul>
                    <li>Use quotes for exact phrases: "parking requirements"</li>
                    <li>Use AND, OR to combine terms: zoning AND residential</li>
                    <li>Use wildcards: build* finds building, buildings, built</li>
                    <li>Exclude terms with minus: parking -commercial</li>
                    <li>Search specific sections: title:setback finds setback in titles</li>
                  </ul>
                </Typography>
              </Box>
            </AccordionDetails>
          </Accordion>
        </Paper>
      )}

      {/* Saved Searches and History */}
      {showSavedSearches && (
        <SavedSearches
          searchHistory={searchHistory}
          onHistoryClick={handleHistoryClick}
          onClearHistory={() => {
            setSearchHistory([]);
            localStorage.removeItem('searchHistory');
          }}
        />
      )}

      {/* Search Results */}
      <SearchResults
        results={searchResults}
        isLoading={isLoading}
        onPageChange={(page) => {
          const searchParams: SearchQuery = {
            query,
            filters,
            sortBy,
            page,
            pageSize,
          };
          onSearch(searchParams);
        }}
        onPageSizeChange={(size) => {
          setPageSize(size);
          const searchParams: SearchQuery = {
            query,
            filters,
            sortBy,
            page: 1,
            pageSize: size,
          };
          onSearch(searchParams);
        }}
      />
    </Box>
  );
};
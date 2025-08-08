import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Grid,
  TextField,
  InputAdornment,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Typography,
  Chip,
  Stack,
  Paper,
  ToggleButton,
  ToggleButtonGroup,
  Pagination,
  Fade,
  Collapse,
  Button,
  IconButton,
  Tooltip,
} from '@mui/material';
import {
  Search as SearchIcon,
  GridView as GridViewIcon,
  ViewList as ListViewIcon,
  FilterList as FilterIcon,
  Clear as ClearIcon,
  LocationOn as LocationIcon,
  People as PopulationIcon,
} from '@mui/icons-material';
import { Municipality } from '@/types';
import { MunicipalityCard } from './MunicipalityCard';
import { MunicipalityListItem } from './MunicipalityListItem';
import { LoadingState, MunicipalityCardSkeleton } from '@/components/common/LoadingSpinner';

interface MunicipalityGridProps {
  municipalities: Municipality[];
  onSelectMunicipality?: (municipality: Municipality) => void;
  onBookmarkMunicipality?: (municipality: Municipality, isBookmarked: boolean) => void;
  bookmarkedMunicipalities?: string[];
  isLoading?: boolean;
  title?: string;
  subtitle?: string;
  showSearch?: boolean;
  showFilters?: boolean;
  showPagination?: boolean;
  itemsPerPage?: number;
  defaultView?: 'grid' | 'list';
}

export const MunicipalityGrid: React.FC<MunicipalityGridProps> = ({
  municipalities = [],
  onSelectMunicipality,
  onBookmarkMunicipality,
  bookmarkedMunicipalities = [],
  isLoading = false,
  title = 'Municipalities',
  subtitle,
  showSearch = true,
  showFilters = true,
  showPagination = true,
  itemsPerPage = 12,
  defaultView = 'grid',
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [populationFilter, setPopulationFilter] = useState('');
  const [documentTypeFilter, setDocumentTypeFilter] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>(defaultView);
  const [showFiltersPanel, setShowFiltersPanel] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  // Get unique filter options
  const { states, populationRanges, documentTypes } = useMemo(() => {
    const states = [...new Set(municipalities.map(m => m.state))].sort();
    const documentTypes = [...new Set(municipalities.flatMap(m => m.documentTypes))].sort();
    const populationRanges = [
      { label: 'Under 10K', min: 0, max: 10000 },
      { label: '10K - 50K', min: 10000, max: 50000 },
      { label: '50K - 100K', min: 50000, max: 100000 },
      { label: '100K - 500K', min: 100000, max: 500000 },
      { label: '500K+', min: 500000, max: Infinity },
    ];

    return { states, populationRanges, documentTypes };
  }, [municipalities]);

  // Filter municipalities
  const filteredMunicipalities = useMemo(() => {
    let filtered = municipalities;

    // Search query filter
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(municipality =>
        municipality.name.toLowerCase().includes(query) ||
        municipality.state.toLowerCase().includes(query) ||
        municipality.description.toLowerCase().includes(query)
      );
    }

    // State filter
    if (stateFilter) {
      filtered = filtered.filter(municipality => municipality.state === stateFilter);
    }

    // Population filter
    if (populationFilter) {
      const range = populationRanges.find(r => r.label === populationFilter);
      if (range) {
        filtered = filtered.filter(
          municipality =>
            municipality.population >= range.min && municipality.population < range.max
        );
      }
    }

    // Document type filter
    if (documentTypeFilter) {
      filtered = filtered.filter(municipality =>
        municipality.documentTypes.includes(documentTypeFilter as any)
      );
    }

    return filtered;
  }, [municipalities, searchQuery, stateFilter, populationFilter, documentTypeFilter, populationRanges]);

  // Pagination
  const totalPages = Math.ceil(filteredMunicipalities.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedMunicipalities = showPagination
    ? filteredMunicipalities.slice(startIndex, startIndex + itemsPerPage)
    : filteredMunicipalities;

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, stateFilter, populationFilter, documentTypeFilter]);

  const handleClearFilters = () => {
    setSearchQuery('');
    setStateFilter('');
    setPopulationFilter('');
    setDocumentTypeFilter('');
    setCurrentPage(1);
  };

  const hasActiveFilters = searchQuery || stateFilter || populationFilter || documentTypeFilter;

  const renderSkeletons = () => {
    const skeletonCount = viewMode === 'grid' ? itemsPerPage : 5;
    return (
      <Grid container spacing={viewMode === 'grid' ? 3 : 2}>
        {Array.from({ length: skeletonCount }).map((_, index) => (
          <Grid
            item
            xs={12}
            sm={viewMode === 'grid' ? 6 : 12}
            md={viewMode === 'grid' ? 4 : 12}
            lg={viewMode === 'grid' ? 3 : 12}
            key={index}
          >
            <MunicipalityCardSkeleton />
          </Grid>
        ))}
      </Grid>
    );
  };

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h4" component="h1" gutterBottom sx={{ fontWeight: 600 }}>
          {title}
        </Typography>
        {subtitle && (
          <Typography variant="body1" color="text.secondary">
            {subtitle}
          </Typography>
        )}
      </Box>

      {/* Search and Controls */}
      <Paper sx={{ p: 2, mb: 3 }}>
        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={2}
          alignItems={{ xs: 'stretch', sm: 'center' }}
        >
          {/* Search Bar */}
          {showSearch && (
            <TextField
              placeholder="Search municipalities..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon />
                  </InputAdornment>
                ),
                endAdornment: searchQuery && (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      onClick={() => setSearchQuery('')}
                      aria-label="clear search"
                    >
                      <ClearIcon />
                    </IconButton>
                  </InputAdornment>
                ),
              }}
              sx={{ flex: 1 }}
            />
          )}

          {/* Controls */}
          <Stack direction="row" spacing={1} alignItems="center">
            {/* Filter Toggle */}
            {showFilters && (
              <Tooltip title="Toggle filters">
                <IconButton
                  onClick={() => setShowFiltersPanel(!showFiltersPanel)}
                  color={hasActiveFilters ? 'primary' : 'default'}
                >
                  <FilterIcon />
                </IconButton>
              </Tooltip>
            )}

            {/* View Mode Toggle */}
            <ToggleButtonGroup
              value={viewMode}
              exclusive
              onChange={(_, newView) => newView && setViewMode(newView)}
              size="small"
            >
              <ToggleButton value="grid" aria-label="grid view">
                <Tooltip title="Grid view">
                  <GridViewIcon />
                </Tooltip>
              </ToggleButton>
              <ToggleButton value="list" aria-label="list view">
                <Tooltip title="List view">
                  <ListViewIcon />
                </Tooltip>
              </ToggleButton>
            </ToggleButtonGroup>

            {/* Results Count */}
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 'max-content' }}>
              {filteredMunicipalities.length} of {municipalities.length}
            </Typography>
          </Stack>
        </Stack>

        {/* Expandable Filters */}
        {showFilters && (
          <Collapse in={showFiltersPanel}>
            <Box sx={{ mt: 2, pt: 2, borderTop: 1, borderColor: 'divider' }}>
              <Grid container spacing={2} alignItems="center">
                <Grid item xs={12} sm={6} md={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>State</InputLabel>
                    <Select
                      value={stateFilter}
                      onChange={(e) => setStateFilter(e.target.value)}
                      label="State"
                    >
                      <MenuItem value="">
                        <em>All States</em>
                      </MenuItem>
                      {states.map((state) => (
                        <MenuItem key={state} value={state}>
                          {state}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6} md={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Population</InputLabel>
                    <Select
                      value={populationFilter}
                      onChange={(e) => setPopulationFilter(e.target.value)}
                      label="Population"
                    >
                      <MenuItem value="">
                        <em>Any Size</em>
                      </MenuItem>
                      {populationRanges.map((range) => (
                        <MenuItem key={range.label} value={range.label}>
                          {range.label}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6} md={3}>
                  <FormControl fullWidth size="small">
                    <InputLabel>Document Type</InputLabel>
                    <Select
                      value={documentTypeFilter}
                      onChange={(e) => setDocumentTypeFilter(e.target.value)}
                      label="Document Type"
                    >
                      <MenuItem value="">
                        <em>All Types</em>
                      </MenuItem>
                      {documentTypes.map((type) => (
                        <MenuItem key={type} value={type}>
                          {type.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} sm={6} md={3}>
                  <Button
                    variant="outlined"
                    onClick={handleClearFilters}
                    disabled={!hasActiveFilters}
                    fullWidth
                    startIcon={<ClearIcon />}
                  >
                    Clear Filters
                  </Button>
                </Grid>
              </Grid>
            </Box>
          </Collapse>
        )}
      </Paper>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <Box sx={{ mb: 2 }}>
          <Stack direction="row" spacing={1} flexWrap="wrap">
            <Typography variant="body2" color="text.secondary" sx={{ mr: 1, my: 0.5 }}>
              Active filters:
            </Typography>
            {searchQuery && (
              <Chip
                label={`Search: "${searchQuery}"`}
                size="small"
                onDelete={() => setSearchQuery('')}
              />
            )}
            {stateFilter && (
              <Chip
                label={`State: ${stateFilter}`}
                size="small"
                onDelete={() => setStateFilter('')}
              />
            )}
            {populationFilter && (
              <Chip
                label={`Population: ${populationFilter}`}
                size="small"
                onDelete={() => setPopulationFilter('')}
              />
            )}
            {documentTypeFilter && (
              <Chip
                label={`Type: ${documentTypeFilter}`}
                size="small"
                onDelete={() => setDocumentTypeFilter('')}
              />
            )}
          </Stack>
        </Box>
      )}

      {/* Results */}
      <LoadingState isLoading={isLoading} fallback={renderSkeletons()}>
        {filteredMunicipalities.length === 0 ? (
          <Paper sx={{ p: 4, textAlign: 'center' }}>
            <LocationIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
            <Typography variant="h6" gutterBottom>
              No municipalities found
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {hasActiveFilters
                ? 'Try adjusting your search criteria or clearing filters.'
                : 'No municipalities are currently available.'}
            </Typography>
            {hasActiveFilters && (
              <Button variant="outlined" onClick={handleClearFilters}>
                Clear All Filters
              </Button>
            )}
          </Paper>
        ) : (
          <Fade in={!isLoading}>
            <Grid container spacing={viewMode === 'grid' ? 3 : 2}>
              {paginatedMunicipalities.map((municipality) => (
                <Grid
                  item
                  xs={12}
                  sm={viewMode === 'grid' ? 6 : 12}
                  md={viewMode === 'grid' ? 4 : 12}
                  lg={viewMode === 'grid' ? 3 : 12}
                  key={municipality.id}
                >
                  {viewMode === 'grid' ? (
                    <MunicipalityCard
                      municipality={municipality}
                      onSelect={onSelectMunicipality}
                      onBookmark={onBookmarkMunicipality}
                      isBookmarked={bookmarkedMunicipalities.includes(municipality.id)}
                    />
                  ) : (
                    <MunicipalityListItem
                      municipality={municipality}
                      onSelect={onSelectMunicipality}
                      onBookmark={onBookmarkMunicipality}
                      isBookmarked={bookmarkedMunicipalities.includes(municipality.id)}
                    />
                  )}
                </Grid>
              ))}
            </Grid>
          </Fade>
        )}
      </LoadingState>

      {/* Pagination */}
      {showPagination && totalPages > 1 && (
        <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
          <Pagination
            count={totalPages}
            page={currentPage}
            onChange={(_, page) => setCurrentPage(page)}
            color="primary"
            size="large"
            showFirstButton
            showLastButton
          />
        </Box>
      )}
    </Box>
  );
};
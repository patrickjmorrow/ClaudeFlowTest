import React, { useState } from 'react';
import {
  Box,
  Paper,
  Typography,
  Card,
  CardContent,
  Button,
  Chip,
  Stack,
  Pagination,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Divider,
  IconButton,
  Tooltip,
  Badge,
  Collapse,
  List,
  ListItem,
  ListItemText,
  ListItemIcon,
} from '@mui/material';
import {
  Description as DocumentIcon,
  Download as DownloadIcon,
  Visibility as ViewIcon,
  Bookmark as BookmarkIcon,
  BookmarkBorder as BookmarkBorderIcon,
  Share as ShareIcon,
  ExpandMore as ExpandMoreIcon,
  ExpandLess as ExpandLessIcon,
  Search as SearchIcon,
  LocationOn as LocationIcon,
  CalendarToday as CalendarIcon,
  FilePresent as FileIcon,
} from '@mui/icons-material';
import { SearchResponse, SearchResult, DocumentType } from '@/types';
import { LoadingState, DocumentCardSkeleton } from '@/components/common/LoadingSpinner';

interface SearchResultsProps {
  results?: SearchResponse;
  isLoading?: boolean;
  onPageChange?: (page: number) => void;
  onPageSizeChange?: (pageSize: number) => void;
  onDocumentView?: (documentId: string) => void;
  onDocumentDownload?: (documentId: string) => void;
  onDocumentBookmark?: (documentId: string, isBookmarked: boolean) => void;
  bookmarkedDocuments?: string[];
}

export const SearchResults: React.FC<SearchResultsProps> = ({
  results,
  isLoading = false,
  onPageChange,
  onPageSizeChange,
  onDocumentView,
  onDocumentDownload,
  onDocumentBookmark,
  bookmarkedDocuments = [],
}) => {
  const [expandedFacets, setExpandedFacets] = useState<Record<string, boolean>>({
    municipalities: true,
    documentTypes: true,
  });

  const toggleFacet = (facetName: string) => {
    setExpandedFacets(prev => ({
      ...prev,
      [facetName]: !prev[facetName],
    }));
  };

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDocumentType = (type: DocumentType): string => {
    const typeMap: Record<DocumentType, string> = {
      'udo': 'UDO',
      'zoning': 'Zoning',
      'design-manual': 'Design Manual',
      'subdivision': 'Subdivision',
      'building-code': 'Building Code',
      'environmental': 'Environmental',
      'transportation': 'Transportation',
      'utilities': 'Utilities',
      'historic-preservation': 'Historic Preservation',
      'other': 'Other',
    };
    return typeMap[type] || type;
  };

  const formatDate = (date: string | Date): string => {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(date));
  };

  const highlightText = (text: string, highlights: string[]): React.ReactNode => {
    if (!highlights || highlights.length === 0) return text;

    let highlightedText = text;
    highlights.forEach(highlight => {
      const regex = new RegExp(`(${highlight.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
      highlightedText = highlightedText.replace(regex, '<mark>$1</mark>');
    });

    return <span dangerouslySetInnerHTML={{ __html: highlightedText }} />;
  };

  if (isLoading) {
    return (
      <Grid container spacing={3}>
        <Grid item xs={12} md={8}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {Array.from({ length: 5 }).map((_, index) => (
              <DocumentCardSkeleton key={index} />
            ))}
          </Box>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" gutterBottom>
              Filters
            </Typography>
            {Array.from({ length: 3 }).map((_, index) => (
              <Box key={index} sx={{ mb: 2 }}>
                <Box sx={{ height: 20, backgroundColor: 'grey.200', borderRadius: 1, mb: 1 }} />
                <Box sx={{ height: 60, backgroundColor: 'grey.100', borderRadius: 1 }} />
              </Box>
            ))}
          </Paper>
        </Grid>
      </Grid>
    );
  }

  if (!results) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <SearchIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h6" gutterBottom>
          Start your search
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Enter keywords or use filters to find documents
        </Typography>
      </Paper>
    );
  }

  if (results.total === 0) {
    return (
      <Paper sx={{ p: 4, textAlign: 'center' }}>
        <SearchIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h6" gutterBottom>
          No results found
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          Try adjusting your search terms or filters
        </Typography>
        {results.suggestions && results.suggestions.length > 0 && (
          <Box>
            <Typography variant="body2" sx={{ mb: 1 }}>
              Did you mean:
            </Typography>
            <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap">
              {results.suggestions.map((suggestion, index) => (
                <Chip
                  key={index}
                  label={suggestion}
                  variant="outlined"
                  size="small"
                  clickable
                />
              ))}
            </Stack>
          </Box>
        )}
      </Paper>
    );
  }

  return (
    <Grid container spacing={3}>
      {/* Main Results */}
      <Grid item xs={12} md={8}>
        <Box>
          {/* Results Header */}
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">
              {results.total.toLocaleString()} results
              {results.processingTime && (
                <Typography variant="caption" color="text.secondary" sx={{ ml: 1 }}>
                  ({results.processingTime}ms)
                </Typography>
              )}
            </Typography>

            <FormControl size="small" sx={{ minWidth: 120 }}>
              <InputLabel>Per page</InputLabel>
              <Select
                value={results.pageSize}
                onChange={(e) => onPageSizeChange?.(e.target.value as number)}
                label="Per page"
              >
                <MenuItem value={10}>10</MenuItem>
                <MenuItem value={20}>20</MenuItem>
                <MenuItem value={50}>50</MenuItem>
                <MenuItem value={100}>100</MenuItem>
              </Select>
            </FormControl>
          </Box>

          {/* Results List */}
          <Stack spacing={2}>
            {results.results.map((result: SearchResult, index: number) => (
              <Card key={`${result.document.id}-${index}`} sx={{ '&:hover': { boxShadow: 4 } }}>
                <CardContent>
                  <Grid container spacing={2}>
                    {/* Document Info */}
                    <Grid item xs={12} md={8}>
                      <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
                        <DocumentIcon color="primary" sx={{ mt: 0.5, flexShrink: 0 }} />
                        
                        <Box sx={{ flex: 1, minWidth: 0 }}>
                          <Typography
                            variant="h6"
                            component="h3"
                            sx={{
                              fontWeight: 600,
                              mb: 1,
                              cursor: 'pointer',
                              '&:hover': { color: 'primary.main' },
                            }}
                            onClick={() => onDocumentView?.(result.document.id)}
                          >
                            {highlightText(result.document.title, [])}
                          </Typography>

                          <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
                            <Chip
                              label={formatDocumentType(result.document.type)}
                              size="small"
                              variant="outlined"
                              color="primary"
                            />
                            <Chip
                              icon={<LocationIcon />}
                              label={`${result.document.municipality.name}, ${result.document.municipality.state}`}
                              size="small"
                              variant="outlined"
                            />
                            <Chip
                              icon={<FileIcon />}
                              label={formatFileSize(result.document.fileSize)}
                              size="small"
                              variant="outlined"
                            />
                          </Stack>

                          {result.document.description && (
                            <Typography
                              variant="body2"
                              color="text.secondary"
                              sx={{
                                mb: 2,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                              }}
                            >
                              {highlightText(result.document.description, [])}
                            </Typography>
                          )}

                          {/* Highlights */}
                          {result.highlights && result.highlights.length > 0 && (
                            <Box sx={{ mb: 2 }}>
                              {result.highlights.slice(0, 2).map((highlight, idx) => (
                                <Box key={idx} sx={{ mb: 1 }}>
                                  {highlight.fragments.map((fragment, fragIdx) => (
                                    <Typography
                                      key={fragIdx}
                                      variant="body2"
                                      sx={{
                                        p: 1,
                                        backgroundColor: 'grey.50',
                                        borderLeft: 3,
                                        borderColor: 'primary.main',
                                        fontStyle: 'italic',
                                        '& mark': {
                                          backgroundColor: 'warning.light',
                                          fontWeight: 'bold',
                                        },
                                      }}
                                    >
                                      ...{highlightText(fragment, [])}...
                                      {highlight.pageNumbers && highlight.pageNumbers.length > 0 && (
                                        <Typography
                                          variant="caption"
                                          color="text.secondary"
                                          sx={{ display: 'block', mt: 0.5 }}
                                        >
                                          Page {highlight.pageNumbers.join(', ')}
                                        </Typography>
                                      )}
                                    </Typography>
                                  ))}
                                </Box>
                              ))}
                            </Box>
                          )}

                          <Typography variant="caption" color="text.secondary">
                            Updated {formatDate(result.document.updatedAt)}
                            {result.score && (
                              <> • Relevance: {Math.round(result.score * 100)}%</>
                            )}
                          </Typography>
                        </Box>
                      </Box>
                    </Grid>

                    {/* Actions */}
                    <Grid item xs={12} md={4}>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                        <Button
                          variant="contained"
                          startIcon={<ViewIcon />}
                          onClick={() => onDocumentView?.(result.document.id)}
                          fullWidth
                        >
                          View Document
                        </Button>

                        <Button
                          variant="outlined"
                          startIcon={<DownloadIcon />}
                          onClick={() => onDocumentDownload?.(result.document.id)}
                          fullWidth
                        >
                          Download
                        </Button>

                        <Stack direction="row" spacing={1}>
                          <IconButton
                            onClick={() => 
                              onDocumentBookmark?.(
                                result.document.id, 
                                !bookmarkedDocuments.includes(result.document.id)
                              )
                            }
                            color={bookmarkedDocuments.includes(result.document.id) ? 'primary' : 'default'}
                          >
                            {bookmarkedDocuments.includes(result.document.id) ? 
                              <BookmarkIcon /> : <BookmarkBorderIcon />
                            }
                          </IconButton>
                          <IconButton>
                            <ShareIcon />
                          </IconButton>
                        </Stack>
                      </Box>
                    </Grid>
                  </Grid>
                </CardContent>
              </Card>
            ))}
          </Stack>

          {/* Pagination */}
          {results.total > results.pageSize && (
            <Box sx={{ display: 'flex', justifyContent: 'center', mt: 4 }}>
              <Pagination
                count={Math.ceil(results.total / results.pageSize)}
                page={results.page}
                onChange={(_, page) => onPageChange?.(page)}
                color="primary"
                size="large"
                showFirstButton
                showLastButton
              />
            </Box>
          )}
        </Box>
      </Grid>

      {/* Facets/Filters Sidebar */}
      <Grid item xs={12} md={4}>
        <Paper sx={{ p: 2, position: 'sticky', top: 100 }}>
          <Typography variant="h6" gutterBottom>
            Refine Results
          </Typography>

          {results.facets && (
            <Box>
              {/* Municipalities Facet */}
              {results.facets.municipalities.length > 0 && (
                <Box sx={{ mb: 2 }}>
                  <Button
                    variant="text"
                    onClick={() => toggleFacet('municipalities')}
                    endIcon={expandedFacets.municipalities ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    sx={{ justifyContent: 'space-between', width: '100%', p: 0 }}
                  >
                    <Typography variant="subtitle2">Municipalities</Typography>
                  </Button>
                  <Collapse in={expandedFacets.municipalities}>
                    <List dense>
                      {results.facets.municipalities.slice(0, 10).map((facet) => (
                        <ListItem key={facet.value} disablePadding>
                          <ListItemText
                            primary={
                              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <Typography variant="body2">{facet.value}</Typography>
                                <Badge badgeContent={facet.count} color="primary" />
                              </Box>
                            }
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Collapse>
                  <Divider sx={{ my: 1 }} />
                </Box>
              )}

              {/* Document Types Facet */}
              {results.facets.documentTypes.length > 0 && (
                <Box sx={{ mb: 2 }}>
                  <Button
                    variant="text"
                    onClick={() => toggleFacet('documentTypes')}
                    endIcon={expandedFacets.documentTypes ? <ExpandLessIcon /> : <ExpandMoreIcon />}
                    sx={{ justifyContent: 'space-between', width: '100%', p: 0 }}
                  >
                    <Typography variant="subtitle2">Document Types</Typography>
                  </Button>
                  <Collapse in={expandedFacets.documentTypes}>
                    <List dense>
                      {results.facets.documentTypes.map((facet) => (
                        <ListItem key={facet.value} disablePadding>
                          <ListItemText
                            primary={
                              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                                <Typography variant="body2">
                                  {formatDocumentType(facet.value as DocumentType)}
                                </Typography>
                                <Badge badgeContent={facet.count} color="primary" />
                              </Box>
                            }
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Collapse>
                </Box>
              )}
            </Box>
          )}
        </Paper>
      </Grid>
    </Grid>
  );
};
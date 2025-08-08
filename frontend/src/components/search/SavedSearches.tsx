import React from 'react';
import {
  Paper,
  Typography,
  List,
  ListItem,
  ListItemButton,
  ListItemText,
  ListItemIcon,
  ListItemSecondaryAction,
  IconButton,
  Chip,
  Box,
  Button,
  Divider,
  Stack,
} from '@mui/material';
import {
  History as HistoryIcon,
  Search as SearchIcon,
  Delete as DeleteIcon,
  Clear as ClearIcon,
  Bookmark as BookmarkIcon,
} from '@mui/icons-material';

interface SavedSearchesProps {
  searchHistory: string[];
  onHistoryClick: (query: string) => void;
  onClearHistory: () => void;
  savedSearches?: any[];
  onSavedSearchClick?: (search: any) => void;
  onDeleteSavedSearch?: (searchId: string) => void;
}

export const SavedSearches: React.FC<SavedSearchesProps> = ({
  searchHistory,
  onHistoryClick,
  onClearHistory,
  savedSearches = [],
  onSavedSearchClick,
  onDeleteSavedSearch,
}) => {
  return (
    <Paper sx={{ p: 3, mb: 3 }}>
      <Typography variant="h6" gutterBottom>
        Search History & Saved Searches
      </Typography>

      {/* Search History */}
      <Box sx={{ mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="subtitle1" sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <HistoryIcon fontSize="small" />
            Recent Searches
          </Typography>
          {searchHistory.length > 0 && (
            <Button
              size="small"
              startIcon={<ClearIcon />}
              onClick={onClearHistory}
              color="secondary"
            >
              Clear History
            </Button>
          )}
        </Box>

        {searchHistory.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ fontStyle: 'italic' }}>
            No recent searches
          </Typography>
        ) : (
          <List dense>
            {searchHistory.map((query, index) => (
              <ListItem key={index} disablePadding>
                <ListItemButton onClick={() => onHistoryClick(query)}>
                  <ListItemIcon>
                    <SearchIcon fontSize="small" />
                  </ListItemIcon>
                  <ListItemText
                    primary={query}
                    primaryTypographyProps={{
                      sx: {
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      },
                    }}
                  />
                </ListItemButton>
              </ListItem>
            ))}
          </List>
        )}
      </Box>

      {/* Saved Searches */}
      {savedSearches.length > 0 && (
        <>
          <Divider sx={{ mb: 2 }} />
          <Box>
            <Typography variant="subtitle1" sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <BookmarkIcon fontSize="small" />
              Saved Searches
            </Typography>

            <List dense>
              {savedSearches.map((search) => (
                <ListItem key={search.id} disablePadding>
                  <ListItemButton onClick={() => onSavedSearchClick?.(search)}>
                    <ListItemText
                      primary={search.name}
                      secondary={
                        <Stack direction="row" spacing={1} sx={{ mt: 0.5 }} flexWrap="wrap">
                          <Chip label={`"${search.query.query}"`} size="small" variant="outlined" />
                          {search.query.filters.municipalityIds?.length > 0 && (
                            <Chip 
                              label={`${search.query.filters.municipalityIds.length} municipalities`} 
                              size="small" 
                              variant="outlined" 
                            />
                          )}
                          {search.query.filters.documentTypes?.length > 0 && (
                            <Chip 
                              label={`${search.query.filters.documentTypes.length} types`} 
                              size="small" 
                              variant="outlined" 
                            />
                          )}
                          {search.alertEnabled && (
                            <Chip label="Alert enabled" size="small" color="primary" />
                          )}
                        </Stack>
                      }
                    />
                    <ListItemSecondaryAction>
                      <IconButton
                        size="small"
                        onClick={() => onDeleteSavedSearch?.(search.id)}
                        color="secondary"
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </ListItemSecondaryAction>
                  </ListItemButton>
                </ListItem>
              ))}
            </List>
          </Box>
        </>
      )}

      {searchHistory.length === 0 && savedSearches.length === 0 && (
        <Box sx={{ textAlign: 'center', py: 3 }}>
          <SearchIcon sx={{ fontSize: 48, color: 'text.disabled', mb: 1 }} />
          <Typography variant="body2" color="text.secondary">
            Your search history and saved searches will appear here
          </Typography>
        </Box>
      )}
    </Paper>
  );
};
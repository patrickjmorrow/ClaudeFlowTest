import React from 'react';
import {
  Card,
  CardContent,
  Box,
  Typography,
  Chip,
  IconButton,
  Avatar,
  Button,
  Stack,
  Tooltip,
  CardActionArea,
} from '@mui/material';
import {
  LocationOn as LocationIcon,
  People as PopulationIcon,
  Description as DocumentIcon,
  Chat as ChatIcon,
  Bookmark as BookmarkIcon,
  BookmarkBorder as BookmarkBorderIcon,
  OpenInNew as OpenIcon,
  Calendar as CalendarIcon,
} from '@mui/icons-material';
import { Municipality } from '@/types';
import { useNavigate } from 'react-router-dom';

interface MunicipalityListItemProps {
  municipality: Municipality;
  onSelect?: (municipality: Municipality) => void;
  onBookmark?: (municipality: Municipality, isBookmarked: boolean) => void;
  isBookmarked?: boolean;
  showActions?: boolean;
}

export const MunicipalityListItem: React.FC<MunicipalityListItemProps> = ({
  municipality,
  onSelect,
  onBookmark,
  isBookmarked = false,
  showActions = true,
}) => {
  const navigate = useNavigate();

  const handleCardClick = () => {
    if (onSelect) {
      onSelect(municipality);
    } else {
      navigate(`/municipalities/${municipality.id}`);
    }
  };

  const handleChatClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    navigate(`/chat?municipality=${municipality.id}`);
  };

  const handleSearchClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    navigate(`/search?municipality=${municipality.id}`);
  };

  const handleBookmarkClick = (event: React.MouseEvent) => {
    event.stopPropagation();
    onBookmark?.(municipality, !isBookmarked);
  };

  const formatNumber = (num: number): string => {
    if (num >= 1000000) {
      return `${(num / 1000000).toFixed(1)}M`;
    } else if (num >= 1000) {
      return `${(num / 1000).toFixed(1)}K`;
    }
    return num.toString();
  };

  const formatDate = (date: Date): string => {
    return new Intl.DateTimeFormat('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    }).format(new Date(date));
  };

  return (
    <Card
      sx={{
        display: 'flex',
        transition: 'all 0.2s ease-in-out',
        '&:hover': {
          transform: 'translateX(4px)',
          boxShadow: (theme) => theme.shadows[4],
        },
      }}
    >
      <CardActionArea onClick={handleCardClick} sx={{ flex: 1 }}>
        <CardContent sx={{ p: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
            {/* Municipality Logo/Avatar */}
            <Avatar
              src={municipality.logoUrl}
              alt={`${municipality.name} logo`}
              sx={{ width: 64, height: 64, flexShrink: 0 }}
            >
              {municipality.name.charAt(0)}
            </Avatar>

            {/* Main Content */}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              {/* Header Row */}
              <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', mb: 1 }}>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography
                    variant="h6"
                    component="h3"
                    sx={{
                      fontWeight: 600,
                      mb: 0.5,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {municipality.name}
                  </Typography>

                  <Typography
                    variant="body2"
                    color="text.secondary"
                    sx={{ display: 'flex', alignItems: 'center', gap: 0.5, mb: 1 }}
                  >
                    <LocationIcon fontSize="small" />
                    {municipality.state}
                    {municipality.contactInfo.address && (
                      <>
                        • {municipality.contactInfo.address.city}
                      </>
                    )}
                  </Typography>
                </Box>

                {/* Bookmark Action */}
                {showActions && (
                  <Tooltip title={isBookmarked ? 'Remove bookmark' : 'Bookmark municipality'}>
                    <IconButton
                      size="small"
                      onClick={handleBookmarkClick}
                      color={isBookmarked ? 'primary' : 'default'}
                      sx={{ flexShrink: 0 }}
                    >
                      {isBookmarked ? <BookmarkIcon /> : <BookmarkBorderIcon />}
                    </IconButton>
                  </Tooltip>
                )}
              </Box>

              {/* Description */}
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
                  lineHeight: 1.4,
                }}
              >
                {municipality.description}
              </Typography>

              {/* Statistics Row */}
              <Stack direction="row" spacing={2} sx={{ mb: 2 }} flexWrap="wrap">
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <PopulationIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    {formatNumber(municipality.population)} people
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <DocumentIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    {municipality.statistics.totalDocuments} documents
                  </Typography>
                </Box>

                <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                  <CalendarIcon fontSize="small" color="action" />
                  <Typography variant="body2" color="text.secondary">
                    Updated {formatDate(municipality.updatedAt)}
                  </Typography>
                </Box>
              </Stack>

              {/* Document Types */}
              <Box sx={{ mb: 2 }}>
                <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
                  Document Types:
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap">
                  {municipality.documentTypes.slice(0, 4).map((type) => (
                    <Chip
                      key={type}
                      label={type.replace('-', ' ')}
                      size="small"
                      variant="outlined"
                      sx={{
                        fontSize: '0.7rem',
                        textTransform: 'capitalize',
                        height: 24,
                      }}
                    />
                  ))}
                  {municipality.documentTypes.length > 4 && (
                    <Chip
                      label={`+${municipality.documentTypes.length - 4} more`}
                      size="small"
                      variant="outlined"
                      sx={{ fontSize: '0.7rem', height: 24 }}
                    />
                  )}
                </Stack>
              </Box>
            </Box>

            {/* Actions Column */}
            {showActions && (
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, flexShrink: 0 }}>
                <Button
                  size="small"
                  startIcon={<ChatIcon />}
                  onClick={handleChatClick}
                  variant="outlined"
                  sx={{ minWidth: 120 }}
                >
                  AI Chat
                </Button>

                <Button
                  size="small"
                  startIcon={<DocumentIcon />}
                  onClick={handleSearchClick}
                  variant="contained"
                  sx={{ minWidth: 120 }}
                >
                  Search Docs
                </Button>

                {municipality.website && (
                  <Button
                    size="small"
                    startIcon={<OpenIcon />}
                    onClick={(e) => {
                      e.stopPropagation();
                      window.open(municipality.website, '_blank');
                    }}
                    variant="text"
                    sx={{ minWidth: 120 }}
                  >
                    Official Site
                  </Button>
                )}
              </Box>
            )}
          </Box>
        </CardContent>
      </CardActionArea>
    </Card>
  );
};
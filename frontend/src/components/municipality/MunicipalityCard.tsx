import React from 'react';
import {
  Card,
  CardContent,
  CardMedia,
  CardActionArea,
  Typography,
  Box,
  Chip,
  IconButton,
  Avatar,
  Tooltip,
  Stack,
  Button,
} from '@mui/material';
import {
  LocationOn as LocationIcon,
  People as PopulationIcon,
  Description as DocumentIcon,
  Chat as ChatIcon,
  Bookmark as BookmarkIcon,
  BookmarkBorder as BookmarkBorderIcon,
  OpenInNew as OpenIcon,
} from '@mui/icons-material';
import { Municipality } from '@/types';
import { useNavigate } from 'react-router-dom';

interface MunicipalityCardProps {
  municipality: Municipality;
  onSelect?: (municipality: Municipality) => void;
  onBookmark?: (municipality: Municipality, isBookmarked: boolean) => void;
  isBookmarked?: boolean;
  showActions?: boolean;
  variant?: 'default' | 'compact';
}

export const MunicipalityCard: React.FC<MunicipalityCardProps> = ({
  municipality,
  onSelect,
  onBookmark,
  isBookmarked = false,
  showActions = true,
  variant = 'default',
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

  if (variant === 'compact') {
    return (
      <Card
        sx={{
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            transform: 'translateY(-2px)',
            boxShadow: (theme) => theme.shadows[4],
          },
        }}
      >
        <CardActionArea onClick={handleCardClick} sx={{ flex: 1 }}>
          <CardContent sx={{ p: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2 }}>
              <Avatar
                src={municipality.logoUrl}
                alt={`${municipality.name} logo`}
                sx={{ width: 48, height: 48 }}
              >
                {municipality.name.charAt(0)}
              </Avatar>
              
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Typography
                  variant="h6"
                  component="h3"
                  sx={{ fontWeight: 600, mb: 0.5 }}
                  noWrap
                >
                  {municipality.name}
                </Typography>
                
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ mb: 1, display: 'flex', alignItems: 'center', gap: 0.5 }}
                >
                  <LocationIcon fontSize="small" />
                  {municipality.state}
                </Typography>

                <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
                  <Chip
                    icon={<PopulationIcon />}
                    label={formatNumber(municipality.population)}
                    size="small"
                    variant="outlined"
                  />
                  <Chip
                    icon={<DocumentIcon />}
                    label={municipality.statistics.totalDocuments}
                    size="small"
                    variant="outlined"
                  />
                </Stack>
              </Box>

              {showActions && (
                <Box>
                  <Tooltip title={isBookmarked ? 'Remove bookmark' : 'Bookmark municipality'}>
                    <IconButton
                      size="small"
                      onClick={handleBookmarkClick}
                      color={isBookmarked ? 'primary' : 'default'}
                    >
                      {isBookmarked ? <BookmarkIcon /> : <BookmarkBorderIcon />}
                    </IconButton>
                  </Tooltip>
                </Box>
              )}
            </Box>
          </CardContent>
        </CardActionArea>

        {showActions && (
          <Box sx={{ p: 1, pt: 0, display: 'flex', gap: 1 }}>
            <Button
              size="small"
              startIcon={<ChatIcon />}
              onClick={handleChatClick}
              variant="outlined"
              fullWidth
            >
              Chat
            </Button>
            <Button
              size="small"
              startIcon={<DocumentIcon />}
              onClick={handleSearchClick}
              variant="contained"
              fullWidth
            >
              Search
            </Button>
          </Box>
        )}
      </Card>
    );
  }

  return (
    <Card
      sx={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        transition: 'all 0.2s ease-in-out',
        '&:hover': {
          transform: 'translateY(-4px)',
          boxShadow: (theme) => theme.shadows[8],
        },
      }}
    >
      <CardActionArea onClick={handleCardClick} sx={{ flex: 1 }}>
        {/* Cover Image */}
        {municipality.coverImageUrl && (
          <CardMedia
            component="img"
            height="160"
            image={municipality.coverImageUrl}
            alt={`${municipality.name} cover`}
            sx={{
              objectFit: 'cover',
              background: 'linear-gradient(45deg, #f0f0f0, #e0e0e0)',
            }}
          />
        )}

        <CardContent sx={{ flex: 1, p: 2.5 }}>
          {/* Header */}
          <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 2 }}>
            <Avatar
              src={municipality.logoUrl}
              alt={`${municipality.name} logo`}
              sx={{ width: 56, height: 56 }}
            >
              {municipality.name.charAt(0)}
            </Avatar>
            
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography
                variant="h6"
                component="h3"
                sx={{ fontWeight: 600, mb: 0.5 }}
              >
                {municipality.name}
              </Typography>
              
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}
              >
                <LocationIcon fontSize="small" />
                {municipality.state}
              </Typography>
            </Box>

            {showActions && (
              <Tooltip title={isBookmarked ? 'Remove bookmark' : 'Bookmark municipality'}>
                <IconButton
                  size="small"
                  onClick={handleBookmarkClick}
                  color={isBookmarked ? 'primary' : 'default'}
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
              lineHeight: 1.5,
              minHeight: '3em',
            }}
          >
            {municipality.description}
          </Typography>

          {/* Statistics */}
          <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
            <Chip
              icon={<PopulationIcon />}
              label={`${formatNumber(municipality.population)} people`}
              size="small"
              variant="outlined"
            />
            <Chip
              icon={<DocumentIcon />}
              label={`${municipality.statistics.totalDocuments} docs`}
              size="small"
              variant="outlined"
            />
          </Stack>

          {/* Document Types */}
          <Box sx={{ mb: 1 }}>
            <Typography variant="caption" color="text.secondary" sx={{ mb: 1, display: 'block' }}>
              Available Documents:
            </Typography>
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
              {municipality.documentTypes.slice(0, 3).map((type) => (
                <Chip
                  key={type}
                  label={type.replace('-', ' ')}
                  size="small"
                  sx={{ fontSize: '0.7rem', textTransform: 'capitalize' }}
                />
              ))}
              {municipality.documentTypes.length > 3 && (
                <Chip
                  label={`+${municipality.documentTypes.length - 3}`}
                  size="small"
                  sx={{ fontSize: '0.7rem' }}
                />
              )}
            </Box>
          </Box>
        </CardContent>
      </CardActionArea>

      {/* Action Buttons */}
      {showActions && (
        <Box sx={{ p: 2, pt: 0, display: 'flex', gap: 1 }}>
          <Button
            size="small"
            startIcon={<ChatIcon />}
            onClick={handleChatClick}
            variant="outlined"
            fullWidth
          >
            AI Assistant
          </Button>
          <Button
            size="small"
            startIcon={<DocumentIcon />}
            onClick={handleSearchClick}
            variant="contained"
            fullWidth
          >
            Search Documents
          </Button>
          {municipality.website && (
            <Tooltip title="Visit official website">
              <IconButton
                size="small"
                onClick={(e) => {
                  e.stopPropagation();
                  window.open(municipality.website, '_blank');
                }}
                color="primary"
              >
                <OpenIcon />
              </IconButton>
            </Tooltip>
          )}
        </Box>
      )}
    </Card>
  );
};
import React, { useState } from 'react';
import {
  Box,
  Typography,
  Container,
  Paper,
  Grid,
  Button,
  Stack,
  Card,
  CardContent,
  IconButton,
  Avatar,
  Chip,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Search as SearchIcon,
  Chat as ChatIcon,
  LocationCity as MunicipalityIcon,
  TrendingUp as TrendingIcon,
  Star as StarIcon,
  ArrowForward as ArrowIcon,
} from '@mui/icons-material';
import { Municipality } from '@/types';
import { MunicipalityGrid } from '@/components/municipality/MunicipalityGrid';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';

interface HomePageProps {
  municipalities: Municipality[];
  onSelectMunicipality: (municipality: Municipality) => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  municipalities,
  onSelectMunicipality,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  const { isAuthenticated, user } = useAuth();

  const [bookmarkedMunicipalities] = useState<string[]>([]);

  const handleGetStarted = () => {
    navigate('/search');
  };

  const handleChatClick = () => {
    navigate('/chat');
  };

  const handleViewAllMunicipalities = () => {
    // Scroll to municipalities section or navigate to dedicated page
    document.getElementById('municipalities-section')?.scrollIntoView({ 
      behavior: 'smooth' 
    });
  };

  // Get featured municipalities (top 3 by document count)
  const featuredMunicipalities = municipalities
    .sort((a, b) => b.statistics.totalDocuments - a.statistics.totalDocuments)
    .slice(0, 3);

  // Get recent statistics
  const totalDocuments = municipalities.reduce((sum, m) => sum + m.statistics.totalDocuments, 0);
  const totalSearches = municipalities.reduce((sum, m) => sum + m.statistics.totalSearches, 0);
  const totalUsers = municipalities.reduce((sum, m) => sum + m.statistics.totalUsers, 0);

  return (
    <Box>
      {/* Hero Section */}
      <Box
        sx={{
          background: `linear-gradient(135deg, ${theme.palette.primary.main}22 0%, ${theme.palette.secondary.main}22 100%)`,
          py: { xs: 4, md: 8 },
          mb: { xs: 4, md: 6 },
        }}
      >
        <Container maxWidth="lg">
          <Grid container spacing={4} alignItems="center">
            <Grid item xs={12} md={6}>
              <Typography
                variant={isMobile ? 'h3' : 'h2'}
                component="h1"
                gutterBottom
                sx={{ fontWeight: 700, color: 'text.primary' }}
              >
                UDO & Design Manual Assistant
              </Typography>
              
              <Typography
                variant="h6"
                color="text.secondary"
                sx={{ mb: 4, lineHeight: 1.6 }}
              >
                Your comprehensive resource for municipal development ordinances, 
                zoning codes, and design standards. Search, explore, and get AI-powered 
                assistance with planning and development regulations.
              </Typography>

              <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={2}
                sx={{ mb: 3 }}
              >
                <Button
                  variant="contained"
                  size="large"
                  startIcon={<SearchIcon />}
                  onClick={handleGetStarted}
                  sx={{ minWidth: 160 }}
                >
                  Start Searching
                </Button>
                
                {isAuthenticated && (
                  <Button
                    variant="outlined"
                    size="large"
                    startIcon={<ChatIcon />}
                    onClick={handleChatClick}
                    sx={{ minWidth: 160 }}
                  >
                    AI Assistant
                  </Button>
                )}
              </Stack>

              {isAuthenticated && user && (
                <Typography variant="body2" color="text.secondary">
                  Welcome back, {user.name}!
                </Typography>
              )}
            </Grid>

            <Grid item xs={12} md={6}>
              <Paper
                elevation={8}
                sx={{
                  p: 3,
                  background: theme.palette.background.paper,
                  borderRadius: 2,
                }}
              >
                <Grid container spacing={2} textAlign="center">
                  <Grid item xs={4}>
                    <Typography variant="h4" color="primary" fontWeight="bold">
                      {municipalities.length}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Municipalities
                    </Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="h4" color="primary" fontWeight="bold">
                      {totalDocuments}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Documents
                    </Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="h4" color="primary" fontWeight="bold">
                      {totalUsers}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Active Users
                    </Typography>
                  </Grid>
                </Grid>
              </Paper>
            </Grid>
          </Grid>
        </Container>
      </Box>

      <Container maxWidth="lg">
        {/* Featured Municipalities */}
        <Box sx={{ mb: 6 }}>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
            <Box>
              <Typography variant="h4" component="h2" gutterBottom sx={{ fontWeight: 600 }}>
                Featured Municipalities
              </Typography>
              <Typography variant="body1" color="text.secondary">
                Explore our most comprehensive municipal resources
              </Typography>
            </Box>
            <Button
              variant="text"
              endIcon={<ArrowIcon />}
              onClick={handleViewAllMunicipalities}
            >
              View All
            </Button>
          </Box>

          <Grid container spacing={3}>
            {featuredMunicipalities.map((municipality) => (
              <Grid item xs={12} sm={6} md={4} key={municipality.id}>
                <Card
                  sx={{
                    height: '100%',
                    cursor: 'pointer',
                    transition: 'all 0.2s ease-in-out',
                    '&:hover': {
                      transform: 'translateY(-4px)',
                      boxShadow: theme.shadows[8],
                    },
                  }}
                  onClick={() => navigate(`/municipalities/${municipality.id}`)}
                >
                  <CardContent sx={{ p: 3 }}>
                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 2, mb: 2 }}>
                      <Avatar
                        src={municipality.logoUrl}
                        sx={{ width: 48, height: 48 }}
                      >
                        {municipality.name.charAt(0)}
                      </Avatar>
                      <Box sx={{ flex: 1 }}>
                        <Typography variant="h6" fontWeight="600" gutterBottom>
                          {municipality.name}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {municipality.state} • Pop. {municipality.population.toLocaleString()}
                        </Typography>
                      </Box>
                      <StarIcon color="primary" />
                    </Box>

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
                      {municipality.description}
                    </Typography>

                    <Stack direction="row" spacing={1} flexWrap="wrap" sx={{ gap: 0.5 }}>
                      <Chip
                        label={`${municipality.statistics.totalDocuments} docs`}
                        size="small"
                        color="primary"
                        variant="outlined"
                      />
                      <Chip
                        label={municipality.documentTypes[0]?.replace('-', ' ')}
                        size="small"
                        variant="outlined"
                      />
                      {municipality.documentTypes.length > 1 && (
                        <Chip
                          label={`+${municipality.documentTypes.length - 1}`}
                          size="small"
                          variant="outlined"
                        />
                      )}
                    </Stack>
                  </CardContent>
                </Card>
              </Grid>
            ))}
          </Grid>
        </Box>

        {/* Quick Actions */}
        <Box sx={{ mb: 6 }}>
          <Typography variant="h4" component="h2" gutterBottom sx={{ fontWeight: 600, mb: 3 }}>
            Quick Actions
          </Typography>

          <Grid container spacing={3}>
            <Grid item xs={12} sm={6} md={3}>
              <Card
                sx={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': { transform: 'translateY(-2px)', boxShadow: 4 },
                }}
                onClick={() => navigate('/search')}
              >
                <CardContent sx={{ textAlign: 'center', py: 3 }}>
                  <SearchIcon sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
                  <Typography variant="h6" gutterBottom>
                    Search Documents
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Find ordinances, codes, and standards across all municipalities
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <Card
                sx={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': { transform: 'translateY(-2px)', boxShadow: 4 },
                }}
                onClick={() => navigate('/chat')}
              >
                <CardContent sx={{ textAlign: 'center', py: 3 }}>
                  <ChatIcon sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
                  <Typography variant="h6" gutterBottom>
                    AI Assistant
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Get instant answers about development regulations
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <Card
                sx={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': { transform: 'translateY(-2px)', boxShadow: 4 },
                }}
                onClick={handleViewAllMunicipalities}
              >
                <CardContent sx={{ textAlign: 'center', py: 3 }}>
                  <MunicipalityIcon sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
                  <Typography variant="h6" gutterBottom>
                    Browse Municipalities
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Explore available municipalities and their resources
                  </Typography>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <Card
                sx={{
                  cursor: 'pointer',
                  transition: 'all 0.2s ease-in-out',
                  '&:hover': { transform: 'translateY(-2px)', boxShadow: 4 },
                }}
                onClick={() => navigate('/request-municipality')}
              >
                <CardContent sx={{ textAlign: 'center', py: 3 }}>
                  <TrendingIcon sx={{ fontSize: 48, color: 'primary.main', mb: 2 }} />
                  <Typography variant="h6" gutterBottom>
                    Request Municipality
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    Request to add your municipality to our platform
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Box>

        {/* All Municipalities Section */}
        <Box id="municipalities-section" sx={{ mb: 6 }}>
          <MunicipalityGrid
            municipalities={municipalities}
            onSelectMunicipality={onSelectMunicipality}
            bookmarkedMunicipalities={bookmarkedMunicipalities}
            title="All Municipalities"
            subtitle="Browse and explore all available municipal resources"
            showSearch={true}
            showFilters={true}
            showPagination={true}
            itemsPerPage={8}
            defaultView="grid"
          />
        </Box>
      </Container>
    </Box>
  );
};
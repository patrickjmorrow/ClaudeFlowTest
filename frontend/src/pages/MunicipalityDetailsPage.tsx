import React from 'react';
import { useParams, Navigate } from 'react-router-dom';
import { Container, Paper, Typography, Box } from '@mui/material';
import { LocationCity as MunicipalityIcon } from '@mui/icons-material';
import { Municipality } from '@/types';

interface MunicipalityDetailsPageProps {
  municipalities: Municipality[];
}

export const MunicipalityDetailsPage: React.FC<MunicipalityDetailsPageProps> = ({
  municipalities,
}) => {
  const { id } = useParams<{ id: string }>();
  const municipality = municipalities.find(m => m.id === id);

  if (!municipality) {
    return <Navigate to="/" replace />;
  }

  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Paper sx={{ p: 4 }}>
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <MunicipalityIcon sx={{ fontSize: 64, color: 'primary.main', mb: 2 }} />
          <Typography variant="h4" gutterBottom>
            {municipality.name}, {municipality.state}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Detailed municipality information and document management interface coming soon.
          </Typography>
        </Box>

        <Box sx={{ mt: 4 }}>
          <Typography variant="h6" gutterBottom>
            Municipality Information
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Population: {municipality.population.toLocaleString()}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Area: {municipality.area} square miles
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Total Documents: {municipality.statistics.totalDocuments}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Description: {municipality.description}
          </Typography>
        </Box>
      </Paper>
    </Container>
  );
};
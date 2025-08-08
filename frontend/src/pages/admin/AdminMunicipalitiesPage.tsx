import React from 'react';
import { Container, Paper, Typography, Box } from '@mui/material';
import { LocationCity as MunicipalityIcon } from '@mui/icons-material';
import { Municipality } from '@/types';

interface AdminMunicipalitiesPageProps {
  municipalities: Municipality[];
}

export const AdminMunicipalitiesPage: React.FC<AdminMunicipalitiesPageProps> = ({
  municipalities,
}) => {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Paper sx={{ p: 4 }}>
        <Box sx={{ textAlign: 'center', mb: 4 }}>
          <MunicipalityIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
          <Typography variant="h5" gutterBottom>
            Municipality Management
          </Typography>
          <Typography variant="body1" color="text.secondary">
            Administrative interface for managing municipalities and their settings.
          </Typography>
        </Box>

        <Typography variant="body2" color="text.secondary">
          Current municipalities: {municipalities.length}
        </Typography>
      </Paper>
    </Container>
  );
};
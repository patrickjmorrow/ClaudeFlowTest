import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { RequestPage as RequestIcon } from '@mui/icons-material';

export const RequestMunicipalityPage: React.FC = () => {
  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <RequestIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Request Municipality
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Form to request adding new municipalities to the platform.
        </Typography>
      </Paper>
    </Container>
  );
};
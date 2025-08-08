import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { RequestPage as RequestIcon } from '@mui/icons-material';

export const AdminRequestsPage: React.FC = () => {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <RequestIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Municipality Requests
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Review and manage requests for adding new municipalities to the platform.
        </Typography>
      </Paper>
    </Container>
  );
};
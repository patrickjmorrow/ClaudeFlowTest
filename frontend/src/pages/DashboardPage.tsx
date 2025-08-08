import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { Dashboard as DashboardIcon } from '@mui/icons-material';

export const DashboardPage: React.FC = () => {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <DashboardIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          User Dashboard
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Your personalized dashboard with search history, bookmarks, and preferences.
        </Typography>
      </Paper>
    </Container>
  );
};
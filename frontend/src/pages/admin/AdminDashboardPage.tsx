import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { AdminPanelSettings as AdminIcon } from '@mui/icons-material';

export const AdminDashboardPage: React.FC = () => {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <AdminIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Admin Dashboard
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Administrative dashboard for system management and oversight.
        </Typography>
      </Paper>
    </Container>
  );
};
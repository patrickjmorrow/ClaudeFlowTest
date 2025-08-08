import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { Person as PersonIcon } from '@mui/icons-material';

export const ProfilePage: React.FC = () => {
  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <PersonIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          User Profile
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Manage your profile information and account settings.
        </Typography>
      </Paper>
    </Container>
  );
};
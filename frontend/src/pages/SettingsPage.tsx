import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { Settings as SettingsIcon } from '@mui/icons-material';

export const SettingsPage: React.FC = () => {
  return (
    <Container maxWidth="md" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <SettingsIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Settings
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Configure your application preferences and notification settings.
        </Typography>
      </Paper>
    </Container>
  );
};
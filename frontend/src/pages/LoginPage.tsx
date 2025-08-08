import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { Login as LoginIcon } from '@mui/icons-material';

export const LoginPage: React.FC = () => {
  return (
    <Container maxWidth="sm" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <LoginIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Sign In
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Azure AD B2C authentication integration coming soon.
        </Typography>
      </Paper>
    </Container>
  );
};
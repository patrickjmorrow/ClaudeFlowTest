import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { Help as HelpIcon } from '@mui/icons-material';

export const HelpPage: React.FC = () => {
  return (
    <Container maxWidth="lg" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <HelpIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Help & Support
        </Typography>
        <Typography variant="body1" color="text.secondary">
          Comprehensive help documentation and support resources.
        </Typography>
      </Paper>
    </Container>
  );
};
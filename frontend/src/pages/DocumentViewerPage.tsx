import React from 'react';
import { Container, Paper, Typography } from '@mui/material';
import { Description as DocumentIcon } from '@mui/icons-material';

export const DocumentViewerPage: React.FC = () => {
  return (
    <Container maxWidth="xl" sx={{ py: 3 }}>
      <Paper sx={{ p: 4, textAlign: 'center', minHeight: '60vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <DocumentIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Document Viewer
        </Typography>
        <Typography variant="body1" color="text.secondary">
          PDF document viewer with highlighting and annotation features coming soon.
        </Typography>
      </Paper>
    </Container>
  );
};
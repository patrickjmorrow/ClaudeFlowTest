import React from 'react';
import { Container, Paper, Typography, Box } from '@mui/material';
import { Chat as ChatIcon } from '@mui/icons-material';
import { Municipality } from '@/types';

interface ChatPageProps {
  selectedMunicipality: Municipality | null;
  municipalities: Municipality[];
}

export const ChatPage: React.FC<ChatPageProps> = ({
  selectedMunicipality,
  municipalities,
}) => {
  return (
    <Container maxWidth="xl" sx={{ py: 3, height: '100%' }}>
      <Paper
        sx={{
          p: 4,
          textAlign: 'center',
          height: 'calc(100vh - 200px)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ChatIcon sx={{ fontSize: 64, color: 'text.disabled', mb: 2 }} />
        <Typography variant="h5" gutterBottom>
          Chat Interface Coming Soon
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 600 }}>
          The AI assistant chat interface is currently under development. 
          This will provide real-time conversational support for municipal 
          development questions and document exploration.
        </Typography>
        {selectedMunicipality && (
          <Box sx={{ mt: 3 }}>
            <Typography variant="body2" color="text.secondary">
              Selected Municipality: {selectedMunicipality.name}, {selectedMunicipality.state}
            </Typography>
          </Box>
        )}
      </Paper>
    </Container>
  );
};
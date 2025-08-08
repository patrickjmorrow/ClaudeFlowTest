import React from 'react';
import {
  CircularProgress,
  Box,
  Typography,
  Skeleton,
  Card,
  CardContent,
} from '@mui/material';

interface LoadingSpinnerProps {
  size?: 'small' | 'medium' | 'large';
  message?: string;
  overlay?: boolean;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  size = 'medium',
  message,
  overlay = false,
}) => {
  const sizeMap = {
    small: 24,
    medium: 40,
    large: 60,
  };

  const spinnerSize = sizeMap[size];

  const content = (
    <Box
      sx={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 2,
        p: 2,
      }}
    >
      <CircularProgress size={spinnerSize} />
      {message && (
        <Typography variant="body2" color="text.secondary" textAlign="center">
          {message}
        </Typography>
      )}
    </Box>
  );

  if (overlay) {
    return (
      <Box
        sx={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
        }}
      >
        <Box
          sx={{
            backgroundColor: 'background.paper',
            borderRadius: 2,
            p: 3,
            minWidth: 200,
          }}
        >
          {content}
        </Box>
      </Box>
    );
  }

  return content;
};

// Skeleton loaders for different content types
export const DocumentCardSkeleton: React.FC = () => (
  <Card>
    <CardContent>
      <Skeleton variant="text" width="60%" height={24} />
      <Skeleton variant="text" width="40%" height={20} sx={{ mt: 1 }} />
      <Skeleton variant="rectangular" width="100%" height={60} sx={{ mt: 2 }} />
      <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
        <Skeleton variant="rounded" width={60} height={24} />
        <Skeleton variant="rounded" width={80} height={24} />
      </Box>
    </CardContent>
  </Card>
);

export const MunicipalityCardSkeleton: React.FC = () => (
  <Card>
    <Skeleton variant="rectangular" width="100%" height={200} />
    <CardContent>
      <Skeleton variant="text" width="80%" height={28} />
      <Skeleton variant="text" width="60%" height={20} sx={{ mt: 1 }} />
      <Skeleton variant="text" width="100%" height={16} sx={{ mt: 2 }} />
      <Skeleton variant="text" width="90%" height={16} />
      <Box sx={{ display: 'flex', gap: 1, mt: 2 }}>
        <Skeleton variant="rounded" width={100} height={32} />
        <Skeleton variant="rounded" width={80} height={32} />
      </Box>
    </CardContent>
  </Card>
);

export const ChatMessageSkeleton: React.FC = () => (
  <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
    <Skeleton variant="circular" width={40} height={40} />
    <Box sx={{ flex: 1 }}>
      <Skeleton variant="text" width="20%" height={20} />
      <Skeleton variant="rectangular" width="100%" height={80} sx={{ mt: 1, borderRadius: 2 }} />
    </Box>
  </Box>
);

export const TableRowSkeleton: React.FC<{ columns: number }> = ({ columns }) => (
  <Box sx={{ display: 'flex', gap: 2, p: 2, alignItems: 'center' }}>
    {Array.from({ length: columns }).map((_, index) => (
      <Skeleton
        key={index}
        variant="text"
        width={index === 0 ? '30%' : index === columns - 1 ? '20%' : '25%'}
        height={20}
      />
    ))}
  </Box>
);

interface LoadingStateProps {
  isLoading: boolean;
  children: React.ReactNode;
  fallback?: React.ReactNode;
  overlay?: boolean;
  message?: string;
}

export const LoadingState: React.FC<LoadingStateProps> = ({
  isLoading,
  children,
  fallback,
  overlay = false,
  message,
}) => {
  if (isLoading) {
    if (fallback) {
      return <>{fallback}</>;
    }
    return <LoadingSpinner overlay={overlay} message={message} />;
  }

  return <>{children}</>;
};
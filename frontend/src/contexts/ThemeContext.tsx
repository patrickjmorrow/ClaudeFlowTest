import React, { createContext, useContext, useState, useEffect } from 'react';
import { createTheme, ThemeProvider, Theme } from '@mui/material/styles';
import { CssBaseline, useMediaQuery } from '@mui/material';
import { useAuth } from './AuthContext';

type ThemeMode = 'light' | 'dark' | 'system';

interface ThemeContextType {
  mode: ThemeMode;
  actualMode: 'light' | 'dark';
  toggleTheme: () => void;
  setThemeMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export const useThemeMode = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useThemeMode must be used within a CustomThemeProvider');
  }
  return context;
};

interface CustomThemeProviderProps {
  children: React.ReactNode;
}

export const CustomThemeProvider: React.FC<CustomThemeProviderProps> = ({ children }) => {
  const { user } = useAuth();
  const systemPrefersDark = useMediaQuery('(prefers-color-scheme: dark)');
  
  const [mode, setMode] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('themeMode') as ThemeMode;
    return saved || user?.settings?.theme || 'system';
  });

  const actualMode: 'light' | 'dark' = mode === 'system' ? 
    (systemPrefersDark ? 'dark' : 'light') : mode;

  useEffect(() => {
    localStorage.setItem('themeMode', mode);
  }, [mode]);

  useEffect(() => {
    if (user?.settings?.theme && user.settings.theme !== mode) {
      setMode(user.settings.theme);
    }
  }, [user?.settings?.theme]);

  const toggleTheme = () => {
    setMode(current => current === 'light' ? 'dark' : 'light');
  };

  const setThemeMode = (newMode: ThemeMode) => {
    setMode(newMode);
  };

  const theme = createTheme({
    palette: {
      mode: actualMode,
      primary: {
        main: actualMode === 'dark' ? '#90caf9' : '#1976d2',
        light: actualMode === 'dark' ? '#bbdefb' : '#42a5f5',
        dark: actualMode === 'dark' ? '#64b5f6' : '#1565c0',
      },
      secondary: {
        main: actualMode === 'dark' ? '#f48fb1' : '#dc004e',
        light: actualMode === 'dark' ? '#f8bbd9' : '#e33371',
        dark: actualMode === 'dark' ? '#f06292' : '#c51162',
      },
      background: {
        default: actualMode === 'dark' ? '#0a0e13' : '#fafafa',
        paper: actualMode === 'dark' ? '#1a1f2e' : '#ffffff',
      },
      text: {
        primary: actualMode === 'dark' ? '#ffffff' : '#212121',
        secondary: actualMode === 'dark' ? '#b0bec5' : '#757575',
      },
      divider: actualMode === 'dark' ? '#37474f' : '#e0e0e0',
      action: {
        hover: actualMode === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.04)',
        selected: actualMode === 'dark' ? 'rgba(255, 255, 255, 0.12)' : 'rgba(0, 0, 0, 0.08)',
      },
    },
    typography: {
      fontFamily: [
        'Inter',
        '-apple-system',
        'BlinkMacSystemFont',
        '"Segoe UI"',
        'Roboto',
        '"Helvetica Neue"',
        'Arial',
        'sans-serif',
      ].join(','),
      h1: {
        fontWeight: 600,
        fontSize: '2.5rem',
        lineHeight: 1.2,
      },
      h2: {
        fontWeight: 600,
        fontSize: '2rem',
        lineHeight: 1.3,
      },
      h3: {
        fontWeight: 600,
        fontSize: '1.5rem',
        lineHeight: 1.4,
      },
      h4: {
        fontWeight: 500,
        fontSize: '1.25rem',
        lineHeight: 1.4,
      },
      h5: {
        fontWeight: 500,
        fontSize: '1rem',
        lineHeight: 1.5,
      },
      h6: {
        fontWeight: 500,
        fontSize: '0.875rem',
        lineHeight: 1.6,
      },
      body1: {
        fontSize: '1rem',
        lineHeight: 1.6,
      },
      body2: {
        fontSize: '0.875rem',
        lineHeight: 1.6,
      },
      button: {
        textTransform: 'none',
        fontWeight: 500,
      },
    },
    shape: {
      borderRadius: 8,
    },
    components: {
      MuiButton: {
        styleOverrides: {
          root: {
            borderRadius: 8,
            textTransform: 'none',
            fontWeight: 500,
            padding: '8px 16px',
          },
          contained: {
            boxShadow: 'none',
            '&:hover': {
              boxShadow: '0px 2px 4px rgba(0, 0, 0, 0.1)',
            },
          },
        },
      },
      MuiCard: {
        styleOverrides: {
          root: {
            boxShadow: actualMode === 'dark' 
              ? '0px 1px 3px rgba(0, 0, 0, 0.3)' 
              : '0px 1px 3px rgba(0, 0, 0, 0.12)',
            borderRadius: 12,
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: 'none',
          },
        },
      },
      MuiAppBar: {
        styleOverrides: {
          root: {
            boxShadow: 'none',
            borderBottom: `1px solid ${actualMode === 'dark' ? '#37474f' : '#e0e0e0'}`,
          },
        },
      },
      MuiDrawer: {
        styleOverrides: {
          paper: {
            borderRight: `1px solid ${actualMode === 'dark' ? '#37474f' : '#e0e0e0'}`,
          },
        },
      },
      MuiTextField: {
        styleOverrides: {
          root: {
            '& .MuiOutlinedInput-root': {
              borderRadius: 8,
            },
          },
        },
      },
      MuiChip: {
        styleOverrides: {
          root: {
            borderRadius: 16,
          },
        },
      },
      MuiTab: {
        styleOverrides: {
          root: {
            textTransform: 'none',
            fontWeight: 500,
          },
        },
      },
    },
  });

  const contextValue: ThemeContextType = {
    mode,
    actualMode,
    toggleTheme,
    setThemeMode,
  };

  return (
    <ThemeContext.Provider value={contextValue}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        {children}
      </ThemeProvider>
    </ThemeContext.Provider>
  );
};
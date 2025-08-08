import React, { useState } from 'react';
import {
  AppBar,
  Toolbar,
  Typography,
  IconButton,
  Avatar,
  Menu,
  MenuItem,
  Button,
  Box,
  Select,
  FormControl,
  InputLabel,
  Chip,
  Badge,
  Tooltip,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Menu as MenuIcon,
  Search as SearchIcon,
  Notifications as NotificationsIcon,
  Settings as SettingsIcon,
  AccountCircle as AccountIcon,
  Logout as LogoutIcon,
  DarkMode as DarkModeIcon,
  LightMode as LightModeIcon,
  Computer as SystemIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useThemeMode } from '@/contexts/ThemeContext';
import { Municipality } from '@/types';
import { useNavigate } from 'react-router-dom';

interface AppHeaderProps {
  onMenuToggle: () => void;
  selectedMunicipality?: Municipality;
  onMunicipalityChange: (municipality: Municipality | null) => void;
  municipalities: Municipality[];
  isMenuOpen: boolean;
}

export const AppHeader: React.FC<AppHeaderProps> = ({
  onMenuToggle,
  selectedMunicipality,
  onMunicipalityChange,
  municipalities,
  isMenuOpen,
}) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const navigate = useNavigate();
  
  const { user, logout, isAuthenticated } = useAuth();
  const { mode, actualMode, toggleTheme, setThemeMode } = useThemeMode();

  const [userMenuAnchor, setUserMenuAnchor] = useState<null | HTMLElement>(null);
  const [themeMenuAnchor, setThemeMenuAnchor] = useState<null | HTMLElement>(null);
  const [notificationMenuAnchor, setNotificationMenuAnchor] = useState<null | HTMLElement>(null);

  const handleUserMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setUserMenuAnchor(event.currentTarget);
  };

  const handleUserMenuClose = () => {
    setUserMenuAnchor(null);
  };

  const handleThemeMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setThemeMenuAnchor(event.currentTarget);
  };

  const handleThemeMenuClose = () => {
    setThemeMenuAnchor(null);
  };

  const handleNotificationMenuOpen = (event: React.MouseEvent<HTMLElement>) => {
    setNotificationMenuAnchor(event.currentTarget);
  };

  const handleNotificationMenuClose = () => {
    setNotificationMenuAnchor(null);
  };

  const handleLogin = () => {
    navigate('/login');
  };

  const handleLogout = async () => {
    await logout();
    handleUserMenuClose();
    navigate('/');
  };

  const handleProfileClick = () => {
    handleUserMenuClose();
    navigate('/profile');
  };

  const handleSettingsClick = () => {
    handleUserMenuClose();
    navigate('/settings');
  };

  const handleDashboardClick = () => {
    handleUserMenuClose();
    navigate('/dashboard');
  };

  const handleMunicipalityChange = (municipalityId: string) => {
    if (municipalityId === '') {
      onMunicipalityChange(null);
    } else {
      const municipality = municipalities.find(m => m.id === municipalityId);
      onMunicipalityChange(municipality || null);
    }
  };

  const getThemeIcon = (themeMode: string) => {
    switch (themeMode) {
      case 'light':
        return <LightModeIcon fontSize="small" />;
      case 'dark':
        return <DarkModeIcon fontSize="small" />;
      case 'system':
        return <SystemIcon fontSize="small" />;
      default:
        return <SystemIcon fontSize="small" />;
    }
  };

  const getThemeLabel = (themeMode: string) => {
    switch (themeMode) {
      case 'light':
        return 'Light Mode';
      case 'dark':
        return 'Dark Mode';
      case 'system':
        return 'System Theme';
      default:
        return 'System Theme';
    }
  };

  return (
    <AppBar
      position="fixed"
      color="inherit"
      elevation={0}
      sx={{
        zIndex: theme.zIndex.drawer + 1,
        backgroundColor: theme.palette.background.paper,
        borderBottom: `1px solid ${theme.palette.divider}`,
      }}
    >
      <Toolbar sx={{ px: { xs: 1, sm: 2 } }}>
        {/* Menu Toggle Button */}
        <IconButton
          edge="start"
          color="inherit"
          aria-label="toggle menu"
          onClick={onMenuToggle}
          sx={{ mr: 2 }}
        >
          <MenuIcon />
        </IconButton>

        {/* App Title */}
        <Typography
          variant={isMobile ? 'h6' : 'h5'}
          component="div"
          sx={{
            flexGrow: isMobile ? 0 : 1,
            fontWeight: 600,
            color: theme.palette.primary.main,
            cursor: 'pointer',
            mr: 2,
          }}
          onClick={() => navigate('/')}
        >
          {isMobile ? 'UDO' : 'UDO Assistant'}
        </Typography>

        {/* Municipality Selector */}
        {!isMobile && municipalities.length > 0 && (
          <Box sx={{ minWidth: 200, mr: 2 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>Municipality</InputLabel>
              <Select
                value={selectedMunicipality?.id || ''}
                onChange={(e) => handleMunicipalityChange(e.target.value)}
                label="Municipality"
              >
                <MenuItem value="">
                  <em>All Municipalities</em>
                </MenuItem>
                {municipalities.map((municipality) => (
                  <MenuItem key={municipality.id} value={municipality.id}>
                    {municipality.name}, {municipality.state}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        )}

        {/* Current Municipality Chip (Mobile) */}
        {isMobile && selectedMunicipality && (
          <Chip
            label={`${selectedMunicipality.name}, ${selectedMunicipality.state}`}
            size="small"
            variant="outlined"
            sx={{ mr: 1 }}
            onDelete={() => onMunicipalityChange(null)}
          />
        )}

        <Box sx={{ flexGrow: 1 }} />

        {/* Right Side Actions */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          {/* Search Button (Mobile) */}
          {isMobile && (
            <IconButton
              color="inherit"
              onClick={() => navigate('/search')}
              aria-label="search"
            >
              <SearchIcon />
            </IconButton>
          )}

          {/* Theme Toggle */}
          <Tooltip title={`Current: ${getThemeLabel(mode)}`}>
            <IconButton
              color="inherit"
              onClick={handleThemeMenuOpen}
              aria-label="theme settings"
            >
              {getThemeIcon(actualMode)}
            </IconButton>
          </Tooltip>

          {isAuthenticated ? (
            <>
              {/* Notifications */}
              <Tooltip title="Notifications">
                <IconButton
                  color="inherit"
                  onClick={handleNotificationMenuOpen}
                  aria-label="notifications"
                >
                  <Badge badgeContent={3} color="error">
                    <NotificationsIcon />
                  </Badge>
                </IconButton>
              </Tooltip>

              {/* User Menu */}
              <Tooltip title={user?.name || 'User Menu'}>
                <IconButton
                  color="inherit"
                  onClick={handleUserMenuOpen}
                  aria-label="user menu"
                >
                  <Avatar
                    sx={{
                      width: 32,
                      height: 32,
                      bgcolor: theme.palette.primary.main,
                      fontSize: '0.875rem',
                    }}
                  >
                    {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                  </Avatar>
                </IconButton>
              </Tooltip>
            </>
          ) : (
            <Button
              color="primary"
              variant="contained"
              onClick={handleLogin}
              size="small"
            >
              Sign In
            </Button>
          )}
        </Box>

        {/* User Menu */}
        <Menu
          anchorEl={userMenuAnchor}
          open={Boolean(userMenuAnchor)}
          onClose={handleUserMenuClose}
          anchorOrigin={{
            vertical: 'bottom',
            horizontal: 'right',
          }}
          transformOrigin={{
            vertical: 'top',
            horizontal: 'right',
          }}
        >
          <MenuItem onClick={handleDashboardClick}>
            <AccountIcon sx={{ mr: 2 }} />
            Dashboard
          </MenuItem>
          <MenuItem onClick={handleProfileClick}>
            <AccountIcon sx={{ mr: 2 }} />
            Profile
          </MenuItem>
          <MenuItem onClick={handleSettingsClick}>
            <SettingsIcon sx={{ mr: 2 }} />
            Settings
          </MenuItem>
          <MenuItem onClick={handleLogout}>
            <LogoutIcon sx={{ mr: 2 }} />
            Sign Out
          </MenuItem>
        </Menu>

        {/* Theme Menu */}
        <Menu
          anchorEl={themeMenuAnchor}
          open={Boolean(themeMenuAnchor)}
          onClose={handleThemeMenuClose}
          anchorOrigin={{
            vertical: 'bottom',
            horizontal: 'right',
          }}
          transformOrigin={{
            vertical: 'top',
            horizontal: 'right',
          }}
        >
          <MenuItem
            onClick={() => {
              setThemeMode('light');
              handleThemeMenuClose();
            }}
            selected={mode === 'light'}
          >
            <LightModeIcon sx={{ mr: 2 }} />
            Light Mode
          </MenuItem>
          <MenuItem
            onClick={() => {
              setThemeMode('dark');
              handleThemeMenuClose();
            }}
            selected={mode === 'dark'}
          >
            <DarkModeIcon sx={{ mr: 2 }} />
            Dark Mode
          </MenuItem>
          <MenuItem
            onClick={() => {
              setThemeMode('system');
              handleThemeMenuClose();
            }}
            selected={mode === 'system'}
          >
            <SystemIcon sx={{ mr: 2 }} />
            System Theme
          </MenuItem>
        </Menu>

        {/* Notifications Menu */}
        <Menu
          anchorEl={notificationMenuAnchor}
          open={Boolean(notificationMenuAnchor)}
          onClose={handleNotificationMenuClose}
          anchorOrigin={{
            vertical: 'bottom',
            horizontal: 'right',
          }}
          transformOrigin={{
            vertical: 'top',
            horizontal: 'right',
          }}
          PaperProps={{
            sx: { width: 320, maxHeight: 400 },
          }}
        >
          <MenuItem>
            <Box>
              <Typography variant="body2" fontWeight="medium">
                New document available
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Charlotte Zoning Ordinance has been updated
              </Typography>
            </Box>
          </MenuItem>
          <MenuItem>
            <Box>
              <Typography variant="body2" fontWeight="medium">
                Chat conversation saved
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Your conversation about building permits has been saved
              </Typography>
            </Box>
          </MenuItem>
          <MenuItem>
            <Box>
              <Typography variant="body2" fontWeight="medium">
                New municipality added
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Raleigh is now available in the system
              </Typography>
            </Box>
          </MenuItem>
        </Menu>
      </Toolbar>
    </AppBar>
  );
};
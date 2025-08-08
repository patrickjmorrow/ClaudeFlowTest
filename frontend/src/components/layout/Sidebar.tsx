import React, { useState } from 'react';
import {
  Drawer,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Divider,
  Box,
  Typography,
  Collapse,
  Badge,
  useTheme,
  useMediaQuery,
} from '@mui/material';
import {
  Home as HomeIcon,
  Search as SearchIcon,
  Chat as ChatIcon,
  Dashboard as DashboardIcon,
  History as HistoryIcon,
  Bookmark as BookmarkIcon,
  Settings as SettingsIcon,
  AdminPanelSettings as AdminIcon,
  LocationCity as MunicipalityIcon,
  Description as DocumentIcon,
  RequestPage as RequestIcon,
  ExpandLess,
  ExpandMore,
  Notifications as NotificationsIcon,
  Help as HelpIcon,
  Info as InfoIcon,
} from '@mui/icons-material';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth, useRoleAccess } from '@/contexts/AuthContext';

const DRAWER_WIDTH = 260;

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

interface NavigationItem {
  id: string;
  label: string;
  icon: React.ElementType;
  path?: string;
  badge?: number;
  children?: NavigationItem[];
  roles?: string[];
  requiresAuth?: boolean;
}

const navigationItems: NavigationItem[] = [
  {
    id: 'home',
    label: 'Home',
    icon: HomeIcon,
    path: '/',
  },
  {
    id: 'search',
    label: 'Search Documents',
    icon: SearchIcon,
    path: '/search',
  },
  {
    id: 'chat',
    label: 'AI Assistant',
    icon: ChatIcon,
    path: '/chat',
    requiresAuth: true,
  },
  {
    id: 'user-section',
    label: 'User',
    icon: DashboardIcon,
    requiresAuth: true,
    children: [
      {
        id: 'dashboard',
        label: 'Dashboard',
        icon: DashboardIcon,
        path: '/dashboard',
        requiresAuth: true,
      },
      {
        id: 'history',
        label: 'Search History',
        icon: HistoryIcon,
        path: '/history',
        requiresAuth: true,
      },
      {
        id: 'bookmarks',
        label: 'Bookmarks',
        icon: BookmarkIcon,
        path: '/bookmarks',
        badge: 5,
        requiresAuth: true,
      },
    ],
  },
  {
    id: 'admin-section',
    label: 'Administration',
    icon: AdminIcon,
    roles: ['admin'],
    requiresAuth: true,
    children: [
      {
        id: 'admin-dashboard',
        label: 'Admin Dashboard',
        icon: AdminIcon,
        path: '/admin',
        roles: ['admin'],
        requiresAuth: true,
      },
      {
        id: 'municipalities',
        label: 'Municipalities',
        icon: MunicipalityIcon,
        path: '/admin/municipalities',
        roles: ['admin'],
        requiresAuth: true,
      },
      {
        id: 'documents',
        label: 'Document Management',
        icon: DocumentIcon,
        path: '/admin/documents',
        roles: ['admin'],
        requiresAuth: true,
      },
      {
        id: 'requests',
        label: 'Municipality Requests',
        icon: RequestIcon,
        path: '/admin/requests',
        badge: 3,
        roles: ['admin'],
        requiresAuth: true,
      },
    ],
  },
  {
    id: 'request-municipality',
    label: 'Request Municipality',
    icon: RequestIcon,
    path: '/request-municipality',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: SettingsIcon,
    path: '/settings',
    requiresAuth: true,
  },
  {
    id: 'help',
    label: 'Help & Support',
    icon: HelpIcon,
    path: '/help',
  },
];

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose }) => {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down('md'));
  const location = useLocation();
  const navigate = useNavigate();
  
  const { isAuthenticated } = useAuth();
  const { canAccess, userRole } = useRoleAccess();
  
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    'user-section': true,
    'admin-section': true,
  });

  const handleSectionToggle = (sectionId: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [sectionId]: !prev[sectionId],
    }));
  };

  const handleNavigation = (path: string) => {
    navigate(path);
    if (isMobile) {
      onClose();
    }
  };

  const isItemVisible = (item: NavigationItem): boolean => {
    // Check authentication requirement
    if (item.requiresAuth && !isAuthenticated) {
      return false;
    }

    // Check role requirement
    if (item.roles && item.roles.length > 0) {
      return canAccess(item.roles as any);
    }

    return true;
  };

  const isItemActive = (path?: string): boolean => {
    if (!path) return false;
    if (path === '/') return location.pathname === '/';
    return location.pathname.startsWith(path);
  };

  const renderNavigationItem = (item: NavigationItem, level = 0) => {
    if (!isItemVisible(item)) {
      return null;
    }

    const hasChildren = item.children && item.children.length > 0;
    const isExpanded = expandedSections[item.id];
    const isActive = isItemActive(item.path);
    const Icon = item.icon;

    if (hasChildren) {
      return (
        <React.Fragment key={item.id}>
          <ListItem disablePadding>
            <ListItemButton
              onClick={() => handleSectionToggle(item.id)}
              sx={{
                pl: 2 + level * 2,
                py: 1.25,
                borderRadius: 1,
                mx: 1,
                mb: 0.5,
                '&:hover': {
                  backgroundColor: theme.palette.action.hover,
                },
              }}
            >
              <ListItemIcon sx={{ minWidth: 40 }}>
                <Icon fontSize="small" />
              </ListItemIcon>
              <ListItemText
                primary={item.label}
                primaryTypographyProps={{
                  fontSize: '0.875rem',
                  fontWeight: 500,
                }}
              />
              {isExpanded ? <ExpandLess /> : <ExpandMore />}
            </ListItemButton>
          </ListItem>
          <Collapse in={isExpanded} timeout="auto" unmountOnExit>
            <List disablePadding>
              {item.children
                ?.filter(isItemVisible)
                .map(child => renderNavigationItem(child, level + 1))}
            </List>
          </Collapse>
        </React.Fragment>
      );
    }

    return (
      <ListItem key={item.id} disablePadding>
        <ListItemButton
          onClick={() => item.path && handleNavigation(item.path)}
          selected={isActive}
          sx={{
            pl: 2 + level * 2,
            py: 1.25,
            borderRadius: 1,
            mx: 1,
            mb: 0.5,
            '&:hover': {
              backgroundColor: theme.palette.action.hover,
            },
            '&.Mui-selected': {
              backgroundColor: theme.palette.primary.main,
              color: theme.palette.primary.contrastText,
              '&:hover': {
                backgroundColor: theme.palette.primary.dark,
              },
              '& .MuiListItemIcon-root': {
                color: theme.palette.primary.contrastText,
              },
            },
          }}
        >
          <ListItemIcon sx={{ minWidth: 40 }}>
            {item.badge ? (
              <Badge badgeContent={item.badge} color="error">
                <Icon fontSize="small" />
              </Badge>
            ) : (
              <Icon fontSize="small" />
            )}
          </ListItemIcon>
          <ListItemText
            primary={item.label}
            primaryTypographyProps={{
              fontSize: '0.875rem',
              fontWeight: isActive ? 600 : 400,
            }}
          />
        </ListItemButton>
      </ListItem>
    );
  };

  const drawerContent = (
    <Box sx={{ overflow: 'auto', height: '100%' }}>
      {/* App Info */}
      <Box sx={{ p: 2, borderBottom: `1px solid ${theme.palette.divider}` }}>
        <Typography variant="h6" sx={{ fontWeight: 600, mb: 0.5 }}>
          UDO Assistant
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Municipal Development Resources
        </Typography>
        {isAuthenticated && (
          <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
            Role: {userRole?.toUpperCase()}
          </Typography>
        )}
      </Box>

      {/* Navigation Items */}
      <List sx={{ pt: 1 }}>
        {navigationItems.map(item => renderNavigationItem(item))}
      </List>

      {/* Footer */}
      <Box
        sx={{
          mt: 'auto',
          p: 2,
          borderTop: `1px solid ${theme.palette.divider}`,
        }}
      >
        <Typography variant="caption" color="text.secondary">
          Version 1.0.0
        </Typography>
      </Box>
    </Box>
  );

  if (isMobile) {
    return (
      <Drawer
        variant="temporary"
        anchor="left"
        open={isOpen}
        onClose={onClose}
        ModalProps={{
          keepMounted: true, // Better performance on mobile
        }}
        sx={{
          '& .MuiDrawer-paper': {
            boxSizing: 'border-box',
            width: DRAWER_WIDTH,
            backgroundColor: theme.palette.background.paper,
          },
        }}
      >
        {drawerContent}
      </Drawer>
    );
  }

  return (
    <Drawer
      variant="persistent"
      anchor="left"
      open={isOpen}
      sx={{
        width: isOpen ? DRAWER_WIDTH : 0,
        flexShrink: 0,
        transition: theme.transitions.create('width', {
          easing: theme.transitions.easing.sharp,
          duration: theme.transitions.duration.enteringScreen,
        }),
        '& .MuiDrawer-paper': {
          width: DRAWER_WIDTH,
          boxSizing: 'border-box',
          backgroundColor: theme.palette.background.paper,
          borderRight: `1px solid ${theme.palette.divider}`,
          transition: theme.transitions.create('width', {
            easing: theme.transitions.easing.sharp,
            duration: theme.transitions.duration.enteringScreen,
          }),
        },
      }}
    >
      {drawerContent}
    </Drawer>
  );
};
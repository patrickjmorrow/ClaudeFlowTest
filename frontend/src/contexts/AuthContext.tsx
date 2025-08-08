import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  PublicClientApplication,
  AccountInfo,
  AuthenticationResult,
  SilentRequest,
  RedirectRequest,
  PopupRequest,
} from '@azure/msal-browser';
import { MsalProvider, useMsal, useAccount } from '@azure/msal-react';
import { User, UserRole } from '@/types';

// MSAL Configuration
const msalConfig = {
  auth: {
    clientId: process.env.REACT_APP_MSAL_CLIENT_ID || '',
    authority: process.env.REACT_APP_MSAL_AUTHORITY || '',
    redirectUri: process.env.REACT_APP_MSAL_REDIRECT_URI || window.location.origin,
  },
  cache: {
    cacheLocation: 'localStorage' as const,
    storeAuthStateInCookie: false,
  },
};

const loginRequest: RedirectRequest = {
  scopes: ['openid', 'profile', 'email', 'User.Read'],
};

export const msalInstance = new PublicClientApplication(msalConfig);

interface AuthContextType {
  user: User | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
  getAccessToken: () => Promise<string | null>;
  hasRole: (role: UserRole) => boolean;
  hasAnyRole: (roles: UserRole[]) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  return (
    <MsalProvider instance={msalInstance}>
      <AuthProviderInner>{children}</AuthProviderInner>
    </MsalProvider>
  );
};

const AuthProviderInner: React.FC<AuthProviderProps> = ({ children }) => {
  const { instance, accounts, inProgress } = useMsal();
  const account = useAccount(accounts[0] || {});
  
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const isAuthenticated = Boolean(account && user);

  useEffect(() => {
    if (account && !user) {
      fetchUserProfile(account);
    } else if (!account) {
      setUser(null);
      setIsLoading(false);
    }
  }, [account, user]);

  const fetchUserProfile = async (account: AccountInfo) => {
    try {
      setIsLoading(true);
      
      // Get access token for Microsoft Graph
      const tokenRequest: SilentRequest = {
        scopes: ['User.Read'],
        account: account,
      };

      const response = await instance.acquireTokenSilent(tokenRequest);
      
      // Fetch user profile from Microsoft Graph
      const graphResponse = await fetch('https://graph.microsoft.com/v1.0/me', {
        headers: {
          Authorization: `Bearer ${response.accessToken}`,
        },
      });

      const graphUser = await graphResponse.json();

      // Fetch additional user data from your backend API
      const userResponse = await fetch(`/api/users/${account.localAccountId}`, {
        headers: {
          Authorization: `Bearer ${response.accessToken}`,
        },
      });

      let userData: Partial<User> = {};
      if (userResponse.ok) {
        userData = await userResponse.json();
      }

      // Create user object
      const fullUser: User = {
        id: account.localAccountId || account.homeAccountId,
        email: account.username || graphUser.mail || graphUser.userPrincipalName,
        name: account.name || graphUser.displayName,
        role: userData.role || 'citizen', // Default role
        preferredMunicipalities: userData.preferredMunicipalities || [],
        settings: userData.settings || {
          theme: 'system',
          language: 'en',
          notifications: {
            emailUpdates: true,
            documentAlerts: true,
            chatNotifications: true,
          },
          searchPreferences: {
            defaultFilters: {},
            resultsPerPage: 20,
            sortBy: 'relevance',
            savedSearches: [],
          },
        },
        createdAt: userData.createdAt || new Date(),
        lastLoginAt: new Date(),
      };

      setUser(fullUser);
    } catch (error) {
      console.error('Error fetching user profile:', error);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (): Promise<void> => {
    try {
      setIsLoading(true);
      await instance.loginRedirect(loginRequest);
    } catch (error) {
      console.error('Login error:', error);
      setIsLoading(false);
    }
  };

  const logout = async (): Promise<void> => {
    try {
      const logoutRequest = {
        account: account,
        mainWindowRedirectUri: window.location.origin,
      };
      await instance.logoutRedirect(logoutRequest);
      setUser(null);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  const getAccessToken = async (): Promise<string | null> => {
    if (!account) return null;

    try {
      const tokenRequest: SilentRequest = {
        scopes: ['User.Read'],
        account: account,
      };

      const response = await instance.acquireTokenSilent(tokenRequest);
      return response.accessToken;
    } catch (error) {
      console.error('Error getting access token:', error);
      return null;
    }
  };

  const hasRole = (role: UserRole): boolean => {
    return user?.role === role;
  };

  const hasAnyRole = (roles: UserRole[]): boolean => {
    return user ? roles.includes(user.role) : false;
  };

  const contextValue: AuthContextType = {
    user,
    isAuthenticated,
    isLoading: isLoading || inProgress !== 'none',
    login,
    logout,
    getAccessToken,
    hasRole,
    hasAnyRole,
  };

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};

// Higher-order component for protected routes
export const withAuth = <P extends object>(
  Component: React.ComponentType<P>,
  allowedRoles?: UserRole[]
) => {
  return (props: P) => {
    const { isAuthenticated, user, isLoading } = useAuth();

    if (isLoading) {
      return <div>Loading...</div>; // Replace with proper loading component
    }

    if (!isAuthenticated) {
      return <div>Please log in to access this page.</div>; // Replace with login component
    }

    if (allowedRoles && user && !allowedRoles.includes(user.role)) {
      return <div>You don't have permission to access this page.</div>; // Replace with proper error component
    }

    return <Component {...props} />;
  };
};

// Hook for role-based rendering
export const useRoleAccess = () => {
  const { user, hasRole, hasAnyRole } = useAuth();

  const canAccess = (roles: UserRole | UserRole[]): boolean => {
    if (!user) return false;
    
    if (Array.isArray(roles)) {
      return hasAnyRole(roles);
    }
    
    return hasRole(roles);
  };

  const isAdmin = () => hasRole('admin');
  const isProfessional = () => hasRole('professional');
  const isCitizen = () => hasRole('citizen');

  return {
    canAccess,
    isAdmin,
    isProfessional,
    isCitizen,
    userRole: user?.role,
  };
};
import React, { createContext, useContext, useState, useEffect } from 'react';
import { UserSummary, OrganizationSummary } from '@leadfinder/shared';
import { apiClient } from '../lib/api';

interface AuthContextType {
  user: UserSummary | null;
  organization: OrganizationSummary | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (token: string, refreshToken: string, user: UserSummary, org: OrganizationSummary) => void;
  logout: () => void;
  updateUser: (user: Partial<UserSummary>) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserSummary | null>(null);
  const [organization, setOrganization] = useState<OrganizationSummary | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const initAuth = async () => {
      const token = localStorage.getItem('leadfinder_token');
      const savedUser = localStorage.getItem('leadfinder_user');
      const savedOrg = localStorage.getItem('leadfinder_org');

      if (token && savedUser && savedOrg) {
        try {
          setUser(JSON.parse(savedUser));
          setOrganization(JSON.parse(savedOrg));
          // Verify with backend
          const res = await apiClient<{ user: UserSummary; organization: OrganizationSummary }>('/auth/me');
          if (res.success && res.data) {
            setUser(res.data.user);
            setOrganization(res.data.organization);
            localStorage.setItem('leadfinder_user', JSON.stringify(res.data.user));
            localStorage.setItem('leadfinder_org', JSON.stringify(res.data.organization));
          }
        } catch (e) {
          console.warn('Session verification fallback to local stored state');
        }
      }
      setIsLoading(false);
    };

    initAuth();
  }, []);

  const login = (token: string, refreshToken: string, newUser: UserSummary, newOrg: OrganizationSummary) => {
    localStorage.setItem('leadfinder_token', token);
    localStorage.setItem('leadfinder_refresh_token', refreshToken);
    localStorage.setItem('leadfinder_user', JSON.stringify(newUser));
    localStorage.setItem('leadfinder_org', JSON.stringify(newOrg));
    setUser(newUser);
    setOrganization(newOrg);
  };

  const logout = () => {
    localStorage.removeItem('leadfinder_token');
    localStorage.removeItem('leadfinder_refresh_token');
    localStorage.removeItem('leadfinder_user');
    localStorage.removeItem('leadfinder_org');
    setUser(null);
    setOrganization(null);
  };

  const updateUser = (updated: Partial<UserSummary>) => {
    if (user) {
      const merged = { ...user, ...updated };
      setUser(merged);
      localStorage.setItem('leadfinder_user', JSON.stringify(merged));
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        organization,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};

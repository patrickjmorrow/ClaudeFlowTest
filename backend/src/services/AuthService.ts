import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { CosmosClient, Container } from '@azure/cosmos';
import { config } from '@/config';
import { User, UserRole, UserPreferences } from '@/models';
import { generateId, isEmail } from '@/utils/helpers';
import { logger } from '@/utils/logger';
import { UnauthorizedError, ValidationError, ConflictError, NotFoundError } from '@/utils/errors';

export interface JWTPayload {
  userId: string;
  email: string;
  role: UserRole;
  municipalityAccess: string[];
  iat?: number;
  exp?: number;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  tokenType: 'Bearer';
}

export interface LoginRequest {
  email: string;
  password?: string;
  azureToken?: string; // For Azure AD authentication
}

export interface RegisterRequest {
  email: string;
  name: string;
  password?: string;
  role?: UserRole;
  municipalityAccess?: string[];
}

export class AuthService {
  private cosmosClient: CosmosClient;
  private usersContainer: Container;
  private refreshTokensContainer: Container;
  private userCache = new Map<string, User>();

  constructor() {
    this.cosmosClient = new CosmosClient({
      endpoint: config.azure.cosmosDb.endpoint,
      key: process.env.AZURE_COSMOS_KEY!
    });

    const database = this.cosmosClient.database(config.azure.cosmosDb.databaseName);
    this.usersContainer = database.container('users');
    this.refreshTokensContainer = database.container('refresh-tokens');
  }

  /**
   * Register new user
   */
  async register(data: RegisterRequest): Promise<{ user: User; tokens: AuthTokens }> {
    try {
      // Validate input
      this.validateRegistrationData(data);

      // Check if user already exists
      await this.checkEmailConflict(data.email);

      const now = new Date();
      let passwordHash: string | undefined;

      // Hash password if provided (local auth)
      if (data.password) {
        passwordHash = await bcrypt.hash(data.password, 12);
      }

      const user: User = {
        id: generateId(),
        email: data.email.toLowerCase().trim(),
        name: data.name.trim(),
        role: data.role || UserRole.USER,
        municipalityAccess: data.municipalityAccess || [],
        permissions: this.getDefaultPermissions(data.role || UserRole.USER),
        createdAt: now,
        updatedAt: now,
        isActive: true,
        preferences: this.getDefaultPreferences(),
        metadata: {
          passwordHash,
          registrationMethod: data.password ? 'local' : 'azure_ad'
        }
      };

      // Save user
      const { resource } = await this.usersContainer.items.create(user);
      const createdUser = this.sanitizeUser(resource!);

      // Generate tokens
      const tokens = await this.generateTokens(createdUser);

      // Update cache
      this.userCache.set(createdUser.id, createdUser);

      logger.info('User registered successfully', {
        userId: createdUser.id,
        email: createdUser.email,
        role: createdUser.role
      });

      return { user: createdUser, tokens };

    } catch (error) {
      logger.error('User registration failed', error, { email: data.email });
      throw error;
    }
  }

  /**
   * Login user
   */
  async login(data: LoginRequest): Promise<{ user: User; tokens: AuthTokens }> {
    try {
      this.validateLoginData(data);

      let user: User;

      if (data.azureToken) {
        // Azure AD authentication
        user = await this.authenticateWithAzureAD(data.azureToken);
      } else if (data.password) {
        // Local authentication
        user = await this.authenticateWithPassword(data.email, data.password);
      } else {
        throw new ValidationError('Either password or Azure token is required');
      }

      // Check if user is active
      if (!user.isActive) {
        throw new UnauthorizedError('User account is deactivated');
      }

      // Update last login
      await this.updateUser(user.id, { lastLoginAt: new Date() });

      // Generate tokens
      const tokens = await this.generateTokens(user);

      logger.info('User logged in successfully', {
        userId: user.id,
        email: user.email,
        authMethod: data.azureToken ? 'azure_ad' : 'local'
      });

      return { user, tokens };

    } catch (error) {
      logger.error('User login failed', error, { email: data.email });
      throw error;
    }
  }

  /**
   * Refresh access token
   */
  async refreshToken(refreshToken: string): Promise<AuthTokens> {
    try {
      // Verify refresh token
      const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET!) as JWTPayload;

      // Check if refresh token exists in database
      const tokenRecord = await this.getRefreshToken(refreshToken);
      if (!tokenRecord || tokenRecord.expiresAt < new Date()) {
        throw new UnauthorizedError('Invalid or expired refresh token');
      }

      // Get user
      const user = await this.getUserById(payload.userId);

      // Generate new tokens
      const tokens = await this.generateTokens(user);

      // Revoke old refresh token
      await this.revokeRefreshToken(refreshToken);

      logger.info('Token refreshed successfully', { userId: user.id });

      return tokens;

    } catch (error) {
      logger.error('Token refresh failed', error);
      throw new UnauthorizedError('Invalid refresh token');
    }
  }

  /**
   * Logout user (revoke refresh token)
   */
  async logout(refreshToken: string): Promise<void> {
    try {
      await this.revokeRefreshToken(refreshToken);
      logger.info('User logged out successfully');
    } catch (error) {
      logger.warn('Logout warning', error);
      // Don't throw error for logout failures
    }
  }

  /**
   * Verify access token and get user
   */
  async verifyToken(token: string): Promise<User> {
    try {
      const payload = jwt.verify(token, process.env.JWT_SECRET!) as JWTPayload;
      return await this.getUserById(payload.userId);
    } catch (error) {
      throw new UnauthorizedError('Invalid or expired token');
    }
  }

  /**
   * Get user by ID
   */
  async getUserById(userId: string): Promise<User> {
    try {
      // Check cache first
      const cached = this.userCache.get(userId);
      if (cached) {
        return cached;
      }

      const { resource } = await this.usersContainer.item(userId, userId).read<User>();
      
      if (!resource) {
        throw new NotFoundError('User');
      }

      const user = this.sanitizeUser(resource);
      
      // Update cache
      this.userCache.set(userId, user);

      return user;

    } catch (error) {
      logger.error('Failed to get user', error, { userId });
      throw error;
    }
  }

  /**
   * Get user by email
   */
  async getUserByEmail(email: string): Promise<User | null> {
    try {
      const querySpec = {
        query: 'SELECT * FROM c WHERE c.email = @email',
        parameters: [{ name: '@email', value: email.toLowerCase() }]
      };

      const { resources } = await this.usersContainer.items.query(querySpec).fetchAll();
      
      if (resources.length === 0) {
        return null;
      }

      const user = this.sanitizeUser(resources[0] as User);
      
      // Update cache
      this.userCache.set(user.id, user);

      return user;

    } catch (error) {
      logger.error('Failed to get user by email', error, { email });
      throw error;
    }
  }

  /**
   * Update user
   */
  async updateUser(userId: string, updates: Partial<User>): Promise<User> {
    try {
      const existing = await this.getUserById(userId);

      const updated: User = {
        ...existing,
        ...updates,
        updatedAt: new Date(),
        // Preserve immutable fields
        id: existing.id,
        createdAt: existing.createdAt,
        email: existing.email // Email updates require special handling
      };

      const { resource } = await this.usersContainer.item(userId, userId).replace(updated);
      const sanitizedUser = this.sanitizeUser(resource!);

      // Update cache
      this.userCache.set(userId, sanitizedUser);

      logger.info('User updated successfully', { userId });

      return sanitizedUser;

    } catch (error) {
      logger.error('Failed to update user', error, { userId });
      throw error;
    }
  }

  /**
   * Change user password
   */
  async changePassword(userId: string, currentPassword: string, newPassword: string): Promise<void> {
    try {
      const { resource } = await this.usersContainer.item(userId, userId).read<User>();
      
      if (!resource) {
        throw new NotFoundError('User');
      }

      const currentHash = resource.metadata?.passwordHash;
      if (!currentHash) {
        throw new ValidationError('User does not have a password set');
      }

      // Verify current password
      const isValidPassword = await bcrypt.compare(currentPassword, currentHash);
      if (!isValidPassword) {
        throw new UnauthorizedError('Current password is incorrect');
      }

      // Hash new password
      const newPasswordHash = await bcrypt.hash(newPassword, 12);

      // Update user
      const updated = {
        ...resource,
        updatedAt: new Date(),
        metadata: {
          ...resource.metadata,
          passwordHash: newPasswordHash
        }
      };

      await this.usersContainer.item(userId, userId).replace(updated);

      // Clear cache
      this.userCache.delete(userId);

      logger.info('Password changed successfully', { userId });

    } catch (error) {
      logger.error('Failed to change password', error, { userId });
      throw error;
    }
  }

  /**
   * Check if user has permission
   */
  hasPermission(user: User, permission: string): boolean {
    return user.permissions.includes(permission) || 
           user.role === UserRole.SUPER_ADMIN;
  }

  /**
   * Check if user has access to municipality
   */
  hasAccessToMunicipality(user: User, municipalityId: string): boolean {
    return user.role === UserRole.SUPER_ADMIN ||
           user.role === UserRole.ADMIN ||
           user.municipalityAccess.includes(municipalityId);
  }

  /**
   * Grant municipality access
   */
  async grantMunicipalityAccess(userId: string, municipalityId: string): Promise<User> {
    const user = await this.getUserById(userId);
    
    if (!user.municipalityAccess.includes(municipalityId)) {
      const updatedAccess = [...user.municipalityAccess, municipalityId];
      return await this.updateUser(userId, { municipalityAccess: updatedAccess });
    }

    return user;
  }

  /**
   * Revoke municipality access
   */
  async revokeMunicipalityAccess(userId: string, municipalityId: string): Promise<User> {
    const user = await this.getUserById(userId);
    
    const updatedAccess = user.municipalityAccess.filter(id => id !== municipalityId);
    return await this.updateUser(userId, { municipalityAccess: updatedAccess });
  }

  /**
   * Authenticate with password
   */
  private async authenticateWithPassword(email: string, password: string): Promise<User> {
    const user = await this.getUserByEmail(email);
    
    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordHash = user.metadata?.passwordHash;
    if (!passwordHash) {
      throw new UnauthorizedError('Password authentication not available for this user');
    }

    const isValidPassword = await bcrypt.compare(password, passwordHash);
    if (!isValidPassword) {
      throw new UnauthorizedError('Invalid email or password');
    }

    return user;
  }

  /**
   * Authenticate with Azure AD token (simplified)
   */
  private async authenticateWithAzureAD(azureToken: string): Promise<User> {
    // This would typically verify the Azure AD token and extract user info
    // For now, this is a placeholder implementation
    
    try {
      // Decode token (in production, you'd verify signature)
      const decoded = jwt.decode(azureToken) as any;
      
      if (!decoded || !decoded.email) {
        throw new UnauthorizedError('Invalid Azure AD token');
      }

      // Find or create user
      let user = await this.getUserByEmail(decoded.email);
      
      if (!user) {
        // Auto-register Azure AD user
        user = await this.createAzureADUser(decoded);
      } else {
        // Update Azure AD info
        await this.updateUser(user.id, {
          azureObjectId: decoded.oid,
          tenantId: decoded.tid,
          name: decoded.name || user.name
        });
      }

      return user;

    } catch (error) {
      logger.error('Azure AD authentication failed', error);
      throw new UnauthorizedError('Azure AD authentication failed');
    }
  }

  /**
   * Create Azure AD user
   */
  private async createAzureADUser(azureData: any): Promise<User> {
    const now = new Date();
    
    const user: User = {
      id: generateId(),
      email: azureData.email.toLowerCase(),
      name: azureData.name || azureData.email,
      role: UserRole.USER,
      azureObjectId: azureData.oid,
      tenantId: azureData.tid,
      municipalityAccess: [],
      permissions: this.getDefaultPermissions(UserRole.USER),
      createdAt: now,
      updatedAt: now,
      isActive: true,
      preferences: this.getDefaultPreferences(),
      metadata: {
        registrationMethod: 'azure_ad'
      }
    };

    const { resource } = await this.usersContainer.items.create(user);
    return this.sanitizeUser(resource!);
  }

  /**
   * Generate access and refresh tokens
   */
  private async generateTokens(user: User): Promise<AuthTokens> {
    const payload: JWTPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      municipalityAccess: user.municipalityAccess
    };

    // Generate access token
    const accessToken = jwt.sign(payload, process.env.JWT_SECRET!, {
      expiresIn: config.auth.jwt.expiresIn
    });

    // Generate refresh token
    const refreshToken = jwt.sign(payload, process.env.JWT_REFRESH_SECRET!, {
      expiresIn: config.auth.jwt.refreshExpiresIn
    });

    // Store refresh token
    await this.storeRefreshToken(refreshToken, user.id);

    return {
      accessToken,
      refreshToken,
      expiresIn: 24 * 60 * 60, // 24 hours in seconds
      tokenType: 'Bearer'
    };
  }

  /**
   * Store refresh token
   */
  private async storeRefreshToken(token: string, userId: string): Promise<void> {
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7); // 7 days

    const tokenRecord = {
      id: generateId(),
      token,
      userId,
      createdAt: new Date(),
      expiresAt,
      isActive: true
    };

    await this.refreshTokensContainer.items.create(tokenRecord);
  }

  /**
   * Get refresh token record
   */
  private async getRefreshToken(token: string): Promise<any> {
    const querySpec = {
      query: 'SELECT * FROM c WHERE c.token = @token AND c.isActive = true',
      parameters: [{ name: '@token', value: token }]
    };

    const { resources } = await this.refreshTokensContainer.items.query(querySpec).fetchAll();
    return resources[0] || null;
  }

  /**
   * Revoke refresh token
   */
  private async revokeRefreshToken(token: string): Promise<void> {
    const tokenRecord = await this.getRefreshToken(token);
    if (tokenRecord) {
      await this.refreshTokensContainer.item(tokenRecord.id, tokenRecord.id).delete();
    }
  }

  /**
   * Remove sensitive data from user object
   */
  private sanitizeUser(user: User): User {
    const { metadata, ...sanitized } = user;
    return sanitized as User;
  }

  /**
   * Get default permissions for role
   */
  private getDefaultPermissions(role: UserRole): string[] {
    switch (role) {
      case UserRole.SUPER_ADMIN:
        return ['*']; // All permissions
      case UserRole.ADMIN:
        return [
          'municipalities.read',
          'municipalities.write',
          'users.read',
          'users.write',
          'documents.read',
          'documents.write',
          'search.read',
          'chat.read',
          'chat.write'
        ];
      case UserRole.MUNICIPALITY_ADMIN:
        return [
          'municipalities.read',
          'documents.read',
          'documents.write',
          'search.read',
          'chat.read',
          'chat.write'
        ];
      case UserRole.USER:
      default:
        return [
          'search.read',
          'chat.read',
          'chat.write'
        ];
    }
  }

  /**
   * Get default user preferences
   */
  private getDefaultPreferences(): UserPreferences {
    return {
      theme: 'light',
      language: 'en',
      notifications: {
        email: true,
        browser: true
      },
      searchSettings: {
        resultsPerPage: 20
      }
    };
  }

  /**
   * Validate registration data
   */
  private validateRegistrationData(data: RegisterRequest): void {
    if (!data.email || !isEmail(data.email)) {
      throw new ValidationError('Valid email is required');
    }

    if (!data.name || data.name.trim().length < 2) {
      throw new ValidationError('Name must be at least 2 characters');
    }

    if (data.password && data.password.length < 8) {
      throw new ValidationError('Password must be at least 8 characters');
    }
  }

  /**
   * Validate login data
   */
  private validateLoginData(data: LoginRequest): void {
    if (!data.email || !isEmail(data.email)) {
      throw new ValidationError('Valid email is required');
    }
  }

  /**
   * Check for email conflicts
   */
  private async checkEmailConflict(email: string): Promise<void> {
    const existing = await this.getUserByEmail(email);
    if (existing) {
      throw new ConflictError('Email already registered');
    }
  }

  /**
   * Clear cache
   */
  clearCache(): void {
    this.userCache.clear();
  }
}
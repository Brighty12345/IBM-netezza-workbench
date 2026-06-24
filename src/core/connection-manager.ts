/**
 * Connection Manager
 * Handles multiple Netezza database connections, credentials, and connection pooling
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';
import { Pool } from 'ibm-netezza';
import { NetezzaConnection, NetezzaPoolConfig, ConnectionStatus } from '../types/netezza-types';

export class ConnectionManager {
  private connections: Map<string, NetezzaConnection> = new Map();
  private pools: Map<string, Pool> = new Map();
  private connectionStatus: Map<string, ConnectionStatus> = new Map();
  private context: vscode.ExtensionContext;
  // Track temporary pools created for specific databases
  private tempPools: Map<string, Pool> = new Map();

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.loadConnections();
  }

  /**
   * Load connections from extension storage (automatically cleared on uninstall)
   */
  private loadConnections(): void {
    const storageUri = this.context.globalStorageUri;
    
    try {
      const connectionsFile = path.join(storageUri.fsPath, 'connections.json');
      let savedConnections: NetezzaConnection[] = [];
      
      // Try to load from file storage first
      if (fs.existsSync(connectionsFile)) {
        const data = fs.readFileSync(connectionsFile, 'utf8');
        savedConnections = JSON.parse(data) as NetezzaConnection[];
      } else {
        // Check for old data in globalState and migrate
        const oldGlobalState = this.context.globalState.get<NetezzaConnection[]>('netezza.connections', []);
        if (oldGlobalState.length > 0) {
          savedConnections = oldGlobalState;
          // Clear old globalState
          this.context.globalState.update('netezza.connections', undefined);
        } else {
          // Check for even older data in settings
          const config = vscode.workspace.getConfiguration('netezza');
          const oldSettings = config.get<NetezzaConnection[]>('connections', []);
          if (oldSettings.length > 0) {
            savedConnections = oldSettings;
            // Clear old settings
            config.update('connections', [], vscode.ConfigurationTarget.Global);
          }
        }
        
        // Save to new file storage if we migrated data
        if (savedConnections.length > 0) {
          if (!fs.existsSync(storageUri.fsPath)) {
            fs.mkdirSync(storageUri.fsPath, { recursive: true });
          }
          fs.writeFileSync(connectionsFile, JSON.stringify(savedConnections, null, 2), 'utf8');
        }
      }
      
      savedConnections.forEach(conn => {
        this.connections.set(conn.id, conn);
        this.connectionStatus.set(conn.id, { id: conn.id, connected: false });
      });
    } catch (error) {
      // Silently fail if storage doesn't exist yet
    }
  }

  /**
   * Save connections to extension storage (automatically cleared on uninstall)
   */
  private async saveConnections(): Promise<void> {
    const storageUri = this.context.globalStorageUri;
    
    try {
      // Ensure storage directory exists
      if (!fs.existsSync(storageUri.fsPath)) {
        fs.mkdirSync(storageUri.fsPath, { recursive: true });
      }
      
      const connectionsArray = Array.from(this.connections.values()).map(conn => {
        // Don't save passwords in file
        const { password, ...connWithoutPassword } = conn;
        return connWithoutPassword;
      });
      
      const connectionsFile = path.join(storageUri.fsPath, 'connections.json');
      fs.writeFileSync(connectionsFile, JSON.stringify(connectionsArray, null, 2), 'utf8');
    } catch (error) {
      // Silently fail
    }
  }

  /**
   * Add a new connection
   */
  async addConnection(connection: NetezzaConnection): Promise<void> {
    // Generate ID if not provided
    if (!connection.id) {
      connection.id = `netezza-${Date.now()}`;
    }

    // Store password in secrets if provided
    if (connection.password) {
      await this.context.secrets.store(`netezza.password.${connection.id}`, connection.password);
      delete connection.password;
    }

    this.connections.set(connection.id, connection);
    this.connectionStatus.set(connection.id, { id: connection.id, connected: false });
    
    await this.saveConnections();
  }

  /**
   * Update an existing connection
   */
  async updateConnection(connection: NetezzaConnection): Promise<void> {
    if (!this.connections.has(connection.id)) {
      throw new Error(`Connection ${connection.id} not found`);
    }

    // Update password in secrets if changed
    if (connection.password) {
      await this.context.secrets.store(`netezza.password.${connection.id}`, connection.password);
      delete connection.password;
    }

    this.connections.set(connection.id, connection);
    await this.saveConnections();
  }

  /**
   * Set active database for a connection
   * Pass empty string or undefined to clear the active database
   */
  async setActiveDatabase(connectionId: string, database: string | undefined): Promise<void> {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      throw new Error(`Connection ${connectionId} not found`);
    }

    // Clear active database if empty string or undefined
    connection.activeDatabase = database && database.trim() !== '' ? database : undefined;
    this.connections.set(connectionId, connection);
    await this.saveConnections();
  }

  /**
   * Get active database for a connection
   */
  getActiveDatabase(connectionId: string): string | undefined {
    const connection = this.connections.get(connectionId);
    return connection?.activeDatabase;
  }

  /**
   * Delete a connection
   */
  async deleteConnection(connectionId: string): Promise<void> {
    // Disconnect if connected
    if (this.pools.has(connectionId)) {
      await this.disconnect(connectionId);
    }

    // Remove password from secrets
    await this.context.secrets.delete(`netezza.password.${connectionId}`);

    this.connections.delete(connectionId);
    this.connectionStatus.delete(connectionId);
    
    await this.saveConnections();
  }

  /**
   * Get a connection by ID
   */
  getConnection(connectionId: string): NetezzaConnection | undefined {
    return this.connections.get(connectionId);
  }

  /**
   * Get all connections
   */
  getAllConnections(): NetezzaConnection[] {
    return Array.from(this.connections.values());
  }

  /**
   * Get connection status
   */
  getConnectionStatus(connectionId: string): ConnectionStatus | undefined {
    return this.connectionStatus.get(connectionId);
  }

  /**
   * Connect to a database
   */
  async connect(connectionId: string): Promise<Pool> {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      throw new Error(`Connection ${connectionId} not found`);
    }

    // Check if already connected
    if (this.pools.has(connectionId)) {
      return this.pools.get(connectionId)!;
    }

    try {
      // Get password from secrets
      let password = connection.password;
      if (!password) {
        password = await this.context.secrets.get(`netezza.password.${connectionId}`);
      }
      
      // If no password stored, prompt user for it
      if (!password) {
        password = await vscode.window.showInputBox({
          prompt: `Enter password for ${connection.name}`,
          password: true,
          ignoreFocusOut: true
        });
        
        if (!password) {
          throw new Error('Password is required to connect');
        }
        
        // Optionally save the password for this session
        const savePassword = await vscode.window.showQuickPick(
          ['Yes', 'No'],
          {
            placeHolder: 'Save password for this session?',
            ignoreFocusOut: true
          }
        );
        
        if (savePassword === 'Yes') {
          await this.context.secrets.store(`netezza.password.${connectionId}`, password);
        }
      }

      // Create pool configuration
      // If no database specified, use SYSTEM database for initial connection
      const poolConfig: NetezzaPoolConfig = {
        host: connection.server,
        port: connection.port,
        database: connection.database || 'SYSTEM',
        user: connection.username,
        password: password,
        connectionTimeoutMillis: (connection.connectionTimeout || 30) * 1000,
        ...connection.nzOptions
      };

      // Create connection pool
      const pool = new Pool(poolConfig);
      
      // Test connection
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();

      // Store pool
      this.pools.set(connectionId, pool);
      this.connectionStatus.set(connectionId, { id: connectionId, connected: true });

      vscode.window.showInformationMessage(`Connected to ${connection.name}`);
      return pool;
    } catch (error: any) {
      this.connectionStatus.set(connectionId, { 
        id: connectionId, 
        connected: false, 
        error: error.message 
      });
      throw new Error(`Failed to connect to ${connection.name}: ${error.message}`);
    }
  }

  /**
   * Disconnect from a database
   */
  async disconnect(connectionId: string): Promise<void> {
    const pool = this.pools.get(connectionId);
    if (pool) {
      try {
        // Wait for pool to gracefully close all connections
        await pool.end();
        this.pools.delete(connectionId);
        this.connectionStatus.set(connectionId, { id: connectionId, connected: false });
        
        const connection = this.connections.get(connectionId);
        if (connection) {
          vscode.window.showInformationMessage(`Disconnected from ${connection.name}`);
        }
      } catch (error: any) {
        console.error(`Error disconnecting pool for ${connectionId}:`, error);
        // Force delete even if end() fails
        this.pools.delete(connectionId);
        this.connectionStatus.set(connectionId, { id: connectionId, connected: false });
      }
    }
    
    // Also clean up any temporary pools for this connection
    const keysToDelete: string[] = [];
    for (const [key, _] of this.tempPools) {
      if (key.startsWith(`${connectionId}:`)) {
        keysToDelete.push(key);
      }
    }
    
    // Close all temp pools in parallel and wait for all to complete
    const closePromises = keysToDelete.map(async (key) => {
      const pool = this.tempPools.get(key);
      if (pool) {
        try {
          await pool.end();
        } catch (error: any) {
          console.error(`Error closing temp pool ${key}:`, error);
        } finally {
          this.tempPools.delete(key);
        }
      }
    });
    
    await Promise.all(closePromises);
  }

  /**
   * Get connection pool (connects if not already connected)
   */
  async getPool(connectionId: string): Promise<Pool> {
    if (this.pools.has(connectionId)) {
      return this.pools.get(connectionId)!;
    }
    return this.connect(connectionId);
  }

  /**
   * Get a temporary pool for a specific database
   * This creates a new connection to the specified database without affecting the main pool
   * IMPORTANT: Caller must call releasePoolForDatabase() when done to prevent leaks
   */
  async getPoolForDatabase(connectionId: string, database: string): Promise<Pool> {
    const connection = this.connections.get(connectionId);
    if (!connection) {
      throw new Error(`Connection ${connectionId} not found`);
    }

    // Create a unique key for this database pool
    const poolKey = `${connectionId}:${database}`;
    
    // Check if we already have a pool for this database
    if (this.tempPools.has(poolKey)) {
      return this.tempPools.get(poolKey)!;
    }

    // Get password
    let password = connection.password;
    if (!password) {
      password = await this.context.secrets.get(`netezza.password.${connectionId}`);
    }
    
    // If no password stored, prompt user for it
    if (!password) {
      password = await vscode.window.showInputBox({
        prompt: `Enter password for ${connection.name}`,
        password: true,
        ignoreFocusOut: true
      });
      
      if (!password) {
        throw new Error('Password is required to connect');
      }
      
      // Optionally save the password for this session
      const savePassword = await vscode.window.showQuickPick(
        ['Yes', 'No'],
        {
          placeHolder: 'Save password for this session?',
          ignoreFocusOut: true
        }
      );
      
      if (savePassword === 'Yes') {
        await this.context.secrets.store(`netezza.password.${connectionId}`, password);
      }
    }

    // Create pool configuration for the specific database
    const poolConfig: NetezzaPoolConfig = {
      host: connection.server,
      port: connection.port,
      database: database,
      user: connection.username,
      password: password,
      connectionTimeoutMillis: (connection.connectionTimeout || 30) * 1000,
      max: 2, // Small pool for metadata queries
      idleTimeoutMillis: 30000,
      ...connection.nzOptions
    };

    // Create and return a new pool
    const pool = new Pool(poolConfig);
    
    // Test the connection
    try {
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      
      // Store the pool for reuse
      this.tempPools.set(poolKey, pool);
      return pool;
    } catch (error: any) {
      await pool.end();
      throw new Error(`Failed to connect to database ${database}: ${error.message}`);
    }
  }

  /**
   * Release a temporary pool for a specific database
   * Call this when done using a pool obtained from getPoolForDatabase()
   */
  async releasePoolForDatabase(connectionId: string, database: string): Promise<void> {
    const poolKey = `${connectionId}:${database}`;
    const pool = this.tempPools.get(poolKey);
    
    if (pool) {
      await pool.end();
      this.tempPools.delete(poolKey);
    }
  }

  /**
   * Clean up all temporary pools
   */
  async cleanupTempPools(): Promise<void> {
    const cleanupPromises = Array.from(this.tempPools.entries()).map(async ([key, pool]) => {
      try {
        await pool.end();
      } catch (error: any) {
        console.error(`Error closing temp pool ${key}:`, error);
      }
    });
    await Promise.all(cleanupPromises);
    this.tempPools.clear();
  }

  /**
   * Test a connection without storing it
   */
  async testConnection(connection: NetezzaConnection): Promise<boolean> {
    try {
      const poolConfig: NetezzaPoolConfig = {
        host: connection.server,
        port: connection.port,
        database: connection.database,
        user: connection.username,
        password: connection.password,
        connectionTimeoutMillis: (connection.connectionTimeout || 10) * 1000
      };

      const pool = new Pool(poolConfig);
      const client = await pool.connect();
      await client.query('SELECT 1');
      client.release();
      await pool.end();

      return true;
    } catch (error: any) {
      throw new Error(`Connection test failed: ${error.message}`);
    }
  }

  /**
   * Disconnect all connections
   */
  async disconnectAll(): Promise<void> {
    // Clean up temporary pools first
    await this.cleanupTempPools();
    
    // Disconnect all main pools and wait for completion
    const connectionIds = Array.from(this.pools.keys());
    for (const id of connectionIds) {
      try {
        await this.disconnect(id);
      } catch (error: any) {
        console.error(`Error disconnecting ${id}:`, error);
      }
    }
  }

  /**
   * Dispose resources
   */
  async dispose(): Promise<void> {
    await this.disconnectAll();
  }
}



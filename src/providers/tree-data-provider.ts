/**
 * Netezza Tree Data Provider
 * Implements VSCode TreeDataProvider for displaying database structure in Explorer panel
 */

import * as vscode from 'vscode';

import { ConnectionManager } from '../core/connection-manager';
import { NetezzaDriver } from '../core/netezza-driver';
import {

  DatabaseItem,
  TreeItemType,

} from '../types/netezza-types';

export class NetezzaTreeDataProvider implements vscode.TreeDataProvider<DatabaseItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<DatabaseItem | undefined | null | void> = new vscode.EventEmitter<DatabaseItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<DatabaseItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private connectionManager: ConnectionManager;
  private drivers: Map<string, NetezzaDriver> = new Map();

  constructor(connectionManager: ConnectionManager) {
    this.connectionManager = connectionManager;
  }

  /**
   * Refresh the tree view
   */
  refresh(item?: DatabaseItem): void {
    this._onDidChangeTreeData.fire(item);
  }

  /**
   * Get tree item for display with enhanced visuals
   */
  getTreeItem(element: DatabaseItem): vscode.TreeItem {
    const treeItem = new vscode.TreeItem(
      element.label,
      this.getCollapsibleState(element)
    );

    treeItem.contextValue = this.getContextValue(element);
    treeItem.tooltip = this.getTooltip(element);
    treeItem.iconPath = this.getIcon(element);

    // Enhanced descriptions with visual indicators
    if (element.type === TreeItemType.DATABASE_ACTIVE) {
      treeItem.description = 'Active';
    } else if (element.type === TreeItemType.CONNECTION_CONNECTED) {
      treeItem.description = element.description || '● Connected';
    } else if (element.type === TreeItemType.CONNECTION_DISCONNECTED) {
      treeItem.description = element.description || '○ Disconnected';
    } else {
      treeItem.description = element.description;
    }

   
    


    return treeItem;
  }

  /**
   * Get children for a tree item
   */
  async getChildren(element?: DatabaseItem): Promise<DatabaseItem[]> {
    if (!element) {
      // Root level - show connections directly
      return this.getConnections();
    }

    try {
      switch (element.type) {
        case TreeItemType.CONNECTION:
        case TreeItemType.CONNECTION_CONNECTED:
        case TreeItemType.CONNECTION_DISCONNECTED:
          // Show flat list of databases directly under connection
          return this.getDatabases(element);
        
        case TreeItemType.DATABASE:
        case TreeItemType.DATABASE_ACTIVE:
          // Show schemas directly under database (no "Schemas" folder)
          return this.getSchemas(element);
        
        case TreeItemType.SCHEMA:
          // Show tables, views, functions directly under schema
          return this.getSchemaChildren(element);
        
        case TreeItemType.RESOURCE_GROUP:
          return this.getResourceGroupChildren(element);
        
        case TreeItemType.TABLE:
        case TreeItemType.VIEW:
        case TreeItemType.MATERIALIZED_VIEW:
          return this.getTableColumns(element);
        
        default:
          return [];
      }
    } catch (error: any) {
      vscode.window.showErrorMessage(`Error loading tree items: ${error.message}`);
      return [];
    }
  }

  /**
   * Get all connections
   */
  private getConnections(): DatabaseItem[] {
    const connections = this.connectionManager.getAllConnections();
    return connections.map(conn => {
      const status = this.connectionManager.getConnectionStatus(conn.id);
      const type = status?.connected 
        ? TreeItemType.CONNECTION_CONNECTED 
        : TreeItemType.CONNECTION_DISCONNECTED;
      
      return {
        type,
        label: conn.name,
        connection: conn,
        description: `${conn.server}:${conn.port}`,
        iconName: status?.connected ? 'connected' : 'disconnected'
      };
    });
  }

  /**
   * Get databases for a connection
   * Shows all databases available on the Netezza server
   */
  private async getDatabases(element: DatabaseItem): Promise<DatabaseItem[]> {
    if (!element.connection) {
      return [];
    }

    // Check if connection is actually connected before trying to fetch databases
    const status = this.connectionManager.getConnectionStatus(element.connection.id);
    if (!status?.connected) {
      return [];
    }

    try {
      const driver = await this.getDriver(element.connection.id);
      const databases = await driver.getAllDatabases();
      const activeDb = this.connectionManager.getActiveDatabase(element.connection.id);
      
      return databases.map(db => ({
        ...db,
        // Mark active database with special type
        type: db.database === activeDb ? TreeItemType.DATABASE_ACTIVE : TreeItemType.DATABASE,
        connection: element.connection,
        iconName: 'database'
      }));
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to load databases: ${error.message}`);
      return [];
    }
  }

  /**
   * Get schemas for a database (flat list, no folder grouping)
   */
  private async getSchemas(element: DatabaseItem): Promise<DatabaseItem[]> {
    if (!element.connection || !element.database) {
      return [];
    }

    try {
      const driver = await this.getDriverForDatabase(element.connection.id, element.database);
      const schemas = await driver.getSchemas(element.database);
      
      if (schemas.length === 0) {
        return this.createEmptyPlaceholder('No schemas found');
      }
      
      return schemas.map(schema => ({
        ...schema,
        connection: element.connection
      }));
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to load schemas: ${error.message}`);
      return [];
    }
  }

  /**
   * Get children for resource groups
   */
  private async getResourceGroupChildren(element: DatabaseItem): Promise<DatabaseItem[]> {
    if (!element.connection || !element.database) {
      return [];
    }

    // Get driver with database-specific pool
    const driver = await this.getDriverForDatabase(element.connection.id, element.database);

    switch (element.childType) {
      case TreeItemType.SCHEMA:
        const schemas = await driver.getSchemas(element.database);
        if (schemas.length === 0) {
          return this.createEmptyPlaceholder('No schemas found');
        }
        return schemas.map(schema => ({
          ...schema,
          connection: element.connection
        }));
      
      case TreeItemType.TABLE:
        if (!element.schema) return [];
        const tables = await driver.getTables(element.database, element.schema);
        if (tables.length === 0) {
          return this.createEmptyPlaceholder('No tables found');
        }
        return tables.map(table => ({
          ...table,
          connection: element.connection
        }));
      
      case TreeItemType.VIEW:
        if (!element.schema) return [];
        const views = await driver.getViews(element.database, element.schema);
        if (views.length === 0) {
          return this.createEmptyPlaceholder('No views found');
        }
        return views.map(view => ({
          ...view,
          connection: element.connection
        }));
      
      case TreeItemType.MATERIALIZED_VIEW:
        if (!element.schema) return [];
        const mviews = await driver.getMaterializedViews(element.database, element.schema);
        if (mviews.length === 0) {
          return this.createEmptyPlaceholder('No materialized views found');
        }
        return mviews.map(mview => ({
          ...mview,
          connection: element.connection
        }));
      
      case TreeItemType.FUNCTION:
        if (!element.schema) return [];
        const functions = await driver.getFunctions(element.database, element.schema);
        if (functions.length === 0) {
          return this.createEmptyPlaceholder('No functions found');
        }
        return functions.map(func => ({
          ...func,
          type: TreeItemType.FUNCTION,
          connection: element.connection
        }));
      
      default:
        return [];
    }
  }

  /**
   * Get children for a schema (Tables, Views, Functions groups)
   */
  private getSchemaChildren(element: DatabaseItem): DatabaseItem[] {
    return [
      {
        label: 'Tables',
        type: TreeItemType.RESOURCE_GROUP,
        childType: TreeItemType.TABLE,
        connection: element.connection,
        database: element.database,
        schema: element.schema,
        iconId: 'folder'
      },
      {
        label: 'Views',
        type: TreeItemType.RESOURCE_GROUP,
        childType: TreeItemType.VIEW,
        connection: element.connection,
        database: element.database,
        schema: element.schema,
        iconId: 'folder'
      },
      {
        label: 'Materialized Views',
        type: TreeItemType.RESOURCE_GROUP,
        childType: TreeItemType.MATERIALIZED_VIEW,
        connection: element.connection,
        database: element.database,
        schema: element.schema,
        iconId: 'folder'
      },
      {
        label: 'Functions',
        type: TreeItemType.RESOURCE_GROUP,
        childType: TreeItemType.FUNCTION,
        connection: element.connection,
        database: element.database,
        schema: element.schema,
        iconId: 'folder'
      }
    ];
  }

  /**
   * Get columns for a table
   */
  private async getTableColumns(element: DatabaseItem): Promise<DatabaseItem[]> {
    if (!element.connection || !element.database || !element.schema) {
      return [];
    }

    try {
      // Use database-specific driver to query columns
      const driver = await this.getDriverForDatabase(element.connection.id, element.database);
      const columns = await driver.getColumns(element.database, element.schema, element.label);
      
      return columns.map(col => ({
        ...col,
        connection: element.connection,
        table: element.label,
        // Show data type as description (gray text on right)
        // Use 'detail' field which has the formatted type from the query
        description: col.detail || col.dataType || undefined
      }));
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to load columns: ${error.message}`);
      return [];
    }
  }

  /**
   * Get or create driver for a connection
   */
  private async getDriver(connectionId: string): Promise<NetezzaDriver> {
    if (this.drivers.has(connectionId)) {
      return this.drivers.get(connectionId)!;
    }

    const connection = this.connectionManager.getConnection(connectionId);
    if (!connection) {
      throw new Error(`Connection ${connectionId} not found`);
    }

    const pool = await this.connectionManager.getPool(connectionId);
    const driver = new NetezzaDriver(connection, pool);
    this.drivers.set(connectionId, driver);
    
    // Refresh the tree to update connection status icon (from red to green)
    this.refresh();
    
    return driver;
  }

  /**
   * Get driver for a specific database
   * Creates a temporary connection to the specified database
   */
  private async getDriverForDatabase(connectionId: string, database: string): Promise<NetezzaDriver> {
    const connection = this.connectionManager.getConnection(connectionId);
    if (!connection) {
      throw new Error(`Connection ${connectionId} not found`);
    }

    // Get a pool specifically for this database
    const pool = await this.connectionManager.getPoolForDatabase(connectionId, database);
    const driver = new NetezzaDriver(connection, pool);
    
    return driver;
  }

  /**
   * Create an empty placeholder item
   */
  private createEmptyPlaceholder(message: string): DatabaseItem[] {
    return [{
      type: TreeItemType.EMPTY_PLACEHOLDER,
      label: message,
      description: ''
    }];
  }

  /**
   * Get collapsible state for tree item
   */
  private getCollapsibleState(element: DatabaseItem): vscode.TreeItemCollapsibleState {
    switch (element.type) {
      case TreeItemType.ACCOUNT_SECTION:
      case TreeItemType.CONNECTION:
      case TreeItemType.CONNECTION_CONNECTED:
      case TreeItemType.CONNECTION_DISCONNECTED:
      case TreeItemType.DATABASE:
      case TreeItemType.DATABASE_ACTIVE:
      case TreeItemType.SCHEMA:
      case TreeItemType.RESOURCE_GROUP:
      case TreeItemType.TABLE:
      case TreeItemType.VIEW:
      case TreeItemType.MATERIALIZED_VIEW:
        return vscode.TreeItemCollapsibleState.Collapsed;
      
      case TreeItemType.COLUMN:
      case TreeItemType.FUNCTION:
      case TreeItemType.EMPTY_PLACEHOLDER:
      case TreeItemType.ACCOUNT_ITEM:
      default:
        return vscode.TreeItemCollapsibleState.None;
    }
  }

  /**
   * Get context value for tree item (used in menus)
   */
  private getContextValue(element: DatabaseItem): string {
    switch (element.type) {
      case TreeItemType.ACCOUNT_SECTION:
        return 'account-section';
      case TreeItemType.CONNECTION_CONNECTED:
        return 'connection-connected';
      case TreeItemType.CONNECTION_DISCONNECTED:
        return 'connection-disconnected';
      case TreeItemType.CONNECTION:
        return 'connection';
      case TreeItemType.DATABASE:
        return 'database';
      case TreeItemType.DATABASE_ACTIVE:
        return 'database-active';
      case TreeItemType.SCHEMA:
        return 'schema';
      case TreeItemType.TABLE:
        return 'table';
      case TreeItemType.VIEW:
        return 'view';
      case TreeItemType.MATERIALIZED_VIEW:
        return 'materialized-view';
      case TreeItemType.FUNCTION:
        return 'function';
      case TreeItemType.COLUMN:
        return 'column';
      default:
        return 'item';
    }
  }

  /**
   * Get tooltip for tree item
   */
  private getTooltip(element: DatabaseItem): string {
    switch (element.type) {
      case TreeItemType.ACCOUNT_SECTION:
        return 'Manage database connections';
      case TreeItemType.CONNECTION:
      case TreeItemType.CONNECTION_CONNECTED:
      case TreeItemType.CONNECTION_DISCONNECTED:
        return `${element.label}\n${element.connection?.server}:${element.connection?.port}`;
      case TreeItemType.DATABASE:
        return `Database: ${element.database}`;
      case TreeItemType.SCHEMA:
        return `Schema: ${element.schema}`;
      case TreeItemType.TABLE:
        return `Table: ${element.schema}.${element.label}`;
      case TreeItemType.VIEW:
        return `View: ${element.schema}.${element.label}`;
      case TreeItemType.COLUMN:
        return `${element.label}: ${element.dataType}${element.size ? `(${element.size})` : ''}`;
      default:
        return element.label;
    }
  }

  /**
   * Get icon for tree item with colorful theme
   */
  private getIcon(element: DatabaseItem): vscode.ThemeIcon | undefined {
    // Use VSCode built-in icons with vibrant colors
    switch (element.type) {
      case TreeItemType.CONNECTION_CONNECTED:
        // Bright green for connected
        return new vscode.ThemeIcon('plug', new vscode.ThemeColor('terminal.ansiGreen'));
      
      case TreeItemType.CONNECTION_DISCONNECTED:
        // Red for disconnected
        return new vscode.ThemeIcon('debug-disconnect', new vscode.ThemeColor('terminal.ansiRed'));
      
      case TreeItemType.DATABASE:
        // Blue for regular databases
        return new vscode.ThemeIcon('server', new vscode.ThemeColor('terminal.ansiBlue'));
      
      case TreeItemType.DATABASE_ACTIVE:
        // Bright green with star for active database
        return new vscode.ThemeIcon('server', new vscode.ThemeColor('terminal.ansiBrightGreen'));
      
      case TreeItemType.SCHEMA:
        // Purple/magenta for schemas
        return new vscode.ThemeIcon('symbol-namespace', new vscode.ThemeColor('terminal.ansiMagenta'));
      
      case TreeItemType.TABLE:
        // Cyan for tables
        return new vscode.ThemeIcon('file', new vscode.ThemeColor('terminal.ansiCyan'));
      
      case TreeItemType.VIEW:
        // Yellow for views
        return new vscode.ThemeIcon('symbol-interface', new vscode.ThemeColor('terminal.ansiYellow'));
      
      case TreeItemType.MATERIALIZED_VIEW:
        // Bright yellow for materialized views
        return new vscode.ThemeIcon('symbol-interface', new vscode.ThemeColor('terminal.ansiBrightYellow'));
      
      case TreeItemType.FUNCTION:
        // Orange/bright red for functions
        return new vscode.ThemeIcon('symbol-method', new vscode.ThemeColor('terminal.ansiBrightRed'));
      
      case TreeItemType.COLUMN:
       
        // White/default for regular columns
        return new vscode.ThemeIcon('symbol-field', new vscode.ThemeColor('terminal.ansiWhite'));
      
      case TreeItemType.ACCOUNT_SECTION:
        // Account section icon
        return new vscode.ThemeIcon('account', new vscode.ThemeColor('symbolIcon.classForeground'));
      
      case TreeItemType.RESOURCE_GROUP:
        // Blue folder for groups
        return new vscode.ThemeIcon('folder', new vscode.ThemeColor('terminal.ansiBlue'));
      
      case TreeItemType.EMPTY_PLACEHOLDER:
        // Gray for empty placeholders
        return new vscode.ThemeIcon('info', new vscode.ThemeColor('descriptionForeground'));
      
      default:
        return undefined;
    }
  }

  /**
   * Clear driver cache for a connection
   */
  clearDriver(connectionId: string): void {
    this.drivers.delete(connectionId);
  }

  /**
   * Dispose resources
   */
  dispose(): void {
    this.drivers.clear();
  }
}



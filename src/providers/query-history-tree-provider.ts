/**
 * Query History Tree Data Provider
 * Implements VSCode TreeDataProvider for displaying query history in a separate view
 * Shows only queries executed through the VSCode SQL editor (local history)
 */

import * as vscode from 'vscode';
import { ConnectionManager } from '../core/connection-manager';
import { QueryHistoryManager } from '../core/query-history-manager';
import { DatabaseItem, TreeItemType } from '../types/netezza-types';

export class QueryHistoryTreeProvider implements vscode.TreeDataProvider<DatabaseItem> {
  private _onDidChangeTreeData: vscode.EventEmitter<DatabaseItem | undefined | null | void> = new vscode.EventEmitter<DatabaseItem | undefined | null | void>();
  readonly onDidChangeTreeData: vscode.Event<DatabaseItem | undefined | null | void> = this._onDidChangeTreeData.event;

  private queryHistoryManager: QueryHistoryManager;
  private connectionManager: ConnectionManager;

  constructor(queryHistoryManager: QueryHistoryManager, connectionManager: ConnectionManager) {
    this.queryHistoryManager = queryHistoryManager;
    this.connectionManager = connectionManager;
  }

  /**
   * Refresh the tree view
   */
  refresh(): void {
    this._onDidChangeTreeData.fire();
  }

  /**
   * Get tree item for display
   */
  getTreeItem(element: DatabaseItem): vscode.TreeItem {
    // Connection groups should be collapsible, individual queries should not
    const collapsibleState = element.type === TreeItemType.QUERY_HISTORY_CONNECTION_GROUP
      ? vscode.TreeItemCollapsibleState.Collapsed
      : vscode.TreeItemCollapsibleState.None;

    const treeItem = new vscode.TreeItem(
      element.label,
      collapsibleState
    );

    // Set appropriate context value based on type
    if (element.type === TreeItemType.QUERY_HISTORY_CONNECTION_GROUP) {
      treeItem.contextValue = 'query-history-connection-group';
    } else if (element.type === TreeItemType.QUERY_HISTORY_ITEM) {
      treeItem.contextValue = 'query-history-item';
    }

    treeItem.description = element.description;
    treeItem.tooltip = this.getTooltip(element);
    treeItem.iconPath = this.getIcon(element);

    return treeItem;
  }

  /**
   * Get children - returns query history items grouped by connection
   */
  async getChildren(element?: DatabaseItem): Promise<DatabaseItem[]> {
    if (element) {
      if (element.type === TreeItemType.QUERY_HISTORY_CONNECTION_GROUP) {
        return this.getQueriesForConnection(element);
      }
      return [];
    }

    return this.getConnectionGroups();
  }

  /**
   * Get connection groups for query history (from local VSCode editor history)
   */
  private getConnectionGroups(): DatabaseItem[] {
    const history = this.queryHistoryManager.getHistory();

    if (history.length === 0) {
      return [{
        type: TreeItemType.EMPTY_PLACEHOLDER,
        label: 'No query history',
        description: 'Execute queries in the SQL editor to see history'
      }];
    }

    // Group queries by connection
    const connectionMap = new Map<string, { name: string; count: number }>();
    
    history.forEach(item => {
      if (!connectionMap.has(item.connectionId)) {
        connectionMap.set(item.connectionId, {
          name: item.connectionName,
          count: 0
        });
      }
      connectionMap.get(item.connectionId)!.count++;
    });

    // Create connection group items
    return Array.from(connectionMap.entries()).map(([connectionId, info]) => {
      const connection = this.connectionManager.getConnection(connectionId);
      return {
        type: TreeItemType.QUERY_HISTORY_CONNECTION_GROUP,
        label: info.name,
        description: `${info.count} ${info.count === 1 ? 'query' : 'queries'}`,
        iconName: 'database',
        connection: connection || { id: connectionId, name: info.name } as any
      };
    });
  }

  /**
   * Get queries for a specific connection (from local VSCode editor history)
   */
  private async getQueriesForConnection(connectionGroup: DatabaseItem): Promise<DatabaseItem[]> {
    if (!connectionGroup.connection) {
      return this.createEmptyPlaceholder('Connection not found');
    }

    const history = this.queryHistoryManager.getHistoryForConnection(connectionGroup.connection.id);

    if (history.length === 0) {
      return this.createEmptyPlaceholder('No queries executed in SQL editor');
    }

    return history.map(item => {
      const preview = item.query.length > 80
        ? item.query.substring(0, 80) + '...'
        : item.query;

      // Format timestamp
      const timestamp = new Date(item.timestamp).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });

      // Build detail string
      const metaParts = [
        item.database,
        item.rowCount !== undefined ? `${item.rowCount} rows` : undefined,
        item.executionTime !== undefined ? `${item.executionTime}ms` : undefined
      ].filter(Boolean);

      return {
        type: TreeItemType.QUERY_HISTORY_ITEM,
        label: preview || '(empty query)',
        description: timestamp,
        detail: metaParts.join(' • '),
        iconName: item.success ? 'check' : 'error',
        childType: undefined,
        database: item.database,
        schema: item.id,
        queryText: item.query,
        timestampText: timestamp,
        userName: undefined,
        clientIp: undefined
      };
    });
  }

  private createEmptyPlaceholder(message: string): DatabaseItem[] {
    return [{
      type: TreeItemType.EMPTY_PLACEHOLDER,
      label: message,
      description: ''
    }];
  }


  private getTooltip(element: DatabaseItem): string {
    if (element.type === TreeItemType.QUERY_HISTORY_ITEM) {
      const queryText = element.queryText || element.label;
      const trimmedQuery = queryText.length > 100
        ? queryText.substring(0, 100) + '...'
        : queryText;
      
      const parts = [
        trimmedQuery,
        '',
        element.detail,
        element.timestampText ? `Executed: ${element.timestampText}` : undefined
      ].filter(Boolean);
      
      return parts.join('\n');
    }

    return element.label + (element.description ? ` - ${element.description}` : '');
  }

  private getIcon(element: DatabaseItem): vscode.ThemeIcon | undefined {
    switch (element.type) {
      case TreeItemType.QUERY_HISTORY_CONNECTION_GROUP:
        return new vscode.ThemeIcon('database', new vscode.ThemeColor('terminal.ansiCyan'));
      
      case TreeItemType.QUERY_HISTORY_ITEM:
        if (element.iconName === 'check') {
          return new vscode.ThemeIcon('pass', new vscode.ThemeColor('terminal.ansiGreen'));
        } else if (element.iconName === 'error') {
          return new vscode.ThemeIcon('error', new vscode.ThemeColor('terminal.ansiRed'));
        }
        return new vscode.ThemeIcon('file-code', new vscode.ThemeColor('terminal.ansiWhite'));
      
      case TreeItemType.EMPTY_PLACEHOLDER:
        return new vscode.ThemeIcon('info', new vscode.ThemeColor('descriptionForeground'));
      
      default:
        return undefined;
    }
  }
}



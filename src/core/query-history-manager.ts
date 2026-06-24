/**
 * Query History Manager
 * Manages query execution history with persistence
 */

import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

export interface QueryHistoryItem {
  id: string;
  query: string;
  timestamp: Date;
  connectionId: string;
  connectionName: string;
  database: string;
  rowCount?: number;
  executionTime?: number;
  success: boolean;
  error?: string;
}

export class QueryHistoryManager {
  private history: QueryHistoryItem[] = [];
  private context: vscode.ExtensionContext;
  private maxHistorySize = 100;
  private idCounter = 0;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.loadHistory();
  }

  /**
   * Add a query to history
   */
  addQuery(item: Omit<QueryHistoryItem, 'id' | 'timestamp'>): void {
    // Generate unique ID using timestamp + counter to prevent collisions
    const historyItem: QueryHistoryItem = {
      ...item,
      id: `${Date.now()}-${this.idCounter++}`,
      timestamp: new Date()
    };

    this.history.unshift(historyItem);

    // Keep only the most recent items
    if (this.history.length > this.maxHistorySize) {
      this.history = this.history.slice(0, this.maxHistorySize);
    }

    this.saveHistory();
  }

  /**
   * Get all history items
   */
  getHistory(): QueryHistoryItem[] {
    return this.history;
  }

  /**
   * Get history for a specific connection
   */
  getHistoryForConnection(connectionId: string): QueryHistoryItem[] {
    return this.history.filter(item => item.connectionId === connectionId);
  }

  /**
   * Clear all history
   */
  clearHistory(): void {
    this.history = [];
    this.saveHistory();
  }

  /**
   * Clear history for a specific connection
   */
  clearHistoryForConnection(connectionId: string): void {
    this.history = this.history.filter(item => item.connectionId !== connectionId);
    this.saveHistory();
  }

  /**
   * Remove a specific history item
   */
  removeItem(id: string): void {
    this.history = this.history.filter(item => item.id !== id);
    this.saveHistory();
  }

  /**
   * Load history from extension storage (automatically cleared on uninstall)
   */
  private loadHistory(): void {
    const storageUri = this.context.globalStorageUri;
    
    try {
      const historyFile = path.join(storageUri.fsPath, 'query-history.json');
      let saved: QueryHistoryItem[] = [];
      
      // Try to load from file storage first
      if (fs.existsSync(historyFile)) {
        const data = fs.readFileSync(historyFile, 'utf8');
        saved = JSON.parse(data) as QueryHistoryItem[];
      } else {
        // Check for old data in globalState and migrate
        const oldGlobalState = this.context.globalState.get<QueryHistoryItem[]>('netezza.queryHistory', []);
        if (oldGlobalState.length > 0) {
          saved = oldGlobalState;
          // Clear old globalState
          this.context.globalState.update('netezza.queryHistory', undefined);
        } else {
          // Check for even older data in workspaceState
          const oldWorkspaceState = this.context.workspaceState.get<QueryHistoryItem[]>('netezza.queryHistory', []);
          if (oldWorkspaceState.length > 0) {
            saved = oldWorkspaceState;
            // Clear old workspaceState
            this.context.workspaceState.update('netezza.queryHistory', undefined);
          }
        }
        
        // Save to new file storage if we migrated data
        if (saved.length > 0) {
          if (!fs.existsSync(storageUri.fsPath)) {
            fs.mkdirSync(storageUri.fsPath, { recursive: true });
          }
          fs.writeFileSync(historyFile, JSON.stringify(saved, null, 2), 'utf8');
        }
      }
      
      // Convert timestamp strings back to Date objects
      this.history = saved.map(item => ({
        ...item,
        timestamp: new Date(item.timestamp)
      }));
    } catch (error) {
      // Silently fail if storage doesn't exist yet
    }
  }

  /**
   * Save history to extension storage (automatically cleared on uninstall)
   */
  private saveHistory(): void {
    const storageUri = this.context.globalStorageUri;
    
    try {
      // Ensure storage directory exists
      if (!fs.existsSync(storageUri.fsPath)) {
        fs.mkdirSync(storageUri.fsPath, { recursive: true });
      }
      
      const historyFile = path.join(storageUri.fsPath, 'query-history.json');
      fs.writeFileSync(historyFile, JSON.stringify(this.history, null, 2), 'utf8');
    } catch (error) {
      // Silently fail
    }
  }
}



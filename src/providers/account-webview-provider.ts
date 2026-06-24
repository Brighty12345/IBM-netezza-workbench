/**
 * Account Webview Provider
 * Provides an inline form for adding Netezza connections in the explorer
 */

import * as vscode from 'vscode';
import { ConnectionManager } from '../core/connection-manager';
import { NetezzaConnection } from '../types/netezza-types';
import getHtmlForWebview from '../helpers/gethtmlForWebviewHTML';


export class AccountWebviewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'netezzaAccountForm';
  private _view?: vscode.WebviewView;
  private connectionManager: ConnectionManager;

  constructor(
    private readonly _extensionUri: vscode.Uri,
    connectionManager: ConnectionManager
  ) {
    this.connectionManager = connectionManager;
  }

  public resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken,
  ) {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this._extensionUri]
    };

    webviewView.webview.html = this._getHtmlForWebview(webviewView.webview);

    // Handle messages from the webview
    webviewView.webview.onDidReceiveMessage(async (data) => {
      switch (data.type) {
        case 'addConnection':
          await this.handleAddConnection(data.connection);
          break;
      }
    });
  }

  private async handleAddConnection(connectionData: any) {
    try {
      // Validate required fields
      const requiredFields = ['name', 'server', 'port', 'username', 'password'];
      const missingFields = [];
      
      for (const field of requiredFields) {
        const value = connectionData[field];
        if (!value || (typeof value === 'string' && !value.trim())) {
          missingFields.push(field.charAt(0).toUpperCase() + field.slice(1));
        }
      }
      
      if (missingFields.length > 0) {
        throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
      }
      
      const connection: NetezzaConnection = {
        id: `netezza-${Date.now()}`,
        name: connectionData.name.trim(),
        server: connectionData.server.trim(),
        port: parseInt(connectionData.port),
        database: undefined, // Always undefined - will default to SYSTEM
        username: connectionData.username.trim(),
        password: connectionData.password
      };
      
      // Validate port number
      if (isNaN(connection.port) || connection.port <= 0 || connection.port > 65535) {
        throw new Error('Invalid port number. Port must be between 1 and 65535');
      }

      await this.connectionManager.addConnection(connection);
      
      // Update contexts to hide the form and show connections
      vscode.commands.executeCommand('setContext', 'netezza.showAccountForm', false);
      vscode.commands.executeCommand('setContext', 'netezza.hasConnections', true);
      
      // Notify success
      this._view?.webview.postMessage({
        type: 'connectionAdded',
        success: true,
        message: `Connection "${connection.name}" added successfully`
      });

      // Refresh the tree
      vscode.commands.executeCommand('netezza.refreshTree');
      
      vscode.window.showInformationMessage(`Connection "${connection.name}" added successfully`);
      
      // Automatically open a new SQL query file
      try {
        const document = await vscode.workspace.openTextDocument({
          language: 'sql',
          content: `--New sql Query`
        });

        await vscode.window.showTextDocument(document, {
          preview: false,
          viewColumn: vscode.ViewColumn.One
        });
      } catch (error: any) {
        // Don't fail the connection if SQL file opening fails
        console.error('Failed to open SQL file:', error);
      }
    } catch (error: any) {
      this._view?.webview.postMessage({
        type: 'connectionAdded',
        success: false,
        message: error.message
      });
      vscode.window.showErrorMessage(`Failed to add connection: ${error.message}`);
    }
  }

  private _getHtmlForWebview(webview: vscode.Webview) {
    const iconPath = webview.asWebviewUri(
      vscode.Uri.joinPath(this._extensionUri, 'icon.png')
    );

    return getHtmlForWebview(iconPath);
  }

  public show() {
    if (this._view) {
      this._view.show?.(true);
    }
  }
}



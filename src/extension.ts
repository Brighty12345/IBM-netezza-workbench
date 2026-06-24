/**
 * Standalone Netezza Extension
 * Main entry point for the VSCode extension
 */

import * as vscode from 'vscode';
import { join } from 'path';
import { ConnectionManager } from './core/connection-manager';
import { QueryHistoryManager } from './core/query-history-manager';
import { NetezzaDriver } from './core/netezza-driver';
import { NetezzaTreeDataProvider } from './providers/tree-data-provider';
import { QueryHistoryTreeProvider } from './providers/query-history-tree-provider';
import { AccountWebviewProvider } from './providers/account-webview-provider';
import { NetezzaConnection, DatabaseItem } from './types/netezza-types';
import getConnectionHistoryHTML from './helpers/getConnectionHistoryHTML';
import getAddConnectionHTML from './helpers/getAddConnectionHTML';
import getLoadingContentHTML from './helpers/getLoadingContentHTML';
import getWebviewContentHTML from './helpers/getWebviewContentHTML';
import getQueryHistoryGraphHTML from './helpers/getQueryHistoryGraphHTML';

let connectionManager: ConnectionManager;
let queryHistoryManager: QueryHistoryManager;
let treeDataProvider: NetezzaTreeDataProvider;
let queryHistoryTreeProvider: QueryHistoryTreeProvider;
let accountWebviewProvider: AccountWebviewProvider;
let statusBarItem: vscode.StatusBarItem;
let sqlConsoleOutput: vscode.OutputChannel;
let treeView: vscode.TreeView<DatabaseItem>;

export async function activate(context: vscode.ExtensionContext) {
  console.log('Netezza extension is now active');

  // Initialize connection manager
  connectionManager = new ConnectionManager(context);

  // Initialize query history manager
  queryHistoryManager = new QueryHistoryManager(context);

  // Initialize tree data provider
  treeDataProvider = new NetezzaTreeDataProvider(connectionManager);

  // Initialize query history tree provider
  queryHistoryTreeProvider = new QueryHistoryTreeProvider(queryHistoryManager, connectionManager);

  // Initialize account webview provider
  accountWebviewProvider = new AccountWebviewProvider(
    context.extensionUri,
    connectionManager
  );

  // Set context for showing account form and connections view
  const hasConnections = connectionManager.getAllConnections().length > 0;
  vscode.commands.executeCommand('setContext', 'netezza.showAccountForm', !hasConnections);
  vscode.commands.executeCommand('setContext', 'netezza.hasConnections', hasConnections);

  // Create SQL Console output channel
  sqlConsoleOutput = vscode.window.createOutputChannel('SQL Console');
  context.subscriptions.push(sqlConsoleOutput);

  // Create status bar item
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  statusBarItem.command = 'netezza.showActiveDatabase';
  context.subscriptions.push(statusBarItem);

  // Register connections tree view
  treeView = vscode.window.createTreeView('netezzaExplorer', {
    treeDataProvider: treeDataProvider,
    showCollapseAll: true
  });

  context.subscriptions.push(treeView);

  // Register query history tree view
  const queryHistoryTreeView = vscode.window.createTreeView('netezzaQueryHistory', {
    treeDataProvider: queryHistoryTreeProvider,
    showCollapseAll: true
  });

  context.subscriptions.push(queryHistoryTreeView);

  // Register webview view provider
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      AccountWebviewProvider.viewType,
      accountWebviewProvider
    )
  );

  // Register commands
  registerCommands(context);
}

/**
 * Update status bar with active database info
 */
function updateStatusBar(connectionName?: string, database?: string): void {
  if (connectionName && database) {
    statusBarItem.text = `$(database) ${connectionName}: ${database}`;
    statusBarItem.tooltip = `Active Database: ${database} on ${connectionName}`;
    statusBarItem.show();
  } else {
    statusBarItem.hide();
  }
}

function registerCommands(context: vscode.ExtensionContext) {
  // Add Connection - Show the webview form
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.addConnection', async () => {
      // Create a new webview panel for adding connection
      const panel = vscode.window.createWebviewPanel(
        'netezzaAddConnection',
        'Add Connection',
        vscode.ViewColumn.One,
        {
          enableScripts: true,
          retainContextWhenHidden: true
        }
      );

      // Set the webview content
      panel.webview.html = getAddConnectionHtml(panel.webview, context.extensionUri);

      // Handle messages from the webview
      panel.webview.onDidReceiveMessage(
        async (message) => {
          switch (message.type) {
            case 'addConnection':
              try {
                // Validate required fields
                const requiredFields = ['name', 'server', 'port', 'username', 'password'];
                const missingFields = [];
                
                for (const field of requiredFields) {
                  const value = message.connection[field];
                  if (!value || (typeof value === 'string' && !value.trim())) {
                    missingFields.push(field.charAt(0).toUpperCase() + field.slice(1));
                  }
                }
                
                if (missingFields.length > 0) {
                  throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
                }
                
                const connection: NetezzaConnection = {
                  id: `netezza-${Date.now()}`,
                  name: message.connection.name.trim(),
                  server: message.connection.server.trim(),
                  port: parseInt(message.connection.port),
                  database: undefined,
                  username: message.connection.username.trim(),
                  password: message.connection.password
                };
                
                // Validate port number
                if (isNaN(connection.port) || connection.port <= 0 || connection.port > 65535) {
                  throw new Error('Invalid port number. Port must be between 1 and 65535');
                }

                await connectionManager.addConnection(connection);

                // Update contexts
                const hasConnections = connectionManager.getAllConnections().length > 0;
                vscode.commands.executeCommand('setContext', 'netezza.showAccountForm', !hasConnections);
                vscode.commands.executeCommand('setContext', 'netezza.hasConnections', hasConnections);

                treeDataProvider.refresh();
                vscode.window.showInformationMessage(`Connection "${connection.name}" added successfully`);

                // Close the panel
                panel.dispose();
              } catch (error: any) {
                panel.webview.postMessage({
                  type: 'connectionAdded',
                  success: false,
                  message: error.message
                });
              }
              break;
          }
        },
        undefined,
        context.subscriptions
      );
    })
  );

  // Helper function for connection prompts
  async function promptForConnection(existing?: NetezzaConnection): Promise<NetezzaConnection | undefined> {
    const name = await vscode.window.showInputBox({
      prompt: 'Connection Name',
      value: existing?.name,
      validateInput: (value) => value.trim() ? null : 'Name is required'
    });
    if (!name) return undefined;

    const server = await vscode.window.showInputBox({
      prompt: 'Server Address',
      value: existing?.server || 'localhost',
      validateInput: (value) => value.trim() ? null : 'Server is required'
    });
    if (!server) return undefined;

    const portStr = await vscode.window.showInputBox({
      prompt: 'Port',
      value: (existing?.port || 5480).toString(),
      validateInput: (value) => {
        const port = parseInt(value);
        return !isNaN(port) && port > 0 && port < 65536 ? null : 'Invalid port number';
      }
    });
    if (!portStr) return undefined;
    const port = parseInt(portStr);

    const username = await vscode.window.showInputBox({
      prompt: 'Username',
      value: existing?.username,
      validateInput: (value) => value.trim() ? null : 'Username is required'
    });
    if (!username) return undefined;

    const password = await vscode.window.showInputBox({
      prompt: 'Password',
      value: existing?.password,
      validateInput: (value) => value.trim() ? null : 'Password is required',
      });
    if (!password) return undefined;

    return {
      id: existing?.id || `netezza-${Date.now()}`,
      name,
      server,
      port,
      database: undefined,
      username,
      password
    };
  }

  // Edit Connection
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.editConnection', async (item: DatabaseItem) => {
      if (!item.connection) return;

      const connection = await promptForConnection(item.connection);
      if (connection) {
        try {
          await connectionManager.updateConnection(connection);
          treeDataProvider.refresh();
          vscode.window.showInformationMessage(`Connection "${connection.name}" updated successfully`);
        } catch (error: any) {
          vscode.window.showErrorMessage(`Failed to update connection: ${error.message}`);
        }
      }
    })
  );

  // Delete Connection
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.deleteConnection', async (item: DatabaseItem) => {
      if (!item.connection) return;

      const confirm = await vscode.window.showWarningMessage(
        `Are you sure you want to delete connection "${item.connection.name}"? This will also clear all query history for this connection.`,
        { modal: true },
        'Delete'
      );

      if (confirm === 'Delete') {
        try {
          const connectionId = item.connection.id;
          const connectionName = item.connection.name;
          
          // Delete the connection
          await connectionManager.deleteConnection(connectionId);
          
          // Clear query history for this connection
          queryHistoryManager.clearHistoryForConnection(connectionId);
          
          // Refresh both tree views
          treeDataProvider.refresh();
          queryHistoryTreeProvider.refresh();
          
          vscode.window.showInformationMessage(`Connection "${connectionName}" and its query history deleted`);
        } catch (error: any) {
          vscode.window.showErrorMessage(`Failed to delete connection: ${error.message}`);
        }
      }
    })
  );

  // Refresh Tree
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.refreshTree', () => {
      treeDataProvider.refresh();
    })
  );

  // Connect to Database
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.connectToDatabase', async (item: DatabaseItem) => {
      if (!item.connection) return;

      vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'Connecting to '+ item.connection.name +' ...Please wait...',
          cancellable: false
        },
        async () => {
          await new Promise(resolve => setTimeout(resolve, 6000));
        }
      );

      // Show connecting message
      //vscode.window.showInformationMessage(`Connecting to ${item.connection.name}...Please wait...`);

      try {
        await connectionManager.connect(item.connection.id);

        // Update status bar with active database or default database
        const activeDb = connectionManager.getActiveDatabase(item.connection.id);
        const displayDb = activeDb || item.connection.database || 'SYSTEM';
        updateStatusBar(item.connection.name, displayDb);

        // Refresh the entire tree to update connection icon
        treeDataProvider.refresh();

        // Wait for UI to update, then expand the connection
        await new Promise<void>((resolve) => {
          Promise.resolve().then(() => {
            treeView.reveal(item, { expand: 1, select: false, focus: false }).then(
              () => resolve(),
              () => resolve() // Ignore errors
            );
          });
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to connect: ${error.message}`);
      }
    })
  );

  // Disconnect from Database
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.disconnectFromDatabase', async (item: DatabaseItem) => {
      if (!item.connection) return;

      try {
        await connectionManager.disconnect(item.connection.id);
        treeDataProvider.clearDriver(item.connection.id);

        // Clear active database setting when disconnecting
        await connectionManager.setActiveDatabase(item.connection.id, undefined);

        // Clear status bar if this was the active connection
        updateStatusBar();

        // Refresh the entire tree to update connection icon
        treeDataProvider.refresh();

        vscode.window.showInformationMessage(`Disconnected from ${item.connection.name}`);
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to disconnect: ${error.message}`);
      }
    })
  );

  // Set Active Database
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.setActiveDatabase', async (item: DatabaseItem) => {
      if (!item.connection || !item.database) return;

      try {
        await connectionManager.setActiveDatabase(item.connection.id, item.database);
        treeDataProvider.refresh();
        vscode.window.showInformationMessage(`Active database set to: ${item.database}`);

        // Update status bar
        updateStatusBar(item.connection.name, item.database);
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to set active database: ${error.message}`);
      }
    })
  );

  // Open Query File
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.openQueryFile', async () => {
      try {
        const document = await vscode.workspace.openTextDocument({
          language: 'sql',
          content: '-- New SQL Query'
        });

        await vscode.window.showTextDocument(document, {
          preview: false,
          viewColumn: vscode.ViewColumn.One
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to open query file: ${error.message}`);
      }
    })
  );

  // Run Query
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.runQuery', async () => {
      try {
        const editor = vscode.window.activeTextEditor;
        if (!editor) {
          vscode.window.showWarningMessage('No active SQL editor found.');
          return;
        }

        const selection = editor.selection;
        const sql = selection && !selection.isEmpty
          ? editor.document.getText(selection).trim()
          : editor.document.getText().trim();

        if (!sql) {
          vscode.window.showWarningMessage('No SQL to execute.');
          return;
        }

        const connections = connectionManager.getAllConnections();
        const activeConnections = connections.filter(conn => conn.activeDatabase);

        if (activeConnections.length === 0) {
          vscode.window.showWarningMessage('No active database set. Select a database and set it as active first.');
          return;
        }

        let connection: any;

        if (activeConnections.length === 1) {
          // Auto-select if only one connection
          connection = activeConnections[0];
        } else {
          // Show picker for multiple connections
          const pickedConnection = await vscode.window.showQuickPick(
            activeConnections.map(conn => ({
              label: conn.name,
              description: `Active DB: ${conn.activeDatabase}`,
              detail: `${conn.server}:${conn.port}`,
              connection: conn
            })),
            {
              placeHolder: 'Select the active connection to run this query, Press esc to cancel',
              ignoreFocusOut: true
            }
          );

          if (!pickedConnection) {
            // User cancelled the selection
            return;
          }

          connection = pickedConnection.connection;
        }

        if (!connection || !connection.activeDatabase) {
          return;
        }

        // Show loading state immediately
        const panel = await showQueryResults([], true);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Running query on ${connection.name}/${connection.activeDatabase || connection.database || 'SYSTEM'}...`,
          cancellable: false
        }, async () => {
          const database = connection.activeDatabase || connection.database || 'SYSTEM';
          const pool = await connectionManager.getPoolForDatabase(connection.id, database);
          
          try {
            const driver = new (await import('./core/netezza-driver')).NetezzaDriver(connection, pool);
            const results = await driver.executeQuery(sql);

            // Update panel with actual results
            if (panel) {
              const result = results[results.length - 1];
              const data = result?.results || [];
              const columns = result?.cols || [];
              const query = sql;
              const messages = result?.messages || [];
              const hasError = result?.error || false;
              const executionTime = result?.executionTime;

              panel.webview.html = getWebviewContent(columns, data, messages, hasError);

              // Add to query history
              queryHistoryManager.addQuery({
                query,
                connectionId: connection.id,
                connectionName: connection.name,
                database: database,
                rowCount: data.length,
                executionTime,
                success: !hasError,
                error: hasError ? messages.map((m: any) => m.message).join('\n') : undefined
              });

              // Refresh query history tree to show new history item
              queryHistoryTreeProvider.refresh();

              // Update SQL Console
              sqlConsoleOutput.clear();
              if (hasError) {
                sqlConsoleOutput.appendLine('❌ Error occurred');
                messages.forEach((msg: any) => {
                  sqlConsoleOutput.appendLine(`   ${msg.message}`);
                });
              } else {
                const timeStr = executionTime !== undefined
                  ? ` in ${executionTime < 1000 ? executionTime + 'ms' : (executionTime / 1000).toFixed(2) + 's'}`
                  : '';
                sqlConsoleOutput.appendLine(`Retrieved ${data.length} rows${timeStr}`);
              }
              sqlConsoleOutput.show(true);
            }
          } finally {
            // Release the temporary pool after execution to terminate session
            await connectionManager.releasePoolForDatabase(connection.id, database);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to run query: ${error.message}`);
      }
    })
  );

  // Show Table Data
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.showTableData', async (item: DatabaseItem) => {
      if (!item.connection || !item.database || !item.schema) return;

      try {
        // Show loading state immediately
        const panel = await showQueryResults([], true);

        const pool = await connectionManager.getPool(item.connection.id);
        const driver = new (await import('./core/netezza-driver')).NetezzaDriver(item.connection, pool);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Loading data from ${item.label}...`,
          cancellable: false
        }, async () => {
          const startTime = Date.now();
          const data = await driver.getTableData(item.database!, item.schema!, item.label, 100);
          const executionTime = Date.now() - startTime;
          const sql = `SELECT * FROM "${item.schema}"."${item.label}" LIMIT 100`;

          const results = [{
            resultId: Date.now().toString(),
            connId: item.connection!.id,
            cols: data.length > 0 ? Object.keys(data[0]) : [],
            messages: [{ date: new Date(), message: `Retrieved ${data.length} rows` }],
            query: sql,
            results: data,
            executionTime
          }];

          // Update panel with actual results
          if (panel) {
            const result = results[0];
            panel.webview.html = getWebviewContent(result.cols, result.results, result.messages, false);

            // Update SQL Console
            sqlConsoleOutput.clear();
            const executionTime = result?.executionTime ?? 0;
            const timeStr = executionTime !== undefined
              ? ` in ${executionTime < 1000 ? executionTime + 'ms' : (executionTime / 1000).toFixed(2) + 's'}`
              : '';
            sqlConsoleOutput.appendLine(`Retrieved ${result.results.length} rows${timeStr}`);
            sqlConsoleOutput.show(true);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to load table data: ${error.message}`);
      }
    })
  );

  // Generate INSERT Query
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.generateInsertQuery', async (item: DatabaseItem) => {
      if (!item.connection || !item.database || !item.schema) return;

      try {
        const pool = await connectionManager.getPoolForDatabase(item.connection.id, item.database);
        const driver = new (await import('./core/netezza-driver')).NetezzaDriver(item.connection, pool);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Generating INSERT query for ${item.label}...`,
          cancellable: false
        }, async () => {
          // Get table columns
          const columns = await driver.getColumns(item.database!, item.schema!, item.label);

          // Generate INSERT statement
          const columnNames = columns.map(col => col.label).join(', ');
          const valuePlaceholders = columns.map(col => {
            // Add type hints in comments
            const typeHint = col.dataType ? `` : '';
            return `NULL${typeHint}`;
          }).join(', ');

          const insertQuery = `INSERT INTO "${item.schema}"."${item.label}" (${columnNames})\nVALUES (${valuePlaceholders});`;

          // Open a new SQL file with the INSERT query
          const document = await vscode.workspace.openTextDocument({
            language: 'sql',
            content: `-- Generated INSERT query for ${item.schema}.${item.label}\n-- Replace NULL values with actual data\n\n${insertQuery}\n`
          });

          await vscode.window.showTextDocument(document, {
            preview: false,
            viewColumn: vscode.ViewColumn.One
          });

          vscode.window.showInformationMessage(`INSERT query generated for ${item.label}`);
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to generate INSERT query: ${error.message}`);
      }
    })
  );

  // Generate SELECT Query
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.generateSelectQuery', async (item: DatabaseItem) => {
      if (!item.connection || !item.database || !item.schema) return;

      try {
        const pool = await connectionManager.getPoolForDatabase(item.connection.id, item.database);
        const driver = new (await import('./core/netezza-driver')).NetezzaDriver(item.connection, pool);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Generating SELECT query for ${item.label}...`,
          cancellable: false
        }, async () => {
          // Get table columns
          const columns = await driver.getColumns(item.database!, item.schema!, item.label);

          // Generate SELECT statement with all columns
          const columnList = columns.map(col => {
            // Add type hints as comments for reference
            const typeHint = col.dataType ? `` : '';
            return `    ${col.label}${typeHint}`;
          }).join(',\n');

          const selectQuery = `SELECT\n${columnList}\nFROM "${item.schema}"."${item.label}"\nWHERE 1=1\n    -- Add your WHERE conditions here\nLIMIT 100;`;

          // Open a new SQL file with the SELECT query
          const document = await vscode.workspace.openTextDocument({
            language: 'sql',
            content: `-- Generated SELECT query for ${item.schema}.${item.label}\n-- Modify the WHERE clause and LIMIT as needed\n\n${selectQuery}\n`
          });

          await vscode.window.showTextDocument(document, {
            preview: false,
            viewColumn: vscode.ViewColumn.One
          });

          vscode.window.showInformationMessage(`SELECT query generated for ${item.label}`);
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to generate SELECT query: ${error.message}`);
      }
    })
  );

  // Describe Table
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.describeTable', async (item: DatabaseItem) => {
      if (!item.connection || !item.database || !item.schema) return;

      try {
        // Show loading state immediately
        const panel = await showQueryResults([], true);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Describing ${item.schema}.${item.label}...`,
          cancellable: false
        }, async () => {
          const startTime = Date.now();
          const pool = await connectionManager.getPoolForDatabase(item.connection!.id, item.database!);
          const driver = new (await import('./core/netezza-driver')).NetezzaDriver(item.connection!, pool);
          const columns = await driver.getColumns(item.database!, item.schema!, item.label);
          const executionTime = Date.now() - startTime;

          const rows = columns.map((column, index) => ({
            '#': index + 1,
            column_name: column.label,
            data_type: column.detail || column.dataType || '',
            nullable: column.isNullable || '',
            default_value: column.defaultValue || '',
            key: column.isPk ? 'PK' : column.isFk ? 'FK' : ''
          }));

          const results = [{
            resultId: Date.now().toString(),
            connId: item.connection!.id,
            cols: ['#', 'column_name', 'data_type', 'nullable', 'default_value', 'key'],
            messages: [{
              date: new Date(),
              message: `Described ${item.schema}.${item.label} (${columns.length} columns)`
            }],
            query: `-- Describe table\n-- ${item.database}.${item.schema}.${item.label}`,
            results: rows,
            executionTime
          }];

          // Update panel with actual results
          if (panel) {
            const result = results[0];
            panel.webview.html = getWebviewContent(result.cols, result.results, result.messages, false);

            // Update SQL Console
            sqlConsoleOutput.clear();
            const executionTime = result?.executionTime ?? 0;
            const timeStr = executionTime !== undefined
              ? ` in ${executionTime < 1000 ? executionTime + 'ms' : (executionTime / 1000).toFixed(2) + 's'}`
              : '';
            sqlConsoleOutput.appendLine(`Retrieved ${result.results.length} rows${timeStr}`);
            sqlConsoleOutput.show(true);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to describe table: ${error.message}`);
      }
    })
  );
  // Show View Data
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.showViewData', async (item: DatabaseItem) => {
      if (!item.connection || !item.database || !item.schema) return;

      try {
        // Show loading state immediately
        const panel = await showQueryResults([], true);

        const pool = await connectionManager.getPool(item.connection.id);
        const driver = new (await import('./core/netezza-driver')).NetezzaDriver(item.connection, pool);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Loading data from view ${item.label}...`,
          cancellable: false
        }, async () => {
          const startTime = Date.now();
          const data = await driver.getTableData(item.database!, item.schema!, item.label, 100);
          const executionTime = Date.now() - startTime;
          const sql = `SELECT * FROM "${item.schema}"."${item.label}" LIMIT 100`;

          const results = [{
            resultId: Date.now().toString(),
            connId: item.connection!.id,
            cols: data.length > 0 ? Object.keys(data[0]) : [],
            messages: [{ date: new Date(), message: `Retrieved ${data.length} rows` }],
            query: sql,
            results: data,
            executionTime
          }];

          // Update panel with actual results
          if (panel) {
            const result = results[0];
            panel.webview.html = getWebviewContent(result.cols, result.results, result.messages, false);

            // Update SQL Console
            sqlConsoleOutput.clear();
            const executionTime = result?.executionTime ?? 0;
            const timeStr = executionTime !== undefined
              ? ` in ${executionTime < 1000 ? executionTime + 'ms' : (executionTime / 1000).toFixed(2) + 's'}`
              : '';
            sqlConsoleOutput.appendLine(`Retrieved ${result.results.length} rows${timeStr}`);
            sqlConsoleOutput.show(true);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to load view data: ${error.message}`);
      }
    })
  );

  // Describe View
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.describeView', async (item: DatabaseItem) => {
      if (!item.connection || !item.database || !item.schema) return;

      try {
        // Show loading state immediately
        const panel = await showQueryResults([], true);

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: `Describing view ${item.schema}.${item.label}...`,
          cancellable: false
        }, async () => {
          const startTime = Date.now();
          const pool = await connectionManager.getPoolForDatabase(item.connection!.id, item.database!);
          const driver = new (await import('./core/netezza-driver')).NetezzaDriver(item.connection!, pool);
          const columns = await driver.getColumns(item.database!, item.schema!, item.label);
          const executionTime = Date.now() - startTime;

          const rows = columns.map((column, index) => ({
            '#': index + 1,
            column_name: column.label,
            data_type: column.detail || column.dataType || '',
            nullable: column.isNullable || '',
            default_value: column.defaultValue || '',
            key: column.isPk ? 'PK' : column.isFk ? 'FK' : ''
          }));

          const results = [{
            resultId: Date.now().toString(),
            connId: item.connection!.id,
            cols: ['#', 'column_name', 'data_type', 'nullable', 'default_value', 'key'],
            messages: [{
              date: new Date(),
              message: `Described view ${item.schema}.${item.label} (${columns.length} columns)`
            }],
            query: `-- Describe view\n-- ${item.database}.${item.schema}.${item.label}`,
            results: rows,
            executionTime
          }];

          // Update panel with actual results
          if (panel) {
            const result = results[0];
            panel.webview.html = getWebviewContent(result.cols, result.results, result.messages, false);

            // Update SQL Console
            sqlConsoleOutput.clear();
            const executionTime = result?.executionTime ?? 0;
            const timeStr = executionTime !== undefined
              ? ` in ${executionTime < 1000 ? executionTime + 'ms' : (executionTime / 1000).toFixed(2) + 's'}`
              : '';
            sqlConsoleOutput.appendLine(`Retrieved ${result.results.length} rows${timeStr}`);
            sqlConsoleOutput.show(true);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to describe view: ${error.message}`);
      }
    })
  );


  // View Query History Item
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.viewQueryHistoryItem', async (item: DatabaseItem) => {
      const queryText = item.queryText;
      if (!queryText) {
        vscode.window.showErrorMessage('Query text not available for this history item');
        return;
      }

      const doc = await vscode.workspace.openTextDocument({
        content: queryText,
        language: 'sql'
      });
      await vscode.window.showTextDocument(doc, {
        viewColumn: vscode.ViewColumn.One
      });
    })
  );

  // Refresh Query History
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.refreshQueryHistory', async () => {
      queryHistoryTreeProvider.refresh();
      vscode.window.showInformationMessage('Query history refreshed');
    })
  );

  // Clear Query History
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.clearQueryHistory', async () => {
      const answer = await vscode.window.showWarningMessage(
        'Are you sure you want to clear all query history?',
        'Yes',
        'No'
      );

      if (answer === 'Yes') {
        queryHistoryManager.clearHistory();
        queryHistoryTreeProvider.refresh();
        vscode.window.showInformationMessage('Query history cleared');
      }
    })
  );

  // Show Active Database
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.showActiveDatabase', async () => {
      const connections = connectionManager.getAllConnections();
      const activeConnections = connections.filter(conn => conn.activeDatabase);

      if (activeConnections.length === 0) {
        vscode.window.showInformationMessage('No active database set. Right-click on a database and select "Set as Active Database".');
        return;
      }

      const items = activeConnections.map(conn => ({
        label: conn.name,
        description: `Active DB: ${conn.activeDatabase}`,
        detail: `${conn.server}:${conn.port}`
      }));

      await vscode.window.showQuickPick(items, {
        placeHolder: 'Active Databases'
      });
    })
  );
  // Fetch Active Sessions
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.fetchActiveSessions', async () => {
      const connections = connectionManager.getAllConnections();
      const connectedConnections = connections.filter(conn =>
        connectionManager.getConnectionStatus(conn.id)?.connected
      );

      if (connectedConnections.length === 0) {
        vscode.window.showInformationMessage('Connect to at least one database to fetch active sessions.');
        return;
      }

      // If multiple connections, let user select
      let selectedConnection = connectedConnections[0];
      if (connectedConnections.length > 1) {
        const selected = await vscode.window.showQuickPick(
          connectedConnections.map(conn => ({
            label: conn.name,
            description: `${conn.server}:${conn.port}`,
            detail: `Active DB: ${conn.activeDatabase || 'None'}`,
            connection: conn
          })),
          {
            placeHolder: 'Select the active connection to run this query, Press esc to cancel'
          }
        );

        if (!selected) {
          return;
        }
        selectedConnection = selected.connection;
      }

      try {
        // Show loading state immediately
        const panel = await showQueryResults([], true, 'Active Sessions');

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: 'Fetching active sessions...',
          cancellable: false
        }, async () => {
          const connection = selectedConnection;
          const pool = await connectionManager.getPool(connection.id);
          const driver = new NetezzaDriver(connection, pool);

          const startTime = Date.now();
          const queries = await import('./core/queries');
          const sessionsQuery = queries.fetchCurrentSessions({ limit: 1000 });
          const results = await driver.executeQuery(sessionsQuery);
          const executionTime = Date.now() - startTime;

          if (!results || results.length === 0) {
            vscode.window.showErrorMessage('No active sessions data available');
            return;
          }

          const data = results[0].results || [];
          const cols = results[0].cols || [];

          // Update panel with actual results and enable auto-refresh
          if (panel) {
            panel.webview.html = getWebviewContent(
              cols,
              data,
              [{ date: new Date(), message: `Retrieved ${data.length} active sessions` }],
              false,
              true // Enable auto-refresh
            );

            // Handle messages from webview for refresh
            panel.webview.onDidReceiveMessage(async (message) => {
              if (message.type === 'refresh') {
                try {
                  const refreshResults = await driver.executeQuery(sessionsQuery);
                  const refreshData = refreshResults[0].results || [];
                  const refreshCols = refreshResults[0].cols || [];

                  panel.webview.postMessage({
                    type: 'updateData',
                    columns: refreshCols,
                    data: refreshData,
                    rowCount: refreshData.length
                  });
                } catch (error: any) {
                  panel.webview.postMessage({
                    type: 'refreshError',
                    error: error.message
                  });
                }
              }
            });

            // Update SQL Console
            sqlConsoleOutput.clear();
            const timeStr = executionTime < 1000
              ? `${executionTime}ms`
              : `${(executionTime / 1000).toFixed(2)}s`;
            sqlConsoleOutput.appendLine(`Retrieved ${data.length} rows in ${timeStr}`);
            sqlConsoleOutput.show(true);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to fetch active sessions: ${error.message}`);
      }
    })
  );

  // Fetch Active Queries
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.fetchActiveQueries', async () => {
      const connections = connectionManager.getAllConnections();
      const connectedConnections = connections.filter(conn =>
        connectionManager.getConnectionStatus(conn.id)?.connected
      );

      if (connectedConnections.length === 0) {
        vscode.window.showInformationMessage('Connect to at least one database to fetch active queries.');
        return;
      }

      // If multiple connections, let user select
      let selectedConnection = connectedConnections[0];
      if (connectedConnections.length > 1) {
        const selected = await vscode.window.showQuickPick(
          connectedConnections.map(conn => ({
            label: conn.name,
            description: `${conn.server}:${conn.port}`,
            detail: `Active DB: ${conn.activeDatabase || 'None'}`,
            connection: conn
          })),
          {
            placeHolder: 'Select the active connection to run this query, Press esc to cancel'
          }
        );

        if (!selected) {
          return;
        }
        selectedConnection = selected.connection;
      }

      try {
        // Show loading state immediately
        const panel = await showQueryResults([], true, 'Active Queries');

        await vscode.window.withProgress({
          location: vscode.ProgressLocation.Notification,
          title: 'Fetching active queries...',
          cancellable: false
        }, async () => {
          const connection = selectedConnection;
          const pool = await connectionManager.getPool(connection.id);
          const driver = new NetezzaDriver(connection, pool);

          const startTime = Date.now();
          const queries = await import('./core/queries');
          const activeQueriesQuery = queries.fetchActiveQueries({ limit: 1000 });
          const results = await driver.executeQuery(activeQueriesQuery);
          const executionTime = Date.now() - startTime;

          if (!results || results.length === 0) {
            vscode.window.showErrorMessage('No active queries data available');
            return;
          }

          const data = results[0].results || [];
          const cols = results[0].cols || [];

          // Update panel with actual results and enable auto-refresh
          if (panel) {
            panel.webview.html = getWebviewContent(
              cols,
              data,
              [{ date: new Date(), message: `Retrieved ${data.length} active queries` }],
              false,
              true // Enable auto-refresh
            );

            // Handle messages from webview for refresh
            panel.webview.onDidReceiveMessage(async (message) => {
              if (message.type === 'refresh') {
                try {
                  const refreshResults = await driver.executeQuery(activeQueriesQuery);
                  const refreshData = refreshResults[0].results || [];
                  const refreshCols = refreshResults[0].cols || [];

                  panel.webview.postMessage({
                    type: 'updateData',
                    columns: refreshCols,
                    data: refreshData,
                    rowCount: refreshData.length
                  });
                } catch (error: any) {
                  panel.webview.postMessage({
                    type: 'refreshError',
                    error: error.message
                  });
                }
              }
            });

            // Update SQL Console
            sqlConsoleOutput.clear();
            const timeStr = executionTime < 1000
              ? `${executionTime}ms`
              : `${(executionTime / 1000).toFixed(2)}s`;
            sqlConsoleOutput.appendLine(`Retrieved ${data.length} rows in ${timeStr}`);
            sqlConsoleOutput.show(true);
          }
        });
      } catch (error: any) {
        vscode.window.showErrorMessage(`Failed to fetch active queries: ${error.message}`);
      }
    })
  );
  // Show Sessions/Queries Table Menu
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.showSessionsQueriesMenu', async () => {
      const connections = connectionManager.getAllConnections();
      const connectedConnections = connections.filter(conn =>
        connectionManager.getConnectionStatus(conn.id)?.connected
      );

      if (connectedConnections.length === 0) {
        vscode.window.showInformationMessage('Connect to at least one database to fetch sessions or queries.');
        return;
      }

      // Show quick pick menu to select table type
      const tableType = await vscode.window.showQuickPick(
        [
          {
            label: '$(server-process) Monitor Active Sessions',
            description: 'View all current active database sessions',
            value: 'sessions'
          },
          {
            label: '$(pulse) Monitor Active Queries',
            description: 'View all currently executing queries',
            value: 'queries'
          }
        ],
        {
          placeHolder: 'Select to monitor data, Press esc to cancel'
        }
      );

      if (!tableType) {
        return;
      }

      // Execute the selected command
      if (tableType.value === 'sessions') {
        await vscode.commands.executeCommand('netezza.fetchActiveSessions');
      } else if (tableType.value === 'queries') {
        await vscode.commands.executeCommand('netezza.fetchActiveQueries');
      }
    })
  );



  // Show Connection History Graph
  context.subscriptions.push(
    vscode.commands.registerCommand('netezza.showConnectionHistoryGraph', async () => {
      const connections = connectionManager.getAllConnections();
      const connectedConnections = connections.filter(conn =>
        connectionManager.getConnectionStatus(conn.id)?.connected
      );

      if (connectedConnections.length === 0) {
        vscode.window.showInformationMessage('Connect to at least one database to view graphs.');
        return;
      }

      // If multiple connections, let user select
      let selectedConnection = connectedConnections[0];
      if (connectedConnections.length > 1) {
        const selected = await vscode.window.showQuickPick(
          connectedConnections.map(conn => ({
            label: conn.name,
            description: `${conn.server}:${conn.port}`,
            detail: `Active DB: ${conn.activeDatabase || 'None'}`,
            connection: conn
          })),
          {
            placeHolder: 'Select the active connection to run this query, Press esc to cancel'
          }
        );

        if (!selected) {
          return;
        }
        selectedConnection = selected.connection;
      }

      // Show quick pick menu to select graph type
      const graphType = await vscode.window.showQuickPick(
        [
          {
            label: '$(graph) Connection History',
            description: 'View connection attempts, authentication and connection failures',
            value: 'connection'
          },
          {
            label: '$(pulse) Query History',
            description: 'View query execution statistics, success ratio, databases and users',
            value: 'query'
          },
          {
            label: '$(server-process) Monitor Active Sessions',
            description: 'View all current active database sessions',
            value: 'sessions'
          },
          {
            label: '$(pulse) Monitor Active Queries',
            description: 'View all currently executing queries',
            value: 'queries'
          }
        ],
        {
          placeHolder: 'Select graph type to display, Press esc to cancel'
        }
      );

      if (!graphType) {
        return;
      }

      if (graphType.value === 'query') {
        // Show query history graphs
        await showQueryHistoryGraphs(selectedConnection, context, connectionManager);
        return;
      }

      if (graphType.value === 'sessions') {
        // Execute Monitor Active Sessions command
        await vscode.commands.executeCommand('netezza.fetchActiveSessions');
        return;
      }

      if (graphType.value === 'queries') {
        // Execute Monitor Active Queries command
        await vscode.commands.executeCommand('netezza.fetchActiveQueries');
        return;
      }

      // Show connection history graphs (existing functionality)

      await vscode.window.withProgress({
        location: vscode.ProgressLocation.Notification,
        title: 'Loading connection history data...',
        cancellable: false
      }, async () => {
        try {
          const connection = selectedConnection;
          const pool = await connectionManager.getPool(connection.id);
          const driver = new NetezzaDriver(connection, pool);

          // Execute the raw connection history query (not aggregated)
          const historyQuery = (await import('./core/queries')).fetchConnectionHistory({ limit: 2000 });
          const results = await driver.executeQuery(historyQuery);

          if (!results || results.length === 0) {
            vscode.window.showErrorMessage('No connection history data available');
            return;
          }

          const data = results[0].results || [];

          // Aggregate data in JavaScript
          let successCount = 0;
          let authFailureCount = 0;
          let connFailureCount = 0;

          const timeSeriesMap = new Map<string, { success: number; auth_failure: number; conn_failure: number }>();

          data.forEach((row: any) => {
            // Handle both uppercase and lowercase column names
            const result = (row.connectionresult || row.CONNECTIONRESULT || '').toLowerCase();
            const connectTime = row.connecttime || row.CONNECTTIME;

            // Count by type
            if (result === 'success') {
              successCount++;
            } else if (result === 'authentication_failure') {
              authFailureCount++;
            } else if (result === 'connection_failure') {
              connFailureCount++;
            }

            // Group by 10-second intervals for fine granularity
            if (connectTime) {
              const date = new Date(connectTime);
              const pad = (n: number) => n < 10 ? '0' + n : '' + n;
              // Round to nearest 10 seconds
              const seconds = Math.floor(date.getSeconds() / 10) * 10;
              const timeKey = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(seconds)}`;

              if (!timeSeriesMap.has(timeKey)) {
                timeSeriesMap.set(timeKey, { success: 0, auth_failure: 0, conn_failure: 0 });
              }

              const bucket = timeSeriesMap.get(timeKey)!;
              if (result === 'success') {
                bucket.success++;
              } else if (result === 'authentication_failure') {
                bucket.auth_failure++;
              } else if (result === 'connection_failure') {
                bucket.conn_failure++;
              }
            }
          });

          // Sort by time
          const sortedTimeSeries = Array.from(timeSeriesMap.entries())
            .sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime());

          // Create webview panel
          const panel = vscode.window.createWebviewPanel(
            'netezzaConnectionHistoryGraph',
            'Connection History',
            vscode.ViewColumn.Two,
            {
              enableScripts: true,
              retainContextWhenHidden: true,
              localResourceRoots: [
                vscode.Uri.file(join(context.extensionPath, 'out')),
                vscode.Uri.file(join(context.extensionPath, 'webview'))
              ]
            }
          );

          // Handle messages from webview for refresh
          panel.webview.onDidReceiveMessage(
            async message => {
              if (message.command === 'refreshWithLimit') {
                const newLimit = message.limit;
                try {
                  // Re-fetch data with new limit
                  const historyQuery = (await import('./core/queries')).fetchConnectionHistory({ limit: newLimit });
                  const newResults = await driver.executeQuery(historyQuery);

                  if (!newResults || newResults.length === 0 || !newResults[0].results) {
                    vscode.window.showErrorMessage('No connection history data available');
                    return;
                  }

                  const newData = newResults[0].results;

                  // Re-aggregate data
                  let newSuccessCount = 0;
                  let newAuthFailureCount = 0;
                  let newConnFailureCount = 0;
                  const newTimeSeriesMap = new Map<string, { success: number; auth_failure: number; conn_failure: number }>();

                  newData.forEach((row: any) => {
                    const result = (row.connectionresult || row.CONNECTIONRESULT || '').toLowerCase();
                    const connectTime = row.connecttime || row.CONNECTTIME;

                    if (result === 'success') {
                      newSuccessCount++;
                    } else if (result === 'authentication_failure') {
                      newAuthFailureCount++;
                    } else if (result === 'connection_failure') {
                      newConnFailureCount++;
                    }

                    if (connectTime) {
                      const date = new Date(connectTime);
                      const pad = (n: number) => n < 10 ? '0' + n : '' + n;
                      const seconds = Math.floor(date.getSeconds() / 10) * 10;
                      const timeKey = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(seconds)}`;

                      if (!newTimeSeriesMap.has(timeKey)) {
                        newTimeSeriesMap.set(timeKey, { success: 0, auth_failure: 0, conn_failure: 0 });
                      }

                      const bucket = newTimeSeriesMap.get(timeKey)!;
                      if (result === 'success') {
                        bucket.success++;
                      } else if (result === 'authentication_failure') {
                        bucket.auth_failure++;
                      } else if (result === 'connection_failure') {
                        bucket.conn_failure++;
                      }
                    }
                  });

                  const newSortedTimeSeries = Array.from(newTimeSeriesMap.entries())
                    .sort((a, b) => new Date(a[0]).getTime() - new Date(b[0]).getTime());

                  // Update webview with new data
                  panel.webview.html = getConnectionHistoryGraphHTML(
                    context,
                    panel.webview,
                    {
                      successCount: newSuccessCount,
                      authFailureCount: newAuthFailureCount,
                      connFailureCount: newConnFailureCount,
                      timeSeriesData: newSortedTimeSeries
                    }
                  );
                } catch (error: any) {
                  vscode.window.showErrorMessage(`Failed to refresh: ${error.message}`);
                }
              }
            },
            undefined,
            context.subscriptions
          );

          panel.webview.html = getConnectionHistoryGraphHTML(
            context,
            panel.webview,
            {
              successCount,
              authFailureCount,
              connFailureCount,
              timeSeriesData: sortedTimeSeries
            }
          );
        } catch (error: any) {
          vscode.window.showErrorMessage(`Failed to load connection history: ${error.message}`);
        }
      });
    })
  );
}

/**
 * Generate HTML for Connection History Graphs
 */
function getConnectionHistoryGraphHTML(
  context: vscode.ExtensionContext,
  webview: vscode.Webview,
  data: {
    successCount: number;
    authFailureCount: number;
    connFailureCount: number;
    timeSeriesData: Array<[string, { success: number; auth_failure: number; conn_failure: number }]>;
  }
): string {
  const { successCount, authFailureCount, connFailureCount, timeSeriesData } = data;

  // Get webview URIs for bundled resources
  const chartsScriptUri = webview.asWebviewUri(
    vscode.Uri.file(join(context.extensionPath, 'out', 'webview', 'charts.js'))
  );
  const chartsCssUri = webview.asWebviewUri(
    vscode.Uri.file(join(context.extensionPath, 'webview', 'carbon-charts.min.css'))
  );

  const labels = timeSeriesData.map(([time]) => new Date(time).toISOString());

  const successData = timeSeriesData.map(([, counts]) => counts.success);
  const authFailureData = timeSeriesData.map(([, counts]) => counts.auth_failure);
  const connFailureData = timeSeriesData.map(([, counts]) => counts.conn_failure);

  return getConnectionHistoryHTML(
    webview,
    chartsCssUri.toString(),
    chartsScriptUri.toString(),
    successCount,
    authFailureCount,
    connFailureCount,
    labels,
    successData,
    authFailureData,
    connFailureData
  );
}

/**
 * Show Query History Graphs
 */
async function showQueryHistoryGraphs(
  connection: NetezzaConnection,
  context: vscode.ExtensionContext,
  connectionManager: ConnectionManager
) {
  await vscode.window.withProgress({
    location: vscode.ProgressLocation.Notification,
    title: 'Loading query history data...',
    cancellable: false
  }, async () => {
    try {
      const pool = await connectionManager.getPool(connection.id);
      const driver = new NetezzaDriver(connection, pool);

      // Execute queries to fetch data for all three graphs
      const queries = await import('./core/queries');

      // Fetch success ratio data
      const successRatioQuery = queries.fetchQuerySuccessRatio({ limit: 10000 });
      const successRatioResults = await driver.executeQuery(successRatioQuery);

      // Fetch database distribution data
      const databaseQuery = queries.fetchQueryByDatabase({ limit: 100 });
      const databaseResults = await driver.executeQuery(databaseQuery);

      // Fetch user distribution data
      const userQuery = queries.fetchQueryByUser({ limit: 100 });
      const userResults = await driver.executeQuery(userQuery);

      if (!successRatioResults || !successRatioResults[0]?.results) {
        vscode.window.showErrorMessage('No query history data available');
        return;
      }

      // Process success ratio data
      const statusData = successRatioResults[0].results;
      const statusCounts: { [key: string]: number } = {};
      let totalQueries = 0;

      statusData.forEach((row: any) => {
        const status = (row.status !== null && row.status !== undefined ? row.status :
          row.STATUS !== null && row.STATUS !== undefined ? row.STATUS : 'Unknown').toString();
        const count = parseInt(row.count || row.COUNT || '0');
        statusCounts[status] = count;
        totalQueries += count;
      });

      // Process database data
      const dbData = databaseResults[0]?.results || [];
      const databaseMap = new Map<string, { [status: string]: number }>();

      dbData.forEach((row: any) => {
        const database = (row.database || row.DATABASE || 'Unknown').toString();
        const status = (row.status !== null && row.status !== undefined ? row.status :
          row.STATUS !== null && row.STATUS !== undefined ? row.STATUS : 'Unknown').toString();
        const count = parseInt(row.count || row.COUNT || '0');

        if (!databaseMap.has(database)) {
          databaseMap.set(database, {});
        }
        databaseMap.get(database)![status] = count;
      });

      // Process user data
      const userData = userResults[0]?.results || [];
      const userMap = new Map<string, { [status: string]: number }>();

      userData.forEach((row: any) => {
        const username = (row.username || row.USERNAME || 'Unknown').toString();
        const status = (row.status !== null && row.status !== undefined ? row.status :
          row.STATUS !== null && row.STATUS !== undefined ? row.STATUS : 'Unknown').toString();
        const count = parseInt(row.count || row.COUNT || '0');

        if (!userMap.has(username)) {
          userMap.set(username, {});
        }
        userMap.get(username)![status] = count;
      });

      // Create webview panel
      const panel = vscode.window.createWebviewPanel(
        'netezzaQueryHistoryGraph',
        'Query History',
        vscode.ViewColumn.Two,
        {
          enableScripts: true,
          retainContextWhenHidden: true,
          localResourceRoots: [
            vscode.Uri.file(join(context.extensionPath, 'out')),
            vscode.Uri.file(join(context.extensionPath, 'webview'))
          ]
        }
      );

      panel.webview.html = getQueryHistoryGraphHTML(
        context,
        panel.webview,
        {
          statusCounts,
          totalQueries,
          databaseData: Array.from(databaseMap.entries()),
          userData: Array.from(userMap.entries())
        }
      );
    } catch (error: any) {
      vscode.window.showErrorMessage(`Failed to load query history: ${error.message}`);
    }
  });
}

/**
 * Show query results in AG-Grid spreadsheet view
 */
async function showQueryResults(results: any[], isLoading: boolean = false, title: string = 'Query Results') {
  const panel = vscode.window.createWebviewPanel(
    'netezzaResults',
    title,
    vscode.ViewColumn.Two,
    {
      enableScripts: true,
      retainContextWhenHidden: true
    }
  );

  // Show loading state first
  if (isLoading) {
    panel.webview.html = getLoadingContent();
    return panel;
  }

  // Handle multiple result sets - show the last result with data (usually SELECT)
  // or the last result if all are non-SELECT statements
  let result = results[results.length - 1]; // Default to last result

  // Find the last result that has actual data rows
  for (let i = results.length - 1; i >= 0; i--) {
    if (results[i].results && results[i].results.length > 0) {
      result = results[i];
      break;
    }
  }

  const data = result?.results || [];
  const columns = result?.cols || [];
  const messages = result?.messages || [];
  const hasError = result?.error || false;

  // Write query info to SQL Console output channel
  sqlConsoleOutput.clear();

  if (hasError) {
    sqlConsoleOutput.appendLine('❌ Error occurred');
    messages.forEach(() => {
      sqlConsoleOutput.appendLine(``);
    });
  } else {
    sqlConsoleOutput.appendLine(`Retrieved ${data.length} rows`);
  }

  sqlConsoleOutput.show(true); // Show but don't take focus

  panel.webview.html = getWebviewContent(columns, data, messages, hasError);
  return panel;
}

/**
 * Generate AG-Grid webview HTML content
 */
function getWebviewContent(columns: string[], data: any[], messages: any[], hasError: boolean, enableAutoRefresh: boolean = false): string {
  return getWebviewContentHTML(columns, data, messages, hasError, enableAutoRefresh);
}

/**
 * Generate loading state HTML content
 */
function getLoadingContent(): string {
  return getLoadingContentHTML();
}

/**
 * Generate HTML for add connection webview panel
 */
function getAddConnectionHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const iconPath = webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'icon.png'));

  return getAddConnectionHTML(iconPath);

}

export async function deactivate() {
  // Always dispose of resources
  if (connectionManager) {
    await connectionManager.dispose();
  }
  if (treeDataProvider) {
    treeDataProvider.dispose();
  }
}



/**
 * Generate AG-Grid webview HTML content
 */
export default function getWebviewContentHTML(
  columns: string[],
  data: any[],
  messages: any[],
  hasError: boolean,
  enableAutoRefresh: boolean = false
): string {
  // Create column definitions from columns array
  const columnDefs = columns.map(col => ({
    field: col,
    sortable: true,
    filter: true,
    resizable: true,
    minWidth: 100
  }));

  return `
    <!DOCTYPE html>
    <html>
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <script src="https://cdn.jsdelivr.net/npm/ag-grid-community@31.0.0/dist/ag-grid-community.min.js"></script>
      <style>
        * {
          margin: 0;
          padding: 0;
          box-sizing: border-box;
        }
        
        body {
          font-family: var(--vscode-font-family);
          color: var(--vscode-foreground);
          background: var(--vscode-editor-background);
          padding: 16px;
          height: 100vh;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
        }
        
        body.has-data {
          justify-content: flex-start;
          align-items: stretch;
        }
        
        .header {
          margin-bottom: 12px;
          padding: 12px;
          background: #e7066f;
          border-radius: 4px;
        }
        
        .query-info {
          font-size: 12px;
          color: var(--vscode-descriptionForeground);
          margin-bottom: 8px;
          font-family: var(--vscode-editor-font-family);
        }
        
        .messages {
          font-size: 12px;
          margin-bottom: 8px;
        }
        
        .error {
          color: var(--vscode-errorForeground);
          background: var(--vscode-inputValidation-errorBackground);
          padding: 8px;
          border-radius: 4px;
          border-left: 3px solid var(--vscode-errorForeground);
        }
        
        .error-box {
          max-width: 900px;
          width: 100%;
          background: var(--vscode-inputValidation-errorBackground);
          border: 2px solid var(--vscode-errorForeground);
          border-radius: 8px;
          padding: 20px;
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        }
        
        .error-header {
          display: flex;
          align-items: center;
          gap: 12px;
          margin-bottom: 16px;
          padding-bottom: 12px;
          border-bottom: 1px solid var(--vscode-errorForeground);
        }
        
        .error-icon {
          font-size: 24px;
          color: var(--vscode-errorForeground);
        }
        
        .error-title {
          font-size: 16px;
          font-weight: 600;
          color: var(--vscode-errorForeground);
        }
        
        .error-content {
          font-family: var(--vscode-editor-font-family);
          font-size: 13px;
          line-height: 1.6;
          color: var(--vscode-foreground);
          white-space: pre-wrap;
          word-break: break-word;
          background: var(--vscode-editor-background);
          padding: 12px;
          border-radius: 4px;
          border-left: 3px solid var(--vscode-errorForeground);
        }
        
        .success {
          color: var(--vscode-terminal-ansiGreen);
        }
        
        .toolbar {
          display: flex;
          gap: 8px;
          align-items: center;
          margin-bottom: 12px;
          padding: 8px 12px;
          background: transparent;
          border-radius: 4px;
        }
        
        button {
          background: transparent;
          color: var(--vscode-button-foreground);
          border: 1px solid var(--vscode-button-border);
          padding: 6px 14px;
          cursor: pointer;
          border-radius: 4px;
          font-size: 13px;
          display: flex;
          align-items: center;
          gap: 6px;
          transition: all 0.2s ease;
          font-weight: 400;
          min-width: 120px;
          justify-content: center;
        }
        
        button:hover {
          background: var(--vscode-button-hoverBackground);
          border-color: var(--vscode-button-hoverBackground);
        }
        
        button:active {
          background: var(--vscode-button-secondaryHoverBackground);
        }
        
        .icon-green {
          color: #4ec9b0;
        }
        
        .icon-white {
          color: var(--vscode-foreground);
        }

        /* The switch - the box around the slider */
        .switch {
          position: relative;
          display: inline-block;
          width: 44px;
          height: 24px;
          flex-shrink: 0;
        }

        /* Hide default HTML checkbox */
        .switch input {
          opacity: 0;
          width: 0;
          height: 0;
        }

        /* The slider */
        .slider {
          position: absolute;
          cursor: pointer;
          top: 0;
          left: 0;
          right: 0;
          bottom: 0;
          background-color: #555;
          transition: .4s;
        }

        .slider:before {
          position: absolute;
          content: "";
          height: 18px;
          width: 18px;
          left: 3px;
          bottom: 3px;
          background-color: #1e3a8a;
          transition: .4s;
        }

        input:checked + .slider {
          background-color: #2196F3;
        }

        input:focus + .slider {
          box-shadow: 0 0 1px #2196F3;
        }

        input:checked + .slider:before {
          transform: translateX(20px);
          background-color: #1e3a8a;
        }

        /* Rounded sliders */
        .slider.round {
          border-radius: 24px;
        }

        .slider.round:before {
          border-radius: 50%;
        }
        
        .stats {
          margin-left: auto;
          font-size: 12px;
          color: var(--vscode-descriptionForeground);
        }
        
        #myGrid {
          flex: 1;
          width: 100%;
        }
        
        /* AG-Grid Dark Theme Customization */
        .ag-theme-alpine-dark {
          --ag-background-color: var(--vscode-editor-background);
          --ag-foreground-color: var(--vscode-foreground);
          --ag-header-background-color: #021636;
          --ag-header-foreground-color: var(--vscode-foreground);
          --ag-odd-row-background-color: var(--vscode-editor-background);
          --ag-row-hover-color: var(--vscode-list-hoverBackground);
          --ag-selected-row-background-color: var(--vscode-list-activeSelectionBackground);
          --ag-border-color: var(--vscode-panel-border);
          --ag-font-family: var(--vscode-font-family);
          --ag-font-size: 13px;
        }
      </style>
    </head>
    <body${!hasError ? ' class="has-data"' : ''}>
      ${hasError ? `
        <div class="error-box">
          <div class="error-header">
            <span class="error-icon">❌</span>
            <span class="error-title">Query Execution Error</span>
          </div>
          <div class="error-content">${messages.map(msg => msg.message).join('\n')}</div>
        </div>
      ` : `
        <div class="toolbar">
          <button onclick="exportCSV()" title="Export to CSV">
            <span class="icon-green">📄</span> Export CSV
          </button>
          <button onclick="copyAll()" title="Copy all data">
            <span class="icon-white">📋</span> Copy
          </button>
          <button onclick="copySelected()" title="Copy selected rows">
            <span class="icon-white">📋</span> Copy Select
          </button>
          <button onclick="autoSizeAll()" title="Auto-size columns">
            <span class="icon-white">↔️</span> Auto-size
          </button>
          ${enableAutoRefresh ? `
          <label class="switch" title="Toggle auto-refresh (10s interval)">
            <input type="checkbox" id="refreshToggle" checked onchange="toggleAutoRefresh()">
            <span class="slider round"></span>
          </label>
          ` : ''}
          <div class="stats">
            <span id="rowCount">${data.length}</span> rows × ${columns.length} columns
            ${enableAutoRefresh ? '<span id="lastRefresh" style="margin-left: 12px; color: var(--vscode-descriptionForeground);"></span>' : ''}
          </div>
        </div>
        
        <div id="myGrid" class="ag-theme-alpine-dark"></div>
      `}
      
      <script>
        ${!hasError ? `
          const vscode = acquireVsCodeApi();
          let gridApi;
          let autoRefreshEnabled = ${enableAutoRefresh};
          let refreshInterval = null;
          const REFRESH_INTERVAL_MS = 10000; // 10 seconds
          
          const gridOptions = {
            columnDefs: ${JSON.stringify(columnDefs)},
            rowData: ${JSON.stringify(data)},
            defaultColDef: {
              sortable: true,
              filter: true,
              resizable: true,
              minWidth: 100,
              flex: 1
            },
            enableRangeSelection: true,
            enableCellTextSelection: true,
            pagination: true,
            paginationPageSize: 100,
            paginationPageSizeSelector: [50, 100, 500, 1000],
            rowSelection: 'multiple',
            suppressRowClickSelection: false,
            animateRows: true,
            onGridReady: function(params) {
              gridApi = params.api;
              params.api.sizeColumnsToFit();
            }
          };

          const gridDiv = document.querySelector('#myGrid');
          agGrid.createGrid(gridDiv, gridOptions);

          // Auto-refresh functionality
          ${enableAutoRefresh ? `
          function startAutoRefresh() {
            if (refreshInterval) {
              clearInterval(refreshInterval);
            }
            refreshInterval = setInterval(() => {
              if (autoRefreshEnabled) {
                vscode.postMessage({ type: 'refresh' });
                updateLastRefreshTime();
              }
            }, REFRESH_INTERVAL_MS);
            updateLastRefreshTime();
          }

          function stopAutoRefresh() {
            if (refreshInterval) {
              clearInterval(refreshInterval);
              refreshInterval = null;
            }
          }

          function toggleAutoRefresh() {
            const toggleInput = document.getElementById('refreshToggle');
            autoRefreshEnabled = toggleInput.checked;
            
            if (autoRefreshEnabled) {
              startAutoRefresh();
              showNotification('✅ Auto-refresh enabled (10 sec interval)');
            } else {
              stopAutoRefresh();
              showNotification('⏸️ Auto-refresh disabled');
            }
          }

          function updateLastRefreshTime() {
            const lastRefreshEl = document.getElementById('lastRefresh');
            if (lastRefreshEl) {
              const now = new Date();
              lastRefreshEl.textContent = 'Last refresh: ' + now.toLocaleTimeString();
            }
          }

          // Handle messages from extension
          window.addEventListener('message', event => {
            const message = event.data;
            
            if (message.type === 'updateData') {
              // Update grid with new data
              if (gridApi) {
                gridApi.setGridOption('rowData', message.data);
                document.getElementById('rowCount').textContent = message.rowCount;
                updateLastRefreshTime();
              }
            } else if (message.type === 'refreshError') {
              showNotification('❌ Refresh failed: ' + message.error);
            }
          });

          // Start auto-refresh on load
          if (autoRefreshEnabled) {
            startAutoRefresh();
          }

          // Cleanup on unload
          window.addEventListener('beforeunload', () => {
            stopAutoRefresh();
          });
          ` : ''}

          function exportCSV() {
            if (!gridApi) {
              showNotification('⚠️ Grid not ready');
              return;
            }
            gridApi.exportDataAsCsv({
              fileName: 'netezza_query_results.csv'
            });
            showNotification('✅ CSV exported');
          }

          function copyAll() {
            const allData = ${JSON.stringify(data)};
            const text = JSON.stringify(allData, null, 2);
            navigator.clipboard.writeText(text).then(() => {
              showNotification('✅ All data copied to clipboard');
            }).catch(err => {
              showNotification('❌ Failed to copy: ' + err.message);
            });
          }

          function copySelected() {
            if (!gridApi) {
              showNotification('⚠️ Grid not ready');
              return;
            }
            const selectedRows = gridApi.getSelectedRows();
            if (selectedRows.length === 0) {
              showNotification('⚠️ No rows selected. Click rows to select them first.');
              return;
            }
            const text = JSON.stringify(selectedRows, null, 2);
            navigator.clipboard.writeText(text).then(() => {
              showNotification(\`✅ \${selectedRows.length} rows copied\`);
            }).catch(err => {
              showNotification('❌ Failed to copy: ' + err.message);
            });
          }

          function autoSizeAll() {
            if (!gridApi) {
              showNotification('⚠️ Grid not ready');
              return;
            }
            gridApi.autoSizeAllColumns();
            showNotification('✅ Columns auto-sized');
          }

          function showNotification(message) {
            const notification = document.createElement('div');
            notification.textContent = message;
            notification.style.cssText = \`
              position: fixed;
              top: 20px;
              right: 20px;
              background: var(--vscode-notifications-background);
              color: var(--vscode-notifications-foreground);
              padding: 12px 16px;
              border-radius: 4px;
              box-shadow: 0 2px 8px rgba(0,0,0,0.3);
              z-index: 1000;
              animation: slideIn 0.3s ease-out;
            \`;
            document.body.appendChild(notification);
            setTimeout(() => {
              notification.style.animation = 'slideOut 0.3s ease-out';
              setTimeout(() => notification.remove(), 300);
            }, 2000);
          }
        ` : ''}
      </script>
    </body>
    </html>
  `;
}



import * as vscode from 'vscode';

const getConnectionHistoryHTML = (
    webview: vscode.Webview, 
    chartsCssUri: string, 
    chartsScriptUri: string, 
    successCount: number, 
    authFailureCount: number, 
    connFailureCount: number, 
    labels: string[],
    successData: number[],
    authFailureData: number[],
    connFailureData: number[],
) => {
    return `<!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
      <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} 'unsafe-inline';">
      <title>Connection History</title>
      <link rel="stylesheet" href="${chartsCssUri}">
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
          padding: 20px;
        }
        
        h1 {
          font-size: 24px;
          margin-bottom: 20px;
          color: var(--vscode-foreground);
        }
        
        .chart-container {
          background: var(--vscode-editor-background);
          border: 1px solid var(--vscode-panel-border);
          border-radius: 4px;
          padding: 20px;
          margin-bottom: 30px;
        }
        
        .chart-title {
          font-size: 18px;
          font-weight: 600;
          margin-bottom: 15px;
          color: var(--vscode-foreground);
        }
        
        #donutChart, #lineChart {
          min-height: 400px;
        }
        
        .stats-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
          gap: 15px;
          margin-bottom: 30px;
        }
        
        .stat-card {
          background: var(--vscode-editor-background);
          border: 1px solid var(--vscode-panel-border);
          border-radius: 4px;
          padding: 15px;
        }
        
        .stat-label {
          font-size: 12px;
          color: var(--vscode-foreground);
          margin-bottom: 5px;
        }
        
        .stat-value {
          font-size: 28px;
          font-weight: 700;
        }
        
        .stat-success { color: #986eed; }
        .stat-auth-failure { color: #ff9800; }
        .stat-conn-failure { color: #f44336; }
        
        #refreshBtn {
          padding: 8px 16px;
          background-color:  #000000 !important;
          color: #ffffff !important;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          font-weight: bold;
          transition: background-color 0.2s;
          display: flex;
          align-items: center;
          gap: 8px;
        }
        
        #refreshBtn:hover {
          background-color: #031b38 !important;
        }
        
        #refreshBtn:active {
          background-color: #04092a !important;
        }
        
        #refreshBtn:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        
        .spinner {
          display: none;
          width: 14px;
          height: 14px;
          border: 2px solid rgba(255, 255, 255, 0.3);
          border-top-color: #ffffff;
          border-radius: 50%;
          animation: spin 0.6s linear infinite;
        }
        
        .spinner.active {
          display: inline-block;
        }
        
        @keyframes spin {
          to { transform: rotate(360deg); }
        }
      </style>
    </head>
    <body>
      <h1>Connection History Analytics</h1>
      
      <div style="margin-bottom: 20px; display: flex; align-items: center; gap: 10px;">
        <input
          type="number"
          id="limitInput"
          value="2000"
          min="1"
          max="500000"
          placeholder="Enter limit (max 500,000)"
          style="padding: 8px 12px; background-color: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border); border-radius: 4px; width: 200px; font-size: 14px;"
        />
        <button id="refreshBtn">
          <span class="spinner" id="spinner"></span>
          <span id="refreshText">Refresh</span>
        </button>
      </div>
      
      <div class="stats-grid">
        <div class="stat-card">
          <div class="stat-label">Successful Connections</div>
          <div class="stat-value stat-success">${successCount.toLocaleString()}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Authentication Failures</div>
          <div class="stat-value stat-auth-failure">${authFailureCount.toLocaleString()}</div>
        </div>
        <div class="stat-card">
          <div class="stat-label">Connection Failures</div>
          <div class="stat-value stat-conn-failure">${connFailureCount.toLocaleString()}</div>
        </div>
      </div>
      
      <div class="chart-container">
        <div id="donutChart"></div>
      </div>
      
      <div class="chart-container">
        <div id="lineChart"></div>
      </div>
      
      <script src="${chartsScriptUri}"></script>
      <script>
        // Acquire VS Code API
        const vscode = acquireVsCodeApi();
        
        // Access Carbon Charts from the bundle
        const Charts = window.CarbonCharts;
        
        // Prepare data for Carbon Charts
        const donutData = [
          { group: 'Success', value: ${successCount} },
          { group: 'Authentication Failure', value: ${authFailureCount} },
          { group: 'Connection Failure', value: ${connFailureCount} }
        ];
        
        const lineData = [];
        const labels = ${JSON.stringify(labels)};
        const successData = ${JSON.stringify(successData)};
        const authFailureData = ${JSON.stringify(authFailureData)};
        const connFailureData = ${JSON.stringify(connFailureData)};
        
        labels.forEach((label, index) => {
          lineData.push(
            { group: 'Successful Connections', key: label, value: successData[index] },
            { group: 'Authentication Failures', key: label, value: authFailureData[index] },
            { group: 'Connection Failures', key: label, value: connFailureData[index] }
          );
        });
        
        // Donut Chart - Connection Type Distribution
        new Charts.DonutChart(
          document.getElementById('donutChart'),
          {
            data: donutData,
            options: {
              title: 'Connection Type Distribution',
              resizable: true,
              theme: 'g90',
              toolbar: { enabled: false },
              legend: { position: 'bottom' },
              height: '400px',
              donut: {
                center: {
                  label: 'Total'
                }
              },
              color: {
                scale: {
                  'Success': '#986eed',
                  'Authentication Failure': '#ff832b',
                  'Connection Failure': '#da1e28'
                }
              }
            }
          }
        );
        
        // Line Chart - Connection Count Over Time
        new Charts.LineChart(
          document.getElementById('lineChart'),
          {
            data: lineData,
            options: {
              title: 'Connection Count Over Time',
              axes: {
                left: {
                  mapsTo: 'value',
                  title: 'Count'
                },
                bottom: {
                  mapsTo: 'key',
                  scaleType: 'time',
                  title: 'Time',
                  ticks: {
                    formatter: (date) => {
                      const d = new Date(date);
                      return d.toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit'
                      });
                    }
                  }
                }
              },
              curve: 'curveLinear',
              theme: 'g90',
              toolbar: { enabled: false },
              legend: { position: 'bottom' },
              height: '400px',
              zoomBar: {
                top: {
                  enabled: true
                }
              },
              color: {
                scale: {
                  'Successful Connections': '#986eed',
                  'Authentication Failures': '#ff832b',
                  'Connection Failures': '#da1e28'
                }
              }
            }
          }
        );
        
        // Handle refresh button click
        document.getElementById('refreshBtn').addEventListener('click', () => {
          const inputElement = document.getElementById('limitInput');
          const refreshBtn = document.getElementById('refreshBtn');
          const spinner = document.getElementById('spinner');
          const refreshText = document.getElementById('refreshText');
          
          let limit = parseInt(inputElement.value);
          
          // Validate limit
          if (isNaN(limit) || limit < 1) {
            limit = 2000;
            inputElement.value = '2000';
            alert('Invalid limit. Using default value of 2000.');
          } else if (limit > 500000) {
            limit = 500000;
            inputElement.value = '500000';
            alert('Limit exceeds maximum of 500,000. Using 500,000.');
          }
          
          // Show spinner and disable button
          spinner.classList.add('active');
          refreshBtn.disabled = true;
          inputElement.disabled = true;
          refreshText.textContent = 'Loading...';
          
          vscode.postMessage({ command: 'refreshWithLimit', limit: limit });
        });
        
        // Allow Enter key to trigger refresh
        document.getElementById('limitInput').addEventListener('keypress', (e) => {
          if (e.key === 'Enter') {
            document.getElementById('refreshBtn').click();
          }
        });
      </script>
    </body>
    </html>`;
}

export default getConnectionHistoryHTML;
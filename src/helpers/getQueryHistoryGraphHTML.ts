import * as vscode from 'vscode';
import { join } from 'path';

/**
 * Generate HTML for Query History Graphs
 */
const getQueryHistoryGraphHTML = (
  context: vscode.ExtensionContext,
  webview: vscode.Webview,
  data: {
    statusCounts: { [key: string]: number };
    totalQueries: number;
    databaseData: Array<[string, { [status: string]: number }]>;
    userData: Array<[string, { [status: string]: number }]>;
  }
) => {
  const { statusCounts, totalQueries, databaseData, userData } = data;

  // Get webview URIs for bundled resources
  const chartsScriptUri = webview.asWebviewUri(
    vscode.Uri.file(join(context.extensionPath, 'out', 'webview', 'charts.js'))
  );
  const chartsCssUri = webview.asWebviewUri(
    vscode.Uri.file(join(context.extensionPath, 'webview', 'carbon-charts.min.css'))
  );

  // Map Netezza status codes to readable names and colors
  const statusMapping: { [key: string]: { label: string; color: string } } = {
    '0': { label: 'Success', color: '#24a148' },
    '-1': { label: 'Aborted', color: '#da1e28' },
    '-2': { label: 'Cancelled', color: '#fa4d56' },
    '-3': { label: 'Failed parsing', color: '#ff832b' },
    '-4': { label: 'Failed rewrite', color: '#d80b0b' },
    '-5': { label: 'Failed planning', color: '#ee5396' },
    '-6': { label: 'Failed execution', color: '#322072' },
    '-7': { label: 'Permission denied', color: '#d02670' },
    '-8': { label: 'Failed aclcheck', color: '#ff832b' },
    '-9': { label: 'Failed ', color: '#ff6f00' }
  };

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; script-src ${webview.cspSource} 'unsafe-inline';">
  <title>Query History Graphs</title>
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
    
    .stats-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 20px;
      padding: 15px;
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
    }
    
    .total-queries {
      font-size: 14px;
      color: var(--vscode-descriptionForeground);
    }
    
    .total-queries-value {
      font-size: 32px;
      font-weight: 700;
      color: var(--vscode-foreground);
    }
    
    .charts-grid {
      display: grid;
      grid-template-columns: 1fr;
      gap: 20px;
    }
    
    .chart-container {
      background: var(--vscode-editor-background);
      border: 1px solid var(--vscode-panel-border);
      border-radius: 4px;
      padding: 20px;
    }
    
    .chart-title {
      font-size: 18px;
      font-weight: 600;
      margin-bottom: 15px;
      color: var(--vscode-foreground);
    }
    
    #donutChart {
      min-height: 400px;
    }
    
    #databaseChart, #userChart {
      min-height: 500px;
    }
  </style>
</head>
<body>
  <h1>Query History Analytics</h1>
  
  <div class="stats-header">
    <div>
      <div class="total-queries">Total Queries</div>
      <div class="total-queries-value">${totalQueries.toLocaleString()}</div>
    </div>
  </div>
  
  <div class="charts-grid">
    <div class="chart-container">
      <div class="chart-title">Success Ratio</div>
      <div id="donutChart"></div>
    </div>
    
    <div class="chart-container">
      <div class="chart-title">Databases</div>
      <div id="databaseChart"></div>
    </div>
    
    <div class="chart-container">
      <div class="chart-title">Users</div>
      <div id="userChart"></div>
    </div>
  </div>
  
  <script src="${chartsScriptUri}"></script>
  <script>
    const Charts = window.CarbonCharts;
    
    // Status mapping
    const statusMapping = ${JSON.stringify(statusMapping)};
    
    // Prepare donut chart data
    const statusCounts = ${JSON.stringify(statusCounts)};
    const donutData = Object.entries(statusCounts).map(([status, count]) => {
      const statusKey = String(status);
      const mapped = statusMapping[statusKey] || { label: 'Status ' + statusKey, color: '#8a3ffc' };
      return { group: mapped.label, value: count };
    });
    
    // Prepare database chart data
    const databaseData = ${JSON.stringify(databaseData)};
    const dbChartData = [];
    databaseData.forEach(([database, statuses]) => {
      Object.entries(statuses).forEach(([status, count]) => {
        const statusKey = String(status);
        const mapped = statusMapping[statusKey] || { label: 'Status ' + statusKey, color: '#8a3ffc' };
        dbChartData.push({
          group: mapped.label,
          key: database,
          value: count
        });
      });
    });
    
    // Prepare user chart data
    const userData = ${JSON.stringify(userData)};
    const userChartData = [];
    userData.forEach(([username, statuses]) => {
      Object.entries(statuses).forEach(([status, count]) => {
        const statusKey = String(status);
        const mapped = statusMapping[statusKey] || { label: 'Status ' + statusKey, color: '#8a3ffc' };
        userChartData.push({
          group: mapped.label,
          key: username,
          value: count
        });
      });
    });
    
    // Create color scale from status mapping
    const colorScale = {};
    Object.values(statusMapping).forEach(item => {
      colorScale[item.label] = item.color;
    });
    
    // Donut Chart - Success Ratio
    new Charts.DonutChart(
      document.getElementById('donutChart'),
      {
        data: donutData,
        options: {
          title: '',
          resizable: true,
          theme: 'g90',
          toolbar: { enabled: false },
          legend: { position: 'bottom' },
          height: '400px',
          donut: {
            center: {
              label: 'Queries'
            }
          },
          color: {
            scale: colorScale
          }
        }
      }
    );
    
    // Grouped Bar Chart - Databases
    new Charts.GroupedBarChart(
      document.getElementById('databaseChart'),
      {
        data: dbChartData,
        options: {
          title: '',
          axes: {
            left: {
              mapsTo: 'value',
              title: 'Query Count'
            },
            bottom: {
              mapsTo: 'key',
              scaleType: 'labels',
              title: 'Database'
            }
          },
          theme: 'g90',
          toolbar: { enabled: false },
          legend: { position: 'bottom' },
          height: '500px',
          color: {
            scale: colorScale
          }
        }
      }
    );
    
    // Grouped Bar Chart - Users
    new Charts.GroupedBarChart(
      document.getElementById('userChart'),
      {
        data: userChartData,
        options: {
          title: '',
          axes: {
            left: {
              mapsTo: 'value',
              title: 'Query Count'
            },
            bottom: {
              mapsTo: 'key',
              scaleType: 'labels',
              title: 'User'
            }
          },
          theme: 'g90',
          toolbar: { enabled: false },
          legend: { position: 'bottom' },
          height: '500px',
          color: {
            scale: colorScale
          }
        }
      }
    );
  </script>
</body>
</html>`;
}
export default getQueryHistoryGraphHTML;

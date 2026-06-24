/**
 * Webview Charts Bundle
 * This file bundles Carbon Charts and D3 for use in VS Code webviews
 */

// Import Carbon Charts and D3
import * as d3 from 'd3';
import * as CarbonCharts from '@carbon/charts';

// Expose to window for webview usage
declare global {
  interface Window {
    d3: typeof d3;
    CarbonCharts: typeof CarbonCharts;
  }
}

window.d3 = d3;
window.CarbonCharts = CarbonCharts;

// Export for TypeScript
export { d3, CarbonCharts };



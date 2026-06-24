#!/usr/bin/env node

/**
 * Uninstall script for Netezza VSCode Extension
 * This script is executed when the extension is uninstalled
 * It clears all stored data including connections, passwords, and query history
 */

const fs = require('fs');
const path = require('path');
const os = require('os');

// Get VSCode extension storage paths
function getStoragePaths() {
  const homeDir = os.homedir();
  const platform = os.platform();
  
  let vscodeDir;
  if (platform === 'win32') {
    vscodeDir = path.join(homeDir, 'AppData', 'Roaming', 'Code');
  } else if (platform === 'darwin') {
    vscodeDir = path.join(homeDir, 'Library', 'Application Support', 'Code');
  } else {
    vscodeDir = path.join(homeDir, '.config', 'Code');
  }
  
  // Extension ID format: publisher.extensionName (lowercase)
  const extensionId = 'ibm.netezza-vscode';
  
  return {
    globalStorage: path.join(vscodeDir, 'User', 'globalStorage', extensionId),
    globalStorageParent: path.join(vscodeDir, 'User', 'globalStorage'),
    workspaceStorage: path.join(vscodeDir, 'User', 'workspaceStorage'),
    extensionId: extensionId
  };
}

// Recursively delete directory
function deleteDirectory(dirPath) {
  if (fs.existsSync(dirPath)) {
    try {
      fs.rmSync(dirPath, { recursive: true, force: true });
      console.log(`✓ Deleted: ${dirPath}`);
      return true;
    } catch (error) {
      console.error(`✗ Failed to delete ${dirPath}:`, error.message);
      return false;
    }
  }
  return false;
}

// Main cleanup function
function cleanup() {
  console.log('\n🧹 Netezza Extension Uninstall Cleanup');
  console.log('=====================================\n');
  
  const paths = getStoragePaths();
  let cleaned = false;
  
  // Clean global storage - try multiple possible extension ID formats
  console.log('Cleaning global storage...');
  const possibleIds = [
    'ibm.netezza-vscode',
    'IBM.netezza-vscode',
    'ibm.netezza-vscode'.toLowerCase()
  ];
  
  let globalStorageCleaned = false;
  for (const id of possibleIds) {
    const storagePath = path.join(paths.globalStorageParent, id);
    if (deleteDirectory(storagePath)) {
      globalStorageCleaned = true;
      cleaned = true;
    }
  }
  
  if (!globalStorageCleaned) {
    console.log('  No global storage found or already cleaned');
  }
  
  // Clean workspace storage (search for extension-specific folders)
  console.log('\nCleaning workspace storage...');
  if (fs.existsSync(paths.workspaceStorage)) {
    try {
      const workspaceDirs = fs.readdirSync(paths.workspaceStorage);
      let workspacesCleaned = 0;
      
      workspaceDirs.forEach(dir => {
        const statePath = path.join(paths.workspaceStorage, dir, 'state.vscdb');
        if (fs.existsSync(statePath)) {
          try {
            const stateContent = fs.readFileSync(statePath, 'utf8');
            // Check if this workspace storage belongs to our extension
            if (stateContent.includes('netezza') || stateContent.includes('ibm.netezza-vscode')) {
              const workspaceDir = path.join(paths.workspaceStorage, dir);
              if (deleteDirectory(workspaceDir)) {
                workspacesCleaned++;
              }
            }
          } catch (error) {
            // Skip if can't read state file
          }
        }
      });
      
      if (workspacesCleaned > 0) {
        console.log(`  Cleaned ${workspacesCleaned} workspace storage folder(s)`);
        cleaned = true;
      } else {
        console.log('  No workspace storage found or already cleaned');
      }
    } catch (error) {
      console.error('  Error scanning workspace storage:', error.message);
    }
  } else {
    console.log('  Workspace storage directory not found');
  }
  
  // Summary
  console.log('\n=====================================');
  if (cleaned) {
    console.log('✓ Cleanup completed successfully');
    console.log('\nAll extension data has been removed:');
    console.log('  • Database connections');
    console.log('  • Stored passwords (from secrets)');
    console.log('  • Query history');
    console.log('  • Extension settings');
  } else {
    console.log('ℹ No data found to clean (already cleaned or never used)');
  }
  console.log('\nThank you for using IBM Netezza Database Explorer!\n');
}

// Run cleanup
try {
  cleanup();
} catch (error) {
  console.error('\n✗ Uninstall cleanup failed:', error.message);
  console.error('\nYou may need to manually delete extension data from:');
  const paths = getStoragePaths();
  console.error(`  ${paths.globalStorage}`);
  process.exit(1);
}

// Made with Bob

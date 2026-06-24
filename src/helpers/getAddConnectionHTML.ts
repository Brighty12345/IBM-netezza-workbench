import * as vscode from 'vscode';

const getAddConnectionHTML = (
    iconPath :vscode.Uri) => {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Add Connection</title>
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
      padding: 40px;
      font-size: 13px;
    }
    
    .container {
      max-width: 500px;
      margin: 0 auto;
    }
    
    .header {
      text-align: center;
      margin-bottom: 30px;
    }
    
    .icon {
      width: 80px;
      height: 80px;
      margin: 0 auto 16px;
      display: block;
    }
    
    .title {
      font-size: 18px;
      font-weight: 600;
      color: var(--vscode-foreground);
      margin-bottom: 8px;
    }
    
    .form-group {
      margin-bottom: 16px;
    }
    
    label {
      display: block;
      margin-bottom: 6px;
      font-size: 13px;
      color: var(--vscode-foreground);
    }
    
    input[type="text"],
    input[type="password"],
    input[type="number"],
    select {
      width: 100%;
      padding: 8px 10px;
      background: var(--vscode-input-background);
      color: var(--vscode-input-foreground);
      border: 1px solid var(--vscode-input-border);
      border-radius: 2px;
      font-size: 13px;
      font-family: var(--vscode-font-family);
    }
    
    input:focus,
    select:focus {
      outline: none;
      border-color: var(--vscode-focusBorder);
    }
    
    input::placeholder {
      color: var(--vscode-input-placeholderForeground);
    }
    
    select {
      cursor: pointer;
    }
    
    button {
      width: 100%;
      padding: 10px 16px;
      border: none;
      border-radius: 2px;
      font-size: 14px;
      font-weight: 500;
      cursor: pointer;
      font-family: var(--vscode-font-family);
      background: var(--vscode-button-background);
      color: var(--vscode-button-foreground);
      margin-top: 20px;
    }
    
    button:hover {
      background: var(--vscode-button-hoverBackground);
    }
    
    button:disabled {
      opacity: 0.5;
      cursor: not-allowed;
    }
    
    .message {
      padding: 10px;
      margin-bottom: 16px;
      border-radius: 2px;
      font-size: 12px;
      display: none;
    }
    
    .message.success {
      background: rgba(0, 255, 0, 0.1);
      color: var(--vscode-terminal-ansiGreen);
      border-left: 3px solid var(--vscode-terminal-ansiGreen);
    }
    
    .message.error {
      background: var(--vscode-inputValidation-errorBackground);
      color: var(--vscode-errorForeground);
      border-left: 3px solid var(--vscode-errorForeground);
    }
    
    .password-field {
      display: none;
    }
    
    .password-field.show {
      display: block;
    }
    
    .error-text {
      color: var(--vscode-errorForeground);
      font-size: 11px;
      margin-top: 4px;
      display: none;
    }
    
    .error-text.show {
      display: block;
    }
    
    input.error,
    select.error {
      border-color: var(--vscode-errorForeground);
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <img src="${iconPath}" alt="Netezza" class="icon">
      <div class="title">Add Connection</div>
    </div>
    
    <div id="message" class="message"></div>
    
    <form id="connectionForm">
      <div class="form-group">
        <label for="name">Connection Name</label>
        <input type="text" id="name" placeholder="My Netezza Connection" required>
        <div class="error-text" id="nameError">Connection name is required</div>
      </div>
      
      <div class="form-group">
        <label for="server">Server/Host</label>
        <input type="text" id="server" placeholder="localhost" value="localhost" required>
        <div class="error-text" id="serverError">Server/Host is required</div>
      </div>
      
      <div class="form-group">
        <label for="port">Port</label>
        <input type="number" id="port" value="5480" required>
        <div class="error-text" id="portError">Port is required</div>
      </div>
      
      <div class="form-group">
        <label for="username">Username</label>
        <input type="text" id="username" placeholder="Enter the username" required>
        <div class="error-text" id="usernameError">Username is required</div>
      </div>
      
      <div class="form-group">
      <label for="password">Enter Password</label>
       <input type="password" id="password" placeholder="Enter the password" required>
       <div class="error-text" id="passwordError">Password is required</div>
       </div>
      
      <button type="submit" id="submitBtn">Connect</button>
    </form>
  </div>
  
  <script>
    const vscode = acquireVsCodeApi();
    const form = document.getElementById('connectionForm');
    const submitBtn = document.getElementById('submitBtn');
    const messageDiv = document.getElementById('message');
    const passwordInput = document.getElementById('password');
    
    // Get all input fields and error elements
    const fields = {
      name: {
        input: document.getElementById('name'),
        error: document.getElementById('nameError')
      },
      server: {
        input: document.getElementById('server'),
        error: document.getElementById('serverError')
      },
      port: {
        input: document.getElementById('port'),
        error: document.getElementById('portError')
      },
      username: {
        input: document.getElementById('username'),
        error: document.getElementById('usernameError')
      },
      password: {
        input: document.getElementById('password'),
        error: document.getElementById('passwordError')
      }
    };
    
    function showMessage(text, type) {
      messageDiv.textContent = text;
      messageDiv.className = 'message ' + type;
      messageDiv.style.display = 'block';
      setTimeout(() => {
        messageDiv.style.display = 'none';
      }, 5000);
    }
    
    function validateField(fieldName) {
      const field = fields[fieldName];
      const value = field.input.value.trim();
      
      if (!value) {
        field.input.classList.add('error');
        field.error.classList.add('show');
        return false;
      } else {
        field.input.classList.remove('error');
        field.error.classList.remove('show');
        return true;
      }
    }
    
    function validateAllFields() {
      let isValid = true;
      const requiredFields = ['name', 'server', 'port', 'username', 'password'];
      
      requiredFields.forEach(fieldName => {
        if (!validateField(fieldName)) {
          isValid = false;
        }
      });
      
      return isValid;
    }
    
    // Add real-time validation on blur
    Object.keys(fields).forEach(fieldName => {
      fields[fieldName].input.addEventListener('blur', () => {
        validateField(fieldName);
      });
      
      // Clear error on input
      fields[fieldName].input.addEventListener('input', () => {
        if (fields[fieldName].input.value.trim()) {
          fields[fieldName].input.classList.remove('error');
          fields[fieldName].error.classList.remove('show');
        }
      });
    });
    
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      
      // Validate all fields before submitting
      if (!validateAllFields()) {
        showMessage('Please fill in all required fields', 'error');
        return;
      }
      
      const data = {
        name: document.getElementById('name').value.trim(),
        server: document.getElementById('server').value.trim(),
        port: document.getElementById('port').value,
        username: document.getElementById('username').value.trim(),
        password: document.getElementById('password').value
      };
      
      submitBtn.disabled = true;
      submitBtn.textContent = 'Connecting...';
      
      vscode.postMessage({
        type: 'addConnection',
        connection: data
      });
    });
    
    // Handle messages from extension
    window.addEventListener('message', event => {
      const message = event.data;
      
      if (message.type === 'connectionAdded') {
        submitBtn.disabled = false;
        submitBtn.textContent = 'Connect';
        
        if (message.success) {
          showMessage(message.message, 'success');
          // Clear form after successful add
          setTimeout(() => {
            form.reset();
            document.getElementById('port').value = '5480';
            document.getElementById('server').value = 'localhost';
            document.getElementById('password').value = '';
          }, 1000);
        } else {
          showMessage(message.message, 'error');
        }
      }
    });
  </script>
</body>
</html>`;
}
export default getAddConnectionHTML;
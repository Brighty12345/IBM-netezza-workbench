/**
 * Table name escaping utilities for Netezza SQL queries
 * Handles proper quoting of identifiers with special characters
 */

interface TableIdentifier {
  label: string;
  schema?: string;
  database?: string;
}

/**
 * Escape identifier if it contains special characters
 * Netezza uses double quotes for identifiers (like PostgreSQL)
 */
export const escapeIdentifier = (identifier: string | { label: string }): string => {
  const name = typeof identifier === 'string' ? identifier : identifier.label;
  // Check if identifier needs quoting (contains non-alphanumeric or underscore)
  return /[^a-z0-9_]/i.test(name) ? `"${name}"` : name;
};

/**
 * Escape full table name with database, schema, and table
 * Returns properly formatted identifier: [database].[schema].table
 */
function escapeTableName(table: Partial<TableIdentifier> | string): string {
  const items: string[] = [];
  const tableObj = typeof table === 'string' ? { label: table } : table;
  
  if (tableObj.database) {
    items.push(escapeIdentifier(tableObj.database));
  }
  if (tableObj.schema) {
    items.push(escapeIdentifier(tableObj.schema));
  }
  // Ensure label exists before escaping
  if (tableObj.label) {
    items.push(escapeIdentifier(tableObj.label));
  }
  
  return items.join('.');
}

export default escapeTableName;

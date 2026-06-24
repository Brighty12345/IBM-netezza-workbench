/**
 * Custom type definitions for standalone Netezza extension
 * Replaces SQLTools types with our own interfaces
 */

export interface NetezzaConnection {
  id: string;
  name: string;
  server: string;
  port: number;
  database?: string;
  username: string;
  password?: string;
  connectionTimeout?: number;
  nzOptions?: NetezzaPoolConfig;
  ssh?: 'Enabled' | 'Disabled';
  sshOptions?: SSHOptions;
  activeDatabase?: string; // Currently active database for query execution
}

export interface NetezzaPoolConfig {
  host?: string;
  port?: number;
  database?: string;
  user?: string;
  password?: string;
  connectionString?: string;
  connectionTimeoutMillis?: number;
  max?: number;
  idleTimeoutMillis?: number;
  [key: string]: any;
}

export interface SSHOptions {
  host: string;
  port: number;
  username: string;
  password?: string;
  privateKeyPath?: string;
}

export enum TreeItemType {
  CONNECTION = 'connection',
  CONNECTION_CONNECTED = 'connection-connected',
  CONNECTION_DISCONNECTED = 'connection-disconnected',
  DATABASE = 'database',
  DATABASE_ACTIVE = 'database-active', // Currently active database
  SCHEMA = 'schema',
  TABLE = 'table',
  VIEW = 'view',
  MATERIALIZED_VIEW = 'materialized-view',
  FUNCTION = 'function',
  COLUMN = 'column',
  RESOURCE_GROUP = 'resource-group',
  EMPTY_PLACEHOLDER = 'empty-placeholder',
  ACCOUNT_SECTION = 'account-section',
  ACCOUNT_ITEM = 'account-item',
  QUERY_HISTORY_SECTION = 'query-history-section',
  QUERY_HISTORY_CONNECTION_GROUP = 'query-history-connection-group',
  QUERY_HISTORY_ITEM = 'query-history-item'
}

export interface DatabaseItem {
  type: TreeItemType;
  label: string;
  connection?: NetezzaConnection;
  database?: string;
  schema?: string;
  table?: string;
  detail?: string;
  description?: string;
  iconName?: string;
  iconId?: string;
  childType?: TreeItemType;
  isView?: boolean;
  isPk?: boolean;
  isFk?: boolean;
  dataType?: string;
  size?: number;
  defaultValue?: string;
  isNullable?: string;
  queryText?: string;
  timestampText?: string;
  sessionId?: string;
  userName?: string;
  clientIp?: string;
}

export interface QueryResult {
  requestId?: string;
  resultId: string;
  connId: string;
  cols: string[];
  messages: ResultMessage[];
  query: string;
  results: any[];
  error?: boolean;
  rawError?: any;
  executionTime?: number; // Execution time in milliseconds
}

export interface ResultMessage {
  date: Date;
  message: string;
}

export interface Database {
  label: string;
  database: string;
  type: TreeItemType;
  detail?: string;
}

export interface Schema {
  label: string;
  schema: string;
  database: string;
  type: TreeItemType;
  iconId?: string;
}

export interface Table {
  label: string;
  schema: string;
  database: string;
  type: TreeItemType;
  isView?: boolean;
}

export interface Column {
  label: string;
  table: string;
  schema: string;
  database: string;
  type: TreeItemType;
  dataType: string;
  detail?: string;
  size?: number;
  defaultValue?: string;
  isNullable?: string;
  isPk?: boolean;
  isFk?: boolean;
}

export interface Function {
  name: string;
  label: string;
  schema: string;
  database: string;
  type: TreeItemType;
  detail?: string;
  signature?: string;
  iconName?: string;
  childType?: TreeItemType;
}

export interface ConnectionStatus {
  id: string;
  connected: boolean;
  error?: string;
}

export interface QueryExecutionOptions {
  connectionId: string;
  database?: string;
  timeout?: number;
}



export interface QueryHistoryItem {
  id: string;
  query: string;
  connectionId: string;
  connectionName: string;
  database?: string;
  timestamp: Date;
  duration?: number;
  executionTime?: number;
  rowCount?: number;
  success: boolean;
  error?: string;
}



export interface ConnectionHistoryItem {
  row_num: number;
  npsid: number;
  npsinstanceid: number;
  clientip: string;
  sessionusername: string;
  dbname: string;
  sessionid: number;
  clienttype: number;
  clienthost: string;
  resourcegroupname: string;
  connecttime: string;
  endtime?: string;
  failuretype: number;
  failure: string;
  connectionresult: string;
}



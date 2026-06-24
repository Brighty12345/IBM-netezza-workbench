/**
 * Standalone Netezza Driver
 * Refactored from src/ls/driver.ts to work without SQLTools dependencies
 */

import { Pool, Client } from 'ibm-netezza';
import {
  NetezzaConnection,
  QueryResult,
  Database,
  Schema,
  Table,
  Column,
  Function as NetezzaFunction,
  
  ConnectionHistoryItem,
  
  TreeItemType
} from '../types/netezza-types';
import { parse as queryParse } from '../utils/query';
import generateId from '../utils/internal-id';
import * as queries from './queries';

export class NetezzaDriver {
  private pool: Pool | null = null;
  private connection: NetezzaConnection;

  constructor(connection: NetezzaConnection, pool: Pool) {
    this.connection = connection;
    this.pool = pool;
  }

  /**
   * Execute a query and return results
   */
  async executeQuery(sql: string): Promise<QueryResult[]> {
    if (!this.pool) {
      throw new Error('Not connected to database');
    }

    let client: Client | null = null;
    const messages: any[] = [];
    const startTime = Date.now();

    try {
      client = await this.pool.connect();
      const results = await client.query(sql);
      const executionTime = Date.now() - startTime;
      client.release();

      const parsedQueries = queryParse(sql, 'pg');
      const resultsArray = Array.isArray(results) ? results : [results];

      return resultsArray.map((r: any, i: number): QueryResult => {
        const cols = r.fields ? r.fields.map((f: any) => f.name) : [];
        return {
          resultId: generateId(),
          connId: this.connection.id,
          cols,
          messages: messages.concat([{
            date: new Date(),
            message: `${r.command || 'Query'} successfully executed.${
              r.command && r.command.toLowerCase() !== 'select' && typeof r.rowCount === 'number'
                ? ` ${r.rowCount} rows were affected.`
                : ''
            }`
          }]),
          query: parsedQueries[i] || sql,
          results: r.rows || [],
          executionTime,
        };
      });
    } catch (error: any) {
      if (client) {
        client.release();
      }
      
      return [{
        connId: this.connection.id,
        resultId: generateId(),
        cols: [],
        messages: messages.concat([{
          date: new Date(),
          message: [
            (error && error.message || error),
            error && error.routine === 'scanner_yyerror' && error.position
              ? `at character ${error.position}`
              : undefined
          ].filter(Boolean).join(' ')
        }]),
        error: true,
        rawError: error,
        query: sql,
        results: [],
      }];
    }
  }

  /**
   * Get all databases accessible from this connection
   */
  async getAllDatabases(): Promise<Database[]> {
    const sql = queries.fetchAllDatabases();
    const results = await this.queryResults<Database>(sql);
    return results;
  }

  /**
   * Get schemas for a specific database
   */
  async getSchemas(database: string): Promise<Schema[]> {
    const sql = queries.fetchSchemas({ database });
    const results = await this.queryResults<Schema>(sql);
    return results;
  }

  /**
   * Get tables for a specific schema
   */
  async getTables(database: string, schema: string): Promise<Table[]> {
    const sql = queries.fetchTables({ database, schema });
    const results = await this.queryResults<Table>(sql);
    return results;
  }

  /**
   * Get views for a specific schema
   */
  async getViews(database: string, schema: string): Promise<Table[]> {
    const sql = queries.fetchViews({ database, schema });
    const results = await this.queryResults<Table>(sql);
    return results;
  }

  /**
   * Get materialized views for a specific schema
   */
  async getMaterializedViews(database: string, schema: string): Promise<Table[]> {
    const sql = queries.fetchMaterializedViews({ database, schema });
    const results = await this.queryResults<Table>(sql);
    return results;
  }

  /**
   * Get functions for a specific schema
   */
  async getFunctions(database: string, schema: string): Promise<NetezzaFunction[]> {
    const sql = queries.fetchFunctions({ database, schema });
    const results = await this.queryResults<NetezzaFunction>(sql);
    return results;
  }

  /**
   * Get columns for a specific table
   */
  async getColumns(database: string, schema: string, table: string): Promise<Column[]> {
    const sql = queries.fetchColumns({ database, schema, label: table });
    const results = await this.queryResults<Column>(sql);
    return results.map(col => ({
      ...col,
      iconName: col.isPk ? 'pk' : (col.isFk ? 'fk' : undefined),
      type: TreeItemType.COLUMN
    }));
  }

  /**
   * Get table data with pagination
   */
  async getTableData(database: string, schema: string, table: string, limit: number = 50, offset: number = 0): Promise<any[]> {
    const sql = queries.fetchRecords({
      table: { database, schema, label: table },
      limit,
      offset
    });
    const results = await this.queryResults<any>(sql);
    return results;
  }

  /**
   * Count records in a table
   */
  async countRecords(database: string, schema: string, table: string): Promise<number> {
    const sql = queries.countRecords({
      table: { database, schema, label: table }
    });
    const results = await this.queryResults<{ total: number }>(sql);
    return results[0]?.total || 0;
  }

  /**
   * Search for tables
   */
  async searchTables(search: string, limit: number = 100): Promise<Table[]> {
    const sql = queries.searchTables({ search, limit });
    const results = await this.queryResults<Table>(sql);
    return results;
  }

  /**
   * Search for columns
   */
  async searchColumns(search: string, tables: Table[] = [], limit: number = 100): Promise<Column[]> {
    const sql = queries.searchColumns({ search, tables, limit });
    const results = await this.queryResults<Column>(sql);
    return results;
  }


  
  /**
   * Get connection history including successful connections and failures
   */
  async getConnectionHistory(params: {
    limit?: number;
    timeRange?: string;
  } = {}): Promise<ConnectionHistoryItem[]> {
    const sql = queries.fetchConnectionHistory(params);
    const results = await this.queryResults<ConnectionHistoryItem>(sql);
    return results;
  }

  /**
   * Test connection
   */
  async testConnection(): Promise<boolean> {
    if (!this.pool) {
      throw new Error('Not connected to database');
    }

    try {
      const client = await this.pool.connect();
      await client.query('SELECT 1');
      client.release();
      return true;
    } catch (error: any) {
      throw new Error(`Connection test failed: ${error.message}`);
    }
  }

  /**
   * Helper method to execute query and return results
   */
  private async queryResults<T>(sql: string): Promise<T[]> {
    if (!this.pool) {
      throw new Error('Not connected to database');
    }

    let client: Client | null = null;
    try {
      client = await this.pool.connect();
      const result = await client.query(sql);
      client.release();
      return result.rows || [];
    } catch (error: any) {
      if (client) {
        client.release();
      }
      throw new Error(`Query failed: ${error.message}`);
    }
  }

  /**
   * Get connection info
   */
  getConnection(): NetezzaConnection {
    return this.connection;
  }

  /**
   * Check if connected
   */
  isConnected(): boolean {
    return this.pool !== null;
  }
}




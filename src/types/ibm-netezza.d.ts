/**
 * Type declarations for ibm-netezza module
 * This file provides TypeScript type definitions for the ibm-netezza package
 * which doesn't have official type definitions.
 */

declare module 'ibm-netezza' {
  import { EventEmitter } from 'events';

  export interface PoolConfig {
    host?: string;
    port?: number;
    database?: string;
    user?: string;
    password?: string;
    max?: number;
    min?: number;
    idleTimeoutMillis?: number;
    connectionTimeoutMillis?: number;
    ssl?: boolean | {
      rejectUnauthorized?: boolean;
      ca?: string;
      key?: string;
      cert?: string;
    };
  }

  export interface QueryResult {
    command: string;
    rowCount: number;
    rows: any[];
    fields: Array<{
      name: string;
      tableID: number;
      columnID: number;
      dataTypeID: number;
      dataTypeSize: number;
      dataTypeModifier: number;
      format: string;
    }>;
  }

  export interface QueryConfig {
    text: string;
    values?: any[];
    rowMode?: 'array' | 'object';
    types?: any;
  }

  export class Client extends EventEmitter {
    constructor(config?: PoolConfig);
    connect(callback?: (err: Error) => void): Promise<void>;
    query(queryText: string): Promise<QueryResult>;
    query(queryConfig: QueryConfig): Promise<QueryResult>;
    query(queryText: string, values: any[]): Promise<QueryResult>;
    end(callback?: (err: Error) => void): Promise<void>;
    release(err?: Error): void;
    on(event: 'error', listener: (err: Error) => void): this;
    on(event: 'notice', listener: (notice: any) => void): this;
    on(event: 'notification', listener: (message: any) => void): this;
    on(event: string, listener: Function): this;
  }

  export class Pool extends EventEmitter {
    constructor(config?: PoolConfig);
    connect(): Promise<Client>;
    connect(callback: (err: Error, client: Client, done: (release?: any) => void) => void): void;
    query(queryText: string): Promise<QueryResult>;
    query(queryConfig: QueryConfig): Promise<QueryResult>;
    query(queryText: string, values: any[]): Promise<QueryResult>;
    end(callback?: () => void): Promise<void>;
    on(event: 'error', listener: (err: Error, client: Client) => void): this;
    on(event: 'connect', listener: (client: Client) => void): this;
    on(event: 'acquire', listener: (client: Client) => void): this;
    on(event: 'remove', listener: (client: Client) => void): this;
    on(event: string, listener: Function): this;
    readonly totalCount: number;
    readonly idleCount: number;
    readonly waitingCount: number;
  }

  export interface ConnectionConfig extends PoolConfig {}

  export const defaults: {
    host: string;
    port: number;
    database?: string;
    user?: string;
    password?: string;
    connectionTimeoutMillis: number;
    idleTimeoutMillis: number;
    max: number;
  };

  export const types: {
    setTypeParser(oid: number, format: string, parseFn: (value: string) => any): void;
    setTypeParser(oid: number, parseFn: (value: string) => any): void;
    getTypeParser(oid: number, format?: string): (value: string) => any;
  };
}



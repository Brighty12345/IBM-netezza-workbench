/**
 * Netezza SQL Queries

 */

import escapeTableName from '../escape-table';
import { TreeItemType } from '../types/netezza-types';



/**
 * Simple query template function
 */
function query(strings: TemplateStringsArray, ...values: any[]): (params?: any) => string {
  return (params?: any) => {
    let result = strings[0];
    for (let i = 0; i < values.length; i++) {
      const value = typeof values[i] === 'function' ? values[i](params) : values[i];
      result += value + strings[i + 1];
    }
    return result;
  };
}

/**
 * Fetch all accessible databases
 * Query from SYSTEM database to get all databases on the server
 */
export const fetchAllDatabases = query`
SELECT DISTINCT
  DATABASE AS "label",
  DATABASE AS "database",
  '${TreeItemType.DATABASE}' as "type",
  'database' as "detail"
FROM _V_DATABASE
WHERE DATABASE IS NOT NULL
ORDER BY DATABASE
`;

/**
 * Fetch schemas for a specific database
 */
export const fetchSchemas = query`
SELECT DISTINCT
  s.SCHEMA AS "label",
  s.SCHEMA AS "schema",
  '${TreeItemType.SCHEMA}' as "type",
  'group-by-ref-type' as "iconId",
  s.DATABASE as "database"
FROM _v_schema s
WHERE
  s.SCHEMA NOT LIKE 'PG_%'
  AND s.SCHEMA <> 'DEFINITION_SCHEMA'
  AND s.SCHEMA <> 'INFORMATION_SCHEMA'
  AND s.DATABASE = '${(p: any) => p.database}'
ORDER BY
  s.SCHEMA
`;

/**
 * Fetch tables for a specific schema
 */
export const fetchTables = query`
SELECT
  t.TABLENAME AS "label",
  '${TreeItemType.TABLE}' as "type",
  t.SCHEMA AS "schema",
  t.DATABASE AS "database",
  FALSE AS "isView"
FROM _v_table t
WHERE
  t.SCHEMA = '${(p: any) => p.schema}'
  AND t.DATABASE = '${(p: any) => p.database}'
  AND t.OBJTYPE = 'TABLE'
ORDER BY
  t.TABLENAME
`;

/**
 * Fetch views for a specific schema
 */
export const fetchViews = query`
SELECT
  v.VIEWNAME AS "label",
  '${TreeItemType.VIEW}' as "type",
  v.SCHEMA AS "schema",
  v.DATABASE AS "database",
  TRUE AS "isView"
FROM _v_view v
WHERE
  v.SCHEMA = '${(p: any) => p.schema}'
  AND v.DATABASE = '${(p: any) => p.database}'
ORDER BY
  v.VIEWNAME
`;

/**
 * Fetch materialized views for a specific schema
 */
export const fetchMaterializedViews = query`
SELECT
  '${TreeItemType.MATERIALIZED_VIEW}' as "type",
  t.DATABASE AS "database",
  t.SCHEMA AS "schema",
  t.TABLENAME AS "label",
  'view' AS "iconName"
FROM _v_table t
WHERE
  t.SCHEMA = '${(p: any) => p.schema}'
  AND t.DATABASE = '${(p: any) => p.database}'
  AND t.OBJTYPE = 'MATERIALIZED VIEW'
ORDER BY t.TABLENAME
`;

/**
 * Fetch functions for a specific schema
 */
export const fetchFunctions = query`
SELECT
  '${TreeItemType.FUNCTION}' as "type",
  f.FUNCTION AS "name",
  f.FUNCTION AS "label",
  f.FUNCTION || '()' AS "detail",
  f.SCHEMA AS "schema",
  f.DATABASE AS "database",
  f.SCHEMA || '.' || f.FUNCTION AS "signature",
  'function' as "iconName"
FROM
  _v_function f
WHERE
  f.SCHEMA = '${(p: any) => p.schema}'
  AND f.DATABASE = '${(p: any) => p.database}'
ORDER BY f.FUNCTION
`;

/**
 * Fetch columns for a specific table
 */
export const fetchColumns = query`
SELECT
  c.ATTNAME AS "label",
  '${TreeItemType.COLUMN}' as "type",
  c.NAME AS "table",
  c.TYPE AS "dataType",
  UPPER(c.FORMAT_TYPE) AS "detail",
  CASE WHEN c.FORMAT_TYPE LIKE '%(%' THEN
    CAST(SUBSTRING(c.FORMAT_TYPE FROM POSITION('(' IN c.FORMAT_TYPE) + 1 FOR POSITION(')' IN c.FORMAT_TYPE) - POSITION('(' IN c.FORMAT_TYPE) - 1) AS INT)
  ELSE NULL END AS "size",
  c.DATABASE AS "database",
  c.SCHEMA AS "schema",
  c.COLDEFAULT AS "defaultValue",
  CASE WHEN c.ATTNOTNULL = 't' THEN 'NO' ELSE 'YES' END AS "isNullable",
  FALSE as "isPk",
  FALSE as "isFk"
FROM
  _v_relation_column c
WHERE
  c.SCHEMA = '${(p: any) => p.schema}'
  AND c.NAME = '${(p: any) => p.label}'
  AND c.DATABASE = '${(p: any) => p.database}'
ORDER BY
  c.ATTNUM
`;

/**
 * Fetch records from a table
 */
export const fetchRecords = (params: any): string => {
  const tableName = escapeTableName(params.table);
  const limit = params.limit || 50;
  const offset = params.offset || 0;
  return `SELECT * FROM ${tableName} LIMIT ${limit} OFFSET ${offset}`;
};

/**
 * Count records in a table
 */
export const countRecords = (params: any): string => {
  const tableName = escapeTableName(params.table);
  return `SELECT count(1) AS total FROM ${tableName}`;
};

/**
 * Search for tables
 */
export const searchTables = (params: any): string => {
  const limit = params.limit || 100;
  const searchCondition = params.search
    ? `AND (
        (t.SCHEMA || '.' || t.TABLENAME) ILIKE '%${params.search}%'
        OR ('"' || t.SCHEMA || '"."' || t.TABLENAME || '"') ILIKE '%${params.search}%'
        OR t.TABLENAME ILIKE '%${params.search}%'
      )`
    : '';

  return `
SELECT
  t.TABLENAME AS "label",
  (CASE WHEN t.OBJTYPE = 'TABLE' THEN '${TreeItemType.TABLE}' ELSE '${TreeItemType.VIEW}' END) as "type",
  t.SCHEMA AS "schema",
  t.DATABASE AS "database",
  (CASE WHEN t.OBJTYPE = 'TABLE' THEN FALSE ELSE TRUE END) AS "isView",
  (CASE WHEN t.OBJTYPE = 'TABLE' THEN 'table' ELSE 'view' END) AS "description",
  ('"' || t.SCHEMA || '"."' || t.TABLENAME || '"') as "detail"
FROM _v_table t
WHERE
  t.SCHEMA NOT LIKE 'PG_%'
  AND t.SCHEMA <> 'DEFINITION_SCHEMA'
  ${searchCondition}
ORDER BY
  t.TABLENAME
LIMIT ${limit}
  `;
};

/**
 * Search for columns
 */
export const searchColumns = (params: any): string => {
  const limit = params.limit || 100;
  const tablesCondition = params.tables && params.tables.length > 0
    ? `AND LOWER(c.NAME) IN (${params.tables.map((t: any) => `'${t.label.toLowerCase()}'`).join(', ')})`
    : '';
  const searchCondition = params.search
    ? `AND (
        (c.NAME || '.' || c.ATTNAME) ILIKE '%${params.search}%'
        OR c.ATTNAME ILIKE '%${params.search}%'
      )`
    : '';

  return `
SELECT
  c.ATTNAME AS "label",
  '${TreeItemType.COLUMN}' as "type",
  c.NAME AS "table",
  c.TYPE AS "dataType",
  CASE WHEN c.FORMAT_TYPE LIKE '%(%' THEN
    CAST(SUBSTRING(c.FORMAT_TYPE FROM POSITION('(' IN c.FORMAT_TYPE) + 1 FOR POSITION(')' IN c.FORMAT_TYPE) - POSITION('(' IN c.FORMAT_TYPE) - 1) AS INT)
  ELSE NULL END AS "size",
  c.DATABASE AS "database",
  c.SCHEMA AS "schema",
  c.COLDEFAULT AS "defaultValue",
  CASE WHEN c.ATTNOTNULL = 't' THEN 'NO' ELSE 'YES' END AS "isNullable",
  FALSE as "isPk",
  FALSE as "isFk"
FROM _v_relation_column c
WHERE
  c.SCHEMA NOT LIKE 'PG_%'
  AND c.SCHEMA <> 'DEFINITION_SCHEMA'
  ${tablesCondition}
  ${searchCondition}
ORDER BY
  c.NAME,
  c.ATTNUM
LIMIT ${limit}
  `;
};

/**
 * Describe table structure
 */
export const describeTable = query`
SELECT
  c.ATTNAME AS "column_name",
  c.TYPE AS "data_type",
  c.FORMAT_TYPE AS "column_type",
  c.COLDEFAULT AS "column_default",
  CASE WHEN c.ATTNOTNULL = 't' THEN 'NO' ELSE 'YES' END AS "is_nullable",
  c.ATTNUM AS "ordinal_position"
FROM _v_relation_column c
WHERE
  c.NAME = '${(p: any) => p.label}'
  AND c.SCHEMA = '${(p: any) => p.schema}'
  AND c.DATABASE = '${(p: any) => p.database}'
ORDER BY c.ATTNUM
`;


/**
 * Fetch connection history including successful connections and failures
 * Combines data from session prolog, epilog, failed authentication, and failed connection tables
 */
export const fetchConnectionHistory = (params: {
  limit?: number;
  timeRange?: string; // '1 day', '1 week', '1 month', or custom
}): string => {
  const limit = Math.min(Math.max(params.limit || 2000, 1), 500000);

  return `
select
  row_number() over (order by pq.connecttime desc) as row_num,
  *
from (
  select
    npsid,
    npsinstanceid,
    clientip,
    sessionusername,
    dbname,
    sp.sessionid as "SESSIONID",
    sp.clienttype as "CLIENTTYPE",
    case
      when sp.clienthost is null then '-'
      when trim(both from sp.clienthost) = '' then '-'
      else sp.clienthost
    end as "CLIENTHOST",
    case
      when sp.resourcegroupname is null then '-'
      when trim(both from sp.resourcegroupname) = '' then '-'
      else sp.resourcegroupname
    end as "RESOURCEGROUPNAME",
    sp.connecttime as "CONNECTTIME",
    se.endtime as "ENDTIME",
    0 as "FAILURETYPE",
    '-' as "FAILURE",
    'success' as "CONNECTIONRESULT"
  from HISTDB.HISTDBOWNER."$hist_session_prolog_3" sp
  left outer join HISTDB.HISTDBOWNER."$hist_session_epilog_3" se
    using (sessionid, npsid, npsinstanceid)

  union all

  select
    npsid,
    npsinstanceid,
    clientip,
    sessionusername,
    '-' as dbname,
    0 as "SESSIONID",
    0 as "CLIENTTYPE",
    '-' as "CLIENTHOST",
    '-' as "RESOURCEGROUPNAME",
    time as "CONNECTTIME",
    null as "ENDTIME",
    failuretype as "FAILURETYPE",
    failure as "FAILURE",
    'authentication_failure' as "CONNECTIONRESULT"
  from HISTDB.HISTDBOWNER."$hist_failed_authentication_3"

  union all

  select
    npsid,
    npsinstanceid,
    clientip,
    sessionusername,
    '-' as dbname,
    0 as "SESSIONID",
    0 as "CLIENTTYPE",
    '-' as "CLIENTHOST",
    '-' as "RESOURCEGROUPNAME",
    time as "CONNECTTIME",
    null as "ENDTIME",
    failuretype as "FAILURETYPE",
    failure as "FAILURE",
    'connection_failure' as "CONNECTIONRESULT"
  from HISTDB.HISTDBOWNER."$hist_failed_connection_3"
) as pq
order by pq.connecttime desc
limit ${limit}
  `;
};

/**
 * Fetch connection statistics aggregated by result type and time
 * Returns counts of successful, authentication failures, and connection failures
 * Groups by 10-second intervals for better performance
 */
export const fetchConnectionStats = (params: {
  limit?: number;
  timeRange?: string;
}): string => {
  const limit = Math.min(Math.max(params.limit || 2000, 1), 500000);

  return `
select
  connectionresult,
  count(*) as count,
  date_trunc('second', connecttime) -
    (extract(second from connecttime)::int % 10) * interval '1 second' as time_bucket
from (
  select
    sp.connecttime,
    'success' as connectionresult
  from HISTDB.HISTDBOWNER."$hist_session_prolog_3" sp
  order by sp.connecttime desc
  limit ${limit}

  union all

  select
    time as connecttime,
    'authentication_failure' as connectionresult
  from HISTDB.HISTDBOWNER."$hist_failed_authentication_3"
  order by time desc
  limit ${limit}

  union all

  select
    time as connecttime,
    'connection_failure' as connectionresult
  from HISTDB.HISTDBOWNER."$hist_failed_connection_3"
  order by time desc
  limit ${limit}
) as conn_data
group by connectionresult, time_bucket
order by time_bucket desc, connectionresult
  `;
};

/**
 * Fetch detailed query history
 * Based on query prolog, epilog, and plan prolog tables
 */
export const fetchQueryHistory = (params: {
  limit?: number;
}): string => {
  const limit = Math.min(Math.max(params.limit || 1000, 1), 1000000);

  return `
SELECT
    QP.SESSIONID,
    QP.DBNAME,
    QP.USERNAME,
    QP.SUBMITTIME,
    QE.FINISHTIME,
    (QE.FINISHTIME::timestamp - QP.SUBMITTIME::timestamp) AS ELAPSED,
    QE.STATUS,
    PP.PLANID,
    PP.ESTIMATEDDISK,
    PP.ESTIMATEDMEM,
    PP.ESTIMATEDCOST,
    PP.TOTALSNIPPETS,
    QP.QUERYTEXT AS QUERY,
    QP.CLIENT_USER_ID,
    QP.CLIENT_APPLICATION_NAME,
    QP.CLIENT_WORKSTATION_NAME,
    QP.CLIENT_ACCOUNTING_STRING
FROM HISTDB.HISTDBOWNER."$hist_query_prolog_3" QP
INNER JOIN (
    SELECT
        QE.FINISHTIME,
        QE.STATUS,
        QE.NPSID,
        QE.NPSINSTANCEID,
        QE.OPID
    FROM HISTDB.HISTDBOWNER."$hist_query_epilog_3" QE
) QE USING (npsid, npsinstanceid, OPID)
LEFT OUTER JOIN HISTDB.HISTDBOWNER."$hist_plan_prolog_3" PP
    USING (npsid, SESSIONID, npsinstanceid, OPID)
ORDER BY QE.FINISHTIME DESC
LIMIT ${limit}
  `;
};

/**
 * Fetch query success ratio statistics
 * Returns count of queries by status for donut chart
 */
export const fetchQuerySuccessRatio = (params: {
  limit?: number;
}): string => {
  const limit = Math.min(Math.max(params.limit || 10000, 1), 1000000);

  return `
SELECT
    QE.STATUS as status,
    COUNT(*) as count
FROM HISTDB.HISTDBOWNER."$hist_query_prolog_3" QP
INNER JOIN HISTDB.HISTDBOWNER."$hist_query_epilog_3" QE
    USING (npsid, npsinstanceid, OPID)
WHERE QE.STATUS IS NOT NULL
GROUP BY QE.STATUS
ORDER BY count DESC
LIMIT ${limit}
  `;
};

/**
 * Fetch query distribution by database
 * Returns query counts per database for bar chart
 */
export const fetchQueryByDatabase = (params: {
  limit?: number;
}): string => {
  const limit = Math.min(Math.max(params.limit || 100, 1), 1000);

  return `
SELECT
    QP.DBNAME as database,
    COUNT(*) as count,
    QE.STATUS as status
FROM HISTDB.HISTDBOWNER."$hist_query_prolog_3" QP
INNER JOIN HISTDB.HISTDBOWNER."$hist_query_epilog_3" QE
    USING (npsid, npsinstanceid, OPID)
WHERE QP.DBNAME IS NOT NULL
GROUP BY QP.DBNAME, QE.STATUS
ORDER BY count DESC
LIMIT ${limit}
  `;
};

/**
 * Fetch query distribution by user
 * Returns query counts per user for bar chart
 */
export const fetchQueryByUser = (params: {
  limit?: number;
}): string => {
  const limit = Math.min(Math.max(params.limit || 100, 1), 1000);

  return `
SELECT
    QP.USERNAME as username,
    COUNT(*) as count,
    QE.STATUS as status
FROM HISTDB.HISTDBOWNER."$hist_query_prolog_3" QP
INNER JOIN HISTDB.HISTDBOWNER."$hist_query_epilog_3" QE
    USING (npsid, npsinstanceid, OPID)
WHERE QP.USERNAME IS NOT NULL
GROUP BY QP.USERNAME, QE.STATUS
ORDER BY count DESC
LIMIT ${limit}
  `;
};

/**
 * Fetch current active sessions
 * Returns information about currently active database sessions
 * Uses _V_SESSION_DETAIL system view (EXACT query from Cyclops console)
 */
export const fetchCurrentSessions = (params: {
  limit?: number;
}): string => {
  const limit = Math.min(Math.max(params.limit || 1000, 1), 10000);

  return `
SELECT
    s.session_id AS "ID",
    s.priority_name AS "Priority name",
    p.planid AS "PLAN",
    s.client_type_name AS "Type",
    s.session_username AS "User",
    s.connect_time AS "Start time",
    (EXTRACT(EPOCH FROM NOW()) - (s.connect_time::int)) * interval '1 sec' - (select TZOFFSET FROM _V_PG_TIME_OFFSET) AS "Age",
    s.pid AS "PID",
    s.dbname AS "Database",
    s.schema AS "Schema",
    s.session_state_name AS "State",
    s.client_ip AS "Client IP",
    s.client_pid AS "Client PI",
    CASE WHEN q.sqltext IS NULL THEN s.sqltext
        ELSE q.sqltext
    END AS "Command",
    p.totalsnippets AS "Total snippets",
    p.donesnippets AS "Done snippets",
    p.resultrows AS "Result rows"
FROM
        _V_SESSION_DETAIL s
    LEFT OUTER JOIN
        _V_PLANSTATUS p
    ON
        s.session_id = p.sessionid
    AND
        s.client_pid = p.clientpid::varchar(100)
    LEFT OUTER JOIN
        _V_QUERYSTATUS q
    ON
        s.session_id = q.sessionid
    AND
        s.client_pid = q.clientpid::varchar(100)

ORDER BY
    session_id
LIMIT ${limit}
  `;
};

/**
 * Fetch current active queries
 * Returns information about currently executing queries
 * Uses _v_querystatus and _v_planstatus (EXACT query from Cyclops console)
 */
export const fetchActiveQueries = (params: {
  limit?: number;
}): string => {
  const limit = Math.min(Math.max(params.limit || 1000, 1), 10000);

  return `
SELECT
    ps.starttime AS "start",
    qs.sqltext as qs_sql,
    ps.planid as qs_planid,
    qs.sessionid as qs_sessionid,
    ps.state as qs_state,
    qs.pritext as qs_priority,
    qs.dbname,
    qs.sessionusername as username,
    qs.submittime :: timestamp gmtsubmittime,
    qs.schemaname,
    CASE WHEN ( ps.preptime IS NULL OR ps.queuetime IS NULL OR ps.preptime < ps.queuetime ) THEN '00:00:00' ELSE ps.preptime - ps.queuetime END as gk_time,
    CASE WHEN ( ps.gratime IS NULL OR ps.preptime IS NULL OR ps.gratime < ps.preptime ) THEN '00:00:00' ELSE ps.gratime - ps.preptime END as prep_time,
    CASE WHEN ( ps.starttime IS NULL OR ps.gratime IS NULL OR ps.starttime < ps.gratime ) THEN '00:00:00' ELSE ps.starttime - ps.gratime END as gra_time,
    ps.estimatedcost,
    ps.estimateddisk,
    ps.estimatedmem,
    ps.totalsnippets,
    ps.donesnippets,
    ps.resultrows,
    ps.resultbytes
FROM _v_querystatus qs
JOIN _v_planstatus ps ON ( qs.opid = ps.opid AND qs.npsinstanceid = ps.npsinstanceid AND qs.sessionid = ps.sessionid )
WHERE gmtsubmittime is not NULL
ORDER BY GMTSUBMITTIME DESC
LIMIT ${limit}
  `;
};





-- Read-only checks. Usage: psql "$DB_ADMIN_URL" -f ops/db-checks.sql
SHOW max_connections;
SHOW superuser_reserved_connections;
SHOW idle_in_transaction_session_timeout;

SELECT usename, application_name, client_addr, state, count(*),
       max(now() - state_change) AS longest_in_state
FROM pg_stat_activity
WHERE datname = current_database()
GROUP BY 1, 2, 3, 4
ORDER BY count(*) DESC;

SELECT pid, usename, client_addr, state,
       now() - xact_start AS transaction_age, left(query, 100) AS last_query
FROM pg_stat_activity
WHERE datname = current_database() AND state LIKE 'idle in transaction%'
ORDER BY xact_start
LIMIT 20;

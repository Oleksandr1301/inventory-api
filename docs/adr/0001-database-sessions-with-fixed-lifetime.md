# Database sessions with a fixed seven-day lifetime

Employees authenticate with a random token in a cookie that points to a session row in the database. We chose this over stateless tokens such as JWT so that logout, a password reset or deactivating an employee revokes access immediately; the price is a database lookup on every protected request, which is cheap with a local SQLite file.

A session expires seven days after login and is deliberately not renewed by activity, so a stolen token has a bounded life. The database stores only a SHA-256 hash of the token, so a leaked copy of the database file does not let anyone take over active sessions.

-- Signs the logins when the server has no JWT_SECRET of its own. The server makes it the first time it starts.
ALTER TABLE app_settings ADD COLUMN session_secret TEXT;

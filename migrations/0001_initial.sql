CREATE TABLE IF NOT EXISTS journal (
  project TEXT NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL CHECK (version > 0),
  state TEXT NOT NULL CHECK (state IN ('draft','review','approved','live','archived','active')),
  live INTEGER,
  body TEXT NOT NULL CHECK (json_valid(body)),
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  PRIMARY KEY (project, kind, id, version)
);
CREATE INDEX IF NOT EXISTS changes ON journal (project, at DESC);
CREATE VIEW IF NOT EXISTS current_records AS
SELECT j.* FROM journal j WHERE NOT EXISTS (
 SELECT 1 FROM journal newer WHERE newer.project=j.project AND newer.kind=j.kind
 AND newer.id=j.id AND newer.version>j.version
);
-- Publication routing uses the same reviewed version pointer as the content it links to.
CREATE VIEW published AS
SELECT pub.* FROM current_records c INNER JOIN journal pub
ON pub.project=c.project AND pub.kind=c.kind AND pub.id=c.id AND pub.version=c.live
WHERE c.kind IN ('post','template','dataset','routes') AND pub.state='live';

CREATE TABLE IF NOT EXISTS editorial_assignments (
  project TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('post','template','dataset')),
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  owner TEXT NOT NULL,
  sender TEXT NOT NULL,
  note TEXT NOT NULL,
  expires INTEGER NOT NULL,
  PRIMARY KEY(project,kind,id)
);
CREATE INDEX IF NOT EXISTS editorial_inbox ON editorial_assignments(project,owner,expires);

-- All times use Unix seconds. Secret material stays with the operator or authenticator.
CREATE TABLE access_owners (
  project TEXT PRIMARY KEY,
  credential TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL,
  recovery_hash TEXT NOT NULL,
  session_hash TEXT,
  expires INTEGER NOT NULL,
  generation INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE access_challenges (
  challenge TEXT PRIMARY KEY,
  project TEXT NOT NULL,
  purpose TEXT NOT NULL,
  generation INTEGER NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX challenge_expiry ON access_challenges(expires);
CREATE TABLE access_grants (
  project TEXT NOT NULL,
  name TEXT NOT NULL CHECK (name <> 'owner'),
  role TEXT NOT NULL CHECK (role IN ('reader','editor','publisher')),
  fingerprint TEXT NOT NULL UNIQUE,
  expires INTEGER NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  action TEXT NOT NULL,
  PRIMARY KEY (project,name)
);
CREATE TABLE access_history (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL,
  name TEXT NOT NULL,
  action TEXT NOT NULL,
  role TEXT NOT NULL,
  fingerprint TEXT,
  expires INTEGER,
  at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX access_log ON access_history(project,seq);
-- An old key can never be brought back by a later grant, even for a different name.
CREATE UNIQUE INDEX used_access_keys ON access_history(fingerprint) WHERE action IN ('grant','rotate');
CREATE TRIGGER access_created AFTER INSERT ON access_grants BEGIN
  INSERT INTO access_history(project,name,action,role,fingerprint,expires)
    VALUES (NEW.project,NEW.name,NEW.action,NEW.role,NEW.fingerprint,NEW.expires);
END;
CREATE TRIGGER access_changed AFTER UPDATE ON access_grants BEGIN
  INSERT INTO access_history(project,name,action,role,fingerprint,expires)
    VALUES (NEW.project,NEW.name,NEW.action,NEW.role,NEW.fingerprint,NEW.expires);
  DELETE FROM editorial_assignments WHERE project=NEW.project AND owner=NEW.name
    AND (NEW.revoked=1 OR NEW.role='reader' OR NEW.action='grant');
  UPDATE editorial_assignments SET expires=NEW.expires WHERE project=NEW.project AND owner=NEW.name AND expires>NEW.expires;
END;
CREATE TRIGGER owner_created AFTER INSERT ON access_owners BEGIN
  INSERT INTO access_history(project,name,action,role,expires)
    VALUES (NEW.project,'owner','enroll','owner',NEW.expires);
  DELETE FROM editorial_assignments WHERE project=NEW.project;
  DELETE FROM access_challenges WHERE project=NEW.project;
END;
CREATE TRIGGER owner_changed AFTER UPDATE ON access_owners BEGIN
  INSERT INTO access_history(project,name,action,role,expires) VALUES
    (NEW.project,'owner',CASE WHEN NEW.credential<>OLD.credential THEN 'recover'
     WHEN NEW.recovery_hash<>OLD.recovery_hash THEN 'rekey'
     WHEN NEW.session_hash IS NULL THEN 'logout' ELSE 'login' END,'owner',NEW.expires);
  UPDATE access_grants SET revoked=1,action='revoke',version=version+1
    WHERE project=NEW.project AND revoked=0 AND NEW.credential<>OLD.credential;
  DELETE FROM access_challenges WHERE project=NEW.project;
END;
CREATE VIEW access_live AS
  SELECT project,name,role,fingerprint,expires,0 AS admin FROM access_grants
    WHERE revoked=0 AND expires>unixepoch()
  UNION ALL
  SELECT project,'owner','publisher',session_hash,expires,1 FROM access_owners
    WHERE session_hash IS NOT NULL AND expires>unixepoch();

-- One immutable journal for each publication's live coverage. An empty slot is the stream header.
CREATE TABLE live_events (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL,
  stream TEXT NOT NULL,
  slot TEXT NOT NULL,
  version INTEGER NOT NULL CHECK(version>0),
  state TEXT NOT NULL CHECK (state IN ('open','closed','hidden','visible','withdrawn')),
  body TEXT NOT NULL CHECK (json_valid(body)),
  actor TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE(project,stream,slot,version)
);
CREATE INDEX live_sequence ON live_events(project,stream,seq);
CREATE INDEX live_first ON live_events(project,stream,seq DESC) WHERE version=1;
CREATE VIEW live_current AS
 SELECT e.* FROM live_events e WHERE NOT EXISTS (
   SELECT 1 FROM live_events n WHERE n.project=e.project AND n.stream=e.stream
    AND n.slot=e.slot AND n.version>e.version
 );

-- Private, short-lived import workspace. Nothing here is part of a reader view.
CREATE TABLE import_batches (
  project TEXT NOT NULL,
  batch TEXT NOT NULL,
  total INTEGER NOT NULL,
  expires INTEGER NOT NULL DEFAULT (unixepoch()+3600),
  committed INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY(project,batch)
);
CREATE TABLE import_rows (
  project TEXT NOT NULL,
  batch TEXT NOT NULL,
  ordinal INTEGER NOT NULL,
  kind TEXT NOT NULL,
  id TEXT NOT NULL,
  slot TEXT NOT NULL,
  version INTEGER NOT NULL,
  state TEXT NOT NULL,
  live INTEGER,
  body TEXT NOT NULL,
  action TEXT NOT NULL,
  at TEXT NOT NULL,
  PRIMARY KEY(project,batch,ordinal),
  UNIQUE(project,batch,kind,id,slot,version)
);
CREATE TRIGGER clear_import AFTER DELETE ON import_batches BEGIN
  DELETE FROM import_rows WHERE project=OLD.project AND batch=OLD.batch;
END;

-- Immutable matching revisions can be reused, including the welcome story on a seeded site.
CREATE VIEW import_diff AS
SELECT r.*,
  CASE WHEN r.kind='stream' THEN
    CASE WHEN e.version IS NULL THEN 'new'
      WHEN e.body=r.body AND e.state=r.state AND e.at=r.at THEN 'same' ELSE 'conflict' END
  ELSE
    CASE WHEN j.version IS NULL THEN 'new'
      WHEN j.body=r.body AND j.state=r.state AND j.live IS r.live AND j.action=r.action THEN 'same'
      ELSE 'conflict' END
  END AS comparison
FROM import_rows r
LEFT JOIN journal j ON j.project=r.project AND j.kind=r.kind AND j.id=r.id AND j.version=r.version
LEFT JOIN live_events e ON r.kind='stream' AND e.project=r.project AND e.stream=r.id
  AND e.slot=r.slot AND e.version=r.version;

-- SQLite and D1 run both journals and cleanup as one guarded statement.
CREATE TRIGGER apply_import AFTER UPDATE OF committed ON import_batches
WHEN NEW.committed=1 BEGIN
  INSERT INTO journal(project,kind,id,version,state,live,body,actor,action,at)
    SELECT project,kind,id,version,state,live,body,'owner',action,at FROM import_diff
    WHERE project=NEW.project AND batch=NEW.batch AND kind<>'stream' AND comparison='new'
    ORDER BY ordinal;
  INSERT INTO live_events(project,stream,slot,version,state,body,actor,at)
    SELECT project,id,slot,version,state,body,'owner',at FROM import_diff
    WHERE project=NEW.project AND batch=NEW.batch AND kind='stream' AND comparison='new'
    ORDER BY ordinal;
  DELETE FROM import_batches WHERE project=NEW.project AND batch=NEW.batch;
END;

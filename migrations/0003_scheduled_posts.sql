-- A proposal carries no publishing authority. Only an owner session may set "scheduled".
CREATE TABLE publication_schedule (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  project TEXT NOT NULL,
  id TEXT NOT NULL,
  version INTEGER NOT NULL,
  due INTEGER NOT NULL,
  actor TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('proposed','scheduled','cancelled','superseded','published','blocked','expired')),
  updated INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE UNIQUE INDEX one_schedule ON publication_schedule(project,id) WHERE status IN ('proposed','scheduled');
CREATE INDEX publication_due ON publication_schedule(project,status,due);

-- No approval carries over to an edit, a return to draft, an archive or an import.
CREATE TRIGGER supersede_schedule AFTER INSERT ON journal
WHEN NEW.kind='post' BEGIN
  UPDATE publication_schedule SET status='superseded',updated=unixepoch()
    WHERE project=NEW.project AND id=NEW.id AND status IN ('proposed','scheduled') AND version<NEW.version;
END;
CREATE TRIGGER cancel_on_recovery AFTER UPDATE OF credential ON access_owners
WHEN NEW.credential<>OLD.credential BEGIN
  UPDATE publication_schedule SET status='cancelled',updated=unixepoch()
    WHERE project=NEW.project AND status IN ('proposed','scheduled');
END;

-- Resolve the exact approved revision and its live dependencies again at delivery.
CREATE VIEW ready_posts AS
  SELECT p.* FROM current_records p
  WHERE p.kind='post' AND p.state='approved'
    AND EXISTS (SELECT 1 FROM published t WHERE t.project=p.project AND t.kind='template'
      AND t.id=p.body->>'$.template')
    AND (p.body->>'$.network' IS NULL OR EXISTS (
      SELECT 1 FROM published d WHERE d.project=p.project AND d.kind='dataset' AND d.id=p.body->>'$.network'))
    AND NOT EXISTS (SELECT 1 FROM published r WHERE r.project=p.project AND r.kind='routes'
      AND r.id='site' AND p.id IN (r.body->>'$.archive', r.body->>'$.about'))
    AND NOT EXISTS (SELECT 1 FROM editorial_assignments a WHERE a.project=p.project AND a.kind='post'
      AND a.id=p.id AND a.version=p.version AND a.owner<>'owner' AND a.expires>unixepoch());

-- The job status and the new published revision commit together, even under concurrent ticks.
CREATE TRIGGER scheduled_delivery AFTER UPDATE OF status ON publication_schedule
WHEN OLD.status='scheduled' AND NEW.status='published' BEGIN
  INSERT INTO journal(project,kind,id,version,state,live,body,actor,action)
    SELECT project,kind,id,version+1,'live',version+1,body,'scheduler','publish'
    FROM ready_posts WHERE project=NEW.project AND id=NEW.id AND version=NEW.version AND NEW.due<=unixepoch();
  SELECT CASE WHEN changes()<>1 THEN RAISE(ABORT,'Post no longer ready') END;
END;

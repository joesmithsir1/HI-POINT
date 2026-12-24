const LAID_OUT = `INSERT INTO project_panels (project_id, kind, ref_key, title, body, col, row, width, height, x, y, w, h, z, created_at)
    SELECT projects.id, seed.column1, '', '', '', seed.column2, seed.column3, seed.column4, seed.column5, seed.column6, seed.column7, seed.column8, seed.column9, seed.column10, ?2
    FROM projects, (VALUES
      ('plan', 1, 1, 6, 15, 24, 24, 480, 720, 1),
      ('timeline', 7, 1, 6, 6, 520, 24, 632, 300, 2),
      ('tasks', 7, 7, 6, 9, 520, 340, 632, 404, 3),
      ('ideas', 1, 16, 4, 10, 24, 760, 366, 480, 4),
      ('materials', 5, 16, 4, 10, 406, 760, 366, 480, 5),
      ('partners', 9, 16, 4, 10, 788, 760, 364, 480, 6)) AS seed
    WHERE projects.id = ?1
      AND (seed.column1 <> 'materials' OR EXISTS (SELECT 1 FROM project_materials WHERE project_id = projects.id))
      AND (seed.column1 <> 'partners' OR EXISTS (SELECT 1 FROM project_partners WHERE project_id = projects.id))`;

export const layOutDesk = (db: D1Database, projectId: number, now: number): D1PreparedStatement => db.prepare(LAID_OUT).bind(projectId, now);

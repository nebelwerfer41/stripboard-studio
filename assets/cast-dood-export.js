import {isCastCategory} from './quantities.js';
import {validDate} from './production-data.js';

export function castDoodCategories(project, elements) {
  const declared = new Map(project.categorySettings.map(category => [category.name, category]));
  return [...new Set(elements.filter(element =>
    isCastCategory(declared.get(element.category) ?? element.category),
  ).map(element => element.category))];
}

export function castDoodSnapshot(project, board, reports, timestamp = new Date()) {
  if (!project.castInteropId || !board.id) throw Error('Identità del progetto o del piano non disponibile');
  const characterIds = new Set(reports.flatMap(report => report.rows.map(row => row.element.id)));
  const sceneIdsFor = new Map([...characterIds].map(id => [id, []]));
  for (const scene of project.scenes) {
    for (const ref of scene.elementRefs) {
      if (ref.resolved && sceneIdsFor.has(ref.elementId)) sceneIdsFor.get(ref.elementId).push(String(scene.id));
    }
  }
  const flagsByElement = new Map();
  const projectFlags = [];
  for (const flag of project.redFlags ?? []) {
    if (!validDate(flag.startDate) || !validDate(flag.endDate) || flag.endDate < flag.startDate) continue;
    if (flag.target.kind === 'project') projectFlags.push(flag);
    if (flag.target.kind === 'element' && characterIds.has(flag.target.elementId)) {
      if (!flagsByElement.has(flag.target.elementId)) flagsByElement.set(flag.target.elementId, []);
      flagsByElement.get(flag.target.elementId).push(flag);
    }
  }
  return {
    kind: 'stripboard-studio/cast-dood',
    schemaVersion: 1,
    studioDocumentId: project.castInteropId,
    boardId: String(board.id),
    snapshotId: crypto.randomUUID(),
    generatedAt: timestamp.toISOString(),
    title: project.title,
    boardName: board.name,
    rows: reports.flatMap(report => report.rows.map(row => {
      const occurrences = row.cells.flatMap(cell => cell.scenes.flatMap(({scene, stripIds}) =>
        stripIds.map(id => ({id: String(id), sceneId: String(scene.id), date: cell.date}))));
      const workDates = row.cells.filter(cell => cell.sceneWork).map(cell => cell.date);
      const flags = [...(flagsByElement.get(row.element.id) ?? []),
        ...projectFlags.filter(flag => workDates.some(date => date >= flag.startDate && date <= flag.endDate))];
      return {
        element: {id: String(row.element.id), name: row.element.name, category: row.element.category,
          boardId: String(row.element.boardId ?? '')},
        first: row.first,
        last: row.last,
        totals: row.totals,
        sceneIds: [...new Set(sceneIdsFor.get(row.element.id))],
        occurrences,
        occurrenceCount: occurrences.length,
        flags: flags.map(flag => ({
          id: String(flag.id), type: flag.type ?? '', label: flag.typeName || flag.name || flag.type || 'Red flag',
          color: /^#[\da-f]{6}$/i.test(flag.color ?? '') ? flag.color : null,
          startDate: flag.startDate, endDate: flag.endDate,
        })),
        conflicts: row.cells.flatMap(cell => cell.conflicts.map(label => ({date: cell.date, label}))),
      };
    })),
  };
}

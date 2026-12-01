import { validDate } from './production-data.js';
import { associationQuantity, isCastCategory, quantityElementName, quantitySettings } from './quantities.js';
import { sceneValueIndex, SINGLE_SCENE_FIELDS, singleSceneValue } from './scene-values.js';

const text = value => String(value ?? '');

function occurrenceGroups(groups, sceneIds) {
  return groups.map(group => ({
    id: text(group.id),
    kind: group.kind,
    date: group.kind === 'ScheduleDay' && validDate(group.date) ? group.date : null,
    dateOrigin: group.dateOrigin ?? null,
    shootingDayNumber: text(group.shootingDayNumber),
    occurrences: group.strips.filter(strip => strip.kind === 'scene').map(strip => ({
      id: text(strip.sourceKey),
      sceneId: sceneIds.get(strip.bdsId) ?? null,
      breakdownId: text(strip.bdsId),
    })),
  }));
}

export async function flashSuitePlan(project, board, calendar, timestamp = new Date()) {
  if (!project.castInteropId || !board.id) throw Error('Identità del progetto o del piano non disponibile');
  const index = sceneValueIndex(project);
  const sceneIds = new Map(project.scenes.map(scene => [scene.bdsId, text(scene.id)]));
  const qtyMode = quantitySettings(project).mode;
  const content = {
    kind: 'stripboard-studio/callsheet-plan',
    schemaVersion: 1,
    studioDocumentId: project.castInteropId,
    boardId: text(board.id),
    title: text(project.title),
    boardName: text(board.name),
    calendar: calendar ? {
      id: text(calendar.id), name: text(calendar.name),
      scheduleDates: Object.fromEntries(Object.entries(calendar.scheduleDates ?? {}).map(([key, value]) =>
        [key, { date: validDate(value.iso) ? value.iso : null, origin: value.origin ?? null }])),
      daysOff: calendar.daysOff ?? {},
    } : null,
    categories: project.categorySettings.map(category => ({
      id: text(category.id ?? category.name), name: category.name, cast: isCastCategory(category),
    })),
    elements: project.elements.map(element => ({
      id: text(element.id), category: element.category, name: quantityElementName(project, element), boardId: text(element.boardId),
    })),
    scenes: project.scenes.map(scene => ({
      id: text(scene.id),
      breakdownId: text(scene.bdsId),
      number: text(scene.scene),
      synopsis: text(scene.synopsis),
      ...Object.fromEntries(SINGLE_SCENE_FIELDS.map(field => [field, singleSceneValue(project, scene, field, index).name])),
      pagesEighths: Number.isSafeInteger(scene.pagesEighths) && scene.pagesEighths >= 0 ? scene.pagesEighths : null,
      estimateTime: text(scene.estimateTimeA),
      screenTime: text(scene.estimateTimeB),
      elementRefs: scene.elementRefs.map(ref => ({
        elementId: ref.resolved && index.byId.has(ref.elementId) ? text(ref.elementId) : null,
        category: ref.category,
        name: quantityElementName(project, ref),
        quantity: qtyMode === 'explicit' && (ref.quantity == null || ref.quantityOrigin === 'absent')
          ? null : Number(associationQuantity(project, ref)),
      })),
    })),
    scheduled: occurrenceGroups(board.scheduledGroups, sceneIds),
    unscheduled: occurrenceGroups(board.unscheduledGroups, sceneIds),
  };
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(content)));
  const revisionId = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  return { ...content, revisionId, generatedAt: timestamp.toISOString() };
}

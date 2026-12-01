import assert from 'node:assert/strict';
import test from 'node:test';
import { addDay, createDocument, editElement, editScene } from '../assets/document-model.js';
import { flashSuitePlan } from '../assets/flash-suite-plan.js';
import { parseStudio, serializeStudio } from '../assets/studio-project.js';

test('il piano fotografato conserva identità, spoglio, ordine e giornate senza convertire in PDF', async () => {
  const project = createDocument('Produzione sintetica');
  project.castInteropId = crypto.randomUUID();
  const [board] = project.boards;
  const [calendar] = project.calendars;
  const actor = editElement(project, null, { name: 'Ruolo', category: 'Cast', boardId: '5' });
  const props = editElement(project, null, { name: 'Tazze', category: 'Props' });
  const first = editScene(project, null, { scene: '7fin', set: 'Officina', pagesEighths: 15, estimateTimeA: '01:30' }, [
    { elementId: actor.id, category: 'Cast', name: actor.name, quantity: null },
    { elementId: props.id, category: 'Props', name: props.name, quantity: 3 },
  ]);
  const second = editScene(project, null, { scene: '7fin', set: 'Cortile' }, []);
  const day = addDay(project, board.id, { date: '2026-12-01', shootingDayNumber: 1 });
  addDay(project, board.id, { date: '2026-12-03', shootingDayNumber: 2 });
  const unscheduled = board.unscheduledGroups.find(group => group.strips.length);
  const [firstStrip, secondStrip] = unscheduled.strips.splice(0);
  day.strips.push(secondStrip, firstStrip);

  const original = await flashSuitePlan(project, board, calendar, new Date('2026-12-01T10:00:00Z'));
  assert.equal(original.studioDocumentId, project.castInteropId);
  assert.equal(original.calendar.id, calendar.id);
  assert.equal(original.categories.find(category => category.name === 'Cast').cast, true);
  const scheduled = original.scheduled.filter(entry => entry.kind === 'ScheduleDay');
  assert.deepEqual(scheduled.map(entry => entry.date), ['2026-12-01', '2026-12-03']);
  assert.deepEqual(scheduled[0].occurrences.map(occurrence => [occurrence.id, occurrence.sceneId]), [
    [secondStrip.sourceKey, second.id], [firstStrip.sourceKey, first.id],
  ]);
  assert.equal(original.scenes[0].pagesEighths, 15);
  assert.equal(original.scenes[0].estimateTime, '01:30');
  assert.deepEqual(original.scenes[0].elementRefs.map(ref => [ref.elementId, ref.quantity]), [[actor.id, null], [props.id, 3]]);

  const reopened = await parseStudio(await serializeStudio(project));
  const reopenedPlan = await flashSuitePlan(reopened, reopened.boards[0], reopened.calendars[0]);
  assert.equal(reopenedPlan.revisionId, original.revisionId);
  const [moved] = day.strips.splice(0, 1);
  board.scheduledGroups.find(group => group.date === '2026-12-03').strips.push(moved);
  const revised = await flashSuitePlan(project, board, calendar);
  assert.notEqual(revised.revisionId, original.revisionId);
  assert.equal(revised.scheduled.find(group => group.date === '2026-12-03').occurrences[0].id, moved.sourceKey);
  day.strips.unshift(board.scheduledGroups.find(group => group.date === '2026-12-03').strips.pop());
  assert.equal((await flashSuitePlan(project, board, calendar)).revisionId, original.revisionId);
});

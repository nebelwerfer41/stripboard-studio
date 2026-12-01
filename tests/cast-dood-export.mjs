import assert from 'node:assert/strict';
import test from 'node:test';
import {castDoodCategories,castDoodSnapshot} from '../assets/cast-dood-export.js';
import {calculateDood} from '../assets/dood-engine.js';
import {createDocument} from '../assets/document-model.js';
import {parseStudio,serializeStudio} from '../assets/studio-project.js';

test('la proiezione Cast conserva identità Studio, giornate, occorrenze e red flag del piano', async()=>{
  const project=createDocument('Test Cast');
  project.castInteropId='document-id';
  const [board]=project.boards;
  const element={id:'cast-id',name:'Giulia',category:'Cast',boardId:'07'};
  const other={id:'prop-id',name:'Scrivania',category:'Props',boardId:'01'};
  const scene={id:'scene-id',bdsId:'breakdown-id',elementRefs:[{elementId:element.id,resolved:true}]};
  const flag={id:'flag-id',type:'unavailable',typeName:'Unavailable',color:'#af3333',
    startDate:'2026-12-01',endDate:'2026-12-01',target:{kind:'element',elementId:element.id},note:'riservato'};
  const fixture={...project,scenes:[scene],elements:[element,other],redFlags:[flag]};
  const strip=sourceKey=>({kind:'scene',bdsId:scene.bdsId,sourceKey});
  const withSchedule={...board,scheduledGroups:[
    {kind:'ScheduleDay',date:'2026-12-01',shootingDayNumber:'1',strips:[strip('one'),strip('two')]},
    {kind:'ScheduleDay',date:'2026-12-02',shootingDayNumber:'2',strips:[]},
  ]};
  assert.deepEqual(castDoodCategories(fixture, fixture.elements), ['Cast']);
  const report=calculateDood({project:fixture,board:withSchedule,elements:[element]});
  const exported=castDoodSnapshot(fixture,withSchedule,[report]);
  const [row]=exported.rows;
  assert.equal(exported.studioDocumentId,'document-id');
  assert.equal(row.first,report.rows[0].first);
  assert.deepEqual(row.totals,report.rows[0].totals);
  assert.equal(row.totals.scene,1);
  assert.equal(row.occurrenceCount,2);
  assert.deepEqual(row.occurrences.map(({id})=>id),['one','two']);
  assert.deepEqual(row.sceneIds,['scene-id']);
  assert.equal(row.flags[0].type,'unavailable');
  assert.equal(row.flags[0].color,'#af3333');
  assert.equal(row.conflicts.length,1);
  assert.doesNotMatch(JSON.stringify(exported),/riservato/);

  withSchedule.scheduledGroups[1].strips.push(withSchedule.scheduledGroups[0].strips.pop());
  const revisedReport=calculateDood({project:fixture,board:withSchedule,elements:[element]});
  const revision=castDoodSnapshot(fixture,withSchedule,[revisedReport]);
  assert.equal(revision.studioDocumentId,exported.studioDocumentId);
  assert.notEqual(revision.snapshotId,exported.snapshotId);
  assert.equal(revision.rows[0].totals.scene,2);
  assert.equal(revision.rows[0].last,'2026-12-02');
  assert.equal((await parseStudio(await serializeStudio(project))).castInteropId,'document-id');
});

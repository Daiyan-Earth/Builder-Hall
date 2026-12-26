import assert from 'node:assert/strict';
import test from 'node:test';
import { componentDraftKey, needsDraftConfirmation, themeDestinations, showWelcome, exportFileState } from './workspaceState.ts';

test('component equality includes changes to nested author inputs and ignores workspace state', () => {
  const model = {name:'Count', width:800, height:450, elements:[{x:20, groupId:'g', actions:[{amount:1}]}], variables:[{value:0}],zoom:1};
  const initial = componentDraftKey(model);
  model.zoom = 2;
  assert.equal(componentDraftKey(model), initial);
  model.elements[0].actions[0].amount++;
  assert.notEqual(componentDraftKey(model), initial);
  model.elements[0].actions[0].amount--;
  assert.equal(componentDraftKey(model), initial);
  model.variables[0].value++;
  assert.notEqual(componentDraftKey(model), initial);
});

test('clean edits close directly but replacing saved parts or changing an empty draft needs confirmation', () => {
  assert.equal(needsDraftConfirmation(false,false,true),false);
  assert.equal(needsDraftConfirmation(true,false,false),true);
  assert.equal(needsDraftConfirmation(false,true,true),true);
  assert.equal(needsDraftConfirmation(false,true,false),false);
});

test('saved and applied states are independent even when storage is unavailable', () => {
  assert.equal(themeDestinations(true,false,true),'Saved in My themes · Not applied to deck');
  assert.equal(themeDestinations(false,true,true),'Not saved in My themes · Applied to deck');
  assert.equal(themeDestinations(true,true,false),'Library unavailable · Applied to deck');
});

test('guidance requires a fresh desktop visit without a slide link or dismissal', () => {
  assert.ok(showWelcome(true,true,false,false));
  for (const [fresh,desktop,link,dismissed] of [[false,true,false,false],[true,false,false,false],[true,true,true,false],[true,true,false,true]])
    assert.ok(!showWelcome(fresh,desktop,link,dismissed));
});

test('pending, failed and blocked builds clear old metadata and disable downloads', () => {
  for (const state of ['building','failed','blocked'] as const) {
    const result = exportFileState(state,'old.html','1 MB');
    assert.ok(result.disabled);
    assert.equal(result.filename,'');
    assert.notEqual(result.size,'1 MB');
  }
  assert.ok(exportFileState('ready').disabled);
  assert.ok(!exportFileState('ready','new.html','20 KB').disabled);
});

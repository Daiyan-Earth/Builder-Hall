import assert from 'node:assert/strict';
import test from 'node:test';
import { destinationFor, destinations, overflowIndex, panelTransition, saveLabel, selectionActions, selectionPlacement } from './editorLayout.ts';

test('each original panel has exactly one desktop destination', () => {
  const keys = destinations.flatMap(group => Object.keys(group.sections));
  assert.deepEqual(keys, ['text','elements','media','flowchart','blocks','components','charts','graphs','theme','templates','layers','vars','help']);
  assert.equal(destinationFor('flowchart')?.name, 'Insert');
  assert.equal(destinationFor('components')?.name, 'Components');
  assert.equal(destinationFor('constructor'), undefined);
});

test('new edits and failures take priority over older saves', () => {
  assert.equal(saveLabel(false,false,false,false), 'Ready');
  assert.equal(saveLabel(false,false,false,true), 'Saved locally');
  assert.equal(saveLabel(false,true,false,true), 'Saving…');
  assert.equal(saveLabel(false,true,true,true), 'Unsaved changes');
  assert.equal(saveLabel(true,true,true,true), 'Save failed');
});

test('only automatic panel closures are undone when space returns', () => {
  assert.equal(panelTransition(1280,960,false,false), 'collapse');
  assert.equal(panelTransition(960,961,false,true), 'restore');
  assert.equal(panelTransition(960,1280,false,false), 'keep');
  assert.equal(panelTransition(1440,1366,true,false), 'collapse');
  assert.equal(panelTransition(1366,1366,true,true), 'keep');
  assert.equal(panelTransition(1366,1366,false,true), 'restore');
  assert.equal(panelTransition(1366,1400,true,true), 'restore');
});

test('only individual items export and only supported types can become reusable components', () => {
  assert.deepEqual(selectionActions([{type:'quiz-poll',locked:true}]),
    {multi:false,locked:true,reusable:false,exportable:true});
  assert.deepEqual(selectionActions([{type:'text'},{type:'image',locked:true}]),
    {multi:true,locked:false,reusable:true,exportable:false});
});

test('selection controls stay inside the workspace at each edge', () => {
  const canvas = {left:200,top:100,width:800,height:500} as DOMRect;
  for (const left of [130,950]) for (const top of [80,550]) {
    const box = {left,top,bottom:top+60,width:100} as DOMRect;
    const pos = selectionPlacement(box,canvas,420,40);
    assert.ok(pos.left >= 6 && pos.left + 420 <= 794);
    assert.ok(pos.top >= 6 && pos.top + 40 <= 446);
    assert.equal(pos.opensUp,top === 550);
  }
});

test('overflow preserves essential controls and moves the first clipped group and its suffix', () => {
  assert.equal(overflowIndex([50,420,0,805,999],800),3);
  assert.equal(overflowIndex([50,420,800.25],800),-1);
  assert.equal(overflowIndex([50,420],40),1);
});

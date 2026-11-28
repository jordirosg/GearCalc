import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escalaNormalitzada, textEscala, colorPdf } from '../js/pdf.js';

test('escala normalitzada: la més gran que hi cap', () => {
  assert.equal(escalaNormalitzada(84, 120, 174, 170), 1);
  assert.equal(escalaNormalitzada(20, 30, 174, 170), 5);
  assert.equal(escalaNormalitzada(400, 300, 174, 170), 1 / 5);
  assert.equal(escalaNormalitzada(170, 100, 174, 170), 1);
  assert.equal(escalaNormalitzada(175, 100, 174, 170), 1 / 2);
});

test('text de l\'escala', () => {
  assert.equal(textEscala(1), '1:1');
  assert.equal(textEscala(5), '5:1');
  assert.equal(textEscala(1 / 20), '1:20');
});

test('color hexadecimal per al PDF', () => {
  assert.deepEqual(colorPdf('#2f6fd0'), { rgb: [47, 111, 208], alfa: 1 });
  const c = colorPdf('#2f6fd080');
  assert.deepEqual(c.rgb, [47, 111, 208]);
  assert.ok(Math.abs(c.alfa - 128 / 255) < 1e-12);
});

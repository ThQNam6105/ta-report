import test from 'node:test';
import assert from 'node:assert/strict';
import { readWorkbook } from '../public/js/xlsx.js';
import { zip } from './helpers.mjs';

const BOOK = {
  'xl/workbook.xml': '<workbook xmlns:r="x"><sheets><sheet name="Tuần &amp; 1" sheetId="1" r:id="rId1"/><sheet state="hidden" name="GVNN" sheetId="2" r:id="rId2"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="worksheets/a.xml"/><Relationship Id="rId2" Target="/xl/worksheets/b.xml"/></Relationships>',
  'xl/sharedStrings.xml': '<sst><si><t>Bình An</t></si><si><r><rPr><b/></rPr><t xml:space="preserve">6.1 </t></r><r><t>&lt;P2&gt;&#10;x</t></r><rPh><t>bỏ</t></rPh></si><si/></sst>',
  'xl/worksheets/a.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="4"/><c r="AB3" t="s"><v>1</v></c><c r="C2" t="s"><v>2</v></c></row></sheetData><mergeCells><mergeCell ref="A1:B4"/></mergeCells></worksheet>',
  'xl/worksheets/b.xml': '<x:worksheet><x:sheetData><x:c r="A1" t="inlineStr"><x:is><x:t>Mr. Teo</x:t></x:is></x:c><x:c r="A2"><x:v>6.2</x:v></x:c></x:sheetData></x:worksheet>',
};

test('đọc tab, ô chữ, ô gộp, tab ẩn', async () => {
  const [a, b] = await readWorkbook(zip(BOOK));
  assert.deepEqual([a.title, a.hidden, a.maxRow, a.maxCol], ['Tuần & 1', false, 3, 28]);
  assert.deepEqual([...a.cells], [['1,1', 'Bình An'], ['3,28', '6.1 <P2>\nx']]);
  assert.deepEqual(a.merges, [{ from: { row: 1, col: 1 }, to: { row: 4, col: 2 } }]);
  assert.deepEqual([b.title, b.hidden, [...b.cells.values()]], ['GVNN', true, ['Mr. Teo', '6.2']]);
});

test('file sai định dạng báo lỗi dễ hiểu', async () => {
  await assert.rejects(readWorkbook(new TextEncoder().encode('x'.repeat(100)).buffer), /đúng file Excel/);
  await assert.rejects(readWorkbook(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]).buffer), /\.xls đời cũ/);
  await assert.rejects(readWorkbook(zip({ 'a.txt': 'x' })), /không phải file Excel/);
});

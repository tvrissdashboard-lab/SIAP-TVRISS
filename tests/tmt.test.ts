import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveTmtFromNip, getEffectiveTmt, formatTmt } from '../src/lib/tmt';

const NOW = new Date('2026-11-11T00:00:00Z');

test('PNS: tahun + bulan dari NIP', () => {
  const r = deriveTmtFromNip('199310032025041001', 'PNS', NOW);
  assert.deepEqual(r, { year: 2025, month: 4, day: null, precision: 'BULAN', source: 'NIP' });
  assert.equal(formatTmt(r), 'April 2025');
});

test('PNS lama (1999 bulan 03)', () => {
  const r = deriveTmtFromNip('197609101999032002', 'PNS', NOW);
  assert.equal(r?.year, 1999); assert.equal(r?.month, 3);
});

test('PPPK: hanya tahun (digit 13-14 adalah kode "21", bukan bulan)', () => {
  const r = deriveTmtFromNip('198405252022211038', 'PPPK', NOW);
  assert.equal(r?.year, 2022); assert.equal(r?.month, null); assert.equal(r?.precision, 'TAHUN');
  assert.match(formatTmt(r), /Tahun 2022/);
});

test('Kontrak dengan NIP 6 digit -> null', () => {
  assert.equal(deriveTmtFromNip('123456', 'KONTRAK', NOW), null);
  assert.equal(formatTmt(null), 'Tidak diketahui');
});

test('NIP tidak masuk akal -> null', () => {
  assert.equal(deriveTmtFromNip('199310032099041001', 'PNS', NOW), null);  // TMT di masa depan jauh
  assert.equal(deriveTmtFromNip('199310032001041001', 'PNS', NOW), null);  // TMT saat berumur 8 tahun
  assert.equal(deriveTmtFromNip('abcdefghijklmnopqr', 'PNS', NOW), null);
});

test('TMT manual didahulukan dibanding NIP', () => {
  const r = getEffectiveTmt({ nip: '198405252022211038', statusPegawai: 'PPPK', tmt: '2022-08-15' }, NOW);
  assert.equal(r?.precision, 'TANGGAL'); assert.equal(r?.source, 'MANUAL');
  assert.equal(formatTmt(r), '15 Agustus 2022');
});

test('tanpa TMT manual -> jatuh ke NIP', () => {
  const r = getEffectiveTmt({ nip: '199310032025041001', statusPegawai: 'PNS' }, NOW);
  assert.equal(r?.source, 'NIP');
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  hitungHariCuti, formatTanggalCuti, hitungSaldoTahun, hitungPemakaian, validasiPengajuan,
  jenisTersedia, cutiSebelumnyaText, layakCutiTahunanMulai
} from '../src/lib/cutiRules';
import type { LiburNasional, SaldoCutiAwal } from '../src/types';

const LIBUR: LiburNasional[] = [
  { tanggal: '2026-03-18', keterangan: 'CB Nyepi', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2026-03-19', keterangan: 'Nyepi', jenis: 'LIBUR_NASIONAL' },
  { tanggal: '2026-03-20', keterangan: 'CB Idulfitri', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2026-03-21', keterangan: 'Idulfitri', jenis: 'LIBUR_NASIONAL' },
  { tanggal: '2026-03-22', keterangan: 'Idulfitri', jenis: 'LIBUR_NASIONAL' },
  { tanggal: '2026-03-23', keterangan: 'CB Idulfitri', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2026-03-24', keterangan: 'CB Idulfitri', jenis: 'CUTI_BERSAMA' },
  { tanggal: '2027-01-01', keterangan: 'Tahun Baru', jenis: 'LIBUR_NASIONAL' },
];
const base = (tahun: number, bawaan = 0, terpakai = 0, tambahan = 0): SaldoCutiAwal =>
  ({ id: `B${tahun}`, employeeId: 'E1', tahun, bawaan, terpakai, tambahan });
const kosong = new Map();
const NOW = new Date(2026, 10, 12); // 12 Nov 2026 (waktu lokal)

// ---------------------------------------------------------------- hitung hari
test('contoh SDM: 9-16 Nov 2026 -> 6 hari kerja, Sabtu-Minggu tidak dihitung', () => {
  const h = hitungHariCuti('2026-11-09', '2026-11-16', LIBUR);
  assert.deepEqual(h.tanggalPotong, ['2026-11-09','2026-11-10','2026-11-11','2026-11-12','2026-11-13','2026-11-16']);
  assert.equal(h.jumlahHari, 6); assert.equal(h.akhirPekan, 2); assert.equal(h.totalKalender, 8);
  assert.equal(formatTanggalCuti(h.tanggalPotong), '9, 10, 11, 12, 13, 16 November 2026');
});
test('contoh sakit: 29-30 Sep 2026 -> "29 - 30 September 2026"', () => {
  const h = hitungHariCuti('2026-09-29', '2026-09-30', LIBUR);
  assert.equal(h.jumlahHari, 2);
  assert.equal(formatTanggalCuti(h.tanggalPotong), '29 - 30 September 2026');
});
test('libur nasional & cuti bersama tidak dihitung', () => {
  const h = hitungHariCuti('2026-03-17', '2026-03-25', LIBUR);
  assert.deepEqual(h.tanggalPotong, ['2026-03-17', '2026-03-25']);
  assert.equal(h.hariLibur.length, 5);
});
test('rentang yang seluruhnya libur -> 0 hari', () => {
  assert.equal(hitungHariCuti('2026-03-18', '2026-03-24', LIBUR).jumlahHari, 0);
});
test('melewati pergantian tahun', () => {
  const h = hitungHariCuti('2026-12-30', '2027-01-04', LIBUR);
  assert.deepEqual(h.tanggalPotong, ['2026-12-30', '2026-12-31', '2027-01-04']);
  assert.equal(formatTanggalCuti(h.tanggalPotong), '30, 31 Desember 2026 dan 4 Januari 2027');
});
test('satu hari & input tidak valid', () => {
  assert.equal(formatTanggalCuti(['2026-11-10']), '10 November 2026');
  assert.ok(hitungHariCuti('2026-11-10', '2026-11-09', LIBUR).error);
  assert.ok(hitungHariCuti('', '2026-11-09', LIBUR).error);
  assert.ok(hitungHariCuti('2026-02-30', '2026-03-09', LIBUR).error);
});

// ---------------------------------------------------------------------- saldo
test('pegawai baru (TMT 2025): 2025 tanpa hak, 2026 dapat 12; contoh SDM sisa 6 setelah cuti 6 hari', () => {
  const s = hitungSaldoTahun({ tahun: 2026, statusPegawai: 'PNS', tmtYear: 2025, baselines: [base(2026, 0, 0)], pemakaian: new Map([[2026, { terpakai: 6, reservasi: 0 }]]) });
  assert.equal(s?.jatah, 12); assert.equal(s?.sisa, 6);
});
test('SDM: tidak cuti 2025 & 2026 -> 2027 total 24 (12 jatah + 6 + 6)', () => {
  const s = hitungSaldoTahun({ tahun: 2027, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2025, 0, 0), base(2026, 6, 0)], pemakaian: kosong });
  assert.equal(s?.bawaan, 12); assert.equal(s?.jatah + s!.bawaan, 24); assert.equal(s?.sisa, 24);
});
test('SDM: cuti 1 hari saja di 2025 -> 2027 hanya bawa 6 hari dari 2026 (total 18)', () => {
  const s = hitungSaldoTahun({ tahun: 2027, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2025, 0, 1), base(2026, 6, 0)], pemakaian: kosong });
  assert.equal(s?.bawaan, 6); assert.equal(s?.sisa, 18);
});
test('tanpa data 2025 -> tidak ada klaim 24 hari (dianggap tidak diketahui)', () => {
  const s = hitungSaldoTahun({ tahun: 2027, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2026, 6, 0)], pemakaian: kosong });
  assert.equal(s?.bawaan, 6);
});
test('bawaan dibatasi 6 hari; sisa kecil dibawa apa adanya', () => {
  const dipakai = (n: number) => new Map([[2026, { terpakai: n, reservasi: 0 }]]);
  const a = hitungSaldoTahun({ tahun: 2027, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2026, 0, 0)], pemakaian: dipakai(10) }); // sisa 2 -> bawa 2
  assert.equal(a?.bawaan, 2);
  const b = hitungSaldoTahun({ tahun: 2027, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2026, 0, 0), base(2025, 0, 1)], pemakaian: dipakai(3) }); // sisa 9 -> bawa 6
  assert.equal(b?.bawaan, 6);
});
test('kontrak non-PPPK: 12 hari per tahun tanpa bawaan', () => {
  const s = hitungSaldoTahun({ tahun: 2027, statusPegawai: 'KONTRAK', tmtYear: null, baselines: [base(2026, 0, 0)], pemakaian: kosong });
  assert.equal(s?.bawaan, 0); assert.equal(s?.sisa, 12);
});
test('tambahan manual (kerja di hari libur) menambah saldo', () => {
  assert.equal(hitungSaldoTahun({ tahun: 2026, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2026, 0, 0, 2)], pemakaian: kosong })?.sisa, 14);
});
test('reservasi vs terpakai; pengajuan batal/ditolak diabaikan (saldo kembali)', () => {
  const mk = (status: any, n: number) => ({ jenis: 'TAHUNAN' as const, status, tanggalPotong: Array.from({ length: n }, (_, i) => `2026-11-${String(10 + i).padStart(2, '0')}`) });
  const pem = hitungPemakaian([mk('SELESAI', 2), mk('MENUNGGU_KATIM', 3), mk('MENUNGGU_TTE', 1), mk('DIBATALKAN', 5), mk('DITOLAK', 4), { jenis: 'SAKIT' as const, status: 'SELESAI' as const, tanggalPotong: ['2026-11-02'] }]);
  assert.deepEqual(pem.get(2026), { terpakai: 2, reservasi: 4 });
  const s = hitungSaldoTahun({ tahun: 2026, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2026, 6, 0)], pemakaian: pem });
  assert.equal(s?.sisa, 16); assert.equal(s?.sisaEfektif, 12);
});
test('belum ada saldo awal -> null', () => {
  assert.equal(hitungSaldoTahun({ tahun: 2026, statusPegawai: 'PNS', tmtYear: 2015, baselines: [], pemakaian: kosong }), null);
  assert.equal(hitungSaldoTahun({ tahun: 2025, statusPegawai: 'PNS', tmtYear: 2015, baselines: [base(2026)], pemakaian: kosong }), null);
});

// ------------------------------------------------------------------- validasi
const peg = { nip: '198001012005011001', statusPegawai: 'PNS', tmt: null as string | null };
const v = (over: any = {}) => {
  const mulai = over.mulai ?? '2026-11-23', selesai = over.selesai ?? '2026-11-25';
  return validasiPengajuan({
    jenis: 'TAHUNAN', pegawai: peg, mulai, selesai, hitung: hitungHariCuti(mulai, selesai, LIBUR),
    pengajuanSaya: [], baselines: [base(2026, 6, 0)], pemakaian: kosong, now: NOW, ...over
  });
};
test('pengajuan wajar lolos tanpa error', () => assert.deepEqual(v().errors, []));
test('saldo tidak cukup ditolak dengan angka jelas', () => {
  const r = v({ mulai: '2026-11-16', selesai: '2026-12-23', baselines: [base(2026, 0, 6)] });
  assert.ok(r.errors.some(e => /tidak cukup/.test(e)));
});
test('saldo awal belum diinput', () => assert.ok(v({ baselines: [] }).errors.some(e => /belum diinput/.test(e))));
test('tanggal mulai sebelum hari ini ditolak; sakit boleh mundur 30 hari', () => {
  assert.ok(v({ mulai: '2026-11-09', selesai: '2026-11-10' }).errors.some(e => /sebelum hari ini/.test(e)));
  const sakit = v({ jenis: 'SAKIT', mulai: '2026-11-09', selesai: '2026-11-10' });
  assert.deepEqual(sakit.errors, []);
});
test('bentrok dengan pengajuan lain', () => {
  const r = v({ pengajuanSaya: [{ id: 'X', status: 'MENUNGGU_KATIM', tanggalPotong: ['2026-11-24'] }] });
  assert.ok(r.errors.some(e => /bertabrakan/.test(e)));
  const ok = v({ pengajuanSaya: [{ id: 'X', status: 'DIBATALKAN', tanggalPotong: ['2026-11-24'] }] });
  assert.deepEqual(ok.errors, []);
});
test('cuti non-tahunan tidak mengecek saldo', () => {
  assert.deepEqual(v({ jenis: 'MELAHIRKAN', baselines: [] }).errors, []);
});
test('pegawai baru: cuti tahunan di tahun pertama ditolak; TMT hanya tahun -> peringatan', () => {
  const baru = v({ pegawai: { nip: 'x', statusPegawai: 'PNS', tmt: '2026-06-01' }, baselines: [base(2026, 0, 0)] });
  assert.ok(baru.errors.some(e => /setelah 1 tahun/.test(e)));
  const pppk = v({ pegawai: { nip: '198405252025211038', statusPegawai: 'PPPK', tmt: null }, mulai: '2026-11-23', selesai: '2026-11-23' });
  assert.deepEqual(pppk.errors, []);
});
test('layak cuti: kontrak bebas; PNS dari bulan TMT di NIP', () => {
  assert.equal(layakCutiTahunanMulai({ nip: '123', statusPegawai: 'KONTRAK' }).layakMulai, null);
  assert.equal(layakCutiTahunanMulai({ nip: '199310032025041001', statusPegawai: 'PNS' }, NOW).layakMulai, '2026-04-01');
});

// ---------------------------------------------------------------------- lain
test('jenis cuti per status', () => {
  assert.equal(jenisTersedia('PNS').length, 6);
  assert.deepEqual(jenisTersedia('PPPK'), ['TAHUNAN', 'SAKIT', 'MELAHIRKAN']);
  assert.deepEqual(jenisTersedia('PPNPN'), ['TAHUNAN', 'SAKIT', 'MELAHIRKAN']);
});
test('cuti sebelumnya: terakhir yang SELESAI sebelum tanggal ini, atau "-"', () => {
  const r = [
    { status: 'SELESAI' as const, tanggalPotong: ['2026-07-08', '2026-07-09'] },
    { status: 'SELESAI' as const, tanggalPotong: ['2026-03-02'] },
    { status: 'DITOLAK' as const, tanggalPotong: ['2026-09-01'] },
  ];
  assert.equal(cutiSebelumnyaText(r, '2026-11-09'), '8 - 9 Juli 2026');
  assert.equal(cutiSebelumnyaText([], '2026-11-09'), '-');
});

-- ============================================================================
-- 013 — PERBAIKAN LOGIN: kenali format password LAMA
-- ============================================================================
-- Jalankan SEKALI di Supabase Dashboard > SQL Editor, SETELAH migrasi 010.
-- Aman dijalankan ulang.
--
-- Masalah: aplikasi lama menyimpan password dengan fungsi "sha256" buatan sendiri
-- yang hasilnya BERBEDA dari SHA-256 standar. Migrasi 010 mengecek dengan SHA-256
-- standar, sehingga password yang benar pun ditolak.
--
-- Perbaikan: server diajari rumus lama itu (hasilnya sama persis dengan aplikasi
-- lama). Saat seseorang berhasil login, password-nya otomatis dipindahkan ke
-- Supabase Auth (bcrypt) dan kode lama dihapus — sama seperti rencana di 010.
-- Juga membuka kunci akun yang terkunci karena percobaan login gagal tadi.
-- ============================================================================

begin;

-- Tiruan persis fungsi sha256() aplikasi lama (src/lib/storage.ts versi lama).
-- Perbedaannya dengan SHA-256 standar: pesan tidak diberi padding nol, sehingga
-- kata (word) yang kosong bernilai "undefined" di JavaScript dan beberapa
-- perhitungan menjadi 0. Perilaku itu ditiru di sini dengan nilai NULL.
create or replace function public.siap__hash_lama(p_teks text) returns text
language plpgsql immutable set search_path = public as $$
declare
  m constant bigint := 4294967295;
  k constant bigint[] := array[
    1116352408, 1899447441, 3049323471, 3921009573, 961987163, 1508970993, 2453635748, 2870763221,
    3624381080, 310598401, 607225278, 1426881987, 1925078388, 2162078206, 2614888103, 3248222580,
    3835390401, 4022224774, 264347078, 604807628, 770255983, 1249150122, 1555081692, 1996064986,
    2554220882, 2821834349, 2952996808, 3210313671, 3336571891, 3584528711, 113926993, 338241895,
    666307205, 773529912, 1294757372, 1396182291, 1695183700, 1986661051, 2177026350, 2456956037,
    2730485921, 2820302411, 3259730800, 3345764771, 3516065817, 3600352804, 4094571909, 275423344,
    430227734, 506948616, 659060556, 883997877, 958139571, 1322822218, 1537002063, 1747873779,
    1955562222, 2024104815, 2227730452, 2361852424, 2428436474, 2756734187, 3204031479, 3329325298]::bigint[];
  h bigint[] := array[1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]::bigint[];
  n int := char_length(coalesce(p_teks, ''));
  words bigint[] := '{}';  -- indeks 0-based disimpan di posisi +1; NULL = "undefined"
  jml int;                 -- panjang array words (seperti words.length di JS)
  idx int; c bigint; sh int;
  w bigint[]; old bigint[];
  i int; j int;
  w15 bigint; w2 bigint; s0 bigint; s1 bigint; t1 bigint; t2 bigint; a bigint; e bigint; ch bigint; mj bigint;
  hasil text := '';
begin
  jml := 0;
  -- karakter ke dalam word (big-endian), meniru: words[i >> 2] |= code << ((3 - i % 4) * 8)
  for i in 0 .. n - 1 loop
    idx := i >> 2;
    c := ascii(substr(p_teks, i + 1, 1));
    sh := (3 - (i % 4)) * 8;
    if idx + 1 > jml then jml := idx + 1; end if;
    words[idx + 1] := (coalesce(words[idx + 1], 0) | ((c << sh) & m)) & m;
  end loop;
  -- bit 1 penutup
  idx := n >> 2;
  if idx + 1 > jml then jml := idx + 1; end if;
  words[idx + 1] := (coalesce(words[idx + 1], 0) | ((128::bigint << ((3 - (n % 4)) * 8)) & m)) & m;
  -- panjang pesan (bit) di posisi word terakhir blok
  idx := (((n + 8) >> 6) << 4) + 15;
  if idx + 1 > jml then jml := idx + 1; end if;
  words[idx + 1] := (n::bigint * 8) & m;

  i := 0;
  while i < jml loop
    w := array_fill(null::bigint, array[64]);
    for j in 0 .. 15 loop
      if i + j < jml then w[j + 1] := words[i + j + 1]; end if;
    end loop;
    old := h;
    for j in 0 .. 63 loop
      if j >= 16 then
        w15 := coalesce(w[j - 15 + 1], 0); w2 := coalesce(w[j - 2 + 1], 0);
        s0 := (((w15 >> 7) | (w15 << 25)) # ((w15 >> 18) | (w15 << 14)) # (w15 >> 3)) & m;
        s1 := (((w2 >> 17) | (w2 << 15)) # ((w2 >> 19) | (w2 << 13)) # (w2 >> 10)) & m;
        if w[j - 16 + 1] is null or w[j - 7 + 1] is null then
          w[j + 1] := 0;   -- di JS: undefined + angka = NaN, lalu NaN | 0 = 0
        else
          w[j + 1] := (w[j - 16 + 1] + s0 + w[j - 7 + 1] + s1) & m;
        end if;
      end if;
      a := h[1]; e := h[5];
      ch := ((e & h[6]) # ((~e & m) & h[7])) & m;
      t1 := (h[8] + ((((e >> 6) | (e << 26)) # ((e >> 11) | (e << 21)) # ((e >> 25) | (e << 7))) & m)
             + ch + k[j + 1] + coalesce(w[j + 1], 0)) & m;
      mj := ((a & h[2]) # (a & h[3]) # (h[2] & h[3])) & m;
      t2 := (((((a >> 2) | (a << 30)) # ((a >> 13) | (a << 19)) # ((a >> 22) | (a << 10))) & m) + mj) & m;
      h := array[(t1 + t2) & m, h[1], h[2], h[3], (h[4] + t1) & m, h[5], h[6], h[7]];
    end loop;
    for j in 1 .. 8 loop
      h[j] := (h[j] + old[j]) & m;
    end loop;
    i := i + 16;
  end loop;

  for j in 1 .. 8 loop
    hasil := hasil || lpad(to_hex(h[j]), 8, '0');
  end loop;
  return hasil;
end $$;
revoke all on function public.siap__hash_lama(text) from public, anon, authenticated;

-- Cek password: Supabase Auth (bila sudah pindah) -> rumus lama -> SHA-256 standar -> teks polos (sangat lama)
create or replace function public.siap__cocok_password(p_akun_id text, p_password text) returns boolean
language plpgsql stable security definer set search_path = public, extensions, auth as $$
declare
  v_uid uuid; v_hash_lama text; v_enc text;
begin
  select auth_user_id, password_hash into v_uid, v_hash_lama from users_account where id = p_akun_id;
  if v_uid is not null then
    select encrypted_password into v_enc from auth.users where id = v_uid;
    if v_enc is not null and v_enc <> '' then
      return v_enc = extensions.crypt(p_password, v_enc);
    end if;
  end if;
  if v_hash_lama is not null and v_hash_lama <> '' and coalesce(p_password, '') <> '' then
    return lower(v_hash_lama) = public.siap__hash_lama(p_password)
        or lower(v_hash_lama) = encode(extensions.digest(p_password, 'sha256'), 'hex')
        or v_hash_lama = p_password;
  end if;
  return false;
end $$;
revoke all on function public.siap__cocok_password(text, text) from public, anon, authenticated;

-- Buka kunci akun yang terkunci karena percobaan login tadi
update users_account set gagal_login = 0, kunci_sampai = null
 where coalesce(gagal_login, 0) <> 0 or kunci_sampai is not null;

commit;

-- LAPORAN
select
  public.siap__hash_lama('01011990') = 'e38141deaf4df48fe2939e694f7811a26ba27028f69cdfecd197e1576020dfee' as rumus_lama_cocok,
  (select count(*) from users_account where password_hash is not null) as akun_masih_format_lama,
  (select count(*) from users_account where auth_user_id is not null) as akun_sudah_pindah,
  (select count(*) from users_account where kunci_sampai is not null) as akun_terkunci;

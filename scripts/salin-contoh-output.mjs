// Menyalin folder contoh-output/ ke dist/simulasi/contoh-output/ (link "contoh output" di SIAP Simulasi)
import { cpSync, existsSync } from 'fs';
if (existsSync('contoh-output')) {
  cpSync('contoh-output', 'dist/simulasi/contoh-output', { recursive: true });
  console.log('contoh-output disalin ke dist/simulasi/contoh-output');
}

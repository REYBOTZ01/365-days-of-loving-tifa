// ISI DI SINI. Teks dalam [KURUNG] adalah placeholder.
export default {
  opener: '[PEMBUKA SURAT DARI REY]',
  photos: Array.from({ length: 8 }, (_, i) => ({ title: `[JUDUL FOTO ${i + 1}]`, story: `[CERITA FOTO ${i + 1}]` })),
  photoSecret: '[PESAN RAHASIA DI BALIK FOTO 3]',
  lines: Array.from({ length: 8 }, (_, i) => `[BARIS SURAT ${i + 1}]`),
  peak: '[PESAN PUNCAK DARI REY]',
  last: '[PESAN TERAKHIR DARI REY]',
  starSecret: '[PESAN RAHASIA BINTANG]'
}

/* =====================================================================
   KONFIGURASI (ubah di sini: peta dasar, kategori, file data)
   ===================================================================== */
const CONFIG = {
  // Peta dasar. Tambah/ubah/hapus sesuai kebutuhan; yang pertama jadi default.
  // Contoh penyedia berkunci (mis. MapTiler): tambahkan satu baris baru dengan url berisi key Anda.
  BASEMAPS: [
    {nama:"Satelit", url:"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attr:"Tiles &copy; Esri"},
    {nama:"Peta jalan", url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png", attr:"&copy; OpenStreetMap contributors"}
  ],
  // File opsional; bila ada, otomatis dipakai menggantikan perkiraan
  FILE_BATAS_DESA: "data/batas-desa.geojson",
  FILE_DUSUN:      "data/dusun.geojson",      // properti: name, color
  FILE_FASILITAS:  "data/fasilitas.geojson",  // titik fasilitas (lihat data/PETUNJUK.txt)
  OVERPASS: ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]
};

const KAT = {
  pemerintahan:{n:"Pemerintahan",  c:"#8b2e2e", svg:"M3 21h18v-2H3v2zM5 10v7h2v-7H5zm6 0v7h2v-7h-2zm6 0v7h2v-7h-2zM12 2 2 8v2h20V8L12 2z"},
  pendidikan:  {n:"Pendidikan",    c:"#1f5f99", svg:"M5 13.2v4L12 21l7-3.8v-4L12 17l-7-3.8zM12 3 1 9l11 6 9-4.9V17h2V9L12 3z"},
  kesehatan:   {n:"Kesehatan",     c:"#a8324e", svg:"M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-1 11h-4v4h-4v-4H6v-4h4V6h4v4h4v4z"},
  ibadah:      {n:"Tempat Ibadah", c:"#16775f", svg:"M12 2c-1.5 2-4 3-4 6h8c0-3-2.5-4-4-6zM5 10h14v11h-4v-5a3 3 0 0 0-6 0v5H5V10z"},
  umum:        {n:"Fasilitas Umum",c:"#a8691a", svg:"M12 2 6 10h3l-4 6h5v6h4v-6h5l-4-6h3L12 2z"}
};
const icoSVG = k => `<svg viewBox="0 0 24 24"><path d="${KAT[k].svg}"/></svg>`;

/* Titik pusat dusun (PERKIRAAN, dibaca dari foto papan peta, dalam piksel foto) */
const DUSUN_SEED = [
  {name:"Karang Anom",color:"#3b82c4",px:[650,780]},  {name:"Tanjung Baru",color:"#7cb342",px:[640,950]},
  {name:"Tanjung Raya",color:"#c6d63a",px:[720,1150]},{name:"Dusun IV B",color:"#8e6bbf",px:[880,760]},
  {name:"Dusun III B",color:"#e07a9a",px:[1090,780]}, {name:"Dusun I B",color:"#e0a030",px:[1050,1000]},
  {name:"Dusun II B",color:"#4fb3a9",px:[1170,900]},  {name:"Warung Gunung",color:"#3aa0a0",px:[1350,800]},
  {name:"Mekar Sari",color:"#6c7ae0",px:[1000,1150]}, {name:"Pal Enam",color:"#b5553e",px:[850,1230]}
];
/* Garis luar desa (PERKIRAAN) */
const BATAS_PX = [[575,680],[790,690],[950,720],[1070,668],[1200,685],[1215,745],[1400,740],[1500,735],
 [1520,790],[1500,840],[1470,880],[1330,860],[1200,850],[1140,940],[1120,1040],[1090,1100],[1000,1190],
 [930,1260],[880,1300],[830,1290],[770,1220],[700,1170],[650,1080],[610,990],[600,880],[580,780],[575,680]];

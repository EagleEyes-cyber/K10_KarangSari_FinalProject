/* =====================================================================
   2. UTIL
   ===================================================================== */
const $ = s => document.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const tryJSON = async u => { try{ const r=await fetch(u); return r.ok? await r.json():null }catch{ return null } };
const safeUrl = u => /^https?:\/\//i.test(u) ? u : (u? "https://"+u : "");
/* Piksel foto -> UTM 48S (kalibrasi kasar dari tick papan peta) -> [lng,lat] */
function px2ll([x,y]){
  const E=530000+(x-495)*3.2, N=9412000-(y-690)*3.2258;
  return [105+(E-500000)/110840,(N-10000000)/110600];
}

/* =====================================================================
   3. KLASIFIKASI TAG OSM
   ===================================================================== */
function kategoriOSM(t){
  const a=t.amenity,l=t.leisure;
  if(a==="townhall"||a==="police"||t.office==="government") return "pemerintahan";
  if(["school","kindergarten","library"].includes(a)) return "pendidikan";
  if(["clinic","doctors","hospital","pharmacy"].includes(a)||t.healthcare) return "kesehatan";
  if(a==="place_of_worship") return "ibadah";
  if(["marketplace","community_centre"].includes(a)||["pitch","park","playground"].includes(l)) return "umum";
  return null;
}
function jenisOSM(t){
  const n=(t.name||"");
  switch(t.amenity){
    case "school":
      if(t["isced:level"]==="1"||/\b(SDN?|SDS|MI)\b/i.test(n)) return "Sekolah Dasar / MI";
      if(t["isced:level"]==="2"||/\b(SMPN?|MTs)\b/i.test(n)) return "SMP / MTs";
      if(/\b(SMAN?|SMK|MA)\b/i.test(n)) return "SMA / SMK / MA";
      return "Sekolah";
    case "kindergarten": return "TK / PAUD";
    case "library": return "Perpustakaan";
    case "clinic": return "Klinik / Puskesmas pembantu";
    case "doctors": return "Praktik dokter";
    case "hospital": return "Rumah sakit";
    case "pharmacy": return "Apotek";
    case "marketplace": return "Pasar";
    case "community_centre": return "Balai warga";
    case "townhall": return "Kantor desa / balai desa";
    case "police": return "Kantor / pos polisi";
    case "place_of_worship": {
      const r=t.religion;
      if(r==="muslim") return /musala|mushola|surau/i.test(n)?"Musala":"Masjid";
      return ({christian:"Gereja",hindu:"Pura",buddhist:"Vihara"})[r]||"Tempat ibadah";
    }
  }
  if(t.leisure==="pitch") return "Lapangan"+(t.sport?" ("+t.sport+")":"");
  if(t.leisure==="park") return "Taman";
  if(t.leisure==="playground") return "Taman bermain";
  if(t.office==="government") return "Kantor pemerintahan";
  if(t.healthcare) return "Fasilitas kesehatan ("+t.healthcare+")";
  return "";
}
const aksesOSM = w => ({yes:"Ramah kursi roda",limited:"Akses kursi roda terbatas",no:"Tidak ramah kursi roda"})[w]||"";

/* =====================================================================
   4. PETA (Leaflet)
   ===================================================================== */
const map = L.map("map",{zoomControl:true});
const base = {};
CONFIG.BASEMAPS.forEach((b,i)=>{
  const l=L.tileLayer(b.url,{maxZoom:19,attribution:b.attr});
  base[b.nama]=l; if(i===0) l.addTo(map);
});
L.control.layers(base,null,{collapsed:true}).addTo(map);
L.control.scale({imperial:false}).addTo(map);

const dusunGroup = L.layerGroup().addTo(map);
const katGroup = {}; Object.keys(KAT).forEach(k=>katGroup[k]=L.layerGroup().addTo(map));
let desaGeo, dusunGeo, items=[], dusunEstimasi=false;
const katVisible = Object.fromEntries(Object.keys(KAT).map(k=>[k,true]));

/* ---- Batas desa & dusun ---- */
async function muatBatas(){
  let desa=await tryJSON(CONFIG.FILE_BATAS_DESA);
  desa = desa ? (desa.type==="FeatureCollection"?desa.features[0]:desa) : turf.polygon([BATAS_PX.map(px2ll)]);
  desaGeo=desa;

  let dusun=await tryJSON(CONFIG.FILE_DUSUN);
  if(!dusun){
    dusunEstimasi=true;
    const seeds=DUSUN_SEED.map(d=>turf.point(px2ll(d.px),{name:d.name,color:d.color}));
    const vor=turf.voronoi(turf.featureCollection(seeds),{bbox:turf.bbox(desa)});
    const feats=[];
    vor.features.forEach(c=>{
      if(!c) return;
      const sd=seeds.find(s=>turf.booleanPointInPolygon(s,c)), cl=turf.intersect(c,desa);
      if(sd&&cl){cl.properties={...sd.properties};feats.push(cl)}
    });
    dusun=turf.featureCollection(feats);
  }
  dusunGeo=dusun;

  L.geoJSON(desa,{style:{color:"#ffd23f",weight:3,fill:false},interactive:false}).addTo(map);
  L.geoJSON(dusun,{
    style:f=>({color:"#fff",weight:1.5,dashArray:"5 4",fillColor:f.properties.color||"#888",fillOpacity:.3}),
    onEachFeature:(f,lyr)=>{
      lyr.bindTooltip(esc(f.properties.name),{permanent:true,direction:"center",className:"dl"});
      lyr.on("mouseover",()=>lyr.setStyle({fillOpacity:.5}));
      lyr.on("mouseout",()=>lyr.setStyle({fillOpacity:.3}));
      lyr.on("click",()=>tampilDusun(f.properties.name));
    }
  }).addTo(dusunGroup);

  map.fitBounds(L.geoJSON(desa).getBounds(),{padding:[20,20]});
  $("#legend").innerHTML=dusun.features.map(f=>
    `<button class="row" data-d="${esc(f.properties.name)}"><span class="sw" style="background:${esc(f.properties.color||"#888")}"></span>${esc(f.properties.name)}</button>`).join("");
}

/* ---- Fasilitas ---- */
function tambah(p,lat,lng){
  const k=KAT[p.kat];
  const icon=L.divIcon({className:"",iconSize:[30,30],iconAnchor:[15,15],
    html:`<div class="pin${p.est?" est":""}" style="background:${k.c}">${icoSVG(p.kat)}</div>`});
  const m=L.marker([lat,lng],{icon,title:p.name,keyboard:true}).addTo(katGroup[p.kat]);
  const it={marker:m,p,kat:p.kat,lat,lng};
  m.on("click",()=>tampilDetail(it));
  items.push(it);
}
async function ambilOSM(bbox){
  const [w,s,e,n]=bbox,b=`${s},${w},${n},${e}`;
  const q=`[out:json][timeout:25];(
   nwr["amenity"~"^(school|kindergarten|library|clinic|doctors|hospital|pharmacy|place_of_worship|marketplace|townhall|community_centre|police)$"](${b});
   nwr["office"="government"](${b});nwr["healthcare"](${b});
   nwr["leisure"~"^(pitch|park|playground)$"](${b}););out center meta;`;
  for(const u of CONFIG.OVERPASS){
    try{const r=await fetch(u,{method:"POST",body:"data="+encodeURIComponent(q)});if(r.ok)return(await r.json()).elements}catch{}
  }
  return [];
}
const dusunDari=(lng,lat)=>dusunGeo.features.find(f=>turf.booleanPointInPolygon(turf.point([lng,lat]),f))?.properties.name;

async function muatFasilitas(){
  let nFile=0, nOSM=0;
  // a) data desa (data/fasilitas.geojson)
  const lokal = await tryJSON(CONFIG.FILE_FASILITAS);
  (lokal?.features||[]).forEach(f=>{
    if(!f.geometry || f.geometry.type!=="Point") return;
    const [g,l]=f.geometry.coordinates, p=f.properties||{};
    if(!KAT[p.kat]) return;
    tambah({...p,dusun:p.dusun||dusunDari(g,l),src:p.src||"Data desa"},l,g); nFile++;
  });
  const dariFile = items.slice();
  // b) OpenStreetMap, dilewati bila sudah ada data desa sejenis dalam radius 30 m
  (await ambilOSM(turf.bbox(desaGeo))).forEach(el=>{
    const t=el.tags||{}, kat=kategoriOSM(t); if(!kat) return;
    const lat=el.lat??el.center?.lat, lng=el.lon??el.center?.lon; if(lat==null) return;
    if(!turf.booleanPointInPolygon(turf.point([lng,lat]),desaGeo)) return;
    if(dariFile.some(i=>i.kat===kat && turf.distance([lng,lat],[i.lng,i.lat],{units:"meters"})<30)) return;
    const alamat=[t["addr:street"],t["addr:housenumber"],t["addr:village"]||t["addr:suburb"],t["addr:subdistrict"]].filter(Boolean).join(", ");
    tambah({name:t.name||(jenisOSM(t)||KAT[kat].n)+" (tanpa nama)",kat,jenis:jenisOSM(t),dusun:dusunDari(lng,lat),
      alamat,jam:t.opening_hours,telp:t.phone||t["contact:phone"]||t["contact:mobile"],email:t.email||t["contact:email"],
      web:t.website||t["contact:website"],pengelola:t.operator,kapasitas:t.capacity,akses:aksesOSM(t.wheelchair),
      desc:t.description||t.note,src:"OpenStreetMap",osmUrl:`https://www.openstreetmap.org/${el.type}/${el.id}`,
      diperbarui:el.timestamp},lat,lng);
    nOSM++;
  });
  $("#status").textContent=`${nFile} fasilitas dari data desa, ${nOSM} dari OpenStreetMap.`+(dusunEstimasi?" Batas dusun masih perkiraan.":"");
}

/* =====================================================================
   5. PANEL INFORMASI
   ===================================================================== */
const na='<span class="na">Belum terdata</span>';
const val=v=>v?esc(v):na;
function tampilDetail(it){
  const p=it.p,k=KAT[p.kat];
  const koor=`${it.lat.toFixed(6)}, ${it.lng.toFixed(6)}`;
  const tgl=p.diperbarui?new Date(p.diperbarui).toLocaleDateString("id-ID",{day:"numeric",month:"long",year:"numeric"}):"";
  const web=p.web?`<a href="${esc(safeUrl(p.web))}" target="_blank" rel="noopener">${esc(p.web)}</a>`:na;
  const telp=p.telp?`<a href="tel:${esc(p.telp.replace(/[^\d+]/g,""))}">${esc(p.telp)}</a>`:na;
  const email=p.email?`<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>`:na;
  $("#vDetail").innerHTML=`
    <button class="back" id="bk">&larr; Kembali ke daftar</button>
    <div style="display:flex;gap:10px;align-items:center">
      <span class="ico" style="background:${k.c};width:36px;height:36px">${icoSVG(p.kat)}</span>
      <div><h2>${esc(p.name)}</h2><div class="kind">${k.n}${p.jenis?" &middot; "+esc(p.jenis):""}</div></div>
    </div>
    ${p.est?'<div class="warn">Lokasi di peta ini masih perkiraan dan belum diverifikasi.</div>':""}
    ${p.foto?`<img class="foto" src="${esc(safeUrl(p.foto))}" alt="Foto ${esc(p.name)}">`:""}
    ${p.desc?`<p style="margin:6px 0">${esc(p.desc)}</p>`:""}
    <table class="info">
      <tr><th>Dusun</th><td>${val(p.dusun)}</td></tr>
      <tr><th>Alamat</th><td>${val(p.alamat)}</td></tr>
      <tr><th>Jam operasional</th><td>${val(p.jam)}</td></tr>
      <tr><th>Telepon</th><td>${telp}</td></tr>
      <tr><th>Email</th><td>${email}</td></tr>
      <tr><th>Situs web</th><td>${web}</td></tr>
      <tr><th>Pengelola</th><td>${val(p.pengelola)}</td></tr>
      <tr><th>Kapasitas</th><td>${val(p.kapasitas)}</td></tr>
      <tr><th>Aksesibilitas</th><td>${val(p.akses)}</td></tr>
      <tr><th>Koordinat</th><td>${koor}</td></tr>
    </table>
    ${p.layanan&&p.layanan.length?`<h3>Layanan</h3><ul class="plain">${p.layanan.map(l=>`<li>${esc(l)}</li>`).join("")}</ul>`:""}
    <div class="btns">
      <a class="btn pri" target="_blank" rel="noopener" href="https://www.openstreetmap.org/directions?to=${it.lat}%2C${it.lng}">Petunjuk arah</a>
      <a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${it.lat},${it.lng}">Buka di Google Maps</a>
      ${p.osmUrl?`<a class="btn" target="_blank" rel="noopener" href="${esc(p.osmUrl)}">Lihat / koreksi di OSM</a>`:""}
    </div>
    <div class="src">Sumber data: ${esc(p.src||"-")}${tgl?" &middot; terakhir diperbarui "+tgl:""}</div>`;
  $("#bk").onclick=kembali;
  tampil("detail");
  map.setView([it.lat,it.lng],Math.max(map.getZoom(),17));
}
function tampilDusun(nama){
  const f=dusunGeo.features.find(x=>x.properties.name===nama);if(!f)return;
  const isi=items.filter(i=>turf.booleanPointInPolygon(turf.point([i.lng,i.lat]),f));
  const grup=Object.keys(KAT).map(k=>{
    const g=isi.filter(i=>i.kat===k);if(!g.length)return"";
    return `<h3>${KAT[k].n} (${g.length})</h3>`+g.map(i=>`<button class="row" data-i="${items.indexOf(i)}"><span class="ico" style="background:${KAT[k].c}">${icoSVG(k)}</span><span>${esc(i.p.name)}<small>${esc(i.p.jenis||"")}</small></span></button>`).join("");
  }).join("");
  $("#vDetail").innerHTML=`<button class="back" id="bk">&larr; Kembali ke daftar</button>
    <h2>${esc(nama)}</h2><div class="kind">Dusun &middot; Desa Karang Sari${dusunEstimasi?" (batas perkiraan)":""}</div>
    <p style="margin:6px 0">Jumlah fasilitas umum terdata: <b>${isi.length}</b></p>${grup||'<p class="na">Belum ada fasilitas terdata di dusun ini.</p>'}`;
  $("#bk").onclick=kembali;tampil("detail");
}
function tampil(v){$("#vList").hidden=v!=="list";$("#vDetail").hidden=v!=="detail";$("aside").scrollTop=0}
const kembali=()=>tampil("list");

/* ---- Daftar, filter, pencarian ---- */
function daftar(){
  const q=$("#q").value.toLowerCase();
  $("#list").innerHTML=items.map((it,i)=>({it,i})).filter(({it})=>katVisible[it.kat]&&(it.p.name+" "+(it.p.jenis||"")).toLowerCase().includes(q))
   .map(({it,i})=>`<button class="row" data-i="${i}"><span class="ico" style="background:${KAT[it.kat].c}">${icoSVG(it.kat)}</span><span>${esc(it.p.name)}<small>${esc(it.p.jenis||KAT[it.kat].n)}</small></span></button>`).join("")
   ||'<div class="row na">Tidak ditemukan</div>';
}
function bangunUI(){
  $("#cats").innerHTML=Object.entries(KAT).map(([k,v])=>
    `<label class="chk"><input type="checkbox" checked data-k="${k}"><span class="ico" style="background:${v.c};width:20px;height:20px">${icoSVG(k)}</span>${v.n}</label>`).join("");
  $("#cats").onchange=e=>{
    const k=e.target.dataset.k;katVisible[k]=e.target.checked;
    e.target.checked?katGroup[k].addTo(map):map.removeLayer(katGroup[k]);daftar();
  };
  $("#tgD").onchange=e=>e.target.checked?dusunGroup.addTo(map):map.removeLayer(dusunGroup);
  $("#q").oninput=daftar;
  const klik=e=>{const b=e.target.closest(".row");if(!b)return;
    if(b.dataset.i!=null)tampilDetail(items[+b.dataset.i]);
    else if(b.dataset.d)tampilDusun(b.dataset.d)};
  $("#list").onclick=klik;$("#legend").onclick=klik;$("#vDetail").addEventListener("click",klik);
  daftar();
}

/* =====================================================================
   6. JALANKAN
   ===================================================================== */
(async()=>{ await muatBatas(); await muatFasilitas(); bangunUI(); })();

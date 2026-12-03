// Escribe y lee archivos .xlsx, que por dentro son un zip con páginas XML. Solo hace lo que la app necesita.
import { texto } from './util.js';

const DIA = 24 * 3600 * 1000;
const INICIO = Date.UTC(1899, 11, 30); // Excel guarda las fechas como días desde aquí
export const aFechaExcel = (f) => Math.round((Date.UTC(f.getFullYear(), f.getMonth(), f.getDate()) - INICIO) / DIA);
export const deFechaExcel = (n) => new Date(INICIO + Math.floor(n) * DIA).toISOString().slice(0, 10);

// ---------- Escribir ----------

const TABLA = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let i = 0; i < 8; i += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(bytes) {
  let c = -1;
  for (const b of bytes) c = TABLA[(c ^ b) & 255] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

// Cada campo es [cuántos bytes ocupa, valor].
function campos(...lista) {
  const d = new DataView(new ArrayBuffer(lista.reduce((n, [bytes]) => n + bytes, 0)));
  let i = 0;
  for (const [bytes, valor] of lista) {
    if (bytes === 2) d.setUint16(i, valor, true);
    else d.setUint32(i, valor, true);
    i += bytes;
  }
  return new Uint8Array(d.buffer);
}

function comprimir(archivos) {
  const partes = [];
  const indice = [];
  let donde = 0;
  for (const [ruta, contenido] of Object.entries(archivos)) {
    const nombre = new TextEncoder().encode(ruta);
    const bytes = new TextEncoder().encode(contenido);
    // versión, textos en UTF-8, sin comprimir, hora, fecha, control, tamaños y largo del nombre
    const comun = [[2, 20], [2, 0x800], [2, 0], [2, 0], [2, 33], [4, crc32(bytes)], [4, bytes.length], [4, bytes.length], [2, nombre.length], [2, 0]];
    partes.push(campos([4, 0x04034b50], ...comun), nombre, bytes);
    indice.push(campos([4, 0x02014b50], [2, 20], ...comun, [2, 0], [2, 0], [2, 0], [4, 0], [4, donde]), nombre);
    donde += 30 + nombre.length + bytes.length;
  }
  const largo = indice.reduce((n, b) => n + b.length, 0);
  const n = indice.length / 2;
  return new Blob([...partes, ...indice, campos([4, 0x06054b50], [2, 0], [2, 0], [2, n], [2, n], [4, largo], [4, donde], [2, 0])],
    { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

const CABECERA = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const HOJA = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PAQUETE = 'http://schemas.openxmlformats.org/package/2006';
const limpio = (t) => texto(t).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '');
const ESTILOS = { numero: 0, titulo: 1, texto: 2, fecha: 3 };
const letra = (i) => String.fromCharCode(65 + i);

function celda(valor, columna, fila, estilo) {
  if (valor === '' || valor === null || valor === undefined) return '';
  const donde = `r="${letra(columna)}${fila}" s="${ESTILOS[estilo]}"`;
  if (valor instanceof Date) return `<c ${donde}><v>${aFechaExcel(valor)}</v></c>`;
  if (typeof valor === 'number') return `<c ${donde}><v>${valor}</v></c>`;
  return `<c ${donde} t="inlineStr"><is><t xml:space="preserve">${limpio(valor)}</t></is></c>`;
}

// El estilo va en la columna completa, así las filas que se agreguen después también son texto
// y Excel no convierte «10-12» o «6.5» en una fecha.
const hojaXml = ({ columnas, filas, listas = {} }) => `${CABECERA}<worksheet xmlns="${HOJA}">
  <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
  <cols>${columnas.map(([, ancho, estilo = 'numero'], i) => `<col min="${i + 1}" max="${i + 1}" width="${ancho}" style="${ESTILOS[estilo]}" customWidth="1"/>`).join('')}</cols>
  <sheetData><row r="1">${columnas.map(([titulo], i) => celda(titulo, i, 1, 'titulo')).join('')}</row>${filas.map((fila, f) =>
    `<row r="${f + 2}">${fila.map((valor, i) => celda(valor, i, f + 2, columnas[i][2] ?? 'numero')).join('')}</row>`).join('')}</sheetData>
  ${Object.keys(listas).length ? `<dataValidations count="${Object.keys(listas).length}">${Object.entries(listas).map(([titulo, formula]) => {
    const c = letra(columnas.findIndex(([t]) => t === titulo));
    return `<dataValidation type="list" allowBlank="1" sqref="${c}2:${c}5000"><formula1>${limpio(formula)}</formula1></dataValidation>`;
  }).join('')}</dataValidations>` : ''}
  <ignoredErrors><ignoredError sqref="A1:${letra(columnas.length - 1)}5000" numberStoredAsText="1"/></ignoredErrors>
</worksheet>`;

// hojas: [{ nombre, columnas: [[título, ancho, estilo]], filas, listas: { título: opciones } }]
export function escribirXlsx(hojas) {
  const tipo = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  return comprimir({
    '[Content_Types].xml': `${CABECERA}<Types xmlns="${PAQUETE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${tipo}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${tipo}.styles+xml"/>${hojas.map((_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${tipo}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${CABECERA}<Relationships xmlns="${PAQUETE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${CABECERA}<workbook xmlns="${HOJA}" xmlns:r="${REL}"><sheets>${hojas.map((h, i) =>
      `<sheet name="${limpio(h.nombre)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`,
    'xl/_rels/workbook.xml.rels': `${CABECERA}<Relationships xmlns="${PAQUETE}/relationships">${hojas.map((_, i) =>
      `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${hojas.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': `${CABECERA}<styleSheet xmlns="${HOJA}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF0AE62"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/><xf numFmtId="49" applyNumberFormat="1"/><xf numFmtId="14" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`,
    ...Object.fromEntries(hojas.map((h, i) => [`xl/worksheets/sheet${i + 1}.xml`, hojaXml(h)])),
  });
}

// ---------- Leer ----------

async function descomprimir(archivo) {
  const b = new DataView(await archivo.arrayBuffer());
  let fin = b.byteLength - 22;
  while (fin >= 0 && b.getUint32(fin, true) !== 0x06054b50) fin -= 1;
  if (fin < 0) throw new Error('Ese archivo no es un Excel. Guárdalo como .xlsx y vuelve a subirlo.');
  const rutas = new Map();
  let i = b.getUint32(fin + 16, true);
  for (let n = b.getUint16(fin + 10, true); n; n -= 1) {
    const largo = b.getUint16(i + 28, true);
    rutas.set(new TextDecoder().decode(new Uint8Array(b.buffer, i + 46, largo)),
      { comprimido: b.getUint16(i + 10, true), bytes: b.getUint32(i + 20, true), donde: b.getUint32(i + 42, true) });
    i += 46 + largo + b.getUint16(i + 30, true) + b.getUint16(i + 32, true);
  }
  return async (ruta) => {
    const e = rutas.get(ruta);
    if (!e) return null;
    const inicio = e.donde + 30 + b.getUint16(e.donde + 26, true) + b.getUint16(e.donde + 28, true);
    const flujo = new Blob([new Uint8Array(b.buffer, inicio, e.bytes)]).stream();
    const xml = await new Response(e.comprimido ? flujo.pipeThrough(new DecompressionStream('deflate-raw')) : flujo).text();
    return new DOMParser().parseFromString(xml, 'text/xml');
  };
}

const todos = (nodo, etiqueta) => (nodo ? [...nodo.getElementsByTagNameNS('*', etiqueta)] : []);
const contenido = (nodo) => todos(nodo, 't').filter((t) => t.parentNode.localName !== 'rPh').map((t) => t.textContent).join('');
const columnaDe = (ref) => [...ref.replace(/\d/g, '')].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1;

// Devuelve las filas de una hoja, cada una con su número y sus celdas, o null si la hoja no existe.
export async function leerXlsx(archivo, nombre) {
  const abrir = await descomprimir(archivo);
  const hoja = todos(await abrir('xl/workbook.xml'), 'sheet').find((h) => h.getAttribute('name') === nombre);
  if (!hoja) return null;
  const id = [...hoja.attributes].find((a) => a.localName === 'id').value;
  const destino = todos(await abrir('xl/_rels/workbook.xml.rels'), 'Relationship').find((r) => r.getAttribute('Id') === id).getAttribute('Target');
  const comunes = todos(await abrir('xl/sharedStrings.xml'), 'si').map(contenido);
  const pagina = await abrir(destino.startsWith('/') ? destino.slice(1) : `xl/${destino}`);
  return todos(pagina, 'row').map((fila, f) => {
    const celdas = [];
    todos(fila, 'c').forEach((c, n) => {
      const tipo = c.getAttribute('t') ?? 'n';
      const valor = todos(c, 'v')[0]?.textContent ?? '';
      celdas[c.getAttribute('r') ? columnaDe(c.getAttribute('r')) : n] = tipo === 'inlineStr' ? contenido(c)
        : tipo === 's' ? comunes[valor] : tipo === 'n' && valor !== '' ? Number(valor) : valor;
    });
    return { numero: Number(fila.getAttribute('r')) || f + 1, celdas };
  });
}

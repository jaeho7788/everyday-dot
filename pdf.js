import { monthKeys, yearKeys, parts, state, tally } from './stats.js';

const DPI = 300, MM = DPI / 25.4, W = 210, H = 297; // A4
const INK = '#1c1c1c', SUB = '#555', DOT = '#3f3f3f', RED = '#e63323';
const FONT = 'system-ui, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif';

// A4 한 장에 한 해. 한 달은 끝자리 0~9 열 칸으로 놓는다.
export function drawYear(canvas, year, { done, today, start }) {
  canvas.width = Math.round(W * MM);
  canvas.height = Math.round(H * MM);
  const c = canvas.getContext('2d', { willReadFrequently: true });
  c.fillStyle = '#fff';
  c.fillRect(0, 0, canvas.width, canvas.height);
  c.scale(MM, MM);

  const text = (s, x, y, size, { bold = false, color = INK, align = 'left' } = {}) => {
    c.font = `${bold ? 700 : 400} ${size}px ${FONT}`;
    c.fillStyle = color;
    c.textAlign = align;
    c.fillText(s, x, y);
  };
  const disc = (x, y, r, color) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
  };
  const mark = (s, x, y) => {
    if (s === 'on') disc(x, y, 2.3, RED);
    if (s === 'off') disc(x, y, 0.7, DOT);
    if (s === 'open') {
      c.beginPath();
      c.arc(x, y, 2.1, 0, Math.PI * 2);
      c.lineWidth = 0.35;
      c.strokeStyle = DOT;
      c.stroke();
    }
  };

  const sum = tally(done, yearKeys(year), today, start);
  text(`${year}년`, 15, 29, 13, { bold: true });
  text(`${sum.on}일 운동`, 195, 23, 6, { bold: true, align: 'right' });
  text(`지나간 ${sum.past}일의 ${sum.rate}%`, 195, 29, 4, { color: SUB, align: 'right' });

  const cell = 5.4, gap = 9;
  for (let m = 1; m <= 12; m++) {
    const x = 15 + ((m - 1) % 3) * (cell * 10 + gap);
    const y = 48 + Math.floor((m - 1) / 3) * 56;
    const keys = monthKeys(year, m);
    text(`${m}월`, x + 0.4, y, 5, { bold: true });
    text(`${tally(done, keys, today, start).on}일`, x + cell * 10 - 0.4, y, 4, { align: 'right' });
    for (let i = 0; i < 10; i++) text(String(i), x + (i + 0.5) * cell, y + 6.2, 2.6, { color: SUB, align: 'center' });
    for (const k of keys) {
      const d = parts(k)[2];
      mark(state(done, k, today, start), x + ((d % 10) + 0.5) * cell, y + 10.4 + Math.floor(d / 10) * cell);
    }
  }

  mark('on', 17.4, 280);
  text('운동한 날', 21, 281.3, 3.6);
  mark('off', 42, 280);
  text('운동하지 않은 날', 44.5, 281.3, 3.6);
  const [ty, tm, td] = parts(today);
  text(`Everyday dot  ${ty}년 ${tm}월 ${td}일 출력`, 195, 281.3, 3.6, { color: SUB, align: 'right' });
}

async function deflate(bytes) {
  const s = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(s).arrayBuffer());
}

export async function makePdf(years, data) {
  const enc = new TextEncoder();
  const chunks = [], offsets = [];
  let size = 0;
  const put = b => { b = typeof b === 'string' ? enc.encode(b) : b; chunks.push(b); size += b.length; };
  const obj = (n, head, body) => {
    offsets[n] = size;
    put(`${n} 0 obj\n${head}\n`);
    if (body) { put('stream\n'); put(body); put('\nendstream\n'); }
    put('endobj\n');
  };
  const pw = (W * 72 / 25.4).toFixed(2), ph = (H * 72 / 25.4).toFixed(2);
  const kids = years.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

  put('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
  obj(2, `<< /Type /Pages /Kids [${kids}] /Count ${years.length} >>`);
  const canvas = document.createElement('canvas');
  for (const [i, year] of years.entries()) {
    const n = 3 + i * 3;
    drawYear(canvas, year, data);
    const { width, height } = canvas;
    const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const rgb = new Uint8Array(width * height * 3);
    for (let p = 0, q = 0; p < rgba.length; p += 4) {
      rgb[q++] = rgba[p]; rgb[q++] = rgba[p + 1]; rgb[q++] = rgba[p + 2];
    }
    const img = await deflate(rgb);
    const draw = enc.encode(`q ${pw} 0 0 ${ph} 0 0 cm /I Do Q`);
    obj(n, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Contents ${n + 1} 0 R /Resources << /XObject << /I ${n + 2} 0 R >> >> >>`);
    obj(n + 1, `<< /Length ${draw.length} >>`, draw);
    obj(n + 2, `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length ${img.length} >>`, img);
  }
  const xref = size, count = offsets.length;
  put(`xref\n0 ${count}\n0000000000 65535 f \n`);
  for (let n = 1; n < count; n++) put(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  put(`trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

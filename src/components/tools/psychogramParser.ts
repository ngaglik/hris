export interface ParsedBarRegion {
  rowIndex: number;
  score: number;
  startX: number;
  endX: number;
  yTop: number;
  yBottom: number;
}

export interface PsychogramParseResult {
  scores: number[];
  bars: ParsedBarRegion[];
  chartStartX: number;
  chartWidth100: number;
  gridLinesCount: number;
  previewDataUrl: string;
  confidenceNote: string;
}

interface RowRun {
  y: number;
  startX: number;
  endX: number;
}

interface BarBand {
  yTop: number;
  yBottom: number;
  startX: number;
  endX: number;
  height: number;
  yCenter: number;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function isSupportedJpgOrPng(file: File): boolean {
  const type = (file.type || "").toLowerCase();
  const name = file.name.toLowerCase();
  return (
    type === "image/jpeg" ||
    type === "image/jpg" ||
    type === "image/png" ||
    name.endsWith(".jpg") ||
    name.endsWith(".jpeg") ||
    name.endsWith(".png")
  );
}

async function renderFileToCanvas(file: File): Promise<HTMLCanvasElement> {
  if (!isSupportedJpgOrPng(file)) {
    throw new Error("Format file tidak didukung. Hanya menerima gambar JPG atau PNG.");
  }

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = objectUrl;
    });

    canvas.width = img.naturalWidth || img.width;
    canvas.height = img.naturalHeight || img.height;
    ctx.drawImage(img, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Mengekstrak skor 0..100 dari gambar grafik batang Psychogram Potensi Fungsi Psikologik.
 * Mendeteksi batang horizontal hitam serta garis grid vertikal (0, 10, ..., 100)
 * pada area celah antar-batang agar akurat meski resolusi atau kemiringan bervariasi.
 */
export async function parsePsychogramFile(
  file: File,
  expectedCount = 12,
): Promise<PsychogramParseResult> {
  const canvas = await renderFileToCanvas(file);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context tidak tersedia.");

  const w = canvas.width;
  const h = canvas.height;
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  // Hitung luminans tiap piksel (grayscale)
  const lum = new Float32Array(w * h);
  const sampleLums: number[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const v = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
      lum[y * w + x] = v;
      if (x % 4 === 0 && y % 4 === 0) {
        sampleLums.push(v);
      }
    }
  }

  sampleLums.sort((a, b) => a - b);
  const bgLum =
    sampleLums[Math.floor(sampleLums.length * 0.85)] || 250;
  const barThreshold = Math.min(155, bgLum * 0.65);
  const gridThreshold = bgLum - Math.max(18, bgLum * 0.085);

  // 1. Cari segmen horizontal gelap di setiap baris Y
  const minRunWidth = Math.max(15, Math.floor(w * 0.025));
  const minScanX = Math.floor(w * 0.12);
  const rowRuns: RowRun[] = [];

  for (let y = 0; y < h; y++) {
    let bestStart = -1;
    let bestEnd = -1;
    let curStart = -1;
    let lastDark = -1;

    for (let x = minScanX; x < w; x++) {
      const isDark = lum[y * w + x] < barThreshold;
      if (isDark) {
        if (curStart === -1) curStart = x;
        lastDark = x;
      } else if (curStart !== -1 && x - lastDark > 2) {
        if (lastDark - curStart > bestEnd - bestStart) {
          bestStart = curStart;
          bestEnd = lastDark;
        }
        curStart = -1;
      }
    }

    if (curStart !== -1 && lastDark - curStart > bestEnd - bestStart) {
      bestStart = curStart;
      bestEnd = lastDark;
    }

    if (bestEnd - bestStart >= minRunWidth) {
      rowRuns.push({ y, startX: bestStart, endX: bestEnd });
    }
  }

  // 2. Gabungkan baris berurutan menjadi kandidat batang (band)
  const bands: BarBand[] = [];
  let curBand: RowRun[] = [];

  const flushBand = () => {
    if (curBand.length === 0) return;
    const yTop = curBand[0].y;
    const yBottom = curBand[curBand.length - 1].y;
    const height = yBottom - yTop + 1;
    const startX = median(curBand.map((r) => r.startX));
    const endX = median(curBand.map((r) => r.endX));
    bands.push({
      yTop,
      yBottom,
      startX,
      endX,
      height,
      yCenter: (yTop + yBottom) / 2,
    });
    curBand = [];
  };

  for (const run of rowRuns) {
    if (curBand.length === 0) {
      curBand.push(run);
      continue;
    }
    const prev = curBand[curBand.length - 1];
    const closeY = run.y - prev.y <= 2;
    const sameStart = Math.abs(run.startX - prev.startX) <= Math.max(10, w * 0.02);
    const sameEnd = Math.abs(run.endX - prev.endX) <= Math.max(14, w * 0.03);
    if (closeY && sameStart && sameEnd) {
      curBand.push(run);
    } else {
      flushBand();
      curBand.push(run);
    }
  }
  flushBand();

  // 3. Filter kandidat batang (buang garis tipis tepi tabel)
  const minBandHeight = Math.max(3, Math.round(h * 0.008));
  const maxBandHeight = Math.max(28, Math.round(h * 0.08));
  const thickBands = bands.filter(
    (b) =>
      b.height >= minBandHeight &&
      b.height <= maxBandHeight &&
      b.endX - b.startX < w * 0.85,
  );

  if (thickBands.length === 0) {
    throw new Error(
      "Tidak dapat mendeteksi batang grafik pada gambar. Pastikan gambar menampilkan grafik batang psychogram dengan jelas.",
    );
  }

  // Cari klaster startX dominan (sumbu 0 grafik)
  const startTol = Math.max(10, w * 0.018);
  let bestCluster: BarBand[] = [];
  for (const seed of thickBands) {
    const cluster = thickBands.filter(
      (b) => Math.abs(b.startX - seed.startX) <= startTol,
    );
    if (cluster.length > bestCluster.length) {
      bestCluster = cluster;
    }
  }

  // Saring ketebalan agar konsisten
  const medHeight = median(bestCluster.map((b) => b.height));
  let selectedBars = bestCluster
    .filter(
      (b) => b.height >= medHeight * 0.5 && b.height <= medHeight * 1.8,
    )
    .sort((a, b) => a.yCenter - b.yCenter);

  // Jika lebih dari expectedCount, ambil jendela berurutan paling seragam jaraknya
  if (selectedBars.length > expectedCount) {
    let bestSlice = selectedBars.slice(0, expectedCount);
    let bestScore = Number.POSITIVE_INFINITY;
    for (let i = 0; i <= selectedBars.length - expectedCount; i++) {
      const slice = selectedBars.slice(i, i + expectedCount);
      const diffs: number[] = [];
      for (let j = 1; j < slice.length; j++) {
        diffs.push(slice[j].yCenter - slice[j - 1].yCenter);
      }
      const medDiff = median(diffs);
      const variance = diffs.reduce((acc, d) => acc + Math.abs(d - medDiff), 0);
      if (variance < bestScore) {
        bestScore = variance;
        bestSlice = slice;
      }
    }
    selectedBars = bestSlice;
  }

  const chartStartX = median(selectedBars.map((b) => b.startX));

  // 4. Deteksi garis grid vertikal (0, 10, ..., 100) dari baris celah antar-batang
  const yMin = Math.max(0, Math.floor(selectedBars[0].yTop - 8));
  const yMax = Math.min(
    h - 1,
    Math.ceil(selectedBars[selectedBars.length - 1].yBottom + 8),
  );

  const gapYs: number[] = [];
  for (let y = yMin; y <= yMax; y++) {
    const insideBar = selectedBars.some(
      (b) => y >= b.yTop - 2 && y <= b.yBottom + 2,
    );
    if (!insideBar) gapYs.push(y);
  }

  const gridCols: number[] = [];
  const scanGridStart = Math.max(0, Math.floor(chartStartX - 10));
  if (gapYs.length > 0) {
    for (let x = scanGridStart; x < w; x++) {
      let darkCount = 0;
      for (const y of gapYs) {
        if (lum[y * w + x] < gridThreshold) darkCount++;
      }
      if (darkCount > gapYs.length * 0.45) {
        gridCols.push(x);
      }
    }
  }

  // Kelompokkan kolom bersebelahan menjadi titik tengah garis grid
  const gridCenters: number[] = [];
  let gStart = -1;
  let gPrev = -1;
  for (const x of gridCols) {
    if (gStart === -1) {
      gStart = x;
      gPrev = x;
    } else if (x - gPrev <= 3) {
      gPrev = x;
    } else {
      gridCenters.push((gStart + gPrev) / 2);
      gStart = x;
      gPrev = x;
    }
  }
  if (gStart !== -1) gridCenters.push((gStart + gPrev) / 2);

  // Hitung jarak antar garis grid (kelipatan 10)
  const validSpacings: number[] = [];
  for (let i = 1; i < gridCenters.length; i++) {
    const diff = gridCenters[i] - gridCenters[i - 1];
    if (diff >= w * 0.03 && diff <= w * 0.15) {
      validSpacings.push(diff);
    }
  }

  let chartWidth100 = 0;
  let step10 = 0;

  if (validSpacings.length > 0) {
    step10 = median(validSpacings);
    // Gunakan jarak tepat antara garis 0 dan garis 100 jika keduanya terdeteksi
    const x0 =
      gridCenters.find((x) => Math.abs(x - chartStartX) <= 8) ?? chartStartX;
    const x100 = gridCenters.find(
      (x) => Math.abs(x - (x0 + 10 * step10)) <= step10 * 0.25,
    );
    chartWidth100 = x100 ? x100 - x0 : step10 * 10;
  } else {
    // Fallback jika garis grid terlalu tipis
    chartWidth100 = (w - chartStartX) * 0.96;
  }

  // 5. Petakan batang ke 12 baris (termasuk bila ada baris bernilai 0)
  const mappedBars: BarBand[] = [];
  if (selectedBars.length === expectedCount) {
    mappedBars.push(...selectedBars);
  } else if (selectedBars.length >= 2 && selectedBars.length < expectedCount) {
    const pitches: number[] = [];
    for (let i = 1; i < selectedBars.length; i++) {
      pitches.push(selectedBars[i].yCenter - selectedBars[i - 1].yCenter);
    }
    const rowPitch = median(pitches);
    mappedBars.push(selectedBars[0]);
    for (let i = 1; i < selectedBars.length; i++) {
      const gap = selectedBars[i].yCenter - selectedBars[i - 1].yCenter;
      const missingSlots = Math.max(0, Math.round(gap / rowPitch) - 1);
      for (let m = 1; m <= missingSlots; m++) {
        mappedBars.push({
          yTop: selectedBars[i - 1].yCenter + rowPitch * m - 3,
          yBottom: selectedBars[i - 1].yCenter + rowPitch * m + 3,
          startX: chartStartX,
          endX: chartStartX,
          height: 0,
          yCenter: selectedBars[i - 1].yCenter + rowPitch * m,
        });
      }
      mappedBars.push(selectedBars[i]);
    }
    while (mappedBars.length < expectedCount) {
      mappedBars.push({
        yTop: 0,
        yBottom: 0,
        startX: chartStartX,
        endX: chartStartX,
        height: 0,
        yCenter: 0,
      });
    }
  } else {
    mappedBars.push(...selectedBars.slice(0, expectedCount));
  }

  const parsedBars: ParsedBarRegion[] = mappedBars
    .slice(0, expectedCount)
    .map((bar, idx) => {
      const barWidth = Math.max(0, bar.endX - bar.startX);
      const raw = chartWidth100 > 0 ? (barWidth / chartWidth100) * 100 : 0;
      const score = Math.max(0, Math.min(100, Math.round(raw)));
      return {
        rowIndex: idx + 1,
        score,
        startX: bar.startX,
        endX: bar.endX,
        yTop: bar.yTop,
        yBottom: bar.yBottom,
      };
    });

  // Gambar overlay deteksi untuk verifikasi visual
  ctx.save();
  ctx.lineWidth = Math.max(1.5, w * 0.002);
  parsedBars.forEach((bar) => {
    if (bar.endX > bar.startX && bar.yBottom > bar.yTop) {
      ctx.strokeStyle = "#18a058";
      ctx.strokeRect(
        bar.startX,
        bar.yTop - 1,
        bar.endX - bar.startX,
        bar.yBottom - bar.yTop + 2,
      );
    }
  });
  ctx.restore();

  const confidenceNote =
    validSpacings.length >= 4
      ? `Terdeteksi ${selectedBars.length} batang dan ${gridCenters.length} garis skala (0-100).`
      : `Terdeteksi ${selectedBars.length} batang. Periksa kembali kesesuaian skor sebelum menyimpan.`;

  return {
    scores: parsedBars.map((b) => b.score),
    bars: parsedBars,
    chartStartX,
    chartWidth100,
    gridLinesCount: gridCenters.length,
    previewDataUrl: canvas.toDataURL("image/png"),
    confidenceNote,
  };
}

<template>
  <div class="psychogram-page">
    <h3 class="page-title">Skor Psikogram</h3>

    <!-- Header Bar: Tambah Penilaian + Filter Tahun -->
    <div class="toolbar">
      <button class="btn-add-pill" type="button" @click="openAddModal">
        Tambah Penilaian
      </button>

      <div class="year-filter">
        <label class="year-label">Tahun</label>
        <n-select
          v-model:value="selectedYear"
          :options="yearOptions"
          class="year-select"
          @update:value="fetchAssessments"
        />
      </div>
    </div>

    <!-- Tabel Daftar Penilaian -->
    <div class="assessment-table-card">
      <div class="assessment-table-header">
        <div class="col-tanggal">Tanggal</div>
        <div class="col-pegawai">Pegawai</div>
        <div class="col-aksi">Aksi</div>
      </div>

      <n-spin :show="loadingTable">
        <div v-if="assessments.length === 0" class="empty-state">
          <n-empty :description="`Belum ada data penilaian psikogram tahun ${selectedYear}`" />
        </div>

        <div v-else class="assessment-table-body">
          <div
            v-for="row in assessments"
            :key="`${row.employee_id}-${row.date}`"
            class="assessment-row"
          >
            <div class="col-tanggal">
              {{ formatDisplayDate(row.date) }}
            </div>
            <div class="col-pegawai">
              {{ row.employee_name }}
            </div>
            <div class="col-aksi">
              <div class="action-pill-group">
                <button
                  class="btn-action btn-view"
                  type="button"
                  @click="openResultModal(row)"
                >
                  Lihat Hasil
                </button>
                <button
                  class="btn-action btn-download"
                  type="button"
                  :disabled="downloadingKey === `${row.employee_id}-${row.date}`"
                  @click="downloadResultPdf(row)"
                >
                  {{ downloadingKey === `${row.employee_id}-${row.date}` ? "Mengunduh..." : "Unduh Hasil" }}
                </button>
                <button
                  class="btn-action btn-delete"
                  type="button"
                  @click="confirmDeleteAssessment(row)"
                >
                  Hapus
                </button>
              </div>
            </div>
          </div>
        </div>
      </n-spin>
    </div>

    <!-- Modal Tambah Penilaian -->
    <n-modal
      v-model:show="showAddModal"
      preset="card"
      title="Tambah Penilaian Psikogram"
      :style="{ width: '920px', maxWidth: '96vw' }"
      :mask-closable="false"
    >
      <n-space vertical size="large">
        <div class="form-top-row">
          <div class="date-field-col">
            <div class="field-label">
              Tanggal Penilaian <span class="required-mark">*</span>
            </div>
            <n-date-picker
              v-model:value="formDate"
              type="date"
              format="dd-MM-yyyy"
              clearable
              :status="formErrors.date ? 'error' : undefined"
              style="width: 100%"
              placeholder="Pilih tanggal"
              @update:value="formErrors.date = ''"
            />
            <div v-if="formErrors.date" class="field-error">
              {{ formErrors.date }}
            </div>
          </div>

          <div class="employee-field-col">
            <div class="field-label">
              Pegawai <span class="required-mark">*</span>
            </div>
            <n-select
              v-model:value="formEmployeeId"
              :options="employeeOptions"
              :loading="loadingEmployees"
              :remote="!allEmployeesLoaded"
              :status="formErrors.employee ? 'error' : undefined"
              filterable
              clearable
              placeholder="Pilih atau ketik nama pegawai..."
              @search="handleEmployeeSearch"
              @focus="handleEmployeeFocus"
              @update:value="formErrors.employee = ''"
            />
            <div v-if="formErrors.employee" class="field-error">
              {{ formErrors.employee }}
            </div>
          </div>
        </div>

        <div>
          <div class="field-label">
            Upload File Psikogram (JPG / PNG) <span class="required-mark">*</span>
          </div>
          <div :class="{ 'upload-error-box': Boolean(formErrors.upload) }">
            <n-upload
              :max="1"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              :default-upload="false"
              :file-list="uploadFileList"
              @change="handleFileChange"
            >
              <n-upload-dragger>
                <div style="padding: 8px 0">
                  <div style="font-weight: 600; margin-bottom: 4px">
                    Klik atau seret file gambar psikogram ke area ini
                  </div>
                  <div style="font-size: 12px; color: #6b7280">
                    Sistem akan membaca grafik batang pada gambar dan mengeluarkan skor otomatis (JPG, PNG)
                  </div>
                </div>
              </n-upload-dragger>
            </n-upload>
          </div>
          <div v-if="formErrors.upload" class="field-error">
            {{ formErrors.upload }}
          </div>
        </div>

        <n-alert v-if="parseStatusMessage" :type="parseAlertType" closable>
          {{ parseStatusMessage }}
        </n-alert>

        <!-- Preview Gambar yang Dibaca -->
        <div v-if="previewImageUrl" class="preview-image-box">
          <div class="field-label">Hasil Pembacaan Gambar</div>
          <img :src="previewImageUrl" alt="Preview Psikogram" class="preview-img" />
        </div>

        <!-- Tabel Skor Otomatis -->
        <div v-if="hasExtracted && potentials.length > 0" class="score-sheet">
          <div class="score-sheet-title">VII. Psikogram Potensi Fungsi Psikologik</div>
          <div class="psychogram-grid">
            <div class="psychogram-grid-header">
              <div class="pg-col-name">Aspek Potensi</div>
              <div class="pg-col-score">Skor</div>
              <div class="pg-col-chart">
                <div class="scale-ticks">
                  <span
                    v-for="tick in scaleTicks"
                    :key="tick"
                    class="scale-tick"
                    :class="{
                      'is-first': tick === 0,
                      'is-last': tick === 100,
                    }"
                    :style="{ left: `${tick}%` }"
                  >
                    {{ tick === 0 ? "-" : tick }}
                  </span>
                </div>
              </div>
            </div>

            <div
              v-for="(item, index) in formScores"
              :key="item.potential_id"
              class="psychogram-grid-row"
            >
              <div class="pg-col-name">
                {{ index + 1 }}. {{ item.potential_name }}
              </div>
              <div class="pg-col-score">
                <n-input-number
                  v-model:value="item.result"
                  class="score-input-green"
                  :min="0"
                  :max="100"
                  size="small"
                  disabled
                  :show-button="false"
                  style="width: 62px; text-align: center"
                />
              </div>
              <div class="pg-col-chart">
                <div class="bar-canvas-cell">
                  <div class="grid-lines">
                    <span
                      v-for="n in 10"
                      :key="n"
                      class="grid-line"
                      :style="{ left: `${n * 10}%` }"
                    />
                  </div>
                  <div
                    class="psychogram-bar"
                    :style="{ width: `${clampScore(item.result)}%` }"
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      </n-space>

      <template #footer>
        <div class="modal-footer-actions">
          <n-button @click="showAddModal = false">Batal</n-button>
          <n-button
            type="success"
            :loading="saving"
            @click="saveAssessment"
          >
            Simpan Penilaian
          </n-button>
        </div>
      </template>
    </n-modal>

    <!-- Modal Lihat Hasil -->
    <n-modal
      v-model:show="showResultModal"
      preset="card"
      title="Hasil Penilaian Psikogram"
      :style="{ width: '880px', maxWidth: '96vw' }"
    >
      <n-spin :show="loadingDetail">
        <div v-if="detailData" class="result-detail">
          <div class="result-meta">
            <div>
              <span class="meta-label">Pegawai:</span>
              <strong>{{ detailData.employee_name }}</strong>
            </div>
            <div>
              <span class="meta-label">Tanggal Penilaian:</span>
              <strong>{{ formatDisplayDate(detailData.date) }}</strong>
            </div>
            <div>
              <span class="meta-label">Rata-Rata Skor:</span>
              <strong>{{ averageScore }}</strong>
            </div>
          </div>

          <div class="score-sheet">
            <div class="score-sheet-title">VII. Psikogram Potensi Fungsi Psikologik</div>
            <div class="psychogram-grid">
              <div class="psychogram-grid-header">
                <div class="pg-col-name">Aspek Potensi</div>
                <div class="pg-col-score">Skor</div>
                <div class="pg-col-chart">
                  <div class="scale-ticks">
                    <span
                      v-for="tick in scaleTicks"
                      :key="tick"
                      class="scale-tick"
                      :class="{
                        'is-first': tick === 0,
                        'is-last': tick === 100,
                      }"
                      :style="{ left: `${tick}%` }"
                    >
                      {{ tick === 0 ? "-" : tick }}
                    </span>
                  </div>
                </div>
              </div>

              <div
                v-for="(item, index) in detailData.items"
                :key="item.potential_id"
                class="psychogram-grid-row"
              >
                <div class="pg-col-name">
                  {{ index + 1 }}. {{ item.potential_name }}
                </div>
                <div class="pg-col-score score-readonly">
                  {{ item.result }}
                </div>
                <div class="pg-col-chart">
                  <div class="bar-canvas-cell">
                    <div class="grid-lines">
                      <span
                        v-for="n in 10"
                        :key="n"
                        class="grid-line"
                        :style="{ left: `${n * 10}%` }"
                      />
                    </div>
                    <div
                      class="psychogram-bar"
                      :style="{ width: `${clampScore(item.result)}%` }"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </n-spin>

      <template #footer>
        <div class="modal-footer-actions">
          <n-button @click="showResultModal = false">Tutup</n-button>
        </div>
      </template>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted } from "vue";
import { useMessage, useDialog, UploadFileInfo } from "naive-ui";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { saveAs } from "file-saver";
import { Config } from "@/constant/config";
import { apiFetch } from "@/services/apiClient";
import { parsePsychogramFile } from "./psychogramParser";

interface PotentialItem {
  id: number;
  potential_name: string;
}

interface ScoreRow {
  potential_id: number;
  potential_name: string;
  result: number;
}

interface AssessmentSummary {
  year: number;
  date: string;
  employee_id: number;
  employee_name: string;
  item_count: number;
}

interface AssessmentDetail {
  employee_id: number;
  employee_name: string;
  date: string;
  year: number;
  items: ScoreRow[];
}

const message = useMessage();
const dialog = useDialog();

const currentYear = new Date().getFullYear();
const selectedYear = ref<number>(currentYear);
const yearOptions = computed(() => {
  const years = new Set<number>([currentYear - 5, currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear, currentYear + 1]);
  return Array.from(years)
    .sort((a, b) => b - a)
    .map((y) => ({ label: String(y), value: y }));
});

const scaleTicks = [0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100];

const assessments = ref<AssessmentSummary[]>([]);
const loadingTable = ref(false);
const potentials = ref<PotentialItem[]>([]);

// Modal Tambah Penilaian
const showAddModal = ref(false);
const formDate = ref<number | null>(Date.now());
const formEmployeeId = ref<number | null>(null);
const employeeOptions = ref<Array<{ label: string; value: number }>>([]);
const allEmployeesLoaded = ref(false);
const loadingEmployees = ref(false);
const uploadFileList = ref<UploadFileInfo[]>([]);
const formScores = ref<ScoreRow[]>([]);
const previewImageUrl = ref<string>("");
const parseStatusMessage = ref<string>("");
const parseAlertType = ref<"info" | "success" | "warning" | "error">("info");
const hasExtracted = ref(false);
const saving = ref(false);

const formErrors = reactive({
  date: "",
  employee: "",
  upload: "",
});

// Modal Lihat Hasil
const showResultModal = ref(false);
const loadingDetail = ref(false);
const detailData = ref<AssessmentDetail | null>(null);
const downloadingKey = ref<string>("");

const clampScore = (val: number | null | undefined) => {
  const n = Number(val ?? 0);
  if (Number.isNaN(n)) return 0;
  return Math.max(0, Math.min(100, n));
};

const formatTimestampToIsoDate = (ts: number): string => {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

const formatDisplayDate = (isoDate: string): string => {
  if (!isoDate) return "-";
  const parts = isoDate.split("-");
  if (parts.length !== 3) return isoDate;
  const months = [
    "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
    "Jul", "Agu", "Sep", "Okt", "Nov", "Des",
  ];
  const monthIdx = Number(parts[1]) - 1;
  const monthName = months[monthIdx] ?? parts[1];
  return `${Number(parts[2])} ${monthName} ${parts[0]}`;
};

const computeAverageScore = (items: ScoreRow[]): number => {
  if (!items || items.length === 0) return 0;
  const sum = items.reduce((acc, it) => acc + (it.result || 0), 0);
  return Math.round((sum / items.length) * 10) / 10;
};

const averageScore = computed(() =>
  computeAverageScore(detailData.value?.items ?? []),
);

const fetchPotentials = async () => {
  try {
    const res = await apiFetch(`${Config.UrlBackend}/api/psychogram/potentials`, {
      method: "GET",
    });
    if (!res || !res.ok) return;
    const json = await res.json();
    potentials.value = json.data || [];
  } catch (err) {
    console.error(err);
    message.error("Gagal memuat master potensi psychogram");
  }
};

const fetchAssessments = async () => {
  loadingTable.value = true;
  try {
    const res = await apiFetch(
      `${Config.UrlBackend}/api/psychogram/assessments?year=${selectedYear.value}`,
      { method: "GET" },
    );
    if (!res || !res.ok) throw new Error("Gagal memuat data penilaian");
    const json = await res.json();
    assessments.value = json.data || [];
  } catch (err) {
    console.error(err);
    message.error("Gagal memuat daftar penilaian psychogram");
  } finally {
    loadingTable.value = false;
  }
};

const formatEmployeeLabel = (emp: any) => {
  const parts = [emp.front_title, emp.name].filter((v) => v && String(v).trim());
  let fullName = parts.join(" ");
  if (emp.end_title && String(emp.end_title).trim()) {
    fullName = fullName
      ? `${fullName}, ${String(emp.end_title).trim()}`
      : String(emp.end_title).trim();
  }
  return fullName;
};

const loadAllEmployees = async () => {
  loadingEmployees.value = true;
  try {
    const res = await apiFetch(`${Config.UrlBackend}/api/psychogram/employees`, {
      method: "GET",
    });
    if (!res || !res.ok) {
      throw new Error(`HTTP ${res?.status ?? "error"}`);
    }
    const json = await res.json();
    employeeOptions.value = (json.data || []).map((emp: any) => ({
      label: formatEmployeeLabel(emp),
      value: Number(emp.id),
    }));
    allEmployeesLoaded.value = true;
  } catch (err) {
    allEmployeesLoaded.value = false;
    console.error("Gagal memuat /api/psychogram/employees:", err);
  } finally {
    loadingEmployees.value = false;
  }
};

const handleEmployeeSearch = async (keyword: string) => {
  const q = keyword.trim();
  // Jika semua pegawai sudah termuat dari hr.employee, biarkan filter lokal bekerja.
  // Jika belum termuat (mis. backend belum direstart), fallback ke /api/option/employee.
  if (allEmployeesLoaded.value) {
    return;
  }
  if (q.length < 2) {
    employeeOptions.value = [];
    return;
  }

  loadingEmployees.value = true;
  try {
    const res = await apiFetch(
      `${Config.UrlBackend}/api/option/employee?q=${encodeURIComponent(q)}`,
      { method: "GET" },
    );
    if (!res || !res.ok) return;
    const json = await res.json();
    employeeOptions.value = (json.data || []).map((emp: any) => ({
      label: formatEmployeeLabel(emp),
      value: Number(emp.id),
    }));
  } catch (err) {
    console.error(err);
    message.error("Gagal memuat data pegawai");
  } finally {
    loadingEmployees.value = false;
  }
};

const handleEmployeeFocus = () => {
  if (employeeOptions.value.length === 0) {
    loadAllEmployees();
  }
};

const resetAddForm = () => {
  formDate.value = Date.now();
  formEmployeeId.value = null;
  uploadFileList.value = [];
  previewImageUrl.value = "";
  parseStatusMessage.value = "";
  hasExtracted.value = false;
  formErrors.date = "";
  formErrors.employee = "";
  formErrors.upload = "";
  formScores.value = potentials.value.map((p) => ({
    potential_id: p.id,
    potential_name: p.potential_name,
    result: 0,
  }));
};

const openAddModal = async () => {
  if (potentials.value.length === 0) {
    await fetchPotentials();
  }
  resetAddForm();
  showAddModal.value = true;
  if (!allEmployeesLoaded.value || employeeOptions.value.length === 0) {
    await loadAllEmployees();
  }
};

const isAllowedImageFile = (file: File): boolean => {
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
};

const handleFileChange = async (data: { fileList: UploadFileInfo[] }) => {
  const currentFile = data.fileList[0]?.file;
  if (!currentFile) {
    uploadFileList.value = [];
    previewImageUrl.value = "";
    parseStatusMessage.value = "";
    hasExtracted.value = false;
    formScores.value = potentials.value.map((p) => ({
      potential_id: p.id,
      potential_name: p.potential_name,
      result: 0,
    }));
    return;
  }

  if (!isAllowedImageFile(currentFile)) {
    uploadFileList.value = [];
    previewImageUrl.value = "";
    hasExtracted.value = false;
    parseAlertType.value = "error";
    parseStatusMessage.value = "Format file tidak didukung. Hanya menerima file JPG atau PNG.";
    formErrors.upload = "File psikogram harus berformat JPG atau PNG";
    message.warning("Hanya menerima file gambar JPG atau PNG");
    return;
  }

  uploadFileList.value = data.fileList;
  formErrors.upload = "";

  try {
    parseAlertType.value = "info";
    parseStatusMessage.value = "Membaca gambar psikogram...";
    const parsed = await parsePsychogramFile(
      currentFile,
      potentials.value.length || 12,
    );

    previewImageUrl.value = parsed.previewDataUrl;
    formScores.value = potentials.value.map((p, idx) => ({
      potential_id: p.id,
      potential_name: p.potential_name,
      result: parsed.scores[idx] ?? 0,
    }));
    hasExtracted.value = true;
    parseAlertType.value = "success";
    parseStatusMessage.value = `Skor berhasil dibaca otomatis. ${parsed.confidenceNote}`;
  } catch (err: any) {
    console.error(err);
    previewImageUrl.value = "";
    hasExtracted.value = false;
    parseAlertType.value = "error";
    parseStatusMessage.value =
      err?.message || "Gagal membaca gambar psikogram. Pastikan file JPG/PNG menampilkan grafik psikogram dengan jelas.";
  }
};

const validateForm = (): boolean => {
  formErrors.date = formDate.value ? "" : "Tanggal penilaian wajib diisi";
  formErrors.employee = formEmployeeId.value ? "" : "Pegawai wajib dipilih";
  formErrors.upload =
    uploadFileList.value.length > 0 && hasExtracted.value
      ? ""
      : "File psikogram wajib diupload";

  return !formErrors.date && !formErrors.employee && !formErrors.upload;
};

const saveAssessment = async () => {
  if (!validateForm()) {
    message.warning("Lengkapi Tanggal Penilaian, Pegawai, dan Upload File Psikogram");
    return;
  }

  const isoDate = formatTimestampToIsoDate(formDate.value as number);
  const savedYear = Number(isoDate.slice(0, 4));

  saving.value = true;
  try {
    const res = await apiFetch(`${Config.UrlBackend}/api/psychogram/assessments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        date: isoDate,
        employee_id: formEmployeeId.value,
        scores: formScores.value.map((s) => ({
          potential_id: s.potential_id,
          result: clampScore(s.result),
        })),
      }),
    });

    if (!res || !res.ok) {
      const errJson = await res?.json().catch(() => null);
      throw new Error(errJson?.message || "Gagal menyimpan penilaian");
    }

    message.success("Penilaian psikogram berhasil disimpan");
    showAddModal.value = false;
    selectedYear.value = savedYear;
    await fetchAssessments();
  } catch (err: any) {
    console.error(err);
    message.error(err?.message || "Terjadi kesalahan saat menyimpan penilaian");
  } finally {
    saving.value = false;
  }
};

const openResultModal = async (row: AssessmentSummary) => {
  showResultModal.value = true;
  loadingDetail.value = true;
  detailData.value = null;
  try {
    const res = await apiFetch(
      `${Config.UrlBackend}/api/psychogram/assessments/detail?employeeId=${row.employee_id}&date=${encodeURIComponent(row.date)}`,
      { method: "GET" },
    );
    if (!res || !res.ok) throw new Error("Gagal memuat detail penilaian");
    const json = await res.json();
    detailData.value = json.data;
  } catch (err: any) {
    console.error(err);
    message.error(err?.message || "Gagal memuat detail hasil psikogram");
  } finally {
    loadingDetail.value = false;
  }
};

const downloadResultPdf = async (row: AssessmentSummary) => {
  const key = `${row.employee_id}-${row.date}`;
  downloadingKey.value = key;
  try {
    const res = await apiFetch(
      `${Config.UrlBackend}/api/psychogram/assessments/detail?employeeId=${row.employee_id}&date=${encodeURIComponent(row.date)}`,
      { method: "GET" },
    );
    if (!res || !res.ok) throw new Error("Gagal mengambil data hasil penilaian");
    const json = await res.json();
    const detail = json.data as AssessmentDetail;

    const pdfDoc = await PDFDocument.create();
    const page = pdfDoc.addPage([595.28, 841.89]); // A4 portrait
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontMono = await pdfDoc.embedFont(StandardFonts.Courier);
    const fontMonoBold = await pdfDoc.embedFont(StandardFonts.CourierBold);

    const pageWidth = page.getWidth();
    let y = 790;

    // Judul
    page.drawText("Skor Psikogram", {
      x: 40,
      y,
      size: 14,
      font: fontBold,
      color: rgb(0.07, 0.09, 0.15),
    });
    y -= 24;

    page.drawText(`Pegawai: ${detail.employee_name}`, {
      x: 40,
      y,
      size: 10.5,
      font: fontRegular,
      color: rgb(0.15, 0.18, 0.24),
    });
    y -= 16;

    page.drawText(`Tanggal Penilaian: ${formatDisplayDate(detail.date)}`, {
      x: 40,
      y,
      size: 10.5,
      font: fontRegular,
      color: rgb(0.15, 0.18, 0.24),
    });
    y -= 26;

    // Judul Tabel VII
    page.drawText("VII. Psychogram Potensi Fungsi Psikologik", {
      x: 40,
      y,
      size: 11,
      font: fontMonoBold,
      color: rgb(0.07, 0.09, 0.15),
    });
    y -= 12;

    const tableX = 40;
    const tableW = pageWidth - 80; // 515.28
    const colNameW = 165;
    const colScoreW = 38;
    const colChartW = tableW - colNameW - colScoreW;
    const chartX = tableX + colNameW + colScoreW;
    const rowH = 22;
    const headerH = 22;

    const borderColor = rgb(0.55, 0.58, 0.62);
    const gridColor = rgb(0.8, 0.82, 0.85);
    const textColor = rgb(0.1, 0.1, 0.1);
    const barColor = rgb(0.15, 0.15, 0.15);

    // Header Row
    const headerTop = y;
    const headerBottom = y - headerH;
    page.drawRectangle({
      x: tableX,
      y: headerBottom,
      width: tableW,
      height: headerH,
      color: rgb(0.97, 0.97, 0.98),
      borderColor,
      borderWidth: 0.8,
    });
    page.drawLine({
      start: { x: tableX + colNameW, y: headerTop },
      end: { x: tableX + colNameW, y: headerBottom },
      thickness: 0.8,
      color: borderColor,
    });
    page.drawLine({
      start: { x: chartX, y: headerTop },
      end: { x: chartX, y: headerBottom },
      thickness: 0.8,
      color: borderColor,
    });

    page.drawText("Aspek Potensi", {
      x: tableX + 6,
      y: headerBottom + 7,
      size: 9,
      font: fontMonoBold,
      color: textColor,
    });
    page.drawText("Skor", {
      x: tableX + colNameW + 8,
      y: headerBottom + 7,
      size: 9,
      font: fontMonoBold,
      color: textColor,
    });

    for (let t = 0; t <= 100; t += 10) {
      const tx = chartX + (colChartW * t) / 100;
      const label = t === 0 ? "-" : String(t);
      const labelW = fontMono.widthOfTextAtSize(label, 8);
      const drawX =
        t === 0 ? tx + 2 : t === 100 ? tx - labelW - 2 : tx - labelW / 2;
      page.drawText(label, {
        x: drawX,
        y: headerBottom + 7,
        size: 8,
        font: fontMono,
        color: textColor,
      });
    }

    y = headerBottom;

    // Data Rows
    detail.items.forEach((item, index) => {
      const rowTop = y;
      const rowBottom = y - rowH;

      page.drawRectangle({
        x: tableX,
        y: rowBottom,
        width: tableW,
        height: rowH,
        borderColor,
        borderWidth: 0.6,
      });

      page.drawLine({
        start: { x: tableX + colNameW, y: rowTop },
        end: { x: tableX + colNameW, y: rowBottom },
        thickness: 0.6,
        color: borderColor,
      });
      page.drawLine({
        start: { x: chartX, y: rowTop },
        end: { x: chartX, y: rowBottom },
        thickness: 0.6,
        color: borderColor,
      });

      // Vertical grid lines per 10
      for (let t = 10; t < 100; t += 10) {
        const gx = chartX + (colChartW * t) / 100;
        page.drawLine({
          start: { x: gx, y: rowTop },
          end: { x: gx, y: rowBottom },
          thickness: 0.5,
          color: gridColor,
        });
      }

      const nameLabel = `${index + 1}. ${item.potential_name}`;
      page.drawText(nameLabel, {
        x: tableX + 6,
        y: rowBottom + 7,
        size: 8.5,
        font: fontMono,
        color: textColor,
      });

      const scoreText = String(clampScore(item.result));
      const scoreW = fontMonoBold.widthOfTextAtSize(scoreText, 9);
      page.drawText(scoreText, {
        x: tableX + colNameW + (colScoreW - scoreW) / 2,
        y: rowBottom + 7,
        size: 9,
        font: fontMonoBold,
        color: textColor,
      });

      const barW = (colChartW * clampScore(item.result)) / 100;
      if (barW > 0) {
        page.drawRectangle({
          x: chartX,
          y: rowBottom + (rowH - 7) / 2,
          width: barW,
          height: 7,
          color: barColor,
        });
      }

      y = rowBottom;
    });

    const avgLabel = "Rata-Rata Skor: ";
    const avgValue = String(computeAverageScore(detail.items));
    const avgY = y - 24;
    const avgLabelW = fontRegular.widthOfTextAtSize(avgLabel, 11);

    page.drawText(avgLabel, {
      x: tableX,
      y: avgY,
      size: 11,
      font: fontRegular,
      color: rgb(0.1, 0.1, 0.1),
    });
    page.drawText(avgValue, {
      x: tableX + avgLabelW,
      y: avgY,
      size: 11,
      font: fontBold,
      color: rgb(0.07, 0.09, 0.15),
    });

    const pdfBytes = await pdfDoc.save();
    const safeName = detail.employee_name
      .replace(/[/\\?%*:|"<>]/g, "-")
      .trim();
    const blob = new Blob([pdfBytes], { type: "application/pdf" });
    saveAs(blob, `Hasil_Psikogram_${safeName}_${detail.date}.pdf`);
  } catch (err: any) {
    console.error(err);
    message.error(err?.message || "Gagal mengunduh hasil psikogram");
  } finally {
    downloadingKey.value = "";
  }
};

const confirmDeleteAssessment = (row: AssessmentSummary) => {
  dialog.warning({
    title: "Peringatan Hapus Data",
    content: `Apakah Anda yakin ingin menghapus hasil penilaian psikogram untuk "${row.employee_name}" tanggal ${formatDisplayDate(row.date)}?`,
    positiveText: "Ya, Hapus",
    negativeText: "Batal",
    onPositiveClick: () => deleteAssessment(row),
  });
};

const deleteAssessment = async (row: AssessmentSummary) => {
  try {
    const res = await apiFetch(
      `${Config.UrlBackend}/api/psychogram/assessments?employeeId=${row.employee_id}&date=${encodeURIComponent(row.date)}`,
      { method: "DELETE" },
    );
    if (!res || !res.ok) throw new Error("Gagal menghapus penilaian");
    message.success("Penilaian psikogram berhasil dihapus");
    await fetchAssessments();
  } catch (err: any) {
    console.error(err);
    message.error(err?.message || "Gagal menghapus data penilaian");
  }
};

onMounted(async () => {
  await fetchPotentials();
  await fetchAssessments();
});
</script>

<style scoped>
.psychogram-page {
  padding: 12px 4px;
}

.page-title {
  margin: 0 0 14px 0;
  font-size: 20px;
  font-weight: 700;
  color: #1f2937;
}

.toolbar {
  display: flex;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 14px;
  flex-wrap: wrap;
}

.btn-add-pill {
  background-color: #46a83c;
  color: #ffffff;
  border: none;
  border-radius: 9999px;
  padding: 10px 22px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: background-color 0.2s ease, transform 0.1s ease;
}

.btn-add-pill:hover {
  background-color: #3a9231;
}

.btn-add-pill:active {
  transform: scale(0.98);
}

.year-filter {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.year-label {
  font-size: 13px;
  color: #374151;
  padding-left: 6px;
}

.year-select {
  width: 150px;
}

.year-select :deep(.n-base-selection) {
  border-radius: 9999px;
}

.assessment-table-card {
  background: #ffffff;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #eceef2;
}

.assessment-table-header {
  display: grid;
  grid-template-columns: 130px 1fr 310px;
  align-items: center;
  background-color: #f3f4f6;
  padding: 14px 20px;
  font-size: 14px;
  font-weight: 600;
  color: #1f2937;
}

.assessment-table-body {
  display: flex;
  flex-direction: column;
}

.assessment-row {
  display: grid;
  grid-template-columns: 130px 1fr 310px;
  align-items: start;
  padding: 12px 20px;
  border-top: 1px solid #f0f2f5;
  font-size: 14px;
  color: #111827;
}

.assessment-row:hover {
  background-color: #fafafa;
}

.col-tanggal {
  text-align: left;
  white-space: nowrap;
}

.col-pegawai {
  padding-left: 8px;
}

.col-aksi {
  display: flex;
  justify-content: center;
  align-items: flex-start;
}

.action-pill-group {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.btn-action {
  border: none;
  padding: 7px 16px;
  font-size: 13px;
  font-weight: 500;
  border-radius: 9999px;
  color: #ffffff;
  cursor: pointer;
  white-space: nowrap;
  transition: opacity 0.15s ease, transform 0.1s ease;
}

.btn-action:hover:not(:disabled) {
  opacity: 0.92;
}

.btn-action:active:not(:disabled) {
  transform: scale(0.97);
}

.btn-action:disabled {
  opacity: 0.65;
  cursor: wait;
}

.btn-view {
  background-color: #46a83c;
  color: #ffffff;
}

.btn-download {
  background-color: #2563eb;
  color: #ffffff;
}

.btn-delete {
  background-color: #cc334d;
  color: #ffffff;
}

.empty-state {
  padding: 32px 16px;
}

.form-top-row {
  display: flex;
  align-items: flex-start;
  gap: 16px;
  flex-wrap: wrap;
}

.date-field-col {
  width: 175px;
  flex-shrink: 0;
}

.employee-field-col {
  width: 340px;
  max-width: 100%;
}

.field-label {
  font-size: 13px;
  font-weight: 600;
  margin-bottom: 6px;
  color: #374151;
}

.required-mark {
  color: #ef4444;
  margin-left: 2px;
}

.field-error {
  margin-top: 4px;
  font-size: 12px;
  color: #dc2626;
}

.upload-error-box :deep(.n-upload-dragger) {
  border-color: #dc2626;
}

.preview-image-box {
  border: 1px solid #e5e7eb;
  border-radius: 8px;
  padding: 10px;
  background: #f9fafb;
}

.preview-img {
  display: block;
  max-width: 100%;
  max-height: 260px;
  object-fit: contain;
  margin: 0 auto;
}

.score-sheet {
  border: 1px solid #d1d5db;
  background: #ffffff;
  padding: 12px;
  border-radius: 6px;
}

.score-sheet-title {
  font-family: "Courier New", Courier, monospace;
  font-weight: 700;
  font-size: 14px;
  margin-bottom: 8px;
  color: #111827;
}

.psychogram-grid {
  border: 1px solid #9ca3af;
  font-family: "Courier New", Courier, monospace;
  font-size: 13px;
}

.psychogram-grid-header,
.psychogram-grid-row {
  display: grid;
  grid-template-columns: 230px 72px 1fr;
  align-items: stretch;
  border-bottom: 1px solid #d1d5db;
}

.psychogram-grid-row:last-child {
  border-bottom: none;
}

.psychogram-grid-header {
  background-color: #f9fafb;
  font-weight: 700;
}

.pg-col-name,
.pg-col-score {
  padding: 5px 8px;
  border-right: 1px solid #9ca3af;
  display: flex;
  align-items: center;
}

.pg-col-score {
  justify-content: center;
}

.score-input-green :deep(.n-input) {
  background-color: #dcfce7;
  --n-color: #dcfce7;
  --n-color-focus: #dcfce7;
  --n-color-disabled: #dcfce7;
  --n-border: 1px solid #16a34a;
  --n-border-hover: 1px solid #15803d;
  --n-border-focus: 1px solid #15803d;
  --n-border-disabled: 1px solid #16a34a;
  --n-text-color: #14532d;
  --n-text-color-disabled: #14532d;
  --n-caret-color: #14532d;
}

.score-input-green :deep(.n-input__input-el) {
  color: #14532d;
  -webkit-text-fill-color: #14532d;
  font-weight: 700;
  text-align: center;
}

.score-readonly {
  font-weight: 600;
}

.pg-col-chart {
  position: relative;
  display: flex;
  align-items: center;
  min-width: 260px;
}

.scale-ticks {
  position: relative;
  width: 100%;
  height: 26px;
  font-size: 12px;
}

.scale-tick {
  position: absolute;
  top: 50%;
  transform: translate(-50%, -50%);
  white-space: nowrap;
}

.scale-tick.is-first {
  transform: translate(6px, -50%);
}

.scale-tick.is-last {
  transform: translate(-100%, -50%);
}

.bar-canvas-cell {
  position: relative;
  width: 100%;
  height: 26px;
  display: flex;
  align-items: center;
}

.grid-lines {
  position: absolute;
  inset: 0;
  pointer-events: none;
}

.grid-line {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 1px;
  background-color: #d1d5db;
}

.psychogram-bar {
  position: relative;
  z-index: 1;
  height: 8px;
  background-color: #262626;
  transition: width 0.2s ease;
}

.result-meta {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 14px;
  padding: 10px 14px;
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
  font-size: 13px;
}

.meta-label {
  display: inline-block;
  min-width: 120px;
  color: #64748b;
  margin-right: 6px;
}

.modal-footer-actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
}

@media (max-width: 768px) {
  .assessment-table-header,
  .assessment-row {
    grid-template-columns: 80px 1fr 220px;
    padding: 10px 12px;
  }

  .action-pill-group {
    flex-wrap: wrap;
    justify-content: center;
  }

  .psychogram-grid-header,
  .psychogram-grid-row {
    grid-template-columns: 165px 60px 1fr;
  }
}
</style>

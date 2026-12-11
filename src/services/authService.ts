import { Config } from "@/constant/config";

export const getAuthData = () => {
  const token = localStorage.getItem(Config.TokenName);
  try {
    return JSON.parse(token ?? "null");
  } catch (error) {
    logout();
    return null;
  }
};

export const saveAuthData = (data: any) => {
  localStorage.setItem(Config.TokenName, JSON.stringify(data));
  localStorage.setItem(Config.SessionName, JSON.stringify(data.session));
};

export const logout = () => {
  localStorage.removeItem(Config.TokenName);
  localStorage.removeItem(Config.SessionName);
  window.$message?.info("Anda berhasil logout.");
  window.location.href = import.meta.env.BASE_URL;
};

/** Mengembalikan daftar tag pegawai (uppercase, trimmed). */
export const getEmployeeTags = (employee: any): string[] => {
  const rawTags = employee?.tags;
  return Array.isArray(rawTags)
    ? rawTags.map((t: any) => String(t).trim().toUpperCase()).filter(Boolean)
    : String(rawTags ?? "")
        .split(",")
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean);
};

/** Mengecek apakah pegawai memiliki seluruh tag yang disyaratkan. */
export const hasAllEmployeeTags = (employee: any, requiredTags: string[]) => {
  const tagList = getEmployeeTags(employee);
  return requiredTags.every((tag) => tagList.includes(tag.toUpperCase()));
};

/**
 * Hak pencarian pegawai:
 * - Tanpa tag SPV: tidak bisa mencari pegawai lain
 * - Tag SPV saja: bisa mencari pegawai di unit kerja yang sama
 * - Tag SPV && OSDM: bisa mencari semua pegawai
 */
export const getEmployeeSearchScope = (employee: any) => {
  const tags = getEmployeeTags(employee);
  const hasSpv = tags.includes("SPV");
  const hasOsdm = tags.includes("OSDM");
  return {
    canSearchOther: hasSpv,
    canSearchAll: hasSpv && hasOsdm,
  };
};

/** Opsi default dropdown pegawai sesuai user yang login. */
export const getDefaultEmployeeOption = (employee: any) => ({
  label: employee?.personName ?? `ID: ${employee?.id ?? ""}`,
  value: employee?.id,
});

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

/** Mengecek apakah pegawai memiliki seluruh tag yang disyaratkan. */
export const hasAllEmployeeTags = (employee: any, requiredTags: string[]) => {
  const rawTags = employee?.tags;
  const tagList = Array.isArray(rawTags)
    ? rawTags.map((t: any) => String(t).trim().toUpperCase())
    : String(rawTags ?? "")
        .split(",")
        .map((t) => t.trim().toUpperCase())
        .filter(Boolean);
  return requiredTags.every((tag) => tagList.includes(tag.toUpperCase()));
};

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}
export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  let response: Response;
  try {
    response = await fetch("/api/v1" + path, {
      ...options,
      credentials: "same-origin",
      headers: {
        ...(options.body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        ...options.headers,
      },
    });
  } catch {
    throw new ApiError("network_error", 0);
  }
  if (!response.ok) {
    const error = await response
      .json()
      .catch(() => ({ error: "server_error" }));
    throw new ApiError(error.error, response.status);
  }
  return response.json() as Promise<T>;
}
export const post = <T>(path: string, body: unknown) =>
  api<T>(path, { method: "POST", body: JSON.stringify(body) });
export const money = (n: number, lang = "uk", digits = 0) =>
  new Intl.NumberFormat(lang === "uk" ? "uk-UA" : "ru-UA", {
    style: "currency",
    currency: "UAH",
    maximumFractionDigits: digits,
  }).format(n / 100);
export const date = (v: string, lang = "uk") =>
  new Intl.DateTimeFormat(lang === "uk" ? "uk-UA" : "ru-UA", {
    day: "numeric",
    month: "short",
    timeZone: "Europe/Kyiv",
  }).format(new Date(v));
export const navigate = (path: string) => {
  window.location.hash = path;
};
export const numberLabel = (n: number) => "#" + String(n).padStart(4, "0");

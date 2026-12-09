// Pembacaan respons API yang tidak pernah melempar "Unexpected token '<'":
// balasan HTML (halaman error Next.js, redirect ke /login) dilaporkan sebagai pesan jelas.
export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export async function readJson<T>(res: Response): Promise<T> {
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("application/json")) {
    throw new ApiError(
      res.status === 401
        ? "Sesi berakhir — muat ulang halaman dan login kembali."
        : `Server membalas ${res.status} ${res.statusText} (bukan JSON)`.trim(),
      res.status,
    );
  }

  const text = await res.text();
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new ApiError("Respons server tidak dapat dibaca", res.status);
  }

  if (!res.ok) {
    const message =
      data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error
        : `Permintaan gagal (${res.status})`;
    throw new ApiError(message, res.status);
  }

  return data as T;
}

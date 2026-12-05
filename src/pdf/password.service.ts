export async function createPasswordEngine() {
  const { createQpdf, QpdfError } = await import("@mssio/qpdf-wasm");
  const qpdf = await createQpdf();

  return {
    close: () => qpdf.terminate(),
    async protect(file: File, password: string) {
      const ownerPassword = Array.from(
        crypto.getRandomValues(new Uint8Array(24)),
        (byte) => byte.toString(16).padStart(2, "0"),
      ).join("");
      try {
        const { output } = await qpdf.encrypt(file, { userPassword: password, ownerPassword, bits: 256 });
        return new Blob([output], { type: "application/pdf" });
      } catch (error) {
        if (error instanceof QpdfError && error.code === "INVALID_PASSWORD") {
          throw new Error("This PDF already requires a password. Remove the current password first.");
        }
        throw new Error("Could not protect this file. Check that it is a readable PDF.");
      }
    },
  };
}

export type PasswordEngine = Awaited<ReturnType<typeof createPasswordEngine>>;

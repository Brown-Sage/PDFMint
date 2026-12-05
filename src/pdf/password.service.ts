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
    async unlock(file: File, password: string) {
      let output: Uint8Array<ArrayBuffer> | null = null;
      try {
        const { encrypted } = await qpdf.info(file, { password });
        if (encrypted) {
          ({ output } = await qpdf.decrypt(file, { password }));
        }
      } catch (error) {
        if (error instanceof QpdfError && error.code === "INVALID_PASSWORD") {
          throw new Error("That password did not open this PDF. Check the password and try again.");
        }
        throw new Error("Could not unlock this file. Check that it is a readable PDF.");
      }
      if (!output) throw new Error("This PDF is not encrypted.");
      return new Blob([output], { type: "application/pdf" });
    },
  };
}

export type PasswordEngine = Awaited<ReturnType<typeof createPasswordEngine>>;

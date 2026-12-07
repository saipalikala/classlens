const MAX_SIDE = 2000; // sharp enough to read code, small enough to upload on classroom Wi-Fi

/** Phone photos are often over 5 MB. Scale big ones down in the browser before uploading. */
export async function shrinkImage(file) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("That image can't be opened. Try a JPG or PNG.");

  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const supported = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  if (scale === 1 && supported && file.size < 4 * 1024 * 1024) return file;

  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  return new File([blob], "capture.jpg", { type: "image/jpeg" });
}

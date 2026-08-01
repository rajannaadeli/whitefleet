/**
 * File picking → base64 for the wallet document upload.
 *
 * Images come straight from expo-image-picker (base64: true), so no filesystem
 * read is needed. PDFs/files come from expo-document-picker and are read to
 * base64 via expo-file-system's legacy API (SDK 54 moved readAsStringAsync there).
 * All sources validate type (image/* or PDF) and size (≤10 MB) up front.
 */
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';

export interface PickedFile {
  base64Data: string;
  mimeType: string;
  fileName: string;
  sizeBytes: number;
}

export class FilePickError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FilePickError';
  }
}

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB (server limit)

function approxBytesFromBase64(b64: string): number {
  return Math.floor((b64.length * 3) / 4);
}

function validate(file: PickedFile): PickedFile {
  const ok = file.mimeType === 'application/pdf' || file.mimeType.startsWith('image/');
  if (!ok) throw new FilePickError('Only images and PDF files are supported.');
  if (file.sizeBytes > MAX_BYTES) throw new FilePickError('That file is too large (max 10 MB).');
  if (!file.base64Data) throw new FilePickError('Could not read the selected file.');
  return file;
}

function assetToFile(asset: ImagePicker.ImagePickerAsset): PickedFile {
  const base64 = asset.base64 ?? '';
  const mimeType = asset.mimeType ?? 'image/jpeg';
  const fileName = asset.fileName ?? `photo.${mimeType.includes('png') ? 'png' : 'jpg'}`;
  return validate({
    base64Data: base64,
    mimeType,
    fileName,
    sizeBytes: asset.fileSize ?? approxBytesFromBase64(base64),
  });
}

/** Take a photo with the camera. Returns null if the user cancels. */
export async function pickFromCamera(): Promise<PickedFile | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) throw new FilePickError('Camera access is needed to take a photo. Enable it in Settings.');
  const res = await ImagePicker.launchCameraAsync({ base64: true, quality: 0.7, mediaTypes: ['images'] });
  if (res.canceled) return null;
  return assetToFile(res.assets[0]);
}

/** Choose an image from the photo library. Returns null if the user cancels. */
export async function pickFromLibrary(): Promise<PickedFile | null> {
  const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new FilePickError('Photo library access is needed. Enable it in Settings.');
  const res = await ImagePicker.launchImageLibraryAsync({ base64: true, quality: 0.7, mediaTypes: ['images'] });
  if (res.canceled) return null;
  return assetToFile(res.assets[0]);
}

/** Pick a PDF (or image) file. Returns null if the user cancels. */
export async function pickDocumentFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    copyToCacheDirectory: true,
  });
  if (res.canceled) return null;
  const asset = res.assets[0];
  const base64 = await FileSystem.readAsStringAsync(asset.uri, { encoding: FileSystem.EncodingType.Base64 });
  return validate({
    base64Data: base64,
    mimeType: asset.mimeType ?? 'application/octet-stream',
    fileName: asset.name ?? 'document',
    sizeBytes: asset.size ?? approxBytesFromBase64(base64),
  });
}

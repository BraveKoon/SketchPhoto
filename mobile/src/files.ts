import { Image } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Sharing from 'expo-sharing';
import * as MediaLibrary from 'expo-media-library';
import { File, Paths } from 'expo-file-system';
import { defaultGeometry } from './shared/geometry';
import { defaultAdjustments } from './shared/adjust';
import { DocError, extractDocImages, isHwpName } from './hwp';
import type { Photo } from './types';

let counter = 0;
export const newId = () => `${Date.now().toString(36)}-${counter++}`;

export function makePhoto(uri: string, width: number, height: number, name?: string | null): Photo {
  return {
    id: newId(), uri, width, height, name: name || '사진',
    adj: defaultAdjustments(), geom: defaultGeometry(), undo: [], redo: [],
  };
}

export async function pickPhotos(): Promise<Photo[]> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    quality: 1,
    orderedSelection: true,
  });
  if (res.canceled) return [];
  return res.assets.map((a) => makePhoto(a.uri, a.width, a.height, a.fileName?.replace(/\.[^.]+$/, '')));
}

export function saveToCache(name: string, bytes: Uint8Array): File {
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  file.write(bytes);
  return file;
}

/** Adds the files to the Photos app. Returns false if the user refused permission. */
export async function saveToPhotos(files: File[]): Promise<boolean> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return false;
  for (const f of files) await MediaLibrary.Asset.create(f.uri);
  return true;
}

/** Opens the iOS share sheet ("Save to Files", AirDrop, Messages…). */
export async function shareFile(file: File) {
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: '보정한 사진 저장·공유' });
  }
}

export function formatSize(n: number): string {
  if (n < 1024 * 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const sizeOf = (uri: string) => new Promise<{ width: number; height: number }>((ok, no) => Image.getSize(uri, (width, height) => ok({ width, height }), no));

/** Lets the user choose a Korean word-processor file (.hwp / .hwpx) and returns the pictures inside it as photos. */
export async function pickDocumentPhotos(): Promise<Photo[]> {
  const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
  if (res.canceled || !res.assets?.length) return [];
  const asset = res.assets[0];
  if (!isHwpName(asset.name)) throw new DocError('한글 파일(.hwp, .hwpx)을 골라 주세요');
  const images = extractDocImages(asset.name, await new File(asset.uri).bytes());
  const base = asset.name.replace(/\.[^.]+$/, '');
  const photos: Photo[] = [];
  for (const [i, img] of images.entries()) {
    const ext = img.mime === 'image/png' ? 'png' : 'jpg';
    const f = saveToCache(`${newId()}-${img.name.replace(/[^\w.-]/g, '_')}`.replace(/\.[^.]*$/, '') + `.${ext}`, img.bytes);
    try {
      const { width, height } = await sizeOf(f.uri);
      photos.push(makePhoto(f.uri, width, height, `${base} ${i + 1}`));
    } catch { /* an unreadable picture is skipped */ }
  }
  if (!photos.length) throw new DocError('사진을 꺼내지 못했어요');
  return photos;
}

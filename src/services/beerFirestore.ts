import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from '../firebase';
import { BeerEntry, PackagingType, TastingBreakdown } from '../types/beer';

const BEERS_COLLECTION = 'beers';
const LOCAL_PHOTO_PREFIX = 'humlelog_photo_';
const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function sanitizeId(rawId: string): string {
  const cleaned = rawId.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (cleaned.length > 0 && VALID_ID_REGEX.test(cleaned)) {
    return cleaned;
  }
  return `beer-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function sanitizeBreakdown(b: TastingBreakdown): TastingBreakdown {
  return {
    aroma: clamp(Number(b.aroma) || 4, 1, 5),
    taste: clamp(Number(b.taste) || 4, 1, 5),
    appearance: clamp(Number(b.appearance) || 4, 1, 5),
    mouthfeel: clamp(Number(b.mouthfeel) || 4, 1, 5),
    aftertaste: clamp(Number(b.aftertaste) || 4, 1, 5),
  };
}

function sanitizeImageUrlForFirestore(url?: string): string {
  if (!url) return '';
  const trimmed = url.trim();
  if (trimmed.length > 600) return '';
  if (trimmed.startsWith('https://')) return trimmed;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+$/.test(trimmed)) return trimmed;
  // Never store base64 data URLs inside Firestore documents
  return '';
}

function sanitizePackaging(pkg: PackagingType): PackagingType {
  if (pkg === 'Dåse' || pkg === 'Flaske' || pkg === 'Fad') return pkg;
  return 'Dåse';
}

function sanitizeTastedAt(dateStr: string): string {
  if (DATE_REGEX.test(dateStr)) return dateStr;
  return new Date().toISOString().slice(0, 10);
}

function buildValidatedEditableFields(beer: BeerEntry) {
  const tags = (beer.flavorTags || [])
    .map((t) => String(t).trim().slice(0, 32))
    .filter((t) => t.length > 0)
    .slice(0, 12);

  return {
    name: beer.name.trim().slice(0, 120) || 'Unavngivet øl',
    brewery: beer.brewery.trim().slice(0, 100) || 'Ukendt bryggeri',
    style: beer.style.trim().slice(0, 60) || 'Andet',
    abv:
      beer.abv != null && Number.isFinite(beer.abv)
        ? clamp(Number(beer.abv), 0, 25)
        : null,
    ibu:
      beer.ibu != null && Number.isFinite(beer.ibu)
        ? clamp(Math.round(Number(beer.ibu)), 0, 120)
        : null,
    ebc: clamp(Number(beer.ebc) || 12, 1, 100),
    country: (beer.country || '').trim().slice(0, 60),
    volumeMl:
      beer.volumeMl != null && Number.isFinite(beer.volumeMl)
        ? clamp(Math.round(Number(beer.volumeMl)), 50, 5000)
        : null,
    packaging: sanitizePackaging(beer.packaging),
    barcode: (beer.barcode || '').replace(/\D/g, '').slice(0, 16),
    rating: clamp(Number(beer.rating) || 4, 1, 5),
    breakdown: sanitizeBreakdown(beer.breakdown),
    flavorTags: tags,
    notes: (beer.notes || '').trim().slice(0, 2000),
    tastedAt: sanitizeTastedAt(beer.tastedAt),
    location: (beer.location || '').trim().slice(0, 120),
    wouldBuyAgain: Boolean(beer.wouldBuyAgain),
    imageUrl: sanitizeImageUrlForFirestore(beer.imageUrl),
    updatedAt: serverTimestamp(),
  };
}

export function saveLocalBeerPhoto(beerId: string, dataUrl: string): void {
  try {
    window.localStorage.setItem(`${LOCAL_PHOTO_PREFIX}${beerId}`, dataUrl);
  } catch {
    // Ignore storage quota overflow for optional local thumbnail cache
  }
}

export function getLocalBeerPhoto(beerId: string): string | undefined {
  try {
    return window.localStorage.getItem(`${LOCAL_PHOTO_PREFIX}${beerId}`) || undefined;
  } catch {
    return undefined;
  }
}

export function removeLocalBeerPhoto(beerId: string): void {
  try {
    window.localStorage.removeItem(`${LOCAL_PHOTO_PREFIX}${beerId}`);
  } catch {
    // Ignore
  }
}

async function resizeFileToJpegBlob(
  file: File,
  maxDim = 1000,
  quality = 0.82
): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Kunne ikke behandle billedet.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        canvas.toBlob(
          (blob) => {
            if (!blob) {
              reject(new Error('Kunne ikke komprimere billedet.'));
              return;
            }
            resolve({ blob, dataUrl });
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => reject(new Error('Ugyldig billedfil.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Kunne ikke læse billedfilen.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Resizes and uploads a beer photo to Firebase Storage when signed in,
 * returning an HTTPS URL safe to persist in Firestore.
 * Falls back cleanly to a local preview cache if Storage is unavailable or user is signed out.
 */
export async function uploadBeerPhoto(
  file: File,
  uid: string | null,
  beerId: string
): Promise<{ url: string; storedInCloud: boolean }> {
  const { blob, dataUrl } = await resizeFileToJpegBlob(file, 960, 0.8);

  if (uid) {
    try {
      const safeBeerId = sanitizeId(beerId);
      const photoRef = ref(storage, `beer-photos/${uid}/${safeBeerId}-${Date.now()}.jpg`);
      await uploadBytes(photoRef, blob, { contentType: 'image/jpeg' });
      const downloadUrl = await getDownloadURL(photoRef);
      if (downloadUrl.startsWith('https://') && downloadUrl.length <= 600) {
        return { url: downloadUrl, storedInCloud: true };
      }
    } catch {
      // Fallback to local cache when Storage bucket rules are not configured
    }
  }

  saveLocalBeerPhoto(beerId, dataUrl);
  return { url: dataUrl, storedInCloud: false };
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export function subscribeUserBeers(
  uid: string,
  onBeers: (beers: BeerEntry[]) => void,
  onError?: (err: Error) => void
): () => void {
  const q = query(
    collection(db, BEERS_COLLECTION),
    where('ownerId', '==', uid),
    limit(200)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const entries: BeerEntry[] = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        const remoteImage = typeof d.imageUrl === 'string' && d.imageUrl ? d.imageUrl : undefined;
        const localFallback = getLocalBeerPhoto(docSnap.id);

        return {
          id: docSnap.id,
          name: String(d.name ?? ''),
          brewery: String(d.brewery ?? ''),
          style: String(d.style ?? 'Andet'),
          abv: typeof d.abv === 'number' ? d.abv : null,
          ibu: typeof d.ibu === 'number' ? d.ibu : null,
          ebc: typeof d.ebc === 'number' ? d.ebc : 12,
          country: String(d.country ?? ''),
          volumeMl: typeof d.volumeMl === 'number' ? d.volumeMl : null,
          packaging: sanitizePackaging(d.packaging as PackagingType),
          barcode: String(d.barcode ?? ''),
          rating: typeof d.rating === 'number' ? d.rating : 4,
          breakdown: {
            aroma: Number(d.breakdown?.aroma ?? 4),
            taste: Number(d.breakdown?.taste ?? 4),
            appearance: Number(d.breakdown?.appearance ?? 4),
            mouthfeel: Number(d.breakdown?.mouthfeel ?? 4),
            aftertaste: Number(d.breakdown?.aftertaste ?? 4),
          },
          flavorTags: Array.isArray(d.flavorTags) ? d.flavorTags.map(String) : [],
          notes: String(d.notes ?? ''),
          tastedAt: String(d.tastedAt ?? new Date().toISOString().slice(0, 10)),
          location: String(d.location ?? ''),
          wouldBuyAgain: Boolean(d.wouldBuyAgain),
          imageUrl: remoteImage || localFallback,
          createdAt: timestampToIso(d.createdAt),
          updatedAt: timestampToIso(d.updatedAt),
        };
      });

      onBeers(entries);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, BEERS_COLLECTION);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    }
  );
}

export async function saveBeerToFirestore(
  uid: string,
  beer: BeerEntry,
  isUpdate: boolean
): Promise<BeerEntry> {
  const safeId = sanitizeId(beer.id);
  const docPath = `${BEERS_COLLECTION}/${safeId}`;
  const docRef = doc(db, BEERS_COLLECTION, safeId);

  // If imageUrl is a local data URL (Storage fallback), keep it in local photo cache
  if (beer.imageUrl?.startsWith('data:image/')) {
    saveLocalBeerPhoto(safeId, beer.imageUrl);
  }

  const editableFields = buildValidatedEditableFields(beer);

  if (isUpdate) {
    try {
      await updateDoc(docRef, editableFields);
      return { ...beer, id: safeId, updatedAt: new Date().toISOString() };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  } else {
    try {
      await setDoc(docRef, {
        ...editableFields,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
      return { ...beer, id: safeId, updatedAt: new Date().toISOString() };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }
}

export async function deleteBeerFromFirestore(beerId: string): Promise<void> {
  const safeId = sanitizeId(beerId);
  const docPath = `${BEERS_COLLECTION}/${safeId}`;
  try {
    await deleteDoc(doc(db, BEERS_COLLECTION, safeId));
    removeLocalBeerPhoto(safeId);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function importBeersToFirestore(uid: string, beers: BeerEntry[]): Promise<number> {
  const batchBeers = beers.slice(0, 50);
  const batch = writeBatch(db);

  for (const beer of batchBeers) {
    const safeId = sanitizeId(beer.id || `beer-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`);
    if (beer.imageUrl?.startsWith('data:image/')) {
      saveLocalBeerPhoto(safeId, beer.imageUrl);
    }
    const editableFields = buildValidatedEditableFields(beer);
    batch.set(doc(db, BEERS_COLLECTION, safeId), {
      ...editableFields,
      ownerId: uid,
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    return batchBeers.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, BEERS_COLLECTION);
  }
}
